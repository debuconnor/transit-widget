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
 * Shown when a widget is added (and on reconfigure): lists the app's
 * favorites so the user picks what this widget shows. The 4x2 asks twice,
 * for a bus stop and then a 따릉이 station.
 */
class WidgetConfigActivity : Activity() {
  private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
    // Backing out without a pick cancels adding the widget.
    setResult(RESULT_CANCELED, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
    if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return finish()

    val provider = AppWidgetManager.getInstance(this).getAppWidgetInfo(widgetId)?.provider?.className
    val config = WidgetStore.load(this)
    when (provider) {
      TransitWidgetProvider::class.java.name -> {
        val all = WidgetContent.options(config, single = false)
        val stops = all.filter { it.second.startsWith("bus:") }
        val stations = all.filter { it.second.startsWith("bike:") }
        // Ask only for the kinds the app has; with neither, explain instead.
        when {
          all.isEmpty() -> showEmpty("앱에서 정류장이나 따릉이 대여소를 추가한 뒤 다시 위젯을 추가하세요.")
          stops.isEmpty() -> show("위젯에 보여줄 따릉이 대여소", stations) { done(it) }
          stations.isEmpty() -> show("위젯에 보여줄 버스 정류소", stops) { done(it) }
          else -> show("위젯에 보여줄 버스 정류소", stops) { stop ->
            show("위젯에 보여줄 따릉이 대여소", stations) { done("$stop;$it") }
          }
        }
      }
      SingleWidgetProvider::class.java.name -> {
        val options = WidgetContent.options(config, single = true)
        if (options.isEmpty()) showEmpty("앱에서 정류장의 버스를 체크하거나 따릉이 대여소를 추가한 뒤 다시 위젯을 추가하세요.")
        else show("위젯에 보여줄 버스 / 대여소", options) { done(it) }
      }
      else -> {
        val options = WidgetContent.options(config, single = false)
        if (options.isEmpty()) showEmpty("앱에서 정류장이나 따릉이 대여소를 추가한 뒤 다시 위젯을 추가하세요.")
        else show("위젯에 보여줄 정류소 / 대여소", options) { done(it) }
      }
    }
  }

  private fun show(heading: String, options: List<Pair<String, String>>, onPick: (String) -> Unit) {
    title = heading
    val list = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(8), dp(8), dp(8), dp(8))
    }
    options.forEach { (label, choice) -> list.addView(item(label) { onPick(choice) }) }
    setContentView(ScrollView(this).apply { addView(list) })
  }

  private fun showEmpty(message: String) {
    title = "대중교통 알리미"
    setContentView(item("$message (눌러서 앱 열기)") {
      startActivity(Intent(this, MainActivity::class.java))
      finish()
    })
  }

  private fun done(choice: String) {
    WidgetStore.saveChoice(this, widgetId, choice)
    BaseWidgetProvider.refreshAll(this)
    setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
    finish()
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
