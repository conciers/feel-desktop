package `fun`.tryfeel.android

import android.content.ContentResolver
import android.content.Context
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.provider.OpenableColumns
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject

/** Songs from the phone, copied into the app. Same records as apps/desktop/electron/local-tracks. */
class LocalTracks(private val context: Context) {
    private val root = File(context.filesDir, "local-tracks")
    private val index = File(root, "library.json")
    private var records: MutableList<JSONObject>? = null

    @Synchronized
    private fun load(): MutableList<JSONObject> = records ?: run {
        val stored = runCatching { JSONArray(index.readText()) }.getOrDefault(JSONArray())
        MutableList(stored.length()) { stored.getJSONObject(it) }.also { records = it }
    }

    private fun save(next: MutableList<JSONObject>) {
        root.mkdirs()
        val temp = File(root, "library.json.tmp")
        temp.writeText(JSONArray(next).toString())
        if (!temp.renameTo(index)) throw IOException("could not save the library")
        records = next
    }

    @Synchronized
    fun list(): JSONArray = JSONArray(load())

    @Synchronized
    fun import(sources: List<Uri>): JSONObject {
        val next = load().toMutableList()
        val added = JSONArray()
        val failed = JSONArray()
        var duplicates = 0
        for (source in sources) {
            val name = displayName(context.contentResolver, source)
            try {
                val record = importOne(source, name, next.mapTo(HashSet()) { it.getString("id") })
                if (record == null) {
                    duplicates++
                } else {
                    next += record
                    added.put(record)
                }
            } catch (_: Exception) {
                failed.put(name)
            }
        }
        if (added.length() > 0) save(next)
        return JSONObject().put("added", added).put("duplicates", duplicates).put("failed", failed)
    }

    @Synchronized
    fun remove(ids: Set<String>) {
        val (gone, kept) = load().partition { it.getString("id") in ids }
        if (gone.isEmpty()) return
        save(kept.toMutableList())
        for (record in gone) {
            File(root, "audio/${record.getString("audioFile")}").delete()
            record.optString("coverFile").takeIf { it.isNotEmpty() }?.let { File(root, "covers/$it").delete() }
        }
    }

    @Synchronized
    fun locate(kind: String, id: String): Pair<File, String>? {
        if (!ID.matches(id)) return null
        val record = load().firstOrNull { it.getString("id") == id } ?: return null
        val (folder, name) = when (kind) {
            "audio" -> "audio" to record.getString("audioFile")
            "cover" -> "covers" to record.optString("coverFile")
            else -> return null
        }
        if (name.isEmpty()) return null
        val file = File(root, "$folder/$name").takeIf { it.isFile } ?: return null
        return file to if (kind == "audio") record.getString("mimeType") else WebContent.mimeFor(name)
    }

    private fun importOne(source: Uri, name: String, known: Set<String>): JSONObject? {
        val extension = extensionOf(name, context.contentResolver.getType(source)) ?: throw IOException("unsupported")
        val audio = File(root, "audio").apply { mkdirs() }
        val temp = File(audio, "import.tmp")
        try {
            val id = copyAndHash(source, temp)
            if (id in known) return null
            val names = namesFromFileName(name)
            val audioFile = "$id.$extension"
            val record = JSONObject()
                .put("id", id)
                .put("title", names.second)
                .put("artist", names.first)
                .put("durationMs", 0)
                .put("fileName", name)
                .put("audioFile", audioFile)
                .put("mimeType", AUDIO_MIME.getValue(extension))
                .put("byteSize", temp.length())
                .put("addedAt", System.currentTimeMillis())
            readTags(temp, id, record)
            if (!temp.renameTo(File(audio, audioFile))) throw IOException("could not store the song")
            return record
        } finally {
            temp.delete()
        }
    }

