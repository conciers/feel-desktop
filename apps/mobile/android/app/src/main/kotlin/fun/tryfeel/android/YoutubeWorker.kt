package `fun`.tryfeel.android

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.IOException
import okhttp3.Call
import okhttp3.Callback
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Response
import org.json.JSONArray
import org.json.JSONObject

/**
 * A hidden page on youtube.com that mints the tokens YouTube wants before it
 * hands out audio. Counterpart of apps/desktop/electron/youtube/potoken.ts, the
 * script inside is the same code. Everything here runs on the main thread
 * unless noted.
 */
@SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
class YoutubeWorker(private val activity: Activity, private val parent: ViewGroup, private val http: Http, private val agent: String) {
    private class Pending(val reply: Reply, val timeout: Runnable, val message: JSONObject)

    private val main = Handler(Looper.getMainLooper())
    private val pending = LinkedHashMap<Int, Pending>()
    private var view: WebView? = null
    private var ready = false
    private var nextId = 1
    private val startTimeout = Runnable { fail("PO token page did not start") }

    fun request(method: String, payload: JSONObject, reply: Reply) {
        val problem = WorkerRequests.problemWith(method, payload)
        if (problem != null) return reply.fail(problem)
        main.post {
            val id = nextId++
            val message = JSONObject().put("id", id).put("method", method).put("payload", payload)
            val timeout = Runnable { pending.remove(id)?.reply?.fail("YouTube worker $method timed out") }
            pending[id] = Pending(reply, timeout, message)
            main.postDelayed(timeout, WorkerRequests.timeoutFor(method) + if (ready) 0 else START_TIMEOUT)
            if (view == null) start() else if (ready) send(message)
        }
    }

    private fun start() {
        ready = false
        val page = WebView(activity)
        view = page
        page.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            userAgentString = agent
            allowFileAccess = false
            allowContentAccess = false
            blockNetworkImage = true
        }
        page.addJavascriptInterface(Host(), "FeelWorker")
        page.webViewClient = Client()
        page.importantForAccessibility = android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        page.isFocusable = false
        // one pixel behind the app, a detached page would have its timers slowed down
        parent.addView(page, 0, ViewGroup.LayoutParams(1, 1))
        main.postDelayed(startTimeout, START_TIMEOUT)
        page.loadUrl(PAGE)
    }

    private fun send(message: JSONObject) {
        view?.evaluateJavascript("window.__feelWorker.request($message)", null)
    }

    private fun fail(reason: String) {
        val open = pending.values.toList()
        destroy()
        for (entry in open) entry.reply.fail(reason)
    }

    fun destroy() {
        main.removeCallbacks(startTimeout)
        for (entry in pending.values) main.removeCallbacks(entry.timeout)
        pending.clear()
        ready = false
        view?.let {
            parent.removeView(it)
            it.destroy()
        }
        view = null
    }

    /** Called by the page, on a background thread. */
    private inner class Host {
        @JavascriptInterface
        fun send(channel: String, json: String) {
            main.post {
                when (channel) {
                    "potoken:ready" -> {
                        main.removeCallbacks(startTimeout)
                        ready = true
                        for (entry in pending.values) send(entry.message)
                    }
                    "potoken:result" -> settle(JSONObject(json))
                }
            }
        }

        @JavascriptInterface
        fun loadInterpreter(callId: String, url: String) {
            val target = url.toHttpUrlOrNull()?.takeIf { it.isHttps && it.host in INTERPRETER_HOSTS }
                ?: return deliver(callId, null)
            http.client.newCall(http.request(target)).enqueue(object : Callback {
                override fun onFailure(call: Call, e: IOException) = deliver(callId, null)

                override fun onResponse(call: Call, response: Response) =
                    deliver(callId, response.use { if (it.isSuccessful) runCatching { it.body!!.string() }.getOrNull() else null })
            })
        }

        private fun deliver(callId: String, source: String?) {
            main.post {
                val script = if (source == null) "null" else JSONObject.quote(source)
                view?.evaluateJavascript("window.__feelWorker.interpreter(${JSONObject.quote(callId)},$script)", null)
            }
        }
    }

    private fun settle(result: JSONObject) {
        val entry = pending.remove(result.getInt("id")) ?: return
        main.removeCallbacks(entry.timeout)
        if (result.has("error")) {
            entry.reply.fail(result.getString("error").ifEmpty { "YouTube worker failed" })
        } else {
            entry.reply.ok(result.opt("value"))
        }
    }

    private inner class Client : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            val url = request.url.toString()
            if (request.isForMainFrame && url == PAGE) {
                // an empty page on the right origin, the real file is not needed
                return WebResourceResponse(
                    "text/html", "utf-8", 200, "OK", emptyMap(),
                    "<!doctype html><meta name=referrer content=origin><script src=\"$SCRIPT\"></script>".byteInputStream(),
                )
            }
            if (request.url.path == SCRIPT) {
                return WebResourceResponse("text/javascript", "utf-8", activity.assets.open("worker.js"))
            }
            // the tv page is only served to a tv, and a page cannot change its own user agent
            if (request.method != "GET" || WebContent.header(request, "x-feel-user-agent") == null) return null
            return try {
                val target = url.toHttpUrlOrNull() ?: return null
                val response = http.client.newCall(http.request(target, headers = request.requestHeaders)).execute()
                WebContent.toWebResponse(response)
            } catch (error: IOException) {
                Log.w("feel", "youtube worker request failed: ${error.message}")
                WebContent.missing()
            }
        }

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = true

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            fail("PO token page closed")
            return true
        }
    }

    private companion object {
        const val PAGE = "https://www.youtube.com/robots.txt"
        const val SCRIPT = "/_feel/worker.js"
        const val START_TIMEOUT = 20_000L
        val INTERPRETER_HOSTS = setOf("www.google.com", "www.gstatic.com")
    }
}

/** What the page may ask for, same limits as youtube/worker-ipc.ts. */
object WorkerRequests {
    private val IDENTIFIER = Regex("^[\\w=-]{1,128}$")
    private val PLAYER_ID = Regex("^[\\w-]{4,32}$")
    private val N_VALUE = Regex("^[\\w-]{1,64}$")
    private const val MAX_N_VALUES = 32

    fun timeoutFor(method: String): Long = when (method) {
        "tv-session" -> 30_000
        "solve-n" -> 45_000
        else -> 20_000
    }

    fun problemWith(method: String, payload: JSONObject): String? = when (method) {
        "tv-session" -> null
        "mint" -> if (IDENTIFIER.matches(payload.optString("identifier"))) null else "invalid identifier"
        "solve-n" -> {
            val values = payload.optJSONArray("values") ?: JSONArray().put(JSONObject.NULL)
            when {
                !PLAYER_ID.matches(payload.optString("playerId")) -> "invalid player id"
                values.length() > MAX_N_VALUES -> "invalid n values"
                (0 until values.length()).any { (values.opt(it) as? String)?.let(N_VALUE::matches) != true } ->
                    "invalid n values"
                else -> null
            }
        }
        else -> "unknown worker method $method"
    }
}
