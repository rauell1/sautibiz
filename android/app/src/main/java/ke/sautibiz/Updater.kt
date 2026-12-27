package ke.sautibiz

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.IntentCompat
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Keeps the app up to date from GitHub releases. A file is only installed when its contents match the
 * hash in the release and it is signed with the key of this app, which Android checks once more.
 */
object Updater {
    enum class Found { READY, NEWEST, FAILED }

    private const val ID = 2
    private val EVERY = TimeUnit.HOURS.toMillis(6)
    private const val LARGEST = 100L * 1024 * 1024
    private val worker = Executors.newSingleThreadExecutor()

    private fun folder(context: Context) = File(context.filesDir, "update").apply { mkdirs() }
    private fun fileOf(context: Context, release: Release) = File(folder(context), "${release.sha256}.apk")

    /** An update that is downloaded and checked, if there is one. */
    fun ready(context: Context): Release? {
        val release = readRelease(context.prefs.getString("update", null) ?: return null, trustedPlace(BuildConfig.UPDATES)) ?: return null
        return release.takeIf { it.code > BuildConfig.VERSION_CODE && fileOf(context, it).exists() }
    }

    /** The version to offer with a button in the app, if any. */
    fun offered(context: Context): String? =
        ready(context)?.takeIf { offerUpdate(canBeSilent(context), fileOf(context, it).lastModified(), System.currentTimeMillis()) }?.version

    fun check(context: Context, force: Boolean = false, done: (Found) -> Unit) {
        val app = context.applicationContext
        worker.execute { done(checkNow(app, force)) }
    }

    @Synchronized
    fun checkNow(context: Context, force: Boolean = false): Found {
        val last = context.prefs.getLong("checked", 0)
        val soon = System.currentTimeMillis() - last in 0 until EVERY
        if (soon && !force) return if (ready(context) != null) Found.READY else Found.NEWEST
        return try {
            val json = open(BuildConfig.UPDATES) { it.inputStream.readNBytesCompat(100_000).decodeToString() }
            val release = readRelease(json, trustedPlace(BuildConfig.UPDATES)) ?: throw IOException("The update file cannot be used")
            val found = if (release.code <= BuildConfig.VERSION_CODE) {
                folder(context).listFiles()?.forEach { it.delete() }
                Found.NEWEST
            } else {
                if (!fileOf(context, release).exists()) download(context, release)
                context.prefs.edit().putString("update", json).apply()
                Found.READY
            }
            context.prefs.edit().putLong("checked", System.currentTimeMillis()).apply()
            found
        } catch (error: IOException) {
            Log.w("SautiBiz", "No update: ${error.message}")
            Found.FAILED
        }
    }

    private fun <T> open(url: String, read: (HttpURLConnection) -> T): T {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = 15_000
        connection.readTimeout = 60_000
        try {
            if (connection.responseCode != 200) throw IOException("$url: ${connection.responseCode}")
            return read(connection)
        } finally {
            connection.disconnect()
        }
    }

    private fun java.io.InputStream.readNBytesCompat(limit: Int): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        val buffer = ByteArray(8192)
        while (true) {
            val n = read(buffer)
            if (n < 0) return out.toByteArray()
            out.write(buffer, 0, n)
            if (out.size() > limit) throw IOException("Too large")
        }
    }

    private fun download(context: Context, release: Release) {
        folder(context).listFiles()?.forEach { it.delete() }
        val part = File(folder(context), "part")
        val digest = MessageDigest.getInstance("SHA-256")
        open(release.url) { connection ->
            connection.inputStream.use { from ->
                part.outputStream().use { to ->
                    val buffer = ByteArray(64 * 1024)
                    var size = 0L
                    while (true) {
                        val n = from.read(buffer)
                        if (n < 0) break
                        size += n
                        if (size > LARGEST) throw IOException("Too large")
                        digest.update(buffer, 0, n)
                        to.write(buffer, 0, n)
                    }
                }
            }
        }
        val hash = digest.digest().joinToString("") { "%02x".format(it) }
        val signed = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else @Suppress("DEPRECATION") PackageManager.GET_SIGNATURES
        val inside = context.packageManager.getPackageArchiveInfo(part.path, signed)
        val installed = context.packageManager.getPackageInfo(context.packageName, signed)
        @Suppress("DEPRECATION")
        val right = hash == release.sha256 && inside?.packageName == context.packageName && inside.versionCode == release.code &&
            signers(inside).let { it.isNotEmpty() && it == signers(installed) }
        if (!right) {
            part.delete()
            throw IOException("The download is not the file that was released")
        }
        if (!part.renameTo(fileOf(context, release))) throw IOException("Could not keep the download")
    }

    @Suppress("DEPRECATION")
    private fun signers(app: PackageInfo): Set<String> {
        val all = if (Build.VERSION.SDK_INT >= 28) app.signingInfo?.apkContentsSigners else app.signatures
        return all.orEmpty().map { it.toCharsString() }.toSet()
    }

    /** From Android 12, an app that the owner allowed to install may update itself without asking again. */
    fun canBeSilent(context: Context) = Build.VERSION.SDK_INT >= 31 && context.packageManager.canRequestPackageInstalls()

    fun askPermission(context: Context) =
        context.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}")))

    /** While nobody is using the app. Otherwise the owner gets a notification to press when it suits them. */
    fun installQuietly(context: Context) {
        val release = ready(context) ?: return
        if (App.inFront) return
        if (canBeSilent(context)) install(context)
        else if (context.prefs.getInt("told", 0) != release.code) {
            context.prefs.edit().putInt("told", release.code).apply()
            tell(context, Intent(context, MainActivity::class.java).setAction(MainActivity.UPDATE))
        }
    }

    fun install(context: Context) {
        val app = context.applicationContext
        worker.execute {
            val release = ready(app) ?: return@execute
            try {
                val file = fileOf(app, release)
                val installer = app.packageManager.packageInstaller
                val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                    setAppPackageName(app.packageName)
                    setSize(file.length())
                    if (Build.VERSION.SDK_INT >= 31) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                }
                installer.openSession(installer.createSession(params)).use { session ->
                    session.openWrite("app", 0, file.length()).use { out ->
                        file.inputStream().use { it.copyTo(out) }
                        session.fsync(out)
                    }
                    val flags = PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
                    session.commit(PendingIntent.getBroadcast(app, 0, Intent(app, InstallResult::class.java), flags).intentSender)
                }
            } catch (error: Exception) {
                Log.e("SautiBiz", "The update could not be installed", error)
            }
        }
    }

    fun tell(context: Context, press: Intent) {
        val release = ready(context) ?: return
        if (!Alerts.allowed(context)) return
        val words = context.inShopLanguage()
        NotificationManagerCompat.from(context).notify(
            ID,
            NotificationCompat.Builder(context, App.UPDATES)
                .setSmallIcon(R.drawable.ic_note)
                .setColor(context.getColor(R.color.teal))
                .setContentTitle(words.getString(R.string.update_ready, release.version))
                .setContentText(words.getString(R.string.update_tap))
                .setContentIntent(PendingIntent.getActivity(context, ID, press, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
                .setAutoCancel(true)
                .build(),
        )
    }
}

/** Android's answer to an installation. */
class InstallResult : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val ask = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_INTENT, Intent::class.java) ?: return
                if (App.inFront) context.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) else Updater.tell(context, ask)
            }
            PackageInstaller.STATUS_SUCCESS -> Unit
            else -> Log.e("SautiBiz", "Android did not install the update: $status ${intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)}")
        }
    }
}
