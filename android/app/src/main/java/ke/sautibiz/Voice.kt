package ke.sautibiz

import android.accessibilityservice.AccessibilityServiceInfo
import android.content.Context
import android.os.Build
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.view.accessibility.AccessibilityManager
import org.json.JSONObject
import java.util.Locale

/** The phone's own voices, which web pages inside an app cannot use by themselves. */
class Voice(context: Context, private val send: (JSONObject) -> Unit, private val changed: () -> Unit) {
    private var ready = false
    private val access = context.getSystemService(AccessibilityManager::class.java)

    // TalkBack can be on before it explores by touch, so every way of hearing about a change is used.
    private val touch = AccessibilityManager.TouchExplorationStateChangeListener { check() }
    private val any = AccessibilityManager.AccessibilityStateChangeListener { check() }
    private val services =
        if (Build.VERSION.SDK_INT >= 33) AccessibilityManager.AccessibilityServicesStateChangeListener { check() } else null

    private fun check() {
        if (screenReaderOn()) hush()
        changed()
    }

    /** TalkBack and other screen readers explore by touch, or say that they speak. Switch Access does neither. */
    fun screenReaderOn() = access.isTouchExplorationEnabled ||
        access.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_SPOKEN).isNotEmpty()

    private val engine: TextToSpeech = TextToSpeech(context) { status ->
        ready = status == TextToSpeech.SUCCESS
        changed()
    }

    init {
        access.addTouchExplorationStateChangeListener(touch)
        access.addAccessibilityStateChangeListener(any)
        if (Build.VERSION.SDK_INT >= 33) access.addAccessibilityServicesStateChangeListener(services!!)
        engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            private fun over(utterance: String?) {
                // Only the last piece carries the number of the text.
                val id = utterance?.toIntOrNull() ?: return
                send(JSONObject().put("type", "spoken").put("id", id))
            }
            override fun onStart(utterance: String?) = Unit
            override fun onDone(utterance: String?) = over(utterance)
            override fun onStop(utterance: String?, interrupted: Boolean) = over(utterance)
            @Deprecated("Deprecated in Java") override fun onError(utterance: String?) = over(utterance)
            override fun onError(utterance: String?, code: Int) = over(utterance)
        })
    }

    private fun locale(language: String): Locale? =
        listOf(Locale(language, "KE"), Locale(language)).firstOrNull { engine.isLanguageAvailable(it) >= TextToSpeech.LANG_AVAILABLE }

    /** Empty until the phone knows. */
    fun languages(): JSONObject = JSONObject().apply {
        if (ready) for (language in listOf("en", "sw")) put(language, locale(language) != null)
    }

    fun speak(id: Int, text: String, language: String, rate: Float) {
        val locale = if (ready) locale(language) else null
        val parts = pieces(text)
        // Two voices at once cannot be understood.
        if (locale == null || parts.isEmpty() || screenReaderOn()) {
            send(JSONObject().put("type", "spoken").put("id", id))
            return
        }
        engine.language = locale
        engine.setSpeechRate(rate)
        parts.forEachIndexed { index, part ->
            val mode = if (index == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD
            engine.speak(part, mode, null, if (index == parts.lastIndex) "$id" else "$id-$index")
        }
    }

    fun hush() { if (ready) engine.stop() }

    fun close() {
        access.removeTouchExplorationStateChangeListener(touch)
        access.removeAccessibilityStateChangeListener(any)
        if (Build.VERSION.SDK_INT >= 33) access.removeAccessibilityServicesStateChangeListener(services!!)
        engine.shutdown()
    }
}
