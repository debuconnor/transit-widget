package com.transitwidget.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.transitwidget.MainActivity
import com.transitwidget.R
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.concurrent.thread

class TransitWidgetProvider : AppWidgetProvider() {

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    update(context, manager, ids)
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == ACTION_REFRESH) {
      val manager = AppWidgetManager.getInstance(context)
      update(context, manager, manager.getAppWidgetIds(ComponentName(context, javaClass)))
    }
  }

  private fun update(context: Context, manager: AppWidgetManager, ids: IntArray) {
    if (ids.isEmpty()) return
    val pending = goAsync()
    thread {
      try {
        val rows = runCatching { TransitApi.load(WidgetStore.load(context)) }.getOrDefault(emptyList())
        val views = render(context, rows)
        ids.forEach { manager.updateAppWidget(it, views) }
      } finally {
        pending.finish()
      }
    }
  }

  private fun render(context: Context, rows: List<WidgetRow>): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.transit_widget)
    views.removeAllViews(R.id.rows)
    if (rows.isEmpty()) {
      views.addView(R.id.rows, row(context, "앱에서 정류장/대여소를 추가하세요", ""))
    }
    rows.take(MAX_ROWS).forEach { views.addView(R.id.rows, row(context, it.title, it.detail)) }
    views.setTextViewText(
      R.id.updated,
      SimpleDateFormat("HH:mm", Locale.KOREA).format(Date()) + " 기준",
    )

    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val refresh = Intent(context, TransitWidgetProvider::class.java).setAction(ACTION_REFRESH)
    views.setOnClickPendingIntent(R.id.refresh, PendingIntent.getBroadcast(context, 0, refresh, flags))
    val open = Intent(context, MainActivity::class.java)
    views.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(context, 0, open, flags))
    return views
  }

  private fun row(context: Context, title: String, detail: String) =
    RemoteViews(context.packageName, R.layout.transit_widget_row).apply {
      setTextViewText(R.id.title, title)
      setTextViewText(R.id.detail, detail)
    }

  companion object {
    const val ACTION_REFRESH = "com.transitwidget.REFRESH"
    private const val MAX_ROWS = 4

    fun refreshAll(context: Context) {
      context.sendBroadcast(
        Intent(context, TransitWidgetProvider::class.java).setAction(ACTION_REFRESH)
      )
    }
  }
}
