package ke.sautibiz

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import org.json.JSONArray
import org.json.JSONObject

/** Android's speech recognition. Everything here runs on the main thread, as Android requires. */
class Speech(private val context: Context, private val send: (JSONObject) -> Unit) {
    private var recognizer: SpeechRecognizer? = null

    private fun request(language: String) = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, if (language == "sw") "sw-KE" else "en-KE")

    private fun onDevice() = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)

    fun listen(id: Int, language: String, hints: List<String>, offline: Boolean) {
        cancel()
        val fail = { error: String -> send(JSONObject().put("type", "notHeard").put("id", id).put("error", error)) }
        val made = when {
            offline && onDevice() -> SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
            SpeechRecognizer.isRecognitionAvailable(context) -> SpeechRecognizer.createSpeechRecognizer(context)
            else -> return fail("language-not-supported")
        }
        recognizer = made
        made.setRecognitionListener(object : RecognitionListener {
            private fun guesses(results: Bundle?) = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty().filter { it.isNotBlank() }

            override fun onPartialResults(partial: Bundle?) {
                val text = guesses(partial).firstOrNull() ?: return
                send(JSONObject().put("type", "hearing").put("id", id).put("text", text))
            }
            override fun onResults(results: Bundle?) {
                val heard = guesses(results)
                if (heard.isEmpty()) return fail("no-speech")
                send(JSONObject().put("type", "heard").put("id", id).put("guesses", JSONArray(heard)))
                release(made)
            }
            override fun onError(error: Int) {
                fail(speechError(error))
                release(made)
            }
            override fun onReadyForSpeech(params: Bundle?) = buzz(40)
            override fun onBeginningOfSpeech() = Unit
            override fun onRmsChanged(rms: Float) = Unit
            override fun onBufferReceived(buffer: ByteArray?) = Unit
            override fun onEndOfSpeech() = buzz(20)
            override fun onEvent(type: Int, params: Bundle?) = Unit
        })
        val request = request(language)
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, offline)
        // The names of the shop's own goods, so that they are recognised.
        if (Build.VERSION.SDK_INT >= 33 && hints.isNotEmpty()) request.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, ArrayList(hints))
        made.startListening(request)
    }

    /** Ends early and uses what was heard. */
    fun stop() { recognizer?.stopListening() }

    fun cancel() { recognizer?.let(::release) }

    /** Felt when listening starts and stops. The page plays the tone. */
    @Suppress("DEPRECATION")
    private fun buzz(time: Long) {
        context.getSystemService(Vibrator::class.java)?.vibrate(VibrationEffect.createOneShot(time, VibrationEffect.DEFAULT_AMPLITUDE))
    }

    private fun release(old: SpeechRecognizer) {
        if (recognizer === old) recognizer = null
        old.destroy()
    }

    /** Asks Android to fetch the language for use without internet. Returns what to tell the owner. */
    fun getOffline(language: String): Int {
        if (Build.VERSION.SDK_INT < 33 || !onDevice()) return R.string.voice_none
        val helper = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
        helper.triggerModelDownload(request(language))
        helper.destroy()
        return R.string.voice_asked
    }
}
