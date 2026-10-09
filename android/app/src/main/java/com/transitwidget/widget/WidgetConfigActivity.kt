package com.transitwidget.widget

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.util.TypedValue
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.transitwidget.MainActivity

/**
 * Shown when a 2x2 or 1x1 widget is added (and on reconfigure): lists the
 * app's favorites so the user picks what this widget shows.
 */
class WidgetConfigActivity : Activity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
    // Backing out without a pick cancels adding the widget.
    setResult(RESULT_CANCELED, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
    if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return finish()

    val manager = AppWidgetManager.getInstance(this)
    val single = manager.getAppWidgetInfo(widgetId)?.provider?.className == SingleWidgetProvider::class.java.name
    title = if (single) "위젯에 보여줄 버스 / 대여소" else "위젯에 보여줄 정류소 / 대여소"

    val list = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(8), dp(8), dp(8), dp(8))
    }
    val options = WidgetContent.options(WidgetStore.load(this), single)
    if (options.isEmpty()) {
      list.addView(item(
        if (single) "앱에서 정류장의 버스를 체크하거나 따릉이 대여소를 추가한 뒤 다시 위젯을 추가하세요. (눌러서 앱 열기)"
        else "앱에서 정류장이나 따릉이 대여소를 추가한 뒤 다시 위젯을 추가하세요. (눌러서 앱 열기)",
      ) {
        startActivity(Intent(this, MainActivity::class.java))
        finish()
      })
    }
    options.forEach { (label, choice) ->
      list.addView(item(label) {
        WidgetStore.saveChoice(this, widgetId, choice)
        val provider = if (single) SingleWidgetProvider::class.java else PlaceWidgetProvider::class.java
        sendBroadcast(
          Intent(this, provider)
            .setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, intArrayOf(widgetId))
        )
        setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
        finish()
      })
    }
    setContentView(ScrollView(this).apply { addView(list) })
  }

  private fun item(label: String, onClick: () -> Unit) = TextView(this).apply {
    text = label
    setTextColor(Color.parseColor("#111111"))
    setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
    setPadding(dp(12), dp(14), dp(12), dp(14))
    setOnClickListener { onClick() }
  }

  private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
}
