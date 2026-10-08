package com.transitwidget.widget

import android.content.Context

/** Config JSON written by the RN app (see src/storage/config.ts). */
object WidgetStore {
  private const val PREFS = "transit_widget"
  private const val KEY = "config"

  fun save(context: Context, json: String) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply()
  }

  fun load(context: Context): String? =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
}
