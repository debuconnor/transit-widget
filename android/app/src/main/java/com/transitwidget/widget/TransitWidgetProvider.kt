package com.transitwidget.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.widget.RemoteViews
import com.transitwidget.MainActivity
import com.transitwidget.R
import com.transitwidget.widget.WidgetContent.busNote
import com.transitwidget.widget.WidgetContent.shortName
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.concurrent.thread

/** Loads every favorite once, then lets each widget size render its own part. */
abstract class BaseWidgetProvider : AppWidgetProvider() {

  abstract fun render(context: Context, widgetId: Int, places: List<Place>): RemoteViews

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

  override fun onDeleted(context: Context, ids: IntArray) {
    ids.forEach { WidgetStore.removeChoice(context, it) }
  }

  private fun update(context: Context, manager: AppWidgetManager, ids: IntArray) {
    if (ids.isEmpty()) return
    val pending = goAsync()
    thread {
      try {
        val places = runCatching { TransitApi.load(WidgetStore.load(context)) }.getOrDefault(emptyList())
        ids.forEach { manager.updateAppWidget(it, render(context, it, places)) }
      } finally {
        pending.finish()
      }
    }
  }

  protected fun updatedText(places: List<Place>) =
    SimpleDateFormat("HH:mm", Locale.KOREA).format(Date()) + " 기준" +
      if (places.any { it.sample }) " · 샘플" else ""

  protected fun refreshIntent(context: Context): PendingIntent =
    PendingIntent.getBroadcast(
      context, 0, Intent(context, javaClass).setAction(ACTION_REFRESH), FLAGS,
    )

  protected fun openAppIntent(context: Context): PendingIntent =
    PendingIntent.getActivity(context, 0, Intent(context, MainActivity::class.java), FLAGS)

  protected fun line(context: Context, label: String, value: String, urgent: Boolean = false) =
    RemoteViews(context.packageName, R.layout.widget_line).apply {
      setTextViewText(R.id.label, label)
      setTextViewText(R.id.value, value)
      setTextColor(R.id.value, if (urgent) RED else Color.parseColor("#111111"))
    }

  protected fun text(context: Context, layout: Int, text: String) =
    RemoteViews(context.packageName, layout).apply { setTextViewText(R.id.text, text) }

  /** Adds a bus stop's checked routes, or why there are none, using at most `budget` lines. */
  protected fun addBusLines(context: Context, views: RemoteViews, container: Int, place: Place, budget: Int): Int {
    val note = busNote(place)
    if (note != null) {
      views.addView(container, text(context, R.layout.widget_note, note))
      return 1
    }
    val shown = place.selected.take(budget)
    shown.forEach { views.addView(container, line(context, it.route, it.text, it.urgent)) }
    return shown.size
  }

  companion object {
    const val ACTION_REFRESH = "com.transitwidget.REFRESH"
    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val RED = Color.parseColor("#E53935")

    fun refreshAll(context: Context) {
      listOf(TransitWidgetProvider::class.java, PlaceWidgetProvider::class.java, SingleWidgetProvider::class.java)
        .forEach { context.sendBroadcast(Intent(context, it).setAction(ACTION_REFRESH)) }
    }
  }
}

/** 4x2: buses on the left half, 따릉이 on the right half. */
class TransitWidgetProvider : BaseWidgetProvider() {

