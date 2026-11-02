package `fun`.tryfeel.android
import android.app.Application
import android.content.Intent
import android.net.Uri
import android.util.AtomicFile
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.media3.common.*
import androidx.core.content.ContextCompat
import kotlinx.coroutines.*
import org.json.*
import java.io.File
import java.security.MessageDigest
import okhttp3.Request

class NativeModel(app:Application):AndroidViewModel(app){
 val repository=FeelRepository(app)
 val player=NativePlayback.obtain(app)
 var user by mutableStateOf(repository.user)
 var busy by mutableStateOf(false)
 var error by mutableStateOf<String?>(null)
 var source by mutableStateOf("YouTube")
 var query by mutableStateOf("")
 var results by mutableStateOf<List<Song>>(emptyList())
 var home by mutableStateOf<List<Song>>(emptyList())
 var liked by mutableStateOf<List<Song>>(emptyList())
 var playlists by mutableStateOf<List<SavedPlaylist>>(emptyList())
 var selectedPlaylist by mutableStateOf<SavedPlaylist?>(null)
 var remoteTarget by mutableStateOf<JSONObject?>(null)
 var devices by mutableStateOf<List<JSONObject>>(emptyList())
 var remoteVisible=true
 var remotePending by mutableStateOf(false)
 private var remoteUpdatedAt=0L
 private var remotePosition=0L
 private var remoteOptimisticUntil=0L
 private val remoteDebounce=mutableMapOf<String,Job>()
 var backgroundColor by mutableLongStateOf(0xFF403147)
 var current by mutableStateOf<Song?>(null)
 var queue by mutableStateOf<List<Song>>(emptyList())
 var playing by mutableStateOf(false)
 var loading by mutableStateOf(false)
 var position by mutableLongStateOf(0)
 var duration by mutableLongStateOf(0)
 var volume by mutableFloatStateOf(1f)
 var speed by mutableFloatStateOf(1f)
 var pitch by mutableFloatStateOf(1f)
 var lyricLines by mutableStateOf<List<LyricLine>>(emptyList())
 var plainLyrics by mutableStateOf("")
 var lyricLoading by mutableStateOf(false)
 var downloads by mutableStateOf<Map<String,Pair<Int,Int>>>(emptyMap())
 var downloadJobs=mutableMapOf<String,Job>()
 private val prefs=app.getSharedPreferences("feel-native",0)
 var animatedBackgrounds by mutableStateOf(prefs.getBoolean("animations",true))
 var focusOnly by mutableStateOf(prefs.getBoolean("focusOnly",false))
 var shuffle by mutableStateOf(false)
 private var unshuffledQueue:List<Song> = emptyList()
 var repeat by mutableIntStateOf(0)
 private val files=File(app.filesDir,"offline-native").apply{mkdirs()}
 private var searchJob:Job?=null
 private var playbackJob:Job?=null
 private var queueIndex=0
 init{
  player.addListener(object:Player.Listener{
   override fun onIsPlayingChanged(isPlaying:Boolean){if(remoteTarget==null)playing=isPlaying}
   override fun onPlaybackStateChanged(state:Int){if(remoteTarget!=null)return;loading=state==Player.STATE_BUFFERING;if(state==Player.STATE_ENDED){if(repeat==2){player.seekTo(0);player.play()}else next()}}
   override fun onPlayerError(e:PlaybackException){error=e.message?:"Playback failed";loading=false}
  })
  viewModelScope.launch{while(isActive){if(remoteTarget==null){position=player.currentPosition.coerceAtLeast(0);duration=player.duration.takeIf{it>0}?:current?.duration?:0}else if(playing&&System.currentTimeMillis()>remoteOptimisticUntil){position=(remotePosition+(repository.serverNow()-remoteUpdatedAt)).coerceIn(0,duration.coerceAtLeast(0))};delay(200)}}
  viewModelScope.launch{while(isActive){if(user!=null&&remoteVisible)runCatching{refreshDevices()};delay(2000)}}
  if(user!=null)refresh()
 }
 fun run(action:suspend()->Unit){viewModelScope.launch{try{action()}catch(e:CancellationException){throw e}catch(e:Exception){error=e.message?:"Something went wrong"}}}
 fun authenticate(email:String,password:String,username:String,name:String,register:Boolean){run{busy=true;try{if(register)repository.register(email,password,username,name)else repository.login(email,password);user=repository.user;refresh()}finally{busy=false}}}
 fun logout(){player.pause();remoteTarget=null;devices=emptyList();repository.logout();user=null;liked=emptyList();playlists=emptyList();current=null}
 fun refresh(){run{runCatching{liked=repository.liked()};runCatching{playlists=repository.playlists()};if(home.isEmpty())runCatching{home=repository.search(liked.firstOrNull()?.artist?.let{"$it music releases"}?:"new music releases")}}}
 fun search(value:String){query=value;searchJob?.cancel();if(value.isBlank()){results=emptyList();return};searchJob=viewModelScope.launch{delay(300);busy=true;try{results=if(source=="SoundCloud")repository.searchSoundCloud(value)else repository.search(value)}catch(e:CancellationException){throw e}catch(e:Exception){error=e.message}finally{busy=false}}}
 fun play(song:Song,list:List<Song> = listOf(song)){
  if(remoteTarget!=null){current=song;queue=list;loading=true;sendRemote("playTrack",JSONObject().put("track",song.json()).put("queue",JSONArray(list.take(100).map{it.json()})));loadArtworkColors(song);return}
  loadArtworkColors(song);playbackJob?.cancel();queue=list;queueIndex=list.indexOfFirst{it.id==song.id}.coerceAtLeast(0);current=song;lyricLines=emptyList();plainLyrics="";loading=true
  playbackJob=viewModelScope.launch{try{
   val local=audioFile(song);val url=if(local.exists()&&local.length()>0)local.toURI().toString() else if(song.id.startsWith("local:"))song.id.removePrefix("local:") else repository.stream(song)
   ensureActive();ContextCompat.startForegroundService(getApplication(),Intent(getApplication(),PlaybackService::class.java))
   val metadata=MediaMetadata.Builder().setTitle(song.title).setArtist(song.artist).setArtworkUri(song.cover.takeIf{it.isNotBlank()}?.let(Uri::parse)).build()
   player.setMediaItem(MediaItem.Builder().setMediaId(song.id).setUri(url).setMediaMetadata(metadata).build());player.prepare();player.play();lyrics(song)
  }catch(e:CancellationException){throw e}catch(e:Exception){loading=false;error=e.message?:"Unable to play this song"}}
 }
 fun toggle(){if(remoteTarget!=null){val next=if(playing)"pause"else"play";playing=!playing;sendRemote(next);return};if(player.isPlaying)player.pause()else if(player.mediaItemCount>0)player.play()else current?.let{play(it,queue)}}
 fun next(){if(remoteTarget!=null){sendRemote("next");return};if(queue.isEmpty())return;val next=queueIndex+1;if(next<queue.size)play(queue[next],queue)else if(repeat==1)play(queue.first(),queue)}
 fun previous(){if(remoteTarget!=null){sendRemote("previous");return};if(position>3000){player.seekTo(0);return};if(queueIndex>0)play(queue[queueIndex-1],queue)}
 fun seek(value:Float){if(remoteTarget!=null){position=value.toLong();remotePosition=position;remoteUpdatedAt=System.currentTimeMillis();sendRemote("seek",JSONObject().put("positionMs",position),true);return};player.seekTo(value.toLong().coerceAtLeast(0))}
 fun setPlayerVolume(value:Float){volume=value.coerceIn(0f,1f);if(remoteTarget!=null){sendRemote("setVolume",JSONObject().put("volume",volume.toDouble()),true);return};player.volume=volume}
 fun setPlayerSpeed(value:Float){speed=value;if(remoteTarget!=null){sendRemote("setRate",JSONObject().put("rate",value.toDouble()),true);return};player.playbackParameters=PlaybackParameters(speed,pitch)}
 fun setPlayerPitch(value:Float){pitch=value;if(remoteTarget!=null){sendRemote("setPitch",JSONObject().put("semitones",12*kotlin.math.log2(value.toDouble())),true);return};player.playbackParameters=PlaybackParameters(speed,pitch)}
 fun like(song:Song){val now=liked.any{it.id==song.id};liked=if(now)liked.filterNot{it.id==song.id}else listOf(song)+liked;run{try{repository.like(song,!now)}catch(e:Exception){liked=repository.liked();throw e}}}
 fun openPlaylist(id:String){run{selectedPlaylist=runCatching{repository.playlist(id)}.getOrElse{readOffline(id)?:throw it}}}
 fun createPlaylist(title:String){if(title.isBlank())return;run{repository.createPlaylist(title.trim());playlists=repository.playlists()}}
 fun addToPlaylist(id:String,song:Song){run{repository.addToPlaylist(id,song);playlists=repository.playlists()}}
 fun saveProfile(name:String,bio:String){run{user=repository.updateProfile(name,bio)}}
 fun lyrics(song:Song){viewModelScope.launch{lyricLoading=true;try{val result=repository.lyrics(song);if(current?.id==song.id){lyricLines=result.first;plainLyrics=result.second}}catch(e:Exception){if(current?.id==song.id)plainLyrics="Lyrics are unavailable for this track."}finally{lyricLoading=false}}}
 fun setting(name:String,value:Boolean){prefs.edit().putBoolean(name,value).apply();when(name){"animations"->animatedBackgrounds=value;"focusOnly"->focusOnly=value}}
 fun audioFile(song:Song):File{val hash=MessageDigest.getInstance("SHA-256").digest(song.id.toByteArray()).joinToString(""){"%02x".format(it)};return File(files,"$hash.audio")}
 private fun manifest(id:String)=File(files,(user?.optString("id")?:"local")+"-"+id.replace(Regex("[^A-Za-z0-9_-]"),"_")+".json")
 private fun saveOffline(p:SavedPlaylist){val j=JSONObject().put("id",p.id).put("title",p.title).put("songs",JSONArray(p.songs.map{it.json()}));val atomic=AtomicFile(manifest(p.id));val out=atomic.startWrite();try{out.write(j.toString().toByteArray());atomic.finishWrite(out)}catch(e:Exception){atomic.failWrite(out);throw e}}
 fun readOffline(id:String):SavedPlaylist?=runCatching{val j=JSONObject(manifest(id).readText());val a=j.getJSONArray("songs");val songs=(0 until a.length()).map{Song.from(a.getJSONObject(it))};SavedPlaylist(j.getString("id"),j.getString("title"),songs.size,songs)}.getOrNull()
 fun isDownloaded(p:SavedPlaylist)=p.songs.isNotEmpty()&&p.songs.all{audioFile(it).length()>0}
 fun download(p:SavedPlaylist){if(downloadJobs[p.id]?.isActive==true){downloadJobs.remove(p.id)?.cancel();return};downloadJobs[p.id]=viewModelScope.launch{try{
  val full=if(p.songs.isEmpty())repository.playlist(p.id)else p;withContext(Dispatchers.IO){saveOffline(full)}
  full.songs.forEachIndexed{index,song->ensureActive();downloads=downloads+(p.id to (index+1 to full.songs.size));val file=audioFile(song);if(file.length()==0L){val url=repository.stream(song);OfflineAudio.download(repository.http,url,file)}}

 }catch(e:CancellationException){throw e}catch(e:Exception){error=e.message}finally{downloads=downloads-p.id;downloadJobs.remove(p.id)}}}
 fun offlinePlaylists():List<SavedPlaylist> = files.listFiles()?.filter{it.name.startsWith((user?.optString("id")?:"local")+"-")&&it.extension=="json"}?.mapNotNull{runCatching{val j=JSONObject(it.readText());readOffline(j.getString("id"))}.getOrNull()}?:emptyList()

