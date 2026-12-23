package `fun`.tryfeel.android

import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.security.KeyStore
import java.security.cert.X509Certificate
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.TrustManagerFactory
import javax.net.ssl.X509TrustManager
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.json.JSONArray
import org.json.JSONObject

/** Connection checks for the support report, same shape as MainNetResult in netdiag.ts. */
class NetDiagnostics(private val http: Http) {
    fun run(hosts: List<String>): JSONObject {
        val list = hosts.filter(HOST::matches).take(5)
        val pool = Executors.newFixedThreadPool(8)
        try {
            fun each(check: (String) -> JSONObject) = list.map { pool.submit(Callable { check(it) }) }
            val dns = each(::dns)
            val tcp = each(::tcp)
            val tls = each(::tls)
            val controls = listOf(
                pool.submit(Callable { control("google", "https://www.google.com/generate_204") }),
                pool.submit(Callable { control("cloudflare", "https://cloudflare.com/cdn-cgi/trace") }),
            )
            return JSONObject()
                .put("dns", JSONArray(dns.map { it.get() }))
                .put("tcp", JSONArray(tcp.map { it.get() }))
                .put("tls", JSONArray(tls.map { it.get() }))
                .put("controls", JSONArray(controls.map { it.get() }))
                // apps may not run traceroute on android
                .put("trace", JSONObject.NULL)
                .put("platform", "android")
        } finally {
            pool.shutdownNow()
        }
    }

    private fun timed(base: JSONObject, check: (JSONObject) -> Unit): JSONObject {
        val start = System.nanoTime()
        try {
            check(base)
            if (!base.has("ok")) base.put("ok", true)
        } catch (error: Exception) {
            base.put("ok", false).put("error", (error.message ?: error.javaClass.simpleName).take(120))
        }
        return base.put("ms", (System.nanoTime() - start) / 1_000_000)
    }

    private fun dns(host: String) = timed(JSONObject().put("host", host)) {
        it.put("addresses", JSONArray().put(InetAddress.getByName(host).hostAddress))
    }

    private fun tcp(host: String) = timed(JSONObject().put("host", host).put("port", 443)) {
        Socket().use { socket -> socket.connect(InetSocketAddress(host, 443), 5_000) }
    }

    // the certificate is noted before it is judged. a portal or proxy in the
    // way fails the check, and its name is what support needs to see.
    private fun tls(host: String) = timed(JSONObject().put("host", host)) { result ->
        val recorder = RecordingTrust()
        val factory = SSLContext.getInstance("TLS").apply { init(null, arrayOf(recorder), null) }.socketFactory
        Socket().use { plain ->
            plain.connect(InetSocketAddress(host, 443), 5_000)
            plain.soTimeout = 5_000
            val secure = factory.createSocket(plain, host, 443, true) as SSLSocket
            try {
                secure.startHandshake()
                result.put("protocol", secure.session.protocol)
            } catch (error: java.io.IOException) {
                if (recorder.leaf == null) throw error
            }
        }
        recorder.leaf?.let {
            result.put("authorized", recorder.trusted)
            result.put("subject", nameOf(it.subjectX500Principal.name, "CN"))
            result.put("issuer", nameOf(it.issuerX500Principal.name, "O") ?: nameOf(it.issuerX500Principal.name, "CN"))
        }
    }

    private class RecordingTrust : X509TrustManager {
        private val system = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm())
            .apply { init(null as KeyStore?) }
            .trustManagers.filterIsInstance<X509TrustManager>().first()
        var leaf: X509Certificate? = null
        var trusted = false

        override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {
            leaf = chain.firstOrNull()
            system.checkServerTrusted(chain, authType)
            trusted = true
        }

        override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) =
            system.checkClientTrusted(chain, authType)

        override fun getAcceptedIssuers(): Array<X509Certificate> = system.acceptedIssuers
    }

    private fun control(name: String, url: String) = timed(JSONObject().put("name", name)) { result ->
        http.client.newCall(http.request(url.toHttpUrl(), cacheMode = "no-store")).execute().use { response ->
            result.put("status", response.code).put("ok", response.code < 400)
            if (name == "cloudflare") {
                val body = response.peekBody(2048).string()
                val ip = Regex("^ip=(.+)$", RegexOption.MULTILINE).find(body)?.groupValues?.get(1)?.trim()
                val loc = Regex("^loc=(.+)$", RegexOption.MULTILINE).find(body)?.groupValues?.get(1)?.trim()
                listOfNotNull(ip?.let { "ip ${maskIp(it)}" }, loc).joinToString(" · ")
                    .takeIf { it.isNotEmpty() }?.let { result.put("detail", it) }
            }
        }
    }

    companion object {
        private val HOST = Regex("^(?=.{1,253}$)[a-z0-9]([a-z0-9.-]*[a-z0-9])?$", RegexOption.IGNORE_CASE)

        /** the report gets pasted into public issues: keep the network, not the exact address */
        fun maskIp(ip: String): String = when {
            Regex("^\\d+\\.\\d+\\.\\d+\\.\\d+$").matches(ip) -> ip.split('.').take(2).joinToString(".") + ".x.x"
            ':' in ip -> ip.split(':').take(2).joinToString(":") + ":x:x"
            else -> "x"
        }

        fun nameOf(principal: String, part: String): String? =
            Regex("(?:^|,)$part=((?:\\\\.|[^,\\\\])+)").find(principal)?.groupValues?.get(1)?.replace("\\", "")
    }
}