  override fun render(context: Context, widgetId: Int, places: List<Place>): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.transit_widget)
    views.removeAllViews(R.id.bus_col)
    views.removeAllViews(R.id.bike_col)

    val stops = places.filter { it.kind == "bus" }
    if (stops.isEmpty()) {
      views.addView(R.id.bus_col, text(context, R.layout.widget_note, "앱에서 버스 정류장을 추가하세요"))
    }
    var budget = MAX_LINES
    for (stop in stops) {
      if (budget < 2) break
      views.addView(R.id.bus_col, text(context, R.layout.widget_heading, "🚌 " + shortName(stop.name)))
      budget -= 1 + addBusLines(context, views, R.id.bus_col, stop, budget - 1)
    }

    val stations = places.filter { it.kind == "bike" }
    if (stations.isEmpty()) {
      views.addView(R.id.bike_col, text(context, R.layout.widget_note, "앱에서 따릉이 대여소를 추가하세요"))
    } else {
      views.addView(R.id.bike_col, text(context, R.layout.widget_heading, "🚲 따릉이"))
    }
    stations.take(MAX_LINES - 1).forEach {
      views.addView(R.id.bike_col, line(context, shortName(it.name), it.bikes?.let { n -> "${n}대" } ?: "실패"))
    }

    views.setTextViewText(R.id.updated, updatedText(places))
    views.setOnClickPendingIntent(R.id.refresh, refreshIntent(context))
    views.setOnClickPendingIntent(R.id.root, openAppIntent(context))
    return views
  }

  private companion object {
    const val MAX_LINES = 5
  }
}

/** 2x2: one bus stop or one 따릉이 station, picked when the widget is added. */
class PlaceWidgetProvider : BaseWidgetProvider() {

  override fun render(context: Context, widgetId: Int, places: List<Place>): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.widget_place)
    views.removeAllViews(R.id.rows)
    val choice = WidgetStore.loadChoice(context, widgetId)?.split(":")
    // Falls back to the first favorite when the picked one was removed in the app.
    val place = places.firstOrNull { choice != null && it.kind == choice[0] && it.id == choice.getOrNull(1) }
      ?: places.firstOrNull()

    when {
      place == null -> {
        views.setTextViewText(R.id.name, "대중교통 알리미")
        views.addView(R.id.rows, text(context, R.layout.widget_note, "앱에서 정류장/대여소를 추가하세요"))
      }
      place.kind == "bus" -> {
        views.setTextViewText(R.id.name, "🚌 " + shortName(place.name))
        addBusLines(context, views, R.id.rows, place, MAX_LINES)
      }
      else -> {
        views.setTextViewText(R.id.name, "🚲 " + shortName(place.name))
        views.addView(R.id.rows, text(context, R.layout.widget_big, place.bikes?.let { "${it}대" } ?: "실패"))
      }
    }

    views.setTextViewText(R.id.updated, updatedText(places))
    views.setOnClickPendingIntent(R.id.refresh, refreshIntent(context))
    views.setOnClickPendingIntent(R.id.root, openAppIntent(context))
    return views
  }

  private companion object {
    const val MAX_LINES = 4
  }
}

/** 1x1: one bus (route + minutes) or one station's bike count. Tapping refreshes. */
class SingleWidgetProvider : BaseWidgetProvider() {

  override fun render(context: Context, widgetId: Int, places: List<Place>): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.widget_single)
    val choice = WidgetStore.loadChoice(context, widgetId)?.split(":")
    val picked = places.firstOrNull { choice != null && it.kind == choice[0] && it.id == choice.getOrNull(1) }
    val route = choice?.getOrNull(2)

    var label = "–"
    var value = "앱에서 선택"
    var urgent = false
    if (picked?.kind == "bike") {
      label = shortName(picked.name)
      value = picked.bikes?.let { "${it}대" } ?: "실패"
    } else if (picked != null && route != null) {
      val arrival = picked.arrivals.firstOrNull { it.route == route }
      label = route
      value = arrival?.text ?: if (picked.error == "불러오기 실패") "실패" else "정보 없음"
      urgent = arrival?.urgent == true
    }
    views.setTextViewText(R.id.label, label)
    views.setTextViewText(R.id.value, value)
    views.setTextColor(R.id.value, if (urgent) RED else Color.parseColor("#111111"))
    views.setTextViewText(R.id.updated, SimpleDateFormat("HH:mm", Locale.KOREA).format(Date()))
    views.setOnClickPendingIntent(R.id.root, refreshIntent(context))
    return views
  }
}
