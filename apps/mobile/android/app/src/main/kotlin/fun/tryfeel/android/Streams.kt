package `fun`.tryfeel.android

import java.io.File
import java.io.FilterInputStream
import java.io.InputStream
import java.io.RandomAccessFile

/**
 * A webview expects the whole file behind a range request: it reads
 * [available] as the file size and then skips to the start of the range on its
 * own. These bodies already begin at the range, so the first [start] skipped
 * bytes are only pretended, and the size stays unknown.
 */
class RangeStream(inner: InputStream, start: Long = 0) : FilterInputStream(inner) {
    private var pretend = start

    override fun available(): Int = 0

    override fun skip(count: Long): Long {
        if (count <= 0) return 0
        if (pretend == 0L) return super.skip(count)
        val step = minOf(count, pretend)
        pretend -= step
        return step
    }

    override fun markSupported(): Boolean = false
}

/** Opens on the first read, so a page full of covers does not wait in line. */
class LazyStream(private val open: () -> InputStream) : InputStream() {
    private var inner: InputStream? = null
    private var closed = false

    private fun source(): InputStream {
        if (closed) throw java.io.IOException("stream closed")
        return inner ?: open().also { inner = it }
    }

    override fun read(): Int = source().read()

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int = source().read(buffer, offset, length)

    override fun available(): Int = 0

    override fun close() {
        closed = true
        inner?.close()
    }
}

/** Part of a file, [length] bytes from [start]. */
class FileSlice(file: File, start: Long, length: Long) : InputStream() {
    private val source = RandomAccessFile(file, "r").apply { seek(start) }
    private var left = length

    override fun read(): Int {
        if (left <= 0) return -1
        val value = source.read()
        if (value >= 0) left--
        return value
    }

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
        if (left <= 0) return -1
        val count = source.read(buffer, offset, minOf(length.toLong(), left).toInt())
        if (count > 0) left -= count
        return count
    }

    override fun close() = source.close()
}

data class ByteRange(val start: Long, val end: Long) {
    val length get() = end - start + 1

    companion object {
        private val HEADER = Regex("^bytes=(\\d*)-(\\d*)$")
        private val CONTENT = Regex("^bytes (\\d+)-")

        /** null when there is no usable range, the whole file is served then */
        fun parse(header: String?, size: Long): ByteRange? {
            val (from, to) = HEADER.find(header ?: return null)?.destructured ?: return null
            if (from.isEmpty() && to.isEmpty()) return null
            val start = from.toLongOrNull() ?: maxOf(0, size - (to.toLongOrNull() ?: return null))
            val end = if (from.isNotEmpty() && to.isNotEmpty()) minOf(to.toLongOrNull() ?: return null, size - 1) else size - 1
            return if (start > end || start >= size) null else ByteRange(start, end)
        }

        fun startOf(contentRange: String?): Long =
            CONTENT.find(contentRange ?: "")?.groupValues?.get(1)?.toLongOrNull() ?: 0
    }
}
