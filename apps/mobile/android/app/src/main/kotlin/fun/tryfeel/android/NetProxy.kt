package `fun`.tryfeel.android

import android.util.Base64
import android.webkit.WebResourceResponse
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import okhttp3.Call
import okhttp3.Callback
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Response
import org.json.JSONObject

/** fetch() of the page: the head goes back over the bridge, the body is streamed from /_feel/net/<id>. */
class NetProxy(private val http: Http) {
    private val calls = ConcurrentHashMap<String, Call>()
    private val bodies = ConcurrentHashMap<String, Response>()
    private val cleaner = Executors.newSingleThreadScheduledExecutor()

    fun start(args: JSONObject, reply: Reply) {
        val id = args.getString("id")
        val url = args.getString("url").toHttpUrlOrNull()?.takeIf { it.isHttps }
            ?: return reply.fail("Failed to fetch")
        val given = args.optJSONObject("headers") ?: JSONObject()
        val request = http.request(
            url,
            args.optString("method", "GET"),
            given.keys().asSequence().associateWith { given.getString(it) },
            args.optString("body").takeIf { it.isNotEmpty() }?.let { Base64.decode(it, Base64.DEFAULT) },
            args.optString("cache", "default"),
        )
        val call = http.clientFor(args.optString("redirect")).newCall(request)
        calls[id] = call
        call.enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                calls.remove(id)
                reply.fail(e.message ?: "Failed to fetch")
            }

            override fun onResponse(call: Call, response: Response) {
                bodies[id] = response
                // the page asks for the body right away. if it went away meanwhile, let go.
                cleaner.schedule({ bodies.remove(id)?.close() }, 60, TimeUnit.SECONDS)
                reply.ok(head(response))
            }
        })
    }

    fun body(id: String): WebResourceResponse? {
        val response = bodies.remove(id) ?: return null
        // the status and headers already went over the bridge
        return WebResourceResponse(
            "application/octet-stream",
            null,
            200,
            "OK",
            mapOf("Cache-Control" to "no-store"),
            object : java.io.FilterInputStream(RangeStream(response.body!!.byteStream())) {
                override fun close() {
                    calls.remove(id)
                    super.close()
                }
            },
        )
    }

    fun abort(id: String) {
        calls.remove(id)?.cancel()
        bodies.remove(id)?.close()
    }

    fun abortAll() {
        calls.keys.toList().forEach(::abort)
    }

    private fun head(response: Response): JSONObject {
        val headers = JSONObject()
        for (name in response.headers.names()) {
            headers.put(name.lowercase(), response.headers.values(name).joinToString(", "))
        }
        return JSONObject()
            .put("status", response.code)
            .put("statusText", response.message)
            .put("headers", headers)
            .put("url", response.request.url.toString())
    }
}
