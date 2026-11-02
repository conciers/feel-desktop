package `fun`.tryfeel.android
import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test
import java.nio.file.Files

class OfflineAudioTest {
 @Test fun rejectsHtmlAndShortResponses(){assertFalse(OfflineAudio.isPlayableHeader("<html>error</html>".toByteArray()));assertFalse(OfflineAudio.isPlayableHeader(byteArrayOf(1,2,3)))}
 @Test fun recognizesPlayableHeaders(){assertTrue(OfflineAudio.isPlayableHeader("ID3".toByteArray()+ByteArray(13)));assertTrue(OfflineAudio.isPlayableHeader(byteArrayOf(0,0,0,0)+"ftyp".toByteArray()+ByteArray(8)))}
 @Test fun savesEveryHlsSegmentAsAudioRatherThanSavingThePlaylist()=runBlocking{
  val server=MockWebServer();server.start();val dir=Files.createTempDirectory("feel-offline-test").toFile();val target=java.io.File(dir,"track.audio")
  try{server.enqueue(MockResponse().setHeader("content-type","application/vnd.apple.mpegurl").setBody("#EXTM3U\n#EXTINF:1,\na.mp3\n#EXTINF:1,\nb.mp3\n#EXT-X-ENDLIST\n"));server.enqueue(MockResponse().setBody("ID3"+"a".repeat(13)));server.enqueue(MockResponse().setBody("b".repeat(16)));OfflineAudio.download(OkHttpClient(),server.url("/playlist.m3u8").toString(),target);assertEquals(32L,target.length());assertFalse(java.io.File(target.path+".part").exists());assertEquals("/playlist.m3u8",server.takeRequest().path);assertEquals("/a.mp3",server.takeRequest().path);assertEquals("/b.mp3",server.takeRequest().path)}finally{server.shutdown();dir.deleteRecursively()}
 }
 @Test fun rejectsEncryptedHlsWithoutLeavingAnIncompleteDownload()=runBlocking{
  val server=MockWebServer();server.start();val dir=Files.createTempDirectory("feel-offline-test").toFile();val target=java.io.File(dir,"track.audio")
  try{server.enqueue(MockResponse().setHeader("content-type","application/vnd.apple.mpegurl").setBody("#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI=\"key\"\n#EXTINF:1,\na.mp3\n#EXT-X-ENDLIST"));runCatching{OfflineAudio.download(OkHttpClient(),server.url("/playlist.m3u8").toString(),target)}.onSuccess{fail("Encrypted HLS must not be saved as playable audio")};assertFalse(target.exists());assertFalse(java.io.File(target.path+".part").exists())}finally{server.shutdown();dir.deleteRecursively()}
 }
}
