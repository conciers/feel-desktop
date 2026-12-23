package `fun`.tryfeel.android

import android.content.Context
import android.os.Build
import java.io.File
import java.util.Locale
import java.util.concurrent.TimeUnit
import okhttp3.Cache
import okhttp3.CacheControl
import okhttp3.Dispatcher
import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

/** The rules electron applies to requests on the desktop, see main.ts and cors.ts. */
object HostRules {
    // same list as OPEN_CORS_DOMAINS in apps/desktop/electron/cors.ts
    val OPEN_CORS_DOMAINS = listOf(
        "tryfeel.fun",
        "tryliner.fun",
        "lrclib.net",
        "api.lyrics.ovh",
        "api.betterlyrics.org",
        "lyrics-api.binimum.org",
        "lyrics-storage.binimum.org",
        "lrc.red",
        "unison.boidu.dev",
        "feel-music-api.grassyiris20.chatgpt.site",
        "youtube.com",
        "googlevideo.com",
        "ytimg.com",
        "ggpht.com",
        "googleusercontent.com",
        "soundcloud.com",
        "sndcdn.com",
        "soundcloud.cloud",
        "spotify.com",
        "spotifycdn.com",
        "spotify.link",
        "scdn.co",
        "deezer.com",
        "dzcdn.net",
        "music.apple.com",
        "mzstatic.com",
        "genius.com",
        "r2.cloudflarestorage.com",
        "fonts.googleapis.com",
        "fonts.gstatic.com",
    )

    private val OWN_DOMAINS = listOf("tryfeel.fun", "tryliner.fun", "feel-api.vercel.app")

    private fun matches(host: String, domain: String) = host == domain || host.endsWith(".$domain")

    fun needsOpenCors(host: String): Boolean = OPEN_CORS_DOMAINS.any { matches(host, it) }

    /** The origin a host insists on, or null when it does not care. */
    fun originFor(host: String): String? = when {
        host == "www.youtube.com" -> "https://www.youtube.com"
        matches(host, "youtube.com") || matches(host, "googlevideo.com") -> "https://music.youtube.com"
        host == "api.music.apple.com" || host == "amp-api.music.apple.com" -> "https://music.apple.com"
        else -> null
    }

    // catalogues send phones to a mobile site without the data the app reads
    fun wantsDesktopAgent(host: String): Boolean = OWN_DOMAINS.none { matches(host, it) }

    fun desktopAgent(webViewAgent: String): String {
        val chrome = Regex("Chrome/([\\d.]+)").find(webViewAgent)?.groupValues?.get(1) ?: "140.0.0.0"
        return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/$chrome Safari/537.36"
    }
}

class Http(cacheDir: File, private val webViewAgent: String) {
    private val cache = Cache(File(cacheDir, "http"), 256L * 1024 * 1024)
    private val desktopAgent = HostRules.desktopAgent(webViewAgent)

    val client: OkHttpClient = OkHttpClient.Builder()
        .cache(cache)
        .dispatcher(Dispatcher().apply { maxRequests = 64; maxRequestsPerHost = 16 })
        .connectTimeout(15, TimeUnit.SECONDS)
        // a paused song leaves its audio connection idle, that is not a failure
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    private val noRedirects = client.newBuilder().followRedirects(false).followSslRedirects(false).build()

    fun clientFor(redirect: String): OkHttpClient = if (redirect == "follow" || redirect.isEmpty()) client else noRedirects

    fun request(
        url: HttpUrl,
        method: String = "GET",
        headers: Map<String, String> = emptyMap(),
        body: ByteArray? = null,
        cacheMode: String = "default",
    ): Request {
        val builder = Request.Builder().url(url)
        var agent = if (HostRules.wantsDesktopAgent(url.host)) desktopAgent else webViewAgent
        var accept = false
        var language = false
        for ((name, value) in headers) {
            when (name.lowercase(Locale.ROOT)) {
                "x-feel-user-agent" -> agent = value
                // okhttp negotiates compression itself, the rest would give the app away
                "origin", "referer", "user-agent", "accept-encoding", "x-requested-with", "host", "connection" -> Unit
                else -> {
                    accept = accept || name.equals("accept", true)
                    language = language || name.equals("accept-language", true)
                    builder.header(name, value)
                }
            }
        }
        builder.header("User-Agent", agent)
        if (!accept) builder.header("Accept", "*/*")
        if (!language) builder.header("Accept-Language", Locale.getDefault().toLanguageTag())
        HostRules.originFor(url.host)?.let {
            builder.header("Origin", it)
            builder.header("Referer", "$it/")
        }
        when (cacheMode) {
            "no-store" -> builder.cacheControl(CacheControl.Builder().noStore().noCache().build())
            "no-cache", "reload" -> builder.cacheControl(CacheControl.FORCE_NETWORK)
        }
        val needsBody = method == "POST" || method == "PUT" || method == "PATCH"
        // the content type is one of the headers, okhttp must not add its own
        builder.method(method, body?.toRequestBody(null) ?: if (needsBody) ByteArray(0).toRequestBody(null) else null)
        return builder.build()
    }

    fun cacheBytes(): Long = runCatching { cache.size() }.getOrDefault(0)

    fun clearCache() {
        runCatching { cache.evictAll() }
    }
}

fun deviceName(context: Context): String {
    val chosen = runCatching {
        android.provider.Settings.Global.getString(context.contentResolver, android.provider.Settings.Global.DEVICE_NAME)
    }.getOrNull()
    if (!chosen.isNullOrBlank()) return chosen
    val maker = Build.MANUFACTURER.replaceFirstChar { it.titlecase(Locale.ROOT) }
    return if (Build.MODEL.startsWith(maker, ignoreCase = true)) Build.MODEL else "$maker ${Build.MODEL}"
}
