package `fun`.tryfeel.android

import android.annotation.SuppressLint
import android.app.Activity
import android.app.PendingIntent
import android.app.PictureInPictureParams
import android.app.RemoteAction
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.util.Rational
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.window.OnBackInvokedDispatcher
import org.json.JSONObject

/** Sizes of the bars and the keyboard, in css pixels. */
data class Insets(val top: Float = 0f, val bottom: Float = 0f, val keyboard: Float = 0f) {
    fun toJson(): JSONObject =
        JSONObject().put("top", top.toDouble()).put("bottom", bottom.toDouble()).put("keyboard", keyboard.toDouble())
}

/**
 * The page counts as visible for as long as it lives. A webview in the
 * background would otherwise slow its timers down and the queue would stop at
 * the end of a song. The real visibility reaches the page as an event.
 */
class FeelWebView(context: Context) : WebView(context) {
    override fun onWindowVisibilityChanged(visibility: Int) = super.onWindowVisibilityChanged(View.VISIBLE)
}

class MainActivity : Activity() {
    private lateinit var root: FrameLayout
    private lateinit var web: WebView
    private lateinit var http: Http
    private lateinit var net: NetProxy
    private lateinit var youtube: YoutubeWorker
    private lateinit var bridge: Bridge

    @Volatile
    var insets = Insets()
        private set

    @Volatile
    private var launchLink: String? = null
    private var loaded = false
    private var pageReady = false
    private var floatingEnabled = false
    private var floatingPlaying = false
    private var leavingOnPurpose = false
    private var onAudioPicked: ((List<Uri>) -> Unit)? = null
    private var onFilesPicked: ValueCallback<Array<Uri>>? = null