    private fun copyAndHash(source: Uri, target: File): String {
        val hash = MessageDigest.getInstance("SHA-1")
        val input = context.contentResolver.openInputStream(source) ?: throw IOException("no access")
        input.use {
            target.outputStream().use { output ->
                val buffer = ByteArray(64 * 1024)
                while (true) {
                    val count = it.read(buffer)
                    if (count < 0) break
                    hash.update(buffer, 0, count)
                    output.write(buffer, 0, count)
                }
            }
        }
        return hash.digest().joinToString("") { "%02x".format(it) }.take(20)
    }

    private fun readTags(file: File, id: String, record: JSONObject) {
        val reader = MediaMetadataRetriever()
        try {
            reader.setDataSource(file.path)
            fun tag(key: Int) = reader.extractMetadata(key)?.trim()?.takeIf { it.isNotEmpty() }
            tag(MediaMetadataRetriever.METADATA_KEY_TITLE)?.let { record.put("title", it) }
            tag(MediaMetadataRetriever.METADATA_KEY_ARTIST)?.let { record.put("artist", it) }
            tag(MediaMetadataRetriever.METADATA_KEY_ALBUM)?.let { record.put("album", it) }
            tag(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()?.let { record.put("durationMs", it) }
            val cover = reader.embeddedPicture ?: return
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(cover, 0, cover.size, bounds)
            val type = IMAGE_EXTENSION[bounds.outMimeType] ?: return
            val coverFile = "$id.$type"
            File(root, "covers").apply { mkdirs() }.resolve(coverFile).writeBytes(cover)
            record.put("coverFile", coverFile)
        } catch (_: RuntimeException) {
            // unreadable tags, the file name has to do
        } finally {
            runCatching { reader.release() }
        }
    }

    companion object {
        private val ID = Regex("^[a-f0-9]{20}$")
        private val AUDIO_MIME = mapOf(
            "mp3" to "audio/mpeg",
            "flac" to "audio/flac",
            "m4a" to "audio/mp4",
            "aac" to "audio/aac",
            "ogg" to "audio/ogg",
            "opus" to "audio/ogg",
            "wav" to "audio/wav",
            "webm" to "audio/webm",
        )
        private val EXTENSION_BY_MIME = mapOf(
            "audio/mpeg" to "mp3",
            "audio/mp3" to "mp3",
            "audio/flac" to "flac",
            "audio/x-flac" to "flac",
            "audio/mp4" to "m4a",
            "audio/x-m4a" to "m4a",
            "audio/aac" to "aac",
            "audio/ogg" to "ogg",
            "application/ogg" to "ogg",
            "audio/opus" to "opus",
            "audio/wav" to "wav",
            "audio/x-wav" to "wav",
            "audio/webm" to "webm",
        )
        private val IMAGE_EXTENSION =
            mapOf("image/jpeg" to "jpg", "image/png" to "png", "image/webp" to "webp", "image/gif" to "gif")

        fun extensionOf(name: String, mime: String?): String? {
            val own = name.substringAfterLast('.', "").lowercase(Locale.ROOT)
            return if (own in AUDIO_MIME) own else EXTENSION_BY_MIME[mime]
        }

        /** artist and title from names like "03 - Artist - Title.mp3" */
        fun namesFromFileName(name: String): Pair<String, String> {
            val base = name.substringBeforeLast('.').trim()
            val cleaned = base.replace(Regex("^\\d{1,3}[\\s.\\-_]+"), "").trim().ifEmpty { base }
            val separator = cleaned.indexOf(" - ")
            return if (separator > 0) {
                cleaned.take(separator).trim() to cleaned.drop(separator + 3).trim()
            } else {
                "" to cleaned
            }
        }

        private fun displayName(resolver: ContentResolver, source: Uri): String {
            val name = runCatching {
                resolver.query(source, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
                    if (it.moveToFirst()) it.getString(0) else null
                }
            }.getOrNull()
            return name ?: source.lastPathSegment ?: "song"
        }
    }
}
