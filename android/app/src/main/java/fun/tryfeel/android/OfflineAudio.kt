package `fun`.tryfeel.android
import okhttp3.*
import okhttp3.HttpUrl.Companion.toHttpUrl
import kotlinx.coroutines.*
import java.io.File

object OfflineAudio{
 fun isPlayableHeader(bytes:ByteArray):Boolean {
  if(bytes.size<12)return false
  val head=String(bytes,0,4,Charsets.ISO_8859_1)
  return head in listOf("OggS","fLaC","RIFF")||String(bytes,0,3)=="ID3"||String(bytes,4,4)=="ftyp"||(bytes[0].toInt()and 255)==0x47||((bytes[0].toInt()and 255)==0xFF&&(bytes[1].toInt()and 0xE0)==0xE0)||bytes.copyOfRange(0,4).contentEquals(byteArrayOf(0x1A,0x45,0xDF.toByte(),0xA3.toByte()))
 }
 suspend fun download(http:OkHttpClient,url:String,file:File)=withContext(Dispatchers.IO){
  val temporary=File(file.path+".part")
  try{
   temporary.outputStream().use{output->
    suspend fun copy(link:String){ensureActive();http.newCall(Request.Builder().url(link).build()).execute().use{r->if(!r.isSuccessful)error("Audio download failed (${r.code})");val expected=r.body!!.contentLength();var total=0L;r.body!!.byteStream().use{input->val buffer=ByteArray(65536);while(true){ensureActive();val count=input.read(buffer);if(count<0)break;output.write(buffer,0,count);total+=count}};if(expected>=0&&total!=expected)error("Audio download was incomplete")}}
    val response=http.newCall(Request.Builder().url(url).build()).execute();response.use{r->if(!r.isSuccessful)error("Audio download failed (${r.code})");val type=r.header("content-type").orEmpty();val hls=url.contains(".m3u8")||type.contains("mpegurl",true)
     if(!hls){val expected=r.body!!.contentLength();var total=0L;r.body!!.byteStream().use{input->val buffer=ByteArray(65536);while(true){ensureActive();val count=input.read(buffer);if(count<0)break;output.write(buffer,0,count);total+=count}};if(expected>=0&&total!=expected)error("Audio download was incomplete")}
     else{
      var base=url.toHttpUrl();var manifest=r.body!!.string()
      if(manifest.contains("#EXT-X-STREAM-INF")){val variant=manifest.lineSequence().firstOrNull{it.isNotBlank()&&!it.startsWith("#")}?:error("Empty audio manifest");base=base.resolve(variant)?:error("Invalid audio manifest");manifest=http.newCall(Request.Builder().url(base).build()).execute().use{if(!it.isSuccessful)error("Audio playlist unavailable");it.body!!.string()}}
      if(manifest.lineSequence().any{it.startsWith("#EXT-X-KEY")&&!it.contains("METHOD=NONE")})error("Encrypted tracks cannot be downloaded")
      require(manifest.contains("#EXT-X-ENDLIST")){"Live streams cannot be downloaded"}
      Regex("#EXT-X-MAP:.*URI=\"([^\"]+)\"").find(manifest)?.groupValues?.get(1)?.let{copy(base.resolve(it)?.toString()?:error("Invalid audio header URL"))}
      val segments=manifest.lineSequence().map{it.trim()}.filter{it.isNotEmpty()&&!it.startsWith("#")}.toList();if(segments.isEmpty())error("No audio segments returned")
      for(segment in segments)copy(base.resolve(segment)?.toString()?:error("Invalid audio segment"))
     }
    }
   }
   val head=temporary.inputStream().use{input->ByteArray(16).also{input.read(it)}}
   if(temporary.length()<12||!isPlayableHeader(head))error("Provider did not return a complete audio file")
   if(!temporary.renameTo(file))error("Could not save downloaded audio")
  }finally{temporary.delete()}
 }
}
