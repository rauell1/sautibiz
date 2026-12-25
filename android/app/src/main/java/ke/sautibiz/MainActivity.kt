package ke.sautibiz

import android.Manifest
import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.view.Gravity
import android.view.View
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.URLUtil
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject

/**
 * Shows the website, and gives it a voice, ears and a way to work without internet.
 * The other end of the conversation is src/components/phone.ts.
 */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var trouble: View
    private lateinit var speech: Speech
    private lateinit var voice: Voice
    /** The page that is open now. Null while another one is loading. */
    private var page: JavaScriptReplyProxy? = null
    private var startListening = false
    private var waitingForMicrophone: (() -> Unit)? = null
    private var installWhenAllowed = false

    private val microphone = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        waitingForMicrophone?.invoke()
        waitingForMicrophone = null
    }
    private val notifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        speech = Speech(this, ::send)
        voice = Voice(this, ::send, ::sendInfo)
        web = WebView(this)
        trouble = troubleView()
        val root = FrameLayout(this).apply {
            setBackgroundColor(getColor(R.color.teal))
            addView(web)
            addView(trouble)
        }
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        setContentView(root)
        setUpWeb()
        onBackPressedDispatcher.addCallback(this) { if (web.canGoBack()) web.goBack() else moveTaskToBack(true) }
        startListening = intent.action == LISTEN
        web.loadUrl(BuildConfig.SITE + pathIn(intent))
        Updater.check(this) { sendInfo() }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.action == LISTEN) {
            if (page != null) send(JSONObject().put("type", "startListening")) else startListening = true
        } else if (intent.hasExtra(PATH)) web.loadUrl(BuildConfig.SITE + pathIn(intent))
        if (intent.action == UPDATE) installUpdate()
    }

    /** Only pages of the shop can be opened from outside. */
    private fun pathIn(intent: Intent) = intent.getStringExtra(PATH)?.takeIf { it == "/app/stock" } ?: "/app"

    override fun onResume() {
        super.onResume()
        // TalkBack or a voice may have changed while the app was away.
        sendInfo()
        if (installWhenAllowed) {
            installWhenAllowed = false
            if (packageManager.canRequestPackageInstalls()) Updater.install(this)
        } else if (intent.action == UPDATE) {
            intent.action = null
            installUpdate()
        }
    }

    override fun onStop() {
        super.onStop()
        // Nobody expects a phone in a pocket to listen or to talk.
        speech.cancel()
        voice.hush()
        CookieManager.getInstance().flush()
    }

    override fun onDestroy() {
        speech.cancel()
        voice.close()
        web.destroy()
        super.onDestroy()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setUpWeb() {
        val canTellSize = WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        if (canTellSize) WebViewCompat.addDocumentStartJavaScript(web, "window.SautiBizTextScale=${resources.configuration.fontScale}", setOf(BuildConfig.SITE))
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            // The page follows the phone's text size itself, so that its layout can change along.
            if (canTellSize) textZoom = 100
            userAgentString += " SautiBizAndroid/${BuildConfig.VERSION_NAME}"
        }
        web.setBackgroundColor(Color.WHITE)
        // Shows the browser's own yes or no dialogs, such as "Undo this entry?".
        web.webChromeClient = WebChromeClient()
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (isOurs(request.url)) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                return true
            }
            override fun onPageStarted(view: WebView, url: String?, icon: android.graphics.Bitmap?) {
                page = null
                speech.cancel()
                voice.hush()
            }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) showTrouble(true)
            }
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                // Android takes memory back from time to time. Starting again is better than closing.
                recreate()
                return true
            }
        }
        web.setDownloadListener { url, agent, disposition, type, _ -> download(url, agent, disposition, type) }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "SautiBizPhone", setOf(BuildConfig.SITE)) { _, message, _, mainFrame, reply ->
                if (mainFrame) message.data?.let { runCatching { receive(JSONObject(it), reply) } }
            }
        }
    }

    private fun isOurs(url: Uri): Boolean {
        val site = Uri.parse(BuildConfig.SITE)
        return url.scheme == site.scheme && url.authority == site.authority
    }

    private fun send(message: JSONObject) = runOnUiThread { page?.postMessage(message.toString()) }

    private fun sendInfo() = send(
        JSONObject()
            .put("type", "app")
            .put("version", BuildConfig.VERSION_NAME)
            .put("voices", voice.languages())
            .put("screenReader", voice.screenReaderOn())
            .put("canAddButton", ListenButton.canAdd(this))
            // Without a word when Android lets the app do it by itself.
            .put("update", Updater.ready(this)?.version?.takeUnless { Updater.canBeSilent(this) } ?: JSONObject.NULL),
    )

    private fun receive(m: JSONObject, reply: JavaScriptReplyProxy) {
        when (m.getString("type")) {
            "open" -> {
                page = reply
                showTrouble(false)
                val language = if (m.getString("language") == "sw") "sw" else "en"
                if (prefs.getString("language", null) != language) {
                    prefs.edit().putString("language", language).apply()
                    App.makeChannels(this)
                    ListenButton.refresh(this)
                }
                sendInfo()
                if (startListening) {
                    startListening = false
                    send(JSONObject().put("type", "startListening"))
                } else askForNotifications()
            }
            "closed" -> {
                page = reply
                startListening = false
                Alerts.forget(this)
            }
            "listen" -> withMicrophone {
                speech.listen(m.getInt("id"), m.getString("language"), m.getJSONArray("hints").strings(), m.getBoolean("offline"))
            }
            "stopListening" -> speech.stop()
            "cancelListening" -> speech.cancel()
            "speak" -> voice.speak(m.getInt("id"), m.getString("text"), m.getString("language"), m.getDouble("rate").toFloat())
            "hush" -> voice.hush()
            "low" -> Alerts.show(this, m.getString("shop"), m.getJSONArray("items"))
            "queue" -> Background.keepQueue(this, m.getString("shop"), m.getJSONArray("changes"))
            "addButton" -> ListenButton.add(this)
            "getVoice" -> toast(speech.getOffline(m.getString("language")))
            "installUpdate" -> installUpdate()
            "checkUpdate" -> Updater.check(this, force = true) { found ->
                when (found) {
                    Updater.Found.READY -> installUpdate()
                    Updater.Found.NEWEST -> toast(R.string.update_none)
                    Updater.Found.FAILED -> toast(R.string.update_failed)
                }
            }
        }
    }

    private fun JSONArray.strings() = List(length()) { getString(it) }

    private fun toast(text: Int) = runOnUiThread { Toast.makeText(this, inShopLanguage().getString(text), Toast.LENGTH_LONG).show() }

    private fun installUpdate() = runOnUiThread {
        if (Updater.ready(this) == null) return@runOnUiThread
        if (packageManager.canRequestPackageInstalls()) Updater.install(this)
        else {
            installWhenAllowed = true
            toast(R.string.update_allow)
            Updater.askPermission(this)
        }
    }

    private fun withMicrophone(work: () -> Unit) {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) work()
        else {
            waitingForMicrophone = work
            microphone.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    private fun askForNotifications() {
        if (Build.VERSION.SDK_INT < 33 || prefs.getBoolean("askedNotifications", false)) return
        prefs.edit().putBoolean("askedNotifications", true).apply()
        notifications.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    private fun download(url: String, agent: String, disposition: String, type: String) {
        if (!isOurs(Uri.parse(url))) return
        val name = URLUtil.guessFileName(url, disposition, type)
        val request = DownloadManager.Request(Uri.parse(url))
            .addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url).orEmpty())
            .addRequestHeader("User-Agent", agent)
            .setMimeType(type)
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
        // Older versions would ask for access to all files first.
        if (Build.VERSION.SDK_INT >= 29) request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
        else request.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, name)
        getSystemService(DownloadManager::class.java).enqueue(request)
    }

    /** For the very first start without internet, before the website could prepare the shop on the phone. */
    private fun troubleView(): View {
        val words = inShopLanguage()
        val text = TextView(this).apply {
            setText(words.getString(R.string.first_start))
            textSize = 20f
            setTextColor(Color.BLACK)
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        val again = Button(this).apply {
            setText(words.getString(R.string.try_again))
            textSize = 18f
            setOnClickListener {
                showTrouble(false)
                web.loadUrl(BuildConfig.SITE + "/app")
            }
        }
        val edge = (24 * resources.displayMetrics.density).toInt()
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(edge, edge, edge, edge)
            setBackgroundColor(Color.WHITE)
            addView(text)
            addView(again)
            visibility = View.GONE
        }
    }

    private fun showTrouble(show: Boolean) {
        trouble.visibility = if (show) View.VISIBLE else View.GONE
        web.visibility = if (show) View.INVISIBLE else View.VISIBLE
    }

    companion object {
        const val LISTEN = "ke.sautibiz.LISTEN"
        const val UPDATE = "ke.sautibiz.UPDATE"
        const val PATH = "path"
    }
}
