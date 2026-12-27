package ke.sautibiz

import android.content.Context
import android.webkit.CookieManager
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequest
import androidx.work.PeriodicWorkRequest
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.util.concurrent.TimeUnit

/** What happens while the app is closed: sending what was recorded offline, looking at the stock, and updating. */
object Background {
    private val connected = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    fun schedule(context: Context) {
        val look = PeriodicWorkRequest.Builder(LookWork::class.java, 1, TimeUnit.HOURS).setConstraints(connected).build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork("look", ExistingPeriodicWorkPolicy.KEEP, look)
    }

    private fun queueFile(context: Context) = File(context.filesDir, "queue.json")

    /** The page keeps its own copy and sends it too. The server saves each change once, whoever brings it. */
    @Synchronized
    fun keepQueue(context: Context, shop: String, changes: JSONArray) {
        val file = queueFile(context)
        if (changes.length() == 0) {
            file.delete()
            WorkManager.getInstance(context).cancelUniqueWork("send")
            return
        }
        val part = File(context.filesDir, "queue.part")
        part.writeText(JSONObject().put("shop", shop).put("changes", changes).toString())
        part.renameTo(file)
        val send = OneTimeWorkRequest.Builder(SendWork::class.java).setConstraints(connected).build()
        WorkManager.getInstance(context).enqueueUniqueWork("send", ExistingWorkPolicy.REPLACE, send)
    }

    fun installLater(context: Context) {
        val install = OneTimeWorkRequest.Builder(InstallWork::class.java).setInitialDelay(10, TimeUnit.MINUTES).build()
        WorkManager.getInstance(context).enqueueUniqueWork("install", ExistingWorkPolicy.REPLACE, install)
    }
    fun cancelInstall(context: Context) { WorkManager.getInstance(context).cancelUniqueWork("install") }

    /** Asks the website as the signed-in owner. Returns null when nobody is signed in or the request was refused. */
    private fun ask(path: String, body: String? = null): String? {
        val cookie = CookieManager.getInstance().getCookie(BuildConfig.SITE) ?: return null
        val connection = URL(BuildConfig.SITE + path).openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = 15_000
            connection.readTimeout = 60_000
            connection.instanceFollowRedirects = false
            connection.setRequestProperty("Cookie", cookie)
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toByteArray()) }
            }
            val status = connection.responseCode
            if (status >= 500) throw IOException("$path: $status")
            return if (status == 200) connection.inputStream.bufferedReader().readText() else null
        } finally {
            connection.disconnect()
        }
    }

    class SendWork(context: Context, params: WorkerParameters) : Worker(context, params) {
        override fun doWork(): Result {
            val file = queueFile(applicationContext).takeIf { it.exists() } ?: return Result.success()
            return try {
                val kept = JSONObject(file.readText())
                val changes = kept.getJSONArray("changes")
                for (start in 0 until changes.length() step AT_ONCE) {
                    val some = JSONArray((start until minOf(start + AT_ONCE, changes.length())).map { changes.get(it) })
                    val body = JSONObject().put("shop", kept.getString("shop")).put("sentAt", Instant.ofEpochMilli(System.currentTimeMillis()).toString()).put("changes", some)
                    // Refused, for example because the owner is signed out. The page sends it after signing in.
                    ask("/api/sync", body.toString()) ?: return Result.success()
                }
                Result.success()
            } catch (_: IOException) {
                Result.retry()
            }
        }
    }

    class LookWork(context: Context, params: WorkerParameters) : Worker(context, params) {
        override fun doWork(): Result {
            // The page itself keeps the alerts right while it is open.
            if (!App.inFront) runCatching {
                ask("/api/stock-alerts")?.let { JSONObject(it) }?.let { Alerts.show(applicationContext, it.getString("shop"), it.getJSONArray("items")) }
            }
            Updater.checkNow(applicationContext)
            Updater.installQuietly(applicationContext)
            return Result.success()
        }
    }

    class InstallWork(context: Context, params: WorkerParameters) : Worker(context, params) {
        override fun doWork(): Result {
            Updater.installQuietly(applicationContext)
            return Result.success()
        }
    }

    private const val AT_ONCE = 50
}
