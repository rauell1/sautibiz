package ke.sautibiz

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/** The yellow button on the home screen. One press opens the app, already listening. */
class ListenButton : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = ids.forEach { manager.updateAppWidget(it, views(context)) }

    companion object {
        private fun views(context: Context): RemoteViews {
            val words = context.inShopLanguage()
            val listen = Intent(context, MainActivity::class.java).setAction(MainActivity.LISTEN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            return RemoteViews(context.packageName, R.layout.listen_button).apply {
                setTextViewText(R.id.label, words.getString(R.string.listen))
                setContentDescription(R.id.button, words.getString(R.string.listen_button))
                setOnClickPendingIntent(R.id.button, PendingIntent.getActivity(context, 0, listen, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            }
        }

        private fun name(context: Context) = ComponentName(context, ListenButton::class.java)

        /** After the shop's language changed. */
        fun refresh(context: Context) = AppWidgetManager.getInstance(context).updateAppWidget(name(context), views(context))

        fun canAdd(context: Context) = AppWidgetManager.getInstance(context).isRequestPinAppWidgetSupported

        /** Placing a widget by hand means a long press and dragging, which is hard without sight. This asks Android to do it. */
        fun add(context: Context) { AppWidgetManager.getInstance(context).requestPinAppWidget(name(context), null, null) }
    }
}
