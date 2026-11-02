package `fun`.tryfeel.android
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
class YouTubePlayerRequestTest {
 @Test fun visitorIsRequiredBeforePlayback(){runCatching{YouTubePlayerRequest.create("y57nC4fJtnA","ANDROID_VR","1.65.10","ua","")}.onSuccess{fail("A player request without a visitor session must be rejected")}}
 @Test fun sendsTheSameVisitorInTheHeaderAndClientContext(){val server=MockWebServer();server.start();try{server.enqueue(MockResponse().setBody("{}"));val request=YouTubePlayerRequest.create("y57nC4fJtnA","ANDROID_VR","1.65.10","phone-user-agent","visitor-session",server.url("/player").toString());OkHttpClient().newCall(request).execute().close();val received=server.takeRequest();assertEquals("visitor-session",received.getHeader("x-goog-visitor-id"));assertEquals("phone-user-agent",received.getHeader("User-Agent"));val body=JSONObject(received.body.readUtf8());val client=body.getJSONObject("context").getJSONObject("client");assertEquals("visitor-session",client.getString("visitorData"));assertEquals("ANDROID_VR",client.getString("clientName"));assertEquals(32,client.getInt("androidSdkVersion"));assertEquals("y57nC4fJtnA",body.getString("videoId"))}finally{server.shutdown()}}
}
