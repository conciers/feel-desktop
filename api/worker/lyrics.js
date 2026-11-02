// Provider credentials are runtime secrets, never returned to clients.
const cache = new Map();
const retryAfter = new Map();
export const lyricKey = value => String(value || '').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
export const cleanTitle = value => String(value || '').replace(/\s*[[(](?:official|lyrics?|audio|video|visualizer)[^\])]*[\])]/gi,'').trim();
const sameSong = (title,artist,hint) => lyricKey(cleanTitle(title)) === lyricKey(cleanTitle(hint.title)) && lyricKey(artist).includes(lyricKey(hint.artist.split(/,| feat\.? | & /i)[0]));
const timedFit = (seconds,hint) => !hint.durationMs || !seconds || Math.abs(seconds*1000-hint.durationMs) <= Math.max(5000,hint.durationMs*.03);
function candidate(provider,hint,title,artist,content,synced=false,url=null) {
 return {provider,cached:false,candidate:{provider,matchedTrack:{title,artists:[artist]},lyrics:{format:synced?'lrc':'plain',content},contentKind:synced?'line_synced':'plain',syncLevel:synced?'line_level':'plain',sourceUrl:url,quality:{total:synced?85:50,match:95,content:80,sync:synced?80:0,source:80,reasons:[synced?'Matched title, artist and recording duration':'Matched title and artist; untimed source']}}};
}
async function request(url,token=null,html=false) {
 const origin=new URL(url).origin;if((retryAfter.get(origin)||0)>Date.now())throw Error("Provider is cooling down");
 const response=await fetch(url,{headers:{'User-Agent':'Feel/0.2 (https://feel-music.grassyiris20.chatgpt.site)',...(token?{Authorization:'Bearer '+token}:{})},redirect:'manual',signal:AbortSignal.timeout(9000)});
 if(response.status===429||response.status===503){const raw=response.headers.get('retry-after');const seconds=Number(raw);const wait=raw?(Number.isFinite(seconds)?seconds*1000:Date.parse(raw)-Date.now()):60000;retryAfter.set(origin,Date.now()+Math.max(1000,Number.isFinite(wait)?wait:60000));}
 if(!response.ok)throw Error('Provider returned '+response.status);
 const value=await response.text(); if(value.length>2000000)throw Error('Provider response too large');
 return html?value:JSON.parse(value);
}
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',rsquo:'’',lsquo:'‘',rdquo:'”',ldquo:'“',hellip:'…',mdash:'—',ndash:'–'};
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(all,key)=>{if(key[0]==='#'){const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):all;}return entities[key]??all});
export function parseGeniusLyrics(html) {
 const stack=[];let selected=0,excluded=0,out='';
 for(const match of html.matchAll(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g)) {
  const value=match[0]; if(value.startsWith('<!--'))continue;
  if(!value.startsWith('<')){if(selected&&!excluded)out+=decode(value);continue;}
  const close=/^<\//.test(value),name=value.match(/^<\/?([\w-]+)/)?.[1]?.toLowerCase();if(!name)continue;
  if(close){let i=stack.length-1;while(i>=0&&stack[i].name!==name)i--;if(i>=0){for(const entry of stack.splice(i)){if(entry.selected){selected--;out+='\n';}if(entry.excluded)excluded--;}}continue;}
  if(name==='br'){if(selected&&!excluded)out+='\n';continue;}
  const entry={name,selected:/data-lyrics-container\s*=\s*["']true["']/i.test(value),excluded:['script','style','button'].includes(name)||/data-exclude-from-selection\s*=\s*["']true["']/i.test(value)};
  if(entry.selected){selected++;out+='\n';}if(entry.excluded)excluded++;
  if(!['img','input','meta','link','hr','wbr','source'].includes(name)&&!value.endsWith('/>'))stack.push(entry);
 }
 return out.replace(/\r/g,'').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
export async function findGenius(hint,env) {
 if(!env.GENIUS_ACCESS_TOKEN)return null;
 const search=await request('https://api.genius.com/search?'+new URLSearchParams({q:hint.artist+' '+cleanTitle(hint.title)}),env.GENIUS_ACCESS_TOKEN);
 const song=search.response?.hits?.map(h=>h.result).find(s=>sameSong(s.title,s.primary_artist?.name||'',hint));
 if(!song?.url)return null;
 const url=new URL(song.url);if(url.protocol!=='https:'||url.hostname!=='genius.com'||url.username||url.password||!url.pathname.endsWith('-lyrics'))return null;
 const content=parseGeniusLyrics(await request(url.href,null,true));
 return content?candidate('Genius',hint,song.title,song.primary_artist.name,content,false,url.href):null;
}
export async function findLrclib(hint) {
 const params=new URLSearchParams({track_name:cleanTitle(hint.title),artist_name:hint.artist.split(',')[0].trim()});
 let rows=await request('https://lrclib.net/api/search?'+params);
 let eligible=Array.isArray(rows)?rows.filter(r=>sameSong(r.trackName,r.artistName,hint)):[];
 if(!eligible.length){rows=await request('https://lrclib.net/api/search?'+new URLSearchParams({q:cleanTitle(hint.title)}));eligible=Array.isArray(rows)?rows.filter(r=>sameSong(r.trackName,r.artistName,hint)):[];}
 eligible.sort((a,b)=>Number(Boolean(b.syncedLyrics)&&timedFit(b.duration,hint))-Number(Boolean(a.syncedLyrics)&&timedFit(a.duration,hint))||Math.abs((a.duration||0)*1000-(hint.durationMs||0))-Math.abs((b.duration||0)*1000-(hint.durationMs||0)));
 for(const row of eligible){const synced=Boolean(row.syncedLyrics)&&timedFit(row.duration,hint);const content=(synced?row.syncedLyrics:row.plainLyrics)||row.syncedLyrics?.replace(/\[[^\]]+\]/g,'').trim();if(content)return candidate('LRCLIB',hint,row.trackName,row.artistName,content,synced,'https://lrclib.net');}
 return null;
}
export async function lyricsProviders(hint,env,provider='all') {
 const key=JSON.stringify([hint,provider]);const cached=cache.get(key);if(cached&&cached.until>Date.now())return cached.value;
 const calls=provider==='genius'?[findGenius(hint,env)]:[findLrclib(hint),findGenius(hint,env)];
 const settled=await Promise.allSettled(calls);for(let i=0;i<settled.length;i++)if(settled[i].status==='rejected')console.error('lyrics-provider-failure',provider==='genius'?'Genius':['LRCLIB','Genius'][i],settled[i].reason?.message||'Unavailable');const results=settled.filter(r=>r.status==='fulfilled'&&r.value).map(r=>r.value).sort((a,b)=>b.candidate.quality.total-a.candidate.quality.total);
 if(results.length){if(cache.size>=200)cache.delete(cache.keys().next().value);cache.set(key,{until:Date.now()+3600000,value:results});}return results;
}
