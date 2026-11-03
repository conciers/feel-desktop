// All routes run after authentication. No email/session data is returned to peers.
export async function socialRoute(request, db, user, url, h) {
 const {json,fail,body,throttle} = h;
 const p=url.pathname, method=request.method, uid=user.id, now=Date.now();
 const peer=(r)=>({id:r.id,username:r.username,displayName:r.display_name,avatarUrl:r.avatar_url});
 const str=(value,label,max=100)=> {if(typeof value!=="string" || !value.trim() || value.trim().length>max) fail(400,`Invalid ${label}.`); return value.trim();};
 const member=async(id)=>{const r=await db.first('SELECT * FROM room_members WHERE user_id=? AND room_id=?',uid,id);if(!r)fail(403,'Join this room first.');return r;};
 const room=async(id)=>{const r=await db.first('SELECT * FROM rooms WHERE id=?',id);if(!r)fail(404,'This room has closed.');return r;};
 const roomView=async(r,joined=false)=>({id:r.id,name:r.name,ownerId:r.owner_id,capacity:r.capacity,isPrivate:!!r.is_private,...(joined?{code:r.code,playback:r.playback?JSON.parse(r.playback):null,playbackAt:r.playback_at}:{}),members:(await db.all('SELECT u.id,u.username,u.display_name,u.avatar_url FROM room_members m JOIN users u ON u.id=m.user_id WHERE m.room_id=? AND m.seen_at>? ORDER BY m.joined_at',r.id,now-120000)).map(peer)});

 const playlistEmbed=async(id)=>{
  const row=await db.first('SELECT p.*,u.username,u.display_name FROM playlists p JOIN users u ON u.id=p.user_id WHERE p.id=? AND p.is_public=1',id);
  if(!row)return {id,unavailable:true};
  const items=await db.all('SELECT track FROM playlist_items WHERE playlist_id=? ORDER BY position,id LIMIT 4',id);
  const count=await db.first('SELECT COUNT(*) AS n FROM playlist_items WHERE playlist_id=?',id);
  return {id:row.id,title:row.title,description:row.description,ownerId:row.user_id,ownerName:row.display_name||row.username,trackCount:count.n,coverUrls:items.map(i=>JSON.parse(i.track).cover?.url).filter(u=>typeof u==='string'&&/^https:\/\//.test(u)).slice(0,4)};
 };
 const shared=p.match(/^\/v1\/social\/playlists\/([^/]+)$/);
 if(shared && method==='GET'){
  const id=decodeURIComponent(shared[1]), embed=await playlistEmbed(id);if(embed.unavailable)fail(404,'This playlist is private or no longer available.');
  const items=await db.all('SELECT track FROM playlist_items WHERE playlist_id=? AND EXISTS(SELECT 1 FROM playlists WHERE id=? AND is_public=1) ORDER BY position,id',id,id);
  // Recheck after reading so privacy changes cannot disclose a stale embed.
  if(!(await db.first('SELECT id FROM playlists WHERE id=? AND is_public=1',id)))fail(404,'This playlist is private or no longer available.');
  return json({...embed,tracks:items.map(i=>JSON.parse(i.track))});
 }
 const dm=p.match(/^\/v1\/social\/messages\/([^/]+)$/);
 if(dm){
  const other=decodeURIComponent(dm[1]),key=[uid,other].sort().join(':');
  if(!(await db.first("SELECT pair_key FROM friendships WHERE pair_key=? AND status='accepted' AND (sender_id=? OR recipient_id=?)",key,uid,uid)))fail(403,'You can only message accepted friends.');
  if(method==='GET'){
   const rows=await db.all('SELECT * FROM direct_messages WHERE pair_key=? ORDER BY id DESC LIMIT 35',key);
   const embeds=new Map();for(const r of rows)if(r.playlist_id&&!embeds.has(r.playlist_id))embeds.set(r.playlist_id,await playlistEmbed(r.playlist_id));
   return json({messages:rows.reverse().map(r=>({id:r.id,senderId:r.sender_id,text:r.body,createdAt:r.created_at,...(r.playlist_id?{playlist:embeds.get(r.playlist_id)}:{})}))});
  }
  if(method==='POST'){
   await throttle(db,`dm:${uid}`,60,60000);const d=await body(request),nonce=str(d.nonce,'message ID',80),text=d.text===undefined?'':typeof d.text==='string'?d.text.trim():null;
   if(text===null||text.length>2000||(!text&&!d.playlistId))fail(400,'Enter a message or select a playlist.');
   const playlistId=d.playlistId?str(d.playlistId,'playlist',100):null;
   if(playlistId&&!(await db.first('SELECT id FROM playlists WHERE id=? AND is_public=1',playlistId)))fail(403,'Private playlists cannot be shared.');
   const added=await db.run("INSERT INTO direct_messages(pair_key,sender_id,nonce,body,playlist_id,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM friendships WHERE pair_key=? AND status='accepted') AND (? IS NULL OR EXISTS(SELECT 1 FROM playlists WHERE id=? AND is_public=1)) ON CONFLICT(sender_id,nonce) DO NOTHING",key,uid,nonce,text,playlistId,now,key,playlistId,playlistId);
   if(!added.meta.changes && !(await db.first('SELECT id FROM direct_messages WHERE sender_id=? AND nonce=? AND pair_key=?',uid,nonce,key)))fail(403,'Sharing is no longer available.');
   return json({ok:true},201);
  }
 }

 if(p==='/v1/social/friends' && method==='GET'){
  const rows=await db.all('SELECT f.*,u.id,u.username,u.display_name,u.avatar_url FROM friendships f JOIN users u ON u.id=CASE WHEN f.sender_id=? THEN f.recipient_id ELSE f.sender_id END WHERE f.sender_id=? OR f.recipient_id=? ORDER BY f.created_at DESC LIMIT 200',uid,uid,uid);
  return json({friends:rows.filter(r=>r.status==='accepted').map(peer),incoming:rows.filter(r=>r.status==='pending'&&r.recipient_id===uid).map(peer),outgoing:rows.filter(r=>r.status==='pending'&&r.sender_id===uid).map(peer)});
 }
 if(p==='/v1/social/friends' && method==='POST'){
  await throttle(db,`friend:${uid}`,20,600000); const d=await body(request), target=str(d.user,'username',100).replace(/^@/,'');
  const u=await db.first('SELECT * FROM users WHERE id=? OR lower(username)=lower(?)',target,target);if(!u)fail(404,'User not found.');if(u.id===uid)fail(400,'You cannot add yourself.');
  const key=[uid,u.id].sort().join(':');const old=await db.first('SELECT * FROM friendships WHERE pair_key=?',key);if(old)fail(409,old.status==='accepted'?'You are already friends.':'A friend request already exists.');
  await db.run("INSERT INTO friendships(pair_key,sender_id,recipient_id,status,created_at) VALUES(?,?,?,'pending',?)",key,uid,u.id,now);return json({ok:true},201);
 }
 const friend=p.match(/^\/v1\/social\/friends\/([^/]+)$/);
 if(friend){
  const id=decodeURIComponent(friend[1]),key=[uid,id].sort().join(':');
  if(method==='PATCH'){await body(request);const r=await db.run("UPDATE friendships SET status='accepted' WHERE pair_key=? AND recipient_id=? AND status='pending'",key,uid);if(r.meta.changes!==1)fail(404,'Incoming request not found.');return json({ok:true});}
  if(method==='DELETE'){await db.run('DELETE FROM friendships WHERE pair_key=? AND (sender_id=? OR recipient_id=?)',key,uid,uid);return json(null,204);}
 }
 if(p==='/v1/social/rooms'&&method==='GET'){
  const mine=await db.first('SELECT r.* FROM rooms r JOIN room_members m ON m.room_id=r.id WHERE m.user_id=?',uid);
  const rows=await db.all('SELECT r.* FROM rooms r WHERE r.is_private=0 AND EXISTS(SELECT 1 FROM room_members m WHERE m.room_id=r.id AND m.seen_at>?) ORDER BY r.created_at DESC LIMIT 40',now-120000);
  return json({current:mine?await roomView(mine,true):null,rooms:await Promise.all(rows.filter(r=>r.id!==mine?.id).map(r=>roomView(r)))});
 }
 if(p==='/v1/social/rooms'&&method==='POST'){
  await throttle(db,`room-create:${uid}`,6,600000);const d=await body(request), name=str(d.name,'room name',60),capacity=d.capacity??7;
  if(!Number.isInteger(capacity)||capacity<2||capacity>20)fail(400,'Room size must be 2–20.');
  if(await db.first('SELECT user_id FROM room_members WHERE user_id=?',uid))fail(409,'Leave your current room first.');
  const id=crypto.randomUUID(), code=Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
  await db.raw.batch([db.statement('INSERT INTO rooms(id,owner_id,name,code,capacity,is_private,created_at) VALUES(?,?,?,?,?,?,?)',id,uid,name,code,capacity,d.isPrivate!==false?1:0,now),db.statement('INSERT INTO room_members(user_id,room_id,joined_at,seen_at) VALUES(?,?,?,?)',uid,id,now,now)]);
  return json(await roomView(await room(id),true),201);
 }
 if(p==='/v1/social/rooms/join'&&method==='POST'){
  await throttle(db,`room-join:${uid}`,15,900000);const d=await body(request);const r=d.code?await db.first('SELECT * FROM rooms WHERE code=?',str(d.code,'room code',32).toUpperCase()):await db.first('SELECT * FROM rooms WHERE id=? AND is_private=0',str(d.id,'room',80));
  if(!r)fail(404,'Room not found. Check the code.');
  const old=await db.first('SELECT * FROM room_members WHERE user_id=?',uid);if(old&&old.room_id!==r.id)fail(409,'Leave your current room first.');
  if(!old){
   await db.run('DELETE FROM room_members WHERE room_id=? AND seen_at<? AND user_id<>?',r.id,now-120000,r.owner_id);
   const inserted=await db.run('INSERT INTO room_members(user_id,room_id,joined_at,seen_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM room_members WHERE room_id=?) < ?',uid,r.id,now,now,r.id,r.capacity);
   if(inserted.meta.changes!==1)fail(409,'This room is full.');
  }
  return json(await roomView(r,true));
 }
 const match=p.match(/^\/v1\/social\/rooms\/([^/]+)(?:\/(messages|heartbeat|playback|leave))?$/);
 if(match){
  const id=match[1], action=match[2];const r=await room(id);await member(id);
  if(action==='leave'&&method==='POST'){
   if(r.owner_id===uid)await db.run('DELETE FROM rooms WHERE id=? AND owner_id=?',id,uid);
   else await db.run('DELETE FROM room_members WHERE room_id=? AND user_id=?',id,uid);
   return json(null,204);
  }
  if(action==='heartbeat'&&method==='POST'){
   await db.run('UPDATE room_members SET seen_at=? WHERE user_id=? AND room_id=?',now,uid,id);
   return json(await roomView(r,true));
  }
  if(action==='messages'&&method==='GET'){
   const after=Number(url.searchParams.get('after')||0);if(!Number.isSafeInteger(after)||after<0)fail(400,'Invalid message cursor.');
   const rows=await db.all('SELECT m.id,m.body,m.created_at,m.user_id,u.username,u.display_name,u.avatar_url FROM room_messages m JOIN users u ON u.id=m.user_id WHERE m.room_id=? AND m.id>? ORDER BY m.id DESC LIMIT 100',id,after);
   return json({messages:rows.reverse().map(m=>({id:m.id,text:m.body,createdAt:m.created_at,user:{id:m.user_id,username:m.username,displayName:m.display_name,avatarUrl:m.avatar_url}}))});
  }
  if(action==='messages'&&method==='POST'){
   await throttle(db,`chat:${uid}`,30,60000);const d=await body(request),text=str(d.text,'message',2000),nonce=str(d.nonce,'message ID',80);
   await db.run('INSERT INTO room_messages(room_id,user_id,nonce,body,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,nonce) DO NOTHING',id,uid,nonce,text,now);
   await db.run('DELETE FROM room_messages WHERE room_id=? AND id NOT IN (SELECT id FROM room_messages WHERE room_id=? ORDER BY id DESC LIMIT 500)',id,id);
   return json({ok:true},201);
  }
  if(action==='playback'&&method==='PUT'){
   if(r.owner_id!==uid)fail(403,'Only the room host controls shared playback.');await throttle(db,`room-playback:${uid}`,40,60000);const d=await body(request);
   if(!['playing','paused','idle','loading','error'].includes(d.status))fail(400,'Invalid playback status.');
   let track=null;
   if(d.track){const t=d.track;track={id:str(t.id,'track ID',300),title:str(t.title,'title',500),artists:str(t.artists||'Unknown artist','artists',500),coverUrl:typeof t.coverUrl==='string'&&/^https:\/\//.test(t.coverUrl)&&t.coverUrl.length<4000?t.coverUrl:'',durationMs:Math.max(0,Math.min(86400000,Number(t.durationMs)||0)),playCount:0};if(/^(local[:_-]|feel-local:)/.test(track.id))fail(400,'Local files cannot be shared in a room.');}
   const state={track,status:d.status,positionMs:Math.max(0,Math.min(86400000,Number(d.positionMs)||0))};
   await db.run('UPDATE rooms SET playback=?,playback_at=? WHERE id=? AND owner_id=?',JSON.stringify(state),now,id,uid);return json({ok:true});
  }
 }
 fail(404,'Social endpoint not found.');
}