    private val floatingButtons = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            intent.getStringExtra(PlaybackService.EXTRA_ACTION)?.let { emit("pip.action", it) }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        launchLink = linkOf(intent)
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)

        root = FrameLayout(this)
        web = FeelWebView(this)
        val agent = WebSettings.getDefaultUserAgent(this)
        http = Http(cacheDir, agent)
        net = NetProxy(http)
        val local = LocalTracks(this)
        youtube = YoutubeWorker(this, root, http, HostRules.desktopAgent(agent))
        bridge = Bridge(this, http, net, local, youtube)
        setUpWebView(WebContent(this, http, net, local))
        root.addView(web, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(root)

        drawBehindBars()
        Playback.onAction = { action, seek ->
            emit("media.action", JSONObject().put("action", action).apply { if (seek != null) put("seekTime", seek) })
        }
        val filter = IntentFilter(FLOATING_ACTION)
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(floatingButtons, filter, RECEIVER_NOT_EXPORTED)
            onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, ::goBack)
        } else {
            @SuppressLint("UnspecifiedRegisterReceiverFlag")
            registerReceiver(floatingButtons, filter, "$packageName.INTERNAL", null)
        }
        // the page reads the bar sizes before its first frame. they arrive with
        // the first layout, a phone that never reports them still has to start.
        root.postDelayed(::load, 400)
    }

    private fun load() {
        if (loaded || isDestroyed) return
        loaded = true
        web.loadUrl(WebContent.APP_URL)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setUpWebView(content: WebContent) {
        // the window shows the mark until the page draws the same one
        web.setBackgroundColor(Color.TRANSPARENT)
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.isVerticalScrollBarEnabled = false
        web.isHorizontalScrollBarEnabled = false
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            setGeolocationEnabled(false)
            textZoom = 100
            setSupportZoom(false)
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }
        web.addJavascriptInterface(bridge, "FeelNative")
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                content.intercept(request)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.scheme == "https" && request.url.host == WebContent.APP_HOST) return false
                if (request.isForMainFrame) openExternal(request.url.toString())
                return true
            }

            override fun onPageCommitVisible(view: WebView, url: String) {
                view.postDelayed({
                    view.setBackgroundColor(Color.BLACK)
                    window.setBackgroundDrawableResource(android.R.color.black)
                }, 1_000)
            }

            override fun onPageFinished(view: WebView, url: String) {
                pageReady = true
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                Log.e("feel", "the page process ended, crashed: ${detail.didCrash()}")
                recreate()
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams,
            ): Boolean {
                onFilesPicked?.onReceiveValue(null)
                onFilesPicked = callback
                val intent = params.createIntent()
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                if (!launch(intent, PICK_FILES)) {
                    onFilesPicked = null
                    return false
                }
                return true
            }
        }
    }

    // region talking to the page

    fun callPage(function: String, first: String, value: Any?) {
        val json = when (value) {
            null -> "null"
            is String -> JSONObject.quote(value)
            else -> value.toString()
        }
        runOnUiThread {
            if (!isDestroyed) web.evaluateJavascript("window.__feel&&window.__feel.$function(${JSONObject.quote(first)},$json)", null)
        }
    }

    private fun emit(event: String, payload: Any?) = callPage("emit", event, payload)

    fun takeLaunchLink(): String? = launchLink.also { launchLink = null }

    private fun linkOf(intent: Intent?): String? =
        intent?.takeIf { it.action == Intent.ACTION_VIEW }?.dataString?.takeIf { it.startsWith("feel://") }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val link = linkOf(intent) ?: return
        if (pageReady) emit("deeplink", link) else launchLink = link
    }

    private fun goBack() {
        if (pageReady) emit("back", null) else moveTaskToBack(true)
    }

    @Deprecated("Only called before Android 13")
    @SuppressLint("GestureBackNavigation")
    override fun onBackPressed() = goBack()

    // endregion
    // region bars, keyboard, theme

    private fun drawBehindBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        }
        root.setOnApplyWindowInsetsListener { _, all ->
            measure(all)
            // the page moves out of the way itself, the webview must not do it again
            @Suppress("DEPRECATION")
            if (Build.VERSION.SDK_INT >= 30) WindowInsets.CONSUMED else all.consumeSystemWindowInsets()
        }
    }

    private fun measure(all: WindowInsets) {
        val density = resources.displayMetrics.density
        val next = if (Build.VERSION.SDK_INT >= 30) {
            val top = all.getInsets(WindowInsets.Type.statusBars() or WindowInsets.Type.displayCutout()).top
            val bottom = all.getInsets(WindowInsets.Type.navigationBars()).bottom
            val keyboard = all.getInsets(WindowInsets.Type.ime()).bottom
            Insets(top / density, bottom / density, keyboard / density)
        } else {
            @Suppress("DEPRECATION")
            val bars = all.stableInsetBottom

            @Suppress("DEPRECATION")
            val bottom = all.systemWindowInsetBottom

            @Suppress("DEPRECATION")
            Insets(all.systemWindowInsetTop / density, bars / density, if (bottom > bars) bottom / density else 0f)
        }
        val changed = next != insets
        insets = next
        if (!loaded) load() else if (changed && !isInPictureInPictureMode) emit("insets", next.toJson())
    }

    fun setLightTheme(light: Boolean) {
        if (Build.VERSION.SDK_INT >= 30) {
            val bars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(if (light) bars else 0, bars)
        } else {
            @Suppress("DEPRECATION")
            window.decorView.run {
                val bars = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                systemUiVisibility = if (light) systemUiVisibility or bars else systemUiVisibility and bars.inv()
            }
        }
    }

    fun haptic(firm: Boolean) {
        web.performHapticFeedback(if (firm) HapticFeedbackConstants.LONG_PRESS else HapticFeedbackConstants.CLOCK_TICK)
    }

    fun clearWebCache() = web.clearCache(true)

    // endregion
    // region leaving and coming back

    override fun onStart() {
        super.onStart()
        leavingOnPurpose = false
        if (pageReady) emit("visibility", true)
    }

    override fun onStop() {
        emit("visibility", false)
        super.onStop()
    }

    private fun launch(intent: Intent, request: Int? = null): Boolean = try {
        // opening a picker or a browser is not leaving Feel, no floating player for that
        leavingOnPurpose = true
        updateFloating()
        if (request == null) startActivity(intent) else startActivityForResult(intent, request)
        true
    } catch (_: ActivityNotFoundException) {
        leavingOnPurpose = false
        updateFloating()
        false
    }

    override fun onResume() {
        super.onResume()
        leavingOnPurpose = false
        updateFloating()
    }

    fun openExternal(url: String) {
        val target = Uri.parse(url)
        if (target.scheme !in setOf("https", "http", "mailto")) return
        launch(Intent(Intent.ACTION_VIEW, target).addCategory(Intent.CATEGORY_BROWSABLE))
    }

    /** the browser as a layer over the app, its close button leads straight back */
    fun openInTab(url: String) {
        val extras = Bundle().apply { putBinder("android.support.customtabs.extra.SESSION", null) }
        launch(Intent(Intent.ACTION_VIEW, Uri.parse(url)).putExtras(extras))
    }

    fun comeBack() {
        startActivity(
            Intent(this, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP),
        )
    }

    fun pickAudio(done: (List<Uri>) -> Unit) {
        onAudioPicked?.invoke(emptyList())
        onAudioPicked = done
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("audio/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("audio/*", "application/ogg"))
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        if (!launch(intent, PICK_AUDIO)) {
            onAudioPicked = null
            done(emptyList())
        }
    }

    @Deprecated("The replacement needs androidx")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        val picked = if (resultCode == RESULT_OK) urisOf(data) else emptyList()
        when (requestCode) {
            PICK_AUDIO -> {
                onAudioPicked?.invoke(picked)
                onAudioPicked = null
            }
            PICK_FILES -> {
                onFilesPicked?.onReceiveValue(picked.toTypedArray().ifEmpty { null })
                onFilesPicked = null
            }
        }
    }

    private fun urisOf(data: Intent?): List<Uri> {
        val clip = data?.clipData
        return if (clip != null) (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).uri } else listOfNotNull(data?.data)
    }

    // endregion
    // region floating player

    fun configureFloating(enabled: Boolean, playing: Boolean) {
        floatingEnabled = enabled
        floatingPlaying = playing
        updateFloating()
    }

    private fun floatingParams(): PictureInPictureParams {
        val play = if (floatingPlaying) {
            floatingButton(R.drawable.ic_pause, "Pause", "pause")
        } else {
            floatingButton(R.drawable.ic_play, "Play", "play")
        }
        val builder = PictureInPictureParams.Builder()
            .setAspectRatio(Rational(20, 9))
            .setActions(
                listOf(
                    floatingButton(R.drawable.ic_previous, "Previous", "previoustrack"),
                    play,
                    floatingButton(R.drawable.ic_next, "Next", "nexttrack"),
                ),
            )
        if (Build.VERSION.SDK_INT >= 31) {
            builder.setAutoEnterEnabled(floatingEnabled && floatingPlaying && !leavingOnPurpose)
            builder.setSeamlessResizeEnabled(false)
        }
        return builder.build()
    }

    private fun updateFloating() {
        runCatching { setPictureInPictureParams(floatingParams()) }
    }

    private fun floatingButton(icon: Int, label: String, action: String) = RemoteAction(
        Icon.createWithResource(this, icon),
        label,
        label,
        PendingIntent.getBroadcast(
            this,
            action.hashCode(),
            Intent(FLOATING_ACTION).setPackage(packageName).putExtra(PlaybackService.EXTRA_ACTION, action),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        ),
    )

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        // newer versions enter on their own, with a smoother animation
        if (Build.VERSION.SDK_INT >= 31 || leavingOnPurpose || !floatingEnabled || !floatingPlaying) return
        runCatching { enterPictureInPictureMode(floatingParams()) }
    }

    override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        emit("pip", isInPictureInPictureMode)
        if (!isInPictureInPictureMode) root.requestApplyInsets()
    }

    // endregion

    override fun onDestroy() {
        unregisterReceiver(floatingButtons)
        onAudioPicked = null
        onFilesPicked?.onReceiveValue(null)
        onFilesPicked = null
        Playback.reset()
        bridge.close()
        net.abortAll()
        youtube.destroy()
        root.removeAllViews()
        web.destroy()
        super.onDestroy()
    }

    private companion object {
        const val PICK_AUDIO = 1
        const val PICK_FILES = 2
        const val FLOATING_ACTION = "fun.tryfeel.android.FLOATING_ACTION"
    }
}
