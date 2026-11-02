package `fun`.tryfeel.android

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import okhttp3.*
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.MediaType.Companion.toMediaType
import org.json.*
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

 data class Song(val id:String,val title:String,val artist:String,val cover:String="",val duration:Long=0){
 fun json()=JSONObject().put("id",id).put("title",title).put("artists",JSONArray().put(JSONObject().put("name",artist))).put("durationMs",duration).put("cover",JSONObject().put("url",cover)).put("coverUrl",cover)
 companion object{fun from(j:JSONObject):Song{val artists=j.opt("artists");val artist=if(artists is JSONArray)(0 until artists.length()).joinToString(", "){artists.optJSONObject(it)?.optString("name")?:artists.optString(it)}else j.optString("artists",j.optString("artist",""));val c=j.optJSONObject("cover");return Song(j.optString("id"),j.optString("title"),artist,j.optString("coverUrl",c?.optString("url")?:""),j.optLong("durationMs"))}}
}
data class SavedPlaylist(val id:String,val title:String,val count:Int=0,val songs:List<Song> = emptyList())
data class LyricLine(val time:Long,val text:String)
class PrivateSession(context:Context){
 private val prefs=context.getSharedPreferences("feel-native-session",Context.MODE_PRIVATE)
 private fun key():SecretKey{val store=KeyStore.getInstance("AndroidKeyStore").apply{load(null)};return (store.getKey("feel-session",null) as? SecretKey)?:KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply{init(KeyGenParameterSpec.Builder("feel-session",KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())}.generateKey()}
 fun load():JSONObject?=runCatching{val bytes=Base64.decode(prefs.getString("session",null)?:return null,Base64.NO_WRAP);val cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,bytes.copyOfRange(0,12)));JSONObject(String(cipher.doFinal(bytes.copyOfRange(12,bytes.size))))}.getOrNull()
 fun save(value:JSONObject?){if(value==null){prefs.edit().clear().apply();return};val cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key());prefs.edit().putString("session",Base64.encodeToString(cipher.iv+cipher.doFinal(value.toString().toByteArray()),Base64.NO_WRAP)).apply()}
}
class FeelRepository(context:Context){
 val http=OkHttpClient.Builder().connectTimeout(15,java.util.concurrent.TimeUnit.SECONDS).readTimeout(40,java.util.concurrent.TimeUnit.SECONDS).build()
 private val storage=PrivateSession(context)
 var session:JSONObject?=storage.load();private set
 @Volatile private var serverOffset=0L
 fun serverNow()=System.currentTimeMillis()+serverOffset
 val user get()=session?.optJSONObject("user")
 @Volatile private var visitorData:String?=null
 @Volatile private var visitorExpires:Long=0
 private fun visitorSession():String {
  visitorData?.takeIf{System.currentTimeMillis()<visitorExpires}?.let{return it}
  val response=postJson("https://music.youtube.com/youtubei/v1/search?prettyPrint=false",JSONObject().put("context",JSONObject().put("client",JSONObject().put("clientName","WEB_REMIX").put("clientVersion","1.20261028.01.00").put("hl","en").put("gl","US"))).put("query","music"))
  val value=response.optJSONObject("responseContext")?.optString("visitorData").orEmpty()
  require(value.isNotBlank()){"Could not initialize the music session. Please try again."}
  visitorData=value;visitorExpires=System.currentTimeMillis()+5*60*60*1000;return value
 }
 fun logout(){session=null;storage.save(null)}
 suspend fun api(path:String,method:String="GET",data:JSONObject?=null,retry:Boolean=true):JSONObject=withContext(Dispatchers.IO){
  val builder=Request.Builder().url("https://feel-api.vercel.app"+path).header("content-type","application/json").header("x-client-timezone",java.util.TimeZone.getDefault().id)
  session?.optString("accessToken")?.takeIf{it.isNotEmpty()}?.let{builder.header("Authorization","Bearer $it")}
  val body=if(method in listOf("GET","HEAD"))null else (data?.toString()?:"{}").toRequestBody("application/json".toMediaType())
  http.newCall(builder.method(method,body).build()).execute().use{r->
   r.header("date")?.let{date->runCatching{serverOffset=java.time.ZonedDateTime.parse(date,java.time.format.DateTimeFormatter.RFC_1123_DATE_TIME).toInstant().toEpochMilli()-System.currentTimeMillis()}}
   val text=r.body?.string().orEmpty();val result=if(text.startsWith("["))JSONObject().put("items",JSONArray(text))else if(text.startsWith("{"))JSONObject(text)else JSONObject()
   if(r.code==401&&retry&&session?.has("refreshToken")==true){val renewed=api("/v1/auth/refresh","POST",JSONObject().put("refreshToken",session!!.getString("refreshToken")),false);session=renewed;storage.save(renewed);return@withContext api(path,method,data,false)}
   if(!r.isSuccessful)throw IllegalStateException(result.optString("message","Request failed (${r.code})"))
   result
  }
 }
 suspend fun login(email:String,password:String){val next=api("/v1/auth/login","POST",JSONObject().put("email",email).put("password",password),false);session=next;storage.save(next)}
 suspend fun register(email:String,password:String,username:String,name:String){val next=api("/v1/auth/register","POST",JSONObject().put("email",email).put("password",password).put("username",username).put("displayName",name),false);session=next;storage.save(next)}
 suspend fun liked():List<Song>{val all=mutableListOf<Song>();var cursor:String?=null;do{val page=api("/v1/me/library/tracks?limit=100"+(cursor?.let{"&cursor=$it"}?:""));val items=page.optJSONArray("items")?:JSONArray();for(i in 0 until items.length())items.optJSONObject(i)?.optJSONObject("track")?.let{all+=Song.from(it)};cursor=page.optString("nextCursor").takeIf{it.isNotEmpty()&&it!="null"}}while(cursor!=null);return all}
 suspend fun playlists():List<SavedPlaylist>{val a=api("/v1/me/playlists").optJSONArray("items")?:JSONArray();return (0 until a.length()).map{a.getJSONObject(it)}.map{SavedPlaylist(it.getString("id"),it.optString("title"),it.optInt("trackCount"))}}
 suspend fun playlist(id:String):SavedPlaylist{if(id=="likes"){val songs=liked();return SavedPlaylist(id,"Liked songs",songs.size,songs)};val page=api("/v1/me/playlists/$id");val a=page.optJSONArray("items")?:JSONArray();val songs=(0 until a.length()).mapNotNull{a.optJSONObject(it)?.optJSONObject("track")?.let(Song::from)};return SavedPlaylist(id,page.getJSONObject("playlist").optString("title"),songs.size,songs)}
 suspend fun like(song:Song,liked:Boolean){api("/v1/me/library/tracks/${java.net.URLEncoder.encode(song.id,"UTF-8")}",if(liked)"PUT" else "DELETE",if(liked)JSONObject().put("snapshot",song.json())else null)}
 suspend fun createPlaylist(title:String)=api("/v1/me/playlists","POST",JSONObject().put("title",title))
 suspend fun addToPlaylist(id:String,song:Song){api("/v1/me/playlists/$id/tracks/${java.net.URLEncoder.encode(song.id,"UTF-8")}","POST",JSONObject().put("track",song.json()))}
 suspend fun updateProfile(name:String,bio:String):JSONObject{val updated=api("/v1/users/me","PATCH",JSONObject().put("displayName",name).put("bio",bio));session?.put("user",updated);storage.save(session);return updated}

