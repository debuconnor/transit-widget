package com.transitwidget.alight

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * The ride being followed, kept in SharedPreferences so the app can read it
 * (AlightAlertModule.getStatus) and the service can pick it up again after
 * the system restarts it. Shape matches AlightStatus in src/types.ts, plus
 * the tracker's alerted marks and the start time.
 */
object AlightStore {
  private const val PREFS = "alight"
  private const val KEY = "status"

  fun start(context: Context, plan: TripPlan) {
    write(context, JSONObject()
      .put("plan", plan.toJson())
      .put("passed", 0)
      .put("alerted", JSONArray())
      .put("startedAt", System.currentTimeMillis()))
  }

  fun loadJson(context: Context): String? = prefs(context).getString(KEY, null)

  fun load(context: Context): JSONObject? = loadJson(context)?.let(::JSONObject)

  fun tracker(status: JSONObject): AlightTracker {
    val alerted = status.optJSONArray("alerted") ?: JSONArray()
    return AlightTracker(
      TripPlan.parse(status.getJSONObject("plan")),
      status.getInt("passed"),
      (0 until alerted.length()).map(alerted::getInt).toMutableList(),
    )
  }

  fun saveProgress(context: Context, tracker: AlightTracker) {
    val status = load(context) ?: return
    write(context, status.put("passed", tracker.passed).put("alerted", JSONArray(tracker.alerted)))
  }

  fun end(context: Context, reason: String) {
    val status = load(context) ?: return
    if (!status.has("ended")) write(context, status.put("ended", reason))
  }

  private fun write(context: Context, status: JSONObject) {
    prefs(context).edit().putString(KEY, status.toString()).apply()
  }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
