package `fun`.tryfeel.android

import android.content.Context
import android.net.Uri
import android.util.Log
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.IOException
import java.util.Locale
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Response

/** Answers the requests of the app's webview: its own files, and media it may not read cross-origin. */
class WebContent(
    private val context: Context,
    private val http: Http,
    private val net: NetProxy,
    private val local: LocalTracks,
) {
    fun intercept(request: WebResourceRequest): WebResourceResponse? {
        val url = request.url
        if (url.scheme == "https" && url.host == APP_HOST) return own(url, request)
        if (request.isForMainFrame || request.method != "GET") return null
        if (url.scheme != "https" || !HostRules.needsOpenCors(url.host ?: return null)) return null
        val accept = header(request, "Accept").orEmpty()
        return if (accept.startsWith("image/")) image(request) else remote(request)
    }

    private fun own(url: Uri, request: WebResourceRequest): WebResourceResponse {
        val path = url.path.orEmpty()
        val parts = url.pathSegments
        return when {
            path.startsWith("/_feel/net/") -> net.body(url.lastPathSegment.orEmpty()) ?: missing()
            path.startsWith("/_feel/local/") && parts.size == 4 -> localFile(parts[2], parts[3], request)
            path.startsWith("/_feel/") -> missing()
            else -> asset(if (path.isEmpty() || path == "/") "/index.html" else path)
        }
    }

    private fun asset(path: String): WebResourceResponse {
        if (path.contains("..")) return missing()
        val stream = try {
            context.assets.open("web$path")
        } catch (_: IOException) {
            return missing()
        }
        // file names carry a hash, except for the page itself
        val cache = if (path.startsWith("/assets/")) "public, max-age=31536000, immutable" else "no-cache"
        return WebResourceResponse(
            mimeFor(path), if (isText(path)) "utf-8" else null, 200, "OK", mapOf("Cache-Control" to cache), stream,
        )
    }

    private fun localFile(kind: String, id: String, request: WebResourceRequest): WebResourceResponse {
        val (file, mime) = local.locate(kind, id) ?: return missing()
        val size = file.length()
        val range = ByteRange.parse(header(request, "Range"), size)
        val part = range ?: ByteRange(0, size - 1)
        val headers = buildMap {
            put("Accept-Ranges", "bytes")
            put("Cache-Control", "no-cache")
            put("Content-Length", part.length.toString())
            if (range != null) put("Content-Range", "bytes ${part.start}-${part.end}/$size")
        }
        val body = RangeStream(FileSlice(file, part.start, part.length), part.start)
        return WebResourceResponse(
            mime, null, if (range == null) 200 else 206, if (range == null) "OK" else "Partial Content", headers, body,
        )
    }

    // covers answer right away and load on the first read. the webview looks at
    // the bytes for the real image type, a missing one ends the stream early.
    private fun image(request: WebResourceRequest): WebResourceResponse {
        val body = LazyStream {
            val response = execute(request) ?: throw IOException("bad cover url")
            if (!response.isSuccessful) {
                response.close()
                throw IOException("cover answered ${response.code}")
            }
            response.body!!.byteStream()
        }
        return WebResourceResponse(
            "image/jpeg", null, 200, "OK", OPEN_HEADERS + ("Cache-Control" to "public, max-age=86400"), body,
        )
    }

    private fun remote(request: WebResourceRequest): WebResourceResponse? = try {
        execute(request)?.let(::toWebResponse)
    } catch (error: IOException) {
        Log.w("feel", "media request failed: ${error.message}")
        WebResourceResponse("text/plain", null, 502, "Bad Gateway", OPEN_HEADERS, ByteArrayInputStream(ByteArray(0)))
    }

    private fun execute(request: WebResourceRequest): Response? {
        val url = request.url.toString().toHttpUrlOrNull() ?: return null
        return http.client.newCall(http.request(url, headers = request.requestHeaders)).execute()
    }

    companion object {
        const val APP_HOST = "localhost"
        const val APP_URL = "https://localhost/"

        private val OPEN_HEADERS = mapOf(
            "Access-Control-Allow-Origin" to "*",
            "Access-Control-Expose-Headers" to "*",
        )

        private val MIME = mapOf(
            "html" to "text/html",
            "js" to "text/javascript",
            "mjs" to "text/javascript",
            "css" to "text/css",
            "json" to "application/json",
            "svg" to "image/svg+xml",
            "png" to "image/png",
            "jpg" to "image/jpeg",
            "jpeg" to "image/jpeg",
            "webp" to "image/webp",
            "gif" to "image/gif",
            "ico" to "image/x-icon",
            "woff2" to "font/woff2",
            "woff" to "font/woff",
            "ttf" to "font/ttf",
            "wasm" to "application/wasm",
            "mp4" to "video/mp4",
            "webm" to "video/webm",
            "mp3" to "audio/mpeg",
            "txt" to "text/plain",
        )

        fun mimeFor(path: String): String =
            MIME[path.substringAfterLast('.', "").lowercase(Locale.ROOT)] ?: "application/octet-stream"

        private fun isText(path: String) = mimeFor(path).let { it.startsWith("text/") || it.endsWith("json") }

        fun header(request: WebResourceRequest, name: String): String? =
            request.requestHeaders.entries.firstOrNull { it.key.equals(name, true) }?.value

        fun missing() =
            WebResourceResponse("text/plain", null, 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))

        fun toWebResponse(response: Response): WebResourceResponse {
            val headers = LinkedHashMap<String, String>()
            for ((name, value) in response.headers) {
                if (!name.startsWith("access-control-", true) && !name.equals("content-security-policy", true)) {
                    headers[name] = value
                }
            }
            headers += OPEN_HEADERS
            val type = response.body?.contentType()
            // the constructor refuses redirects and unknown codes, okhttp already followed them
            val status = if (response.code in 300..399) 502 else response.code
            val start = if (status == 206) ByteRange.startOf(response.header("Content-Range")) else 0
            return WebResourceResponse(
                type?.let { "${it.type}/${it.subtype}" } ?: "application/octet-stream",
                type?.charset()?.name(),
                status,
                response.message.ifEmpty { "OK" },
                headers,
                RangeStream(response.body!!.byteStream(), start),
            )
        }
    }
}