 suspend fun refreshDevices(){
  val latest=repository.remoteDevices();devices=latest.filter{it.optString("platform")!="android"}
  val selected=remoteTarget?:return
  val next=latest.firstOrNull{it.optString("id")==selected.optString("id")}
  if(next==null||repository.serverNow()-next.optLong("updatedAt")>30000){remoteTarget=null;current=null;playing=false;loading=false;error="The computer went offline. Playback controls are back on this phone.";return}
  remoteTarget=next
  val state=next.optJSONObject("state")?:return
  val song=state.optJSONObject("track")?.let(Song::from)
  if(song?.id!=current?.id){current=song;lyricLines=emptyList();plainLyrics="";if(song!=null){lyrics(song);loadArtworkColors(song)}}
  val a=state.optJSONArray("queue")?:JSONArray();queue=(0 until a.length()).map{Song.from(a.getJSONObject(it))}
  duration=state.optLong("durationMs")
  loading=state.optString("status") in listOf("loading","buffering")
  if(System.currentTimeMillis()>remoteOptimisticUntil){playing=state.optString("status")=="playing";remotePosition=state.optLong("positionMs");remoteUpdatedAt=next.optLong("updatedAt");position=(remotePosition+if(playing)repository.serverNow()-remoteUpdatedAt else 0).coerceIn(0,duration.coerceAtLeast(0));volume=state.optDouble("volume",1.0).toFloat();speed=state.optDouble("rate",1.0).toFloat();pitch=Math.pow(2.0,state.optDouble("pitch",0.0)/12).toFloat();shuffle=state.optBoolean("shuffle");repeat=when(state.optString("repeat")){"all"->1;"one"->2;else->0}}
 }
 fun selectDevice(device:JSONObject?){player.pause();playbackJob?.cancel();remoteTarget=device;current=null;playing=false;loading=false;remoteOptimisticUntil=0;if(device!=null)run{refreshDevices()}}
 fun sendRemote(type:String,payload:JSONObject=JSONObject(),debounce:Boolean=false){
  val target=remoteTarget?.optString("id")?:return
  remoteOptimisticUntil=System.currentTimeMillis()+2500
  if(debounce)remoteDebounce.remove(type)?.cancel()
  val job=viewModelScope.launch{try{if(debounce)delay(180);remotePending=true;val id=repository.remoteCommand(target,type,payload);var receipt=JSONObject();for(attempt in 0 until 16){delay(500);receipt=repository.commandReceipt(id);if(receipt.optString("status")!="pending")break};if(receipt.optString("status") in listOf("pending","expired"))error("The computer did not respond. Check that Feel is open.");if(receipt.optJSONObject("result")?.optBoolean("ok")==false)error(receipt.optJSONObject("result")?.optString("error")?:"The computer could not apply this control");remoteOptimisticUntil=0;refreshDevices()}catch(e:CancellationException){throw e}catch(e:Exception){error=e.message;remoteOptimisticUntil=0}finally{remotePending=false}}
  if(debounce)remoteDebounce[type]=job
 }
 fun cycleRepeat(){repeat=(repeat+1)%3;if(remoteTarget!=null)sendRemote("setRepeat",JSONObject().put("mode",listOf("off","all","one")[repeat]))}
 fun toggleShuffle(){shuffle=!shuffle;if(remoteTarget!=null){sendRemote("setShuffle",JSONObject().put("enabled",shuffle));return};if(shuffle){unshuffledQueue=queue;queue=current?.let{listOf(it)+queue.filterNot{song->song.id==it.id}.shuffled()}?:queue.shuffled();queueIndex=0}else if(unshuffledQueue.isNotEmpty()){queue=unshuffledQueue;queueIndex=queue.indexOfFirst{it.id==current?.id}.coerceAtLeast(0)}}
 fun clearRemoteQueue(){if(remoteTarget!=null)sendRemote("clearQueue")else{queue=current?.let{listOf(it)}?:emptyList();queueIndex=0}}
 fun removeQueue(index:Int){if(remoteTarget!=null)sendRemote("removeQueueTrack",JSONObject().put("index",index))else if(index in queue.indices){queue=queue.filterIndexed{i,_->i!=index};if(index<queueIndex)queueIndex--}}
 fun queueSong(song:Song){if(remoteTarget!=null)sendRemote("queueTrack",JSONObject().put("track",song.json()))else queue=queue+song}
 private fun loadArtworkColors(song:Song){viewModelScope.launch{runCatching{val color=withContext(Dispatchers.IO){if(!song.cover.startsWith("https:"))return@withContext 0xFF403147L;repository.http.newCall(Request.Builder().url(song.cover).build()).execute().use{response->val bitmap=android.graphics.BitmapFactory.decodeStream(response.body?.byteStream())?:return@use 0xFF403147L;val small=android.graphics.Bitmap.createScaledBitmap(bitmap,12,12,true);var best=0xFF403147.toInt();var score=0f;val hsv=FloatArray(3);for(x in 0 until 12)for(y in 0 until 12){val c=small.getPixel(x,y);android.graphics.Color.colorToHSV(c,hsv);val rank=hsv[1]*(1-kotlin.math.abs(hsv[2]-.55f));if(rank>score){score=rank;best=c}};bitmap.recycle();if(small!==bitmap)small.recycle();best.toLong()and 0xFFFFFFFFL}};if(current?.id==song.id)backgroundColor=color}}}
 override fun onCleared(){playbackJob?.cancel();super.onCleared()}
}