 suspend fun remoteDevices():List<JSONObject>{val list=api("/v1/connect/devices").optJSONArray("devices")?:JSONArray();return (0 until list.length()).map{list.getJSONObject(it)}}
 suspend fun remoteCommand(device:String,type:String,payload:JSONObject=JSONObject()):Long=api("/v1/connect/devices/${java.net.URLEncoder.encode(device,"UTF-8")}/commands","POST",JSONObject().put("requestId",java.util.UUID.randomUUID().toString()).put("command",JSONObject().put("type",type).put("payload",payload))).getLong("id")
 suspend fun commandReceipt(id:Long)=api("/v1/connect/commands/$id")
 suspend fun search(query:String):List<Song> = withContext(Dispatchers.IO){
  val body=JSONObject().put("context",JSONObject().put("client",JSONObject().put("clientName","WEB_REMIX").put("clientVersion","1.20261028.01.00").put("hl","en").put("gl","US"))).put("query",query).put("params","EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D")
  val result=postJson("https://music.youtube.com/youtubei/v1/search?prettyPrint=false",body)
  result.optJSONObject("responseContext")?.optString("visitorData")?.takeIf{it.isNotBlank()}?.let{visitorData=it;visitorExpires=System.currentTimeMillis()+5*60*60*1000}
  val found=linkedMapOf<String,Song>()
  fun text(v:JSONObject?):String=v?.optJSONArray("runs")?.let{runs->(0 until runs.length()).joinToString(""){runs.optJSONObject(it)?.optString("text").orEmpty()}}?:v?.optString("simpleText").orEmpty()
  fun videoId(v:Any?):String?{if(v is JSONObject){v.optJSONObject("watchEndpoint")?.optString("videoId")?.takeIf{it.isNotEmpty()}?.let{return it};v.keys().forEach{k->videoId(v.opt(k))?.let{return it}}}else if(v is JSONArray)for(i in 0 until v.length())videoId(v.opt(i))?.let{return it};return null}
  fun visit(v:Any?){if(v is JSONObject){val row=v.optJSONObject("musicResponsiveListItemRenderer");if(row!=null){val id=row.optJSONObject("playlistItemData")?.optString("videoId")?.takeIf{it.isNotEmpty()}?:videoId(row);val columns=row.optJSONArray("flexColumns");val title=text(columns?.optJSONObject(0)?.optJSONObject("musicResponsiveListItemFlexColumnRenderer")?.optJSONObject("text"));val artist=text(columns?.optJSONObject(1)?.optJSONObject("musicResponsiveListItemFlexColumnRenderer")?.optJSONObject("text")).substringBefore(" • ");val thumb=row.optJSONObject("thumbnail")?.optJSONObject("musicThumbnailRenderer")?.optJSONObject("thumbnail")?.optJSONArray("thumbnails");if(id!=null&&title.isNotEmpty())found[id]=Song("yt:$id",title,artist,thumb?.optJSONObject((thumb.length()-1).coerceAtLeast(0))?.optString("url").orEmpty())};v.keys().forEach{k->visit(v.opt(k))}}else if(v is JSONArray)for(i in 0 until v.length())visit(v.opt(i))}
  visit(result);found.values.toList()
 }
 fun postJson(url:String,body:JSONObject,userAgent:String?=null):JSONObject{val b=Request.Builder().url(url).header("content-type","application/json");userAgent?.let{b.header("User-Agent",it)};body.optJSONObject("context")?.optJSONObject("client")?.optString("visitorData")?.takeIf{it.isNotBlank()}?.let{b.header("x-goog-visitor-id",it)};return http.newCall(b.post(body.toString().toRequestBody("application/json".toMediaType())).build()).execute().use{r->if(!r.isSuccessful)error("Music provider returned ${r.code}");JSONObject(r.body!!.string())}}
 suspend fun stream(song:Song,retryVisitor:Boolean=true):String=withContext(Dispatchers.IO){
  if(song.id.startsWith("sc:"))return@withContext soundCloudStream(song.id)
  val id=song.id.removePrefix("yt:")
  val visitor=visitorSession()
  val profiles=listOf(Triple("ANDROID_VR","1.65.10","com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"),Triple("VISIONOS","1.02","Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15"))
  var reason="Audio unavailable"
  for((name,version,ua)in profiles){runCatching{
   val request=YouTubePlayerRequest.create(id,name,version,ua,visitor)
   val p=http.newCall(request).execute().use{r->if(!r.isSuccessful)error("YouTube returned ${r.code}");JSONObject(r.body!!.string())}
   val formats=p.optJSONObject("streamingData")?.optJSONArray("adaptiveFormats")?:JSONArray();val audio=(0 until formats.length()).map{formats.getJSONObject(it)}.filter{it.optString("mimeType").startsWith("audio/")&&it.has("url")}.sortedByDescending{it.optInt("bitrate")}
   for(format in audio){val url=format.getString("url");http.newCall(Request.Builder().url(url).header("Range","bytes=0-15").header("User-Agent",ua).build()).execute().use{r->if(r.isSuccessful)return@withContext url}}
   if(p.optJSONObject("playabilityStatus")?.optString("status")=="LOGIN_REQUIRED"){visitorData=null;visitorExpires=0}
   reason=p.optJSONObject("playabilityStatus")?.optString("reason")?.takeIf{it.isNotEmpty()}?:"No playable audio returned"
  }.onFailure{reason=it.message?:reason}}
  if(retryVisitor&&(reason.contains("bot",true)||reason.contains("sign in",true))){visitorData=null;visitorExpires=0;return@withContext stream(song,false)}
  error(reason)
 }
 suspend fun lyrics(song:Song):Pair<List<LyricLine>,String> = withContext(Dispatchers.IO){
  val title=song.title.replace(Regex("(?i)\\s*[\\[(](official|lyrics|audio|video).*"),"").trim()
  val params="title="+java.net.URLEncoder.encode(title,"UTF-8")+"&artist="+java.net.URLEncoder.encode(song.artist,"UTF-8")+"&durationMs="+song.duration
  val hosted=runCatching{api("/v1/me/lyrics/providers?"+params)}.getOrNull()?.optJSONArray("results")
  if(hosted!=null&&hosted.length()>0){val lyric=hosted.getJSONObject(0).getJSONObject("candidate").getJSONObject("lyrics");return@withContext LyricsResultParser.parse(lyric.optString("content"),lyric.optString("format"))}
  // A direct LRCLIB fallback keeps lyrics working if the Feel API is unavailable.
  val url="https://lrclib.net/api/search?track_name="+java.net.URLEncoder.encode(title,"UTF-8")+"&artist_name="+java.net.URLEncoder.encode(song.artist.substringBefore(','),"UTF-8")
  val rows=http.newCall(Request.Builder().url(url).header("User-Agent","Feel Android/0.3 (https://feel-music.grassyiris20.chatgpt.site)").build()).execute().use{if(!it.isSuccessful)error("Lyrics are temporarily unavailable");JSONArray(it.body!!.string())}
  LyricsResultParser.fromLrclib(rows,song)
 }
 private var soundCloudClient:String?=null
 private fun textGet(url:String):String=http.newCall(Request.Builder().url(url).build()).execute().use{if(!it.isSuccessful)error("Provider returned ${it.code}");it.body!!.string()}
 private fun soundCloudKey():String {
  soundCloudClient?.let{return it}
  val html=textGet("https://soundcloud.com")
  val scripts=Regex("src=\"((?:https:)?//a-v2\\.sndcdn\\.com/assets/[^\"]+\\.js)\"").findAll(html).map{it.groupValues[1]}.toList().reversed()
  for(script in scripts){val body=textGet(if(script.startsWith("//"))"https:$script" else script);Regex("client_id\\s*[:=]\\s*\"([a-zA-Z0-9]{32})\"").find(body)?.groupValues?.get(1)?.let{soundCloudClient=it;return it}}
  error("SoundCloud is temporarily unavailable")
 }
 suspend fun searchSoundCloud(query:String):List<Song> = withContext(Dispatchers.IO){
  val key=soundCloudKey();val json=JSONObject(textGet("https://api-v2.soundcloud.com/search/tracks?limit=40&client_id=$key&q="+java.net.URLEncoder.encode(query,"UTF-8")))
  val a=json.optJSONArray("collection")?:JSONArray();(0 until a.length()).map{a.getJSONObject(it)}.filter{it.optBoolean("streamable")&&it.optString("policy")!="SNIP"&&it.optString("policy")!="BLOCK"}.map{Song("sc:"+it.getLong("id"),it.optString("title"),it.optJSONObject("publisher_metadata")?.optString("artist")?.takeIf{v->v.isNotBlank()}?:it.optJSONObject("user")?.optString("username").orEmpty(),it.optString("artwork_url").takeIf{v->v!="null"}?.replace("-large","-t500x500").orEmpty(),it.optLong("duration"))}
 }
 private fun soundCloudStream(id:String):String{
  val key=soundCloudKey();val track=JSONObject(textGet("https://api-v2.soundcloud.com/tracks/${id.removePrefix("sc:")}?client_id=$key"))
  require(track.optString("policy") !in listOf("SNIP","BLOCK")){"This track is not available in full"}
  val a=track.optJSONObject("media")?.optJSONArray("transcodings")?:JSONArray();val formats=(0 until a.length()).map{a.getJSONObject(it)}.filter{!it.optBoolean("snipped")}.sortedBy{if(it.optJSONObject("format")?.optString("protocol")=="progressive")0 else 1}
  for(format in formats){val url=format.optString("url");if(url.isNotEmpty()){val result=JSONObject(textGet(url+"?client_id=$key"));result.optString("url").takeIf{it.startsWith("https:")}?.let{return it}}}
  error("No playable audio is available for this track")
 }

}
