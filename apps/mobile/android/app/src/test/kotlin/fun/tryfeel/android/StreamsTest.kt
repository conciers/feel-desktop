package `fun`.tryfeel.android

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StreamsTest {
    private val content = ByteArray(100) { it.toByte() }

    private fun file() = File.createTempFile("feel", ".bin").apply {
        deleteOnExit()
        writeBytes(content)
    }

    @Test
    fun `reads the ranges a media element asks for`() {
        assertEquals(ByteRange(0, 99), ByteRange.parse("bytes=0-", 100))
        assertEquals(ByteRange(40, 59), ByteRange.parse("bytes=40-59", 100))
        assertEquals(ByteRange(90, 99), ByteRange.parse("bytes=90-500", 100))
        assertEquals(ByteRange(95, 99), ByteRange.parse("bytes=-5", 100))
        assertNull(ByteRange.parse("bytes=100-", 100))
        assertNull(ByteRange.parse("bytes=-", 100))
        assertNull(ByteRange.parse(null, 100))
    }

    @Test
    fun `finds where a partial answer starts`() {
        assertEquals(1024L, ByteRange.startOf("bytes 1024-2047/4096"))
        assertEquals(0L, ByteRange.startOf(null))
    }

    // the webview skips to the range itself, although the body already starts there
    @Test
    fun `does not skip a range twice`() {
        val stream = RangeStream(FileSlice(file(), 40, 20), 40)
        assertEquals(0, stream.available())
        assertEquals(40L, stream.skip(40))
        assertEquals(content.slice(40..59), stream.readBytes().toList())
    }

    @Test
    fun `works when nobody skips`() {
        val stream = RangeStream(FileSlice(file(), 40, 20), 40)
        assertEquals(content.slice(40..59), stream.readBytes().toList())
    }

    @Test
    fun `opens a cover only when it is read`() {
        var opened = 0
        val stream = LazyStream {
            opened++
            content.inputStream()
        }
        stream.available()
        assertEquals(0, opened)
        assertEquals(content.toList(), stream.readBytes().toList())
        assertEquals(1, opened)
    }
}
