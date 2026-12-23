package `fun`.tryfeel.android

import android.app.ForegroundServiceStartNotAllowedException
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log

/**
 * What the page is playing. The page owns the player, this keeps the last word
 * from it for the lock screen, the notification and headset buttons.
 * Main thread only.
 */
object Playback {
    enum class State { NONE, PAUSED, PLAYING }

    data class Song(val title: String, val artist: String, val album: String, val artwork: String)

    var song: Song? = null
        private set
    var artwork: Bitmap? = null
        private set
    var state = State.NONE
        private set
    var durationMs = 0L
        private set
    var rate = 1f
        private set
    private var positionMs = 0L
    private var positionAt = 0L

    /** last time the page started something, see [PlaybackService.onFocusChange] */
    var startedAt = 0L
        private set

    /** set by the activity, sends a button press to the page */
    var onAction: ((action: String, seekSeconds: Double?) -> Unit)? = null
    var service: PlaybackService? = null

    val main = Handler(Looper.getMainLooper())

    fun position(): Long {
        val moved = if (state == State.PLAYING) ((SystemClock.elapsedRealtime() - positionAt) * rate).toLong() else 0
        val now = positionMs + moved
        return if (durationMs > 0) now.coerceIn(0, durationMs) else now
    }

    fun act(action: String, seekSeconds: Double? = null) {
        onAction?.invoke(action, seekSeconds)
    }

    fun setSong(next: Song?) {
        if (next?.artwork != song?.artwork) artwork = null
        if (next != song) {
            setPosition(0, 0, 1f, publish = false)
            startedAt = SystemClock.elapsedRealtime()
        }
        song = next
        service?.publish()
    }

    /** returns false when the song changed while its cover was loading */
    fun setArtwork(url: String, bitmap: Bitmap): Boolean {
        if (song?.artwork != url) return false
        artwork = bitmap
        service?.publish()
        return true
    }

    fun setPosition(position: Long, duration: Long, speed: Float, publish: Boolean = true) {
        positionMs = position
        durationMs = duration
        rate = speed
        positionAt = SystemClock.elapsedRealtime()
        if (publish) service?.publish()
    }

    fun setState(context: Context, next: State) {
        if (next == state) return
        // keep the bar where it stopped
        positionMs = position()
        positionAt = SystemClock.elapsedRealtime()
        state = next
        if (next == State.PLAYING) startedAt = positionAt
        val running = service
        if (running != null) {
            running.onStateChanged()
        } else if (next == State.PLAYING) {
            try {
                context.startForegroundService(Intent(context, PlaybackService::class.java))
            } catch (error: IllegalStateException) {
                // android refuses this from the background, the music itself keeps going
                if (Build.VERSION.SDK_INT >= 31 && error is ForegroundServiceStartNotAllowedException) {
                    Log.w("feel", "no playback notification from the background")
                } else {
                    throw error
                }
            }
        }
    }

    fun reset() {
        song = null
        artwork = null
        state = State.NONE
        onAction = null
        setPosition(0, 0, 1f, publish = false)
        service?.stopSelf()
    }
}
