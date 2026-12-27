package ke.sautibiz

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray

/** Tells the owner when a product becomes low: once, until it has been restocked. */
object Alerts {
    private const val ID = 1
    private const val KEY = "low:"

    @Synchronized
    fun show(context: Context, shop: String, items: JSONArray) {
        val all = List(items.length()) { items.getJSONObject(it) }
        val before = context.prefs.getStringSet(KEY + shop, null)
        val news = newlyLow(before, all.map { it.getString("id") })
        context.prefs.edit().putStringSet(KEY + shop, all.map { it.getString("id") }.toSet()).apply()
        if (all.isEmpty()) NotificationManagerCompat.from(context).cancel(ID)
        if (news.isEmpty() || !allowed(context)) return

        val words = context.inShopLanguage()
        val low = all.filter { it.getString("id") in news }
        val lines = low.map { words.getString(R.string.low_left, it.getString("name"), it.getString("left")) }
        val open = Intent(context, MainActivity::class.java).putExtra(MainActivity.PATH, "/app/stock")
        NotificationManagerCompat.from(context).notify(
            ID,
            NotificationCompat.Builder(context, App.LOW)
                .setSmallIcon(R.drawable.ic_note)
                .setColor(context.getColor(R.color.teal))
                .setContentTitle(
                    if (low.size == 1) words.getString(R.string.low_one, low[0].getString("name"))
                    else words.resources.getQuantityString(R.plurals.low_many, low.size, low.size),
                )
                .setContentText(lines.joinToString(". "))
                .setStyle(NotificationCompat.BigTextStyle().bigText(lines.joinToString("\n")))
                .setContentIntent(PendingIntent.getActivity(context, ID, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
                // The app has just said it aloud.
                .setSilent(App.inFront)
                .setAutoCancel(true)
                .build(),
        )
    }

    fun forget(context: Context) {
        val old = context.prefs.all.keys.filter { it.startsWith(KEY) }
        context.prefs.edit().apply { old.forEach(::remove) }.apply()
        NotificationManagerCompat.from(context).cancel(ID)
    }

    fun allowed(context: Context) = Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
}
