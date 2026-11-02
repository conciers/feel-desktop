package `fun`.tryfeel.android
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.MediaType.Companion.toMediaType
import org.json.JSONObject

object YouTubePlayerRequest {
 fun create(videoId:String,clientName:String,version:String,userAgent:String,visitor:String,url:String="https://www.youtube.com/youtubei/v1/player?prettyPrint=false"):Request {
  require(visitor.isNotBlank()){ "Initialize the YouTube visitor session before requesting audio" }
  val client=JSONObject().put("clientName",clientName).put("clientVersion",version).put("hl","en").put("gl","US").put("userAgent",userAgent).put("visitorData",visitor)
  if(clientName=="ANDROID_VR")client.put("androidSdkVersion",32).put("osName","Android").put("osVersion","12L").put("deviceMake","Oculus").put("deviceModel","Quest 3")
  val body=JSONObject().put("videoId",videoId).put("context",JSONObject().put("client",client).put("thirdParty",JSONObject().put("embedUrl","https://www.youtube.com/"))).put("contentCheckOk",true).put("racyCheckOk",true)
  return Request.Builder().url(url).header("User-Agent",userAgent).header("x-goog-visitor-id",visitor).post(body.toString().toRequestBody("application/json".toMediaType())).build()
 }
}
