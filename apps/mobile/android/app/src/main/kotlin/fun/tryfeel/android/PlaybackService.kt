package `fun`.tryfeel.android

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.wifi.WifiManager
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log

/** Keeps the music going with the screen off and puts it on the lock screen. */
class PlaybackService : Service() {
    private lateinit var session: MediaSession
    private lateinit var notifications: NotificationManager
    private lateinit var audio: AudioManager
    private lateinit var wakeLock: PowerManager.WakeLock
    private lateinit var wifiLock: WifiManager.WifiLock
    private lateinit var focus: AudioFocusRequest
    private var hasFocus = false
    private var resumeAfterLoss = false
    private var foreground = false

    private val rest = Runnable { release() }
    private val leave = Runnable { stopForeground(STOP_FOREGROUND_DETACH); foreground = false }
    private val finish = Runnable { stopSelf() }

    // headphones pulled out
    private val noisy = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY && Playback.state == Playback.State.PLAYING) {
                Playback.act("pause")
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    @SuppressLint("UnspecifiedRegisterReceiverFlag", "WakelockTimeout")
    override fun onCreate() {
        super.onCreate()
        notifications = getSystemService(NotificationManager::class.java)
        audio = getSystemService(AudioManager::class.java)
        notifications.createNotificationChannel(
            NotificationChannel(CHANNEL, "Music", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) },
        )
        wakeLock = getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "feel:playback").apply { setReferenceCounted(false) }
        @Suppress("DEPRECATION")
        wifiLock = applicationContext.getSystemService(WifiManager::class.java)
            .createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "feel:playback").apply { setReferenceCounted(false) }
        focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build(),
            )
            .setOnAudioFocusChangeListener(::onFocusChange, Playback.main)
            .build()
        session = MediaSession(this, "feel").apply {
            setCallback(Buttons(), Playback.main)
            setSessionActivity(openApp())
            isActive = true
        }
        // sent by the system only
        registerReceiver(noisy, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY))
        Playback.service = this
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.getStringExtra(EXTRA_ACTION)
        if (action != null) Playback.act(action)
        if (action == null || Playback.state != Playback.State.NONE) enterForeground() else stopSelf(startId)
        onStateChanged()
        return START_NOT_STICKY
    }

    fun onStateChanged() {
        val main = Playback.main
        main.removeCallbacks(rest)
        main.removeCallbacks(leave)
        main.removeCallbacks(finish)
        when (Playback.state) {
            Playback.State.PLAYING -> {
                @SuppressLint("WakelockTimeout")
                if (!wakeLock.isHeld) wakeLock.acquire()
                if (!wifiLock.isHeld) wifiLock.acquire()
                resumeAfterLoss = false
                if (!hasFocus) hasFocus = audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
                if (!foreground) enterForeground()
            }
            Playback.State.PAUSED -> {
                main.postDelayed(rest, 15_000)
                // android shows a paused song for a while, then lets it be swiped away
                main.postDelayed(leave, 10 * 60_000)
            }
            Playback.State.NONE -> main.postDelayed(finish, 3_000)
        }
        publish()
    }

    private fun release() {
        if (wakeLock.isHeld) wakeLock.release()
        if (wifiLock.isHeld) wifiLock.release()
        if (hasFocus && !resumeAfterLoss) {
            audio.abandonAudioFocusRequest(focus)
            hasFocus = false
        }
    }

    private fun onFocusChange(change: Int) {
        val playing = Playback.state == Playback.State.PLAYING
        when (change) {
            AudioManager.AUDIOFOCUS_LOSS -> {
                hasFocus = false
                // the webview may ask for the focus itself when a song starts, and
                // android tells us the same as if another app had taken over
                val ownRequest = SystemClock.elapsedRealtime() - Playback.startedAt < 2_000
                if (playing && !ownRequest) Playback.act("pause")
            }
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> if (playing) {
                Playback.act("pause")
                resumeAfterLoss = true
            }
            AudioManager.AUDIOFOCUS_GAIN -> {
                hasFocus = true
                if (resumeAfterLoss) Playback.act("play")
                resumeAfterLoss = false
            }
        }
    }

    private fun enterForeground() {
        try {
            startForeground(NOTIFICATION, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
            foreground = true
        } catch (error: IllegalStateException) {
            Log.w("feel", "playback stays in the background: ${error.message}")
        }
    }

    /** the current song on the lock screen and in the notification */
    fun publish() {
        val song = Playback.song
        session.setMetadata(
            MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, song?.title.orEmpty())
                .putString(MediaMetadata.METADATA_KEY_ARTIST, song?.artist.orEmpty())
                .putString(MediaMetadata.METADATA_KEY_ALBUM, song?.album.orEmpty())
                .putLong(MediaMetadata.METADATA_KEY_DURATION, if (Playback.durationMs > 0) Playback.durationMs else -1)
                .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, Playback.artwork)
                .build(),
        )
        val playing = Playback.state == Playback.State.PLAYING
        session.setPlaybackState(
            PlaybackState.Builder()
                .setActions(
                    PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or
                        PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS or
                        PlaybackState.ACTION_SEEK_TO or PlaybackState.ACTION_STOP,
                )
                .setState(
                    when (Playback.state) {
                        Playback.State.PLAYING -> PlaybackState.STATE_PLAYING
                        Playback.State.PAUSED -> PlaybackState.STATE_PAUSED
                        Playback.State.NONE -> PlaybackState.STATE_STOPPED
                    },
                    Playback.position(),
                    if (playing) Playback.rate else 0f,
                )
                .build(),
        )
        if (foreground || Playback.state == Playback.State.PAUSED) notifications.notify(NOTIFICATION, notification())
    }

    private fun notification(): Notification {
        val playing = Playback.state == Playback.State.PLAYING
        val song = Playback.song
        return Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setLargeIcon(Playback.artwork)
            .setContentTitle(song?.title ?: "Feel")
            .setContentText(song?.artist)
            .setContentIntent(openApp())
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setShowWhen(false)
            .setOngoing(playing)
            .addAction(button(R.drawable.ic_previous, "Previous", "previoustrack"))
            .addAction(
                if (playing) button(R.drawable.ic_pause, "Pause", "pause") else button(R.drawable.ic_play, "Play", "play"),
            )
            .addAction(button(R.drawable.ic_next, "Next", "nexttrack"))
            .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0, 1, 2))
            .build()
    }

    private fun button(icon: Int, label: String, action: String): Notification.Action =
        Notification.Action.Builder(
            Icon.createWithResource(this, icon),
            label,
            PendingIntent.getService(
                this,
                action.hashCode(),
                Intent(this, PlaybackService::class.java).putExtra(EXTRA_ACTION, action),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            ),
        ).build()

    private fun openApp(): PendingIntent =
        PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)

    private inner class Buttons : MediaSession.Callback() {
        override fun onPlay() = Playback.act("play")
        override fun onPause() = Playback.act("pause")
        override fun onStop() = Playback.act("pause")
        override fun onSkipToNext() = Playback.act("nexttrack")
        override fun onSkipToPrevious() = Playback.act("previoustrack")
        override fun onSeekTo(pos: Long) = Playback.act("seekto", pos / 1000.0)
    }

    /** swiping Feel out of the recent apps ends the page, and the music with it */
    override fun onTaskRemoved(rootIntent: Intent?) = stopSelf()

    override fun onDestroy() {
        Playback.service = null
        Playback.main.removeCallbacks(rest)
        Playback.main.removeCallbacks(leave)
        Playback.main.removeCallbacks(finish)
        resumeAfterLoss = false
        release()
        unregisterReceiver(noisy)
        session.release()
        notifications.cancel(NOTIFICATION)
        super.onDestroy()
    }

    companion object {
        const val EXTRA_ACTION = "action"
        private const val CHANNEL = "playback"
        private const val NOTIFICATION = 1
    }
}
