package ke.sautibiz

import android.app.Activity
import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.SharedPreferences
import android.content.res.Configuration
import android.os.Bundle
import java.util.Locale

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        makeChannels(this)
        Background.schedule(this)
        registerActivityLifecycleCallbacks(object : ActivityLifecycleCallbacks {
            override fun onActivityStarted(activity: Activity) {
                inFront = true
                Background.cancelInstall(this@App)
            }
            override fun onActivityStopped(activity: Activity) {
                inFront = false
                Background.installLater(this@App)
            }
            override fun onActivityCreated(activity: Activity, state: Bundle?) = Unit
            override fun onActivityResumed(activity: Activity) = Unit
            override fun onActivityPaused(activity: Activity) = Unit
            override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) = Unit
            override fun onActivityDestroyed(activity: Activity) = Unit
        })
    }

    companion object {
        const val LOW = "low"
        const val UPDATES = "updates"
        /** An update must never interrupt an owner who is using the app. */
        @Volatile var inFront = false

        fun makeChannels(context: Context) {
            val words = context.inShopLanguage()
            context.getSystemService(NotificationManager::class.java).createNotificationChannels(listOf(
                NotificationChannel(LOW, words.getString(R.string.low_channel), NotificationManager.IMPORTANCE_DEFAULT),
                NotificationChannel(UPDATES, words.getString(R.string.update_channel), NotificationManager.IMPORTANCE_LOW),
            ))
        }
    }
}

val Context.prefs: SharedPreferences get() = getSharedPreferences("app", Context.MODE_PRIVATE)

/** The shop's language, which can differ from the phone's. */
fun Context.inShopLanguage(): Context {
    val language = prefs.getString("language", null) ?: return this
    return createConfigurationContext(Configuration(resources.configuration).apply { setLocale(Locale(language, "KE")) })
}
