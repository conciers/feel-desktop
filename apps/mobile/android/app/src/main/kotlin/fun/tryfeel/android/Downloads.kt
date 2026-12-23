package `fun`.tryfeel.android

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import java.io.IOException
import java.io.OutputStream
import java.util.concurrent.ConcurrentHashMap

/** Files the page saves, written piece by piece into the phone's Downloads folder. */
class Downloads(private val context: Context) {
    private class Open(val uri: Uri, val stream: OutputStream)

    private val open = ConcurrentHashMap<String, Open>()

    fun open(id: String, name: String, mime: String) {
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, name.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_"))
            put(MediaStore.Downloads.MIME_TYPE, mime.substringBefore(';').ifBlank { "application/octet-stream" })
            put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/Feel")
            put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            ?: throw IOException("Could not create the file.")
        val stream = context.contentResolver.openOutputStream(uri) ?: throw IOException("Could not open the file.")
        open[id] = Open(uri, stream.buffered())
    }

    fun write(id: String, data: ByteArray) {
        val file = open[id] ?: throw IOException("The file is not open.")
        try {
            file.stream.write(data)
        } catch (error: IOException) {
            open.remove(id)
            runCatching { file.stream.close() }
            context.contentResolver.delete(file.uri, null, null)
            throw error
        }
    }

    fun close(id: String) {
        val file = open.remove(id) ?: throw IOException("The file is not open.")
        file.stream.close()
        val done = ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }
        context.contentResolver.update(file.uri, done, null, null)
    }
}
