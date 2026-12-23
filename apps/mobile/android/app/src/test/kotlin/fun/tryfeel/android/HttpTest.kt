package `fun`.tryfeel.android

import java.io.File
import java.nio.file.Files
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HttpTest {
    private val webView = "Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) AppleWebKit/537.36 Chrome/141.0.1.2 Mobile Safari/537.36"
    private val http = Http(Files.createTempDirectory("feel").toFile(), webView)

    @Test
    fun `the open hosts are the ones of the desktop app`() {
        val source = generateSequence(File("").absoluteFile) { it.parentFile }
            .map { File(it, "apps/desktop/electron/cors.ts") }
            .first { it.isFile }
            .readText()
        val list = source.substringAfter("const OPEN_CORS_DOMAINS = [").substringBefore("];")
        val domains = Regex("\"([^\"]+)\"").findAll(list).map { it.groupValues[1] }.toList()
        assertEquals(domains, HostRules.OPEN_CORS_DOMAINS)
    }

    @Test
    fun `matches subdomains only`() {
        assertTrue(HostRules.needsOpenCors("rr3---sn-abc.googlevideo.com"))
        assertTrue(HostRules.needsOpenCors("youtube.com"))
        assertFalse(HostRules.needsOpenCors("notyoutube.com"))
        assertFalse(HostRules.needsOpenCors("youtube.com.example.org"))
    }

    @Test
    fun `gives each host the origin it insists on`() {
        assertEquals("https://www.youtube.com", HostRules.originFor("www.youtube.com"))
        assertEquals("https://music.youtube.com", HostRules.originFor("music.youtube.com"))
        assertEquals("https://music.youtube.com", HostRules.originFor("rr1.googlevideo.com"))
        assertEquals("https://music.apple.com", HostRules.originFor("amp-api.music.apple.com"))
        assertNull(HostRules.originFor("lrclib.net"))
    }

    @Test
    fun `rewrites the headers like the desktop app`() {
        val request = http.request(
            "https://www.youtube.com/tv".toHttpUrl(),
            headers = mapOf("x-feel-user-agent" to "Cobalt", "Origin" to "https://localhost", "Range" to "bytes=5-"),
        )
        assertEquals("Cobalt", request.header("User-Agent"))
        assertNull(request.header("x-feel-user-agent"))
        assertEquals("https://www.youtube.com", request.header("Origin"))
        assertEquals("https://www.youtube.com/", request.header("Referer"))
        assertEquals("bytes=5-", request.header("Range"))
    }

    @Test
    fun `catalogues see a desktop browser, feel sees the phone`() {
        val catalogue = http.request("https://soundcloud.com/".toHttpUrl()).header("User-Agent")!!
        assertTrue(catalogue.contains("Chrome/141.0.1.2"))
        assertFalse(catalogue.contains("Mobile"))
        assertEquals(webView, http.request("https://api.tryfeel.fun/v1".toHttpUrl()).header("User-Agent"))
    }

    @Test
    fun `keeps the content type of the page and allows empty posts`() {
        val url = "https://api.tryfeel.fun/v1".toHttpUrl()
        val post = http.request(url, "POST", mapOf("content-type" to "application/json"), "{}".toByteArray())
        assertEquals("application/json", post.header("content-type"))
        assertNull(post.body!!.contentType())
        assertEquals(0L, http.request(url, "POST").body!!.contentLength())
        assertNull(http.request(url, "DELETE").body)
    }
}
