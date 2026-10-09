package com.transitwidget.widget

import android.content.Context

/** Config JSON written by the RN app (see src/storage/config.ts). */
object WidgetStore {
  private const val PREFS = "transit_widget"
  private const val KEY = "config"

  fun save(context: Context, json: String) {
    prefs(context).edit().putString(KEY, json).apply()
  }

  fun load(context: Context): String? = prefs(context).getString(KEY, null)

  /**
   * What a 2x2 or 1x1 widget shows, picked in WidgetConfigActivity:
   * "bus:<arsId>", "bus:<arsId>:<route>" or "bike:<stationId>".
   */
  fun saveChoice(context: Context, widgetId: Int, choice: String) {
    prefs(context).edit().putString("widget_$widgetId", choice).apply()
  }

  fun loadChoice(context: Context, widgetId: Int): String? =
    prefs(context).getString("widget_$widgetId", null)

  fun removeChoice(context: Context, widgetId: Int) {
    prefs(context).edit().remove("widget_$widgetId").apply()
  }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
