package `fun`.tryfeel.android

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import android.webkit.JavascriptInterface
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.max
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import org.json.JSONArray
import org.json.JSONObject

interface Reply {
    fun ok(value: Any? = null)
    fun fail(message: String)
}

/**
 * window.FeelNative. The other end is apps/mobile/src/native. Calls arrive on
 * a webview thread.
 */
class Bridge(
    private val activity: MainActivity,
    private val http: Http,
    private val net: NetProxy,
    private val local: LocalTracks,
    private val youtube: YoutubeWorker,
) {
    private val secure = SecureStore(activity)
    private val downloads = Downloads(activity)
    private val spotify = SpotifySignIn()
    private val diagnostics = NetDiagnostics(http)
    private val background = Executors.newCachedThreadPool()
    // imports and file writes stay in the order they were asked for
    private val disk = Executors.newSingleThreadExecutor()

    @JavascriptInterface
    fun deviceInfo(): String = JSONObject()
        .put("platform", "android")
        .put("name", deviceName(activity))
        .put("appVersion", BuildConfig.VERSION_NAME)
        .put("insets", activity.insets.toJson())
        .apply { activity.takeLaunchLink()?.let { put("launchLink", it) } }
        .toString()

    @JavascriptInterface
    fun secureGet(key: String): String? = secure.get(key)

    @JavascriptInterface
    fun secureSet(key: String, value: String?) = secure.set(key, value)

    @JavascriptInterface
    fun invoke(callId: String, method: String, argsJson: String) {
        val reply = PageReply(callId)
        try {
            run(method, JSONObject(argsJson), reply)
        } catch (error: Exception) {
            reply.fail(error.message ?: "$method failed")
        }
    }

    private inner class PageReply(private val callId: String) : Reply {
        override fun ok(value: Any?) = activity.callPage("resolve", callId, value)
        override fun fail(message: String) = activity.callPage("reject", callId, message)
    }

    private fun Reply.answer(executor: java.util.concurrent.Executor, work: () -> Any?) = executor.execute {
        val value = try {
            work()
        } catch (error: Exception) {
            return@execute fail(error.message ?: error.javaClass.simpleName)
        }
        ok(if (value == Unit) null else value)
    }

    private fun Reply.onMain(work: () -> Unit) = activity.runOnUiThread {
        work()
        ok()
    }

    private fun run(method: String, args: JSONObject, reply: Reply) {
        when (method) {
            "net.start" -> net.start(args, reply)
            "net.abort" -> {
                net.abort(args.getString("id"))
                reply.ok()
            }
            "net.diagnose" -> reply.answer(background) { diagnostics.run(args.getJSONArray("hosts").strings()) }

            "media.metadata" -> reply.onMain { setSong(args) }
            "media.state" -> reply.onMain {
                Playback.setState(
                    activity,
                    when (args.getString("state")) {
                        "playing" -> Playback.State.PLAYING
                        "paused" -> Playback.State.PAUSED
                        else -> Playback.State.NONE
                    },
                )
            }
            "media.position" -> reply.onMain {
                Playback.setPosition(args.getLong("positionMs"), args.getLong("durationMs"), args.getDouble("rate").toFloat())
            }

            "youtube.mint" -> youtube.request("mint", args.getJSONObject("payload"), reply)
            "youtube.tv-session" -> youtube.request("tv-session", JSONObject(), reply)
            "youtube.solve-n" -> youtube.request("solve-n", args.getJSONObject("payload"), reply)

            "local.list" -> reply.answer(disk) { local.list() }
            "local.remove" -> reply.answer(disk) { local.remove(args.getJSONArray("ids").strings().toSet()) }
            "local.pick" -> activity.runOnUiThread {
                activity.pickAudio { uris: List<Uri> ->
                    if (uris.isEmpty()) reply.ok() else reply.answer(disk) { local.import(uris) }
                }
            }

            "spotify.authorize" -> reply.answer(background) {
                val url = args.getString("url")
                require(url.startsWith("https://accounts.spotify.com/authorize?")) { "Not a Spotify address." }
                spotify.waitForCallback(args.getString("state")) {
                    activity.runOnUiThread { activity.openInTab(url) }
                }.also { activity.runOnUiThread { activity.comeBack() } }
            }

            "file.open" -> reply.answer(disk) {
                downloads.open(args.getString("id"), args.getString("name"), args.optString("mime"))
            }
            "file.write" -> reply.answer(disk) {
                downloads.write(args.getString("id"), Base64.decode(args.getString("data"), Base64.DEFAULT))
            }
            "file.close" -> reply.answer(disk) { downloads.close(args.getString("id")) }

            "cache.stats" -> reply.answer(background) { cacheStats() }
            "cache.clear" -> reply.answer(background) {
                http.clearCache()
                activity.runOnUiThread { activity.clearWebCache() }
            }

            "open.external" -> reply.onMain { activity.openExternal(args.getString("url")) }
            "haptic" -> reply.onMain { activity.haptic(firm = args.optString("kind") == "press") }
            "theme" -> reply.onMain { activity.setLightTheme(args.getBoolean("light")) }
            "pip.configure" -> reply.onMain {
                activity.configureFloating(args.getBoolean("enabled"), args.getBoolean("playing"))
            }
            "app.background" -> reply.onMain { activity.moveTaskToBack(true) }
            else -> reply.fail("$method is not available in this version of the app.")
        }
    }

    private fun setSong(args: JSONObject) {
        val title = args.optString("title")
        val artwork = args.optString("artwork")
        if (title.isEmpty()) return Playback.setSong(null)
        val before = Playback.song?.artwork
        Playback.setSong(Playback.Song(title, args.optString("artist"), args.optString("album"), artwork))
        if (artwork.isEmpty() || (artwork == before && Playback.artwork != null)) return
        background.execute {
            val bitmap = runCatching { loadArtwork(artwork) }.getOrNull() ?: return@execute
            activity.runOnUiThread { Playback.setArtwork(artwork, bitmap) }
        }
    }

    private fun loadArtwork(url: String): Bitmap? {
        val own = "${WebContent.APP_URL}_feel/local/cover/"
        val bytes = when {
            url.startsWith(own) -> local.locate("cover", url.removePrefix(own))?.first?.readBytes()
            url.startsWith("data:") -> Base64.decode(url.substringAfter("base64,", ""), Base64.DEFAULT)
            else -> url.toHttpUrlOrNull()?.takeIf { it.isHttps }?.let { target ->
                http.client.newCall(http.request(target)).execute().use { if (it.isSuccessful) it.body!!.bytes() else null }
            }
        } ?: return null
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        val sample = max(1, max(bounds.outWidth, bounds.outHeight) / 640).takeHighestOneBit()
        return BitmapFactory.decodeByteArray(
            bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample },
        )
    }

    private fun cacheStats(): JSONObject {
        val web = File(activity.dataDir, "app_webview")
        fun size(name: String) = web.walkTopDown().filter { it.isDirectory && it.name == name }
            .sumOf { dir -> dir.walkTopDown().filter(File::isFile).sumOf(File::length) }
        val httpBytes = http.cacheBytes() + size("HTTP Cache") + File(activity.cacheDir, "WebView").folderSize()
        val code = size("Code Cache")
        return JSONObject()
            .put("cacheSize", httpBytes + code)
            .put("httpCacheSize", httpBytes)
            .put("codeCacheSize", code)
            .put("serviceWorkerSize", size("Service Worker"))
            .put("indexedDbSize", size("IndexedDB"))
            .put("localStorageSize", size("Local Storage"))
            .put("blobStorageSize", size("blob_storage"))
            .put("cachePath", "")
    }

    private fun File.folderSize() = walkTopDown().filter(File::isFile).sumOf(File::length)

    fun close() {
        spotify.cancel()
        background.shutdownNow()
        disk.shutdown()
    }
}

fun JSONArray.strings(): List<String> = (0 until length()).map { getString(it) }
