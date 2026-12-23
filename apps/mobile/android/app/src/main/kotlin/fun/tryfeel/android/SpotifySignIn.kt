package `fun`.tryfeel.android

import java.net.InetAddress
import java.net.ServerSocket
import java.net.SocketTimeoutException
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

/** Waits for the browser to come back from Spotify, on the same loopback address as the desktop app. */
class SpotifySignIn {
    @Volatile
    private var server: ServerSocket? = null

    /** blocks until the sign in finished, returns the callback url with its code */
    fun waitForCallback(state: String, onListening: () -> Unit): String {
        cancel()
        ServerSocket(PORT, 8, InetAddress.getByName("127.0.0.1")).use { socket ->
            server = socket
            onListening()
            val deadline = System.currentTimeMillis() + TIMEOUT
            while (true) {
                val left = deadline - System.currentTimeMillis()
                if (left <= 0) throw IllegalStateException("Spotify sign-in timed out. Try again.")
                socket.soTimeout = left.toInt()
                val client = try {
                    socket.accept()
                } catch (_: SocketTimeoutException) {
                    continue
                } catch (_: java.io.IOException) {
                    throw IllegalStateException("Spotify sign-in was cancelled.")
                }
                client.use {
                    // a browser may open a connection and never use it
                    it.soTimeout = 5_000
                    val target = runCatching { requestTarget(it.getInputStream().bufferedReader().readLine()) }.getOrNull()
                    val callback = target?.let { path -> callbackFor(path, state) }
                    val body = if (callback != null) DONE else "Not found"
                    val status = if (callback != null) "200 OK" else "404 Not Found"
                    val bytes = body.toByteArray()
                    runCatching {
                        it.getOutputStream().run {
                            write(
                                ("HTTP/1.1 $status\r\nContent-Type: text/html; charset=utf-8\r\n" +
                                    "Content-Length: ${bytes.size}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n").toByteArray(),
                            )
                            write(bytes)
                            flush()
                        }
                    }
                    if (callback != null) return callback
                }
            }
        }
    }

    fun cancel() {
        runCatching { server?.close() }
        server = null
    }

    companion object {
        const val PORT = 43821
        private const val TIMEOUT = 5 * 60_000L

        fun requestTarget(line: String?): String? =
            line?.split(' ')?.takeIf { it.size == 3 && it[0] == "GET" }?.get(1)

        /** the full callback url, or null for anything that is not the answer to this sign in */
        fun callbackFor(target: String, state: String): String? {
            val url = "http://127.0.0.1:$PORT$target".toHttpUrlOrNull() ?: return null
            if (url.encodedPath != "/spotify/callback" || url.queryParameter("state") != state) return null
            return url.toString()
        }

        private const val DONE = """<!doctype html><meta name="viewport" content="width=device-width">
<title>Feel</title><style>body{margin:0;height:100vh;display:grid;place-content:center;gap:20px;text-align:center;
background:#000;color:#fff;font:600 20px system-ui}a{color:#000;background:#fff;border-radius:99px;padding:14px 24px;
text-decoration:none;font-size:16px}</style><div>Spotify is connected</div><a href="feel://return">Back to Feel</a>
<script>location.href="feel://return"</script>"""
    }
}
