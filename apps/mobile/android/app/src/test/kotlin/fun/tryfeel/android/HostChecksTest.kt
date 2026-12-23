package `fun`.tryfeel.android

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class HostChecksTest {
    @Test
    fun `accepts only the spotify answer it is waiting for`() {
        assertEquals("/spotify/callback?code=a&state=s", SpotifySignIn.requestTarget("GET /spotify/callback?code=a&state=s HTTP/1.1"))
        assertNull(SpotifySignIn.requestTarget("POST /spotify/callback HTTP/1.1"))
        assertNull(SpotifySignIn.requestTarget(null))
        assertEquals(
            "http://127.0.0.1:43821/spotify/callback?code=a&state=s",
            SpotifySignIn.callbackFor("/spotify/callback?code=a&state=s", "s"),
        )
        assertNull(SpotifySignIn.callbackFor("/spotify/callback?code=a&state=other", "s"))
        assertNull(SpotifySignIn.callbackFor("/favicon.ico?state=s", "s"))
    }

    @Test
    fun `checks what the page asks the youtube worker for`() {
        assertNull(WorkerRequests.problemWith("mint", JSONObject().put("identifier", "Cgt_abc-1%3D".replace("%3D", "="))))
        assertNotNull(WorkerRequests.problemWith("mint", JSONObject().put("identifier", "a b")))
        assertNotNull(WorkerRequests.problemWith("mint", JSONObject()))
        assertNull(WorkerRequests.problemWith("tv-session", JSONObject()))
        val solve = JSONObject().put("playerId", "abcd1234").put("values", JSONArray(listOf("n_1", "n-2")))
        assertNull(WorkerRequests.problemWith("solve-n", solve))
        assertNotNull(WorkerRequests.problemWith("solve-n", JSONObject(solve.toString()).put("playerId", "../x")))
        assertNotNull(WorkerRequests.problemWith("solve-n", JSONObject(solve.toString()).put("values", JSONArray(List(33) { "n" }))))
        assertNotNull(WorkerRequests.problemWith("solve-n", JSONObject().put("playerId", "abcd1234")))
        assertNotNull(WorkerRequests.problemWith("eval", JSONObject()))
    }

    @Test
    fun `names imported songs like the desktop app`() {
        assertEquals("Boards of Canada" to "Roygbiv", LocalTracks.namesFromFileName("03 - Boards of Canada - Roygbiv.mp3"))
        assertEquals("" to "Untitled", LocalTracks.namesFromFileName("Untitled.flac"))
        assertEquals("mp3", LocalTracks.extensionOf("a.MP3", null))
        assertEquals("m4a", LocalTracks.extensionOf("audio:42", "audio/mp4"))
        assertNull(LocalTracks.extensionOf("notes.txt", "text/plain"))
    }

    @Test
    fun `keeps addresses out of the support report`() {
        assertEquals("203.0.x.x", NetDiagnostics.maskIp("203.0.113.9"))
        assertEquals("2001:db8:x:x", NetDiagnostics.maskIp("2001:db8:1::5"))
        assertEquals("x", NetDiagnostics.maskIp("localhost"))
        assertEquals("Let's Encrypt", NetDiagnostics.nameOf("CN=R11,O=Let's Encrypt,C=US", "O"))
        assertNull(NetDiagnostics.nameOf("CN=R11", "O"))
    }

    @Test
    fun `serves scripts and fonts with the type a browser insists on`() {
        assertEquals("text/javascript", WebContent.mimeFor("/assets/index-6a.js"))
        assertEquals("font/woff2", WebContent.mimeFor("/assets/inter.woff2"))
        assertEquals("application/octet-stream", WebContent.mimeFor("/assets/data"))
    }
}
