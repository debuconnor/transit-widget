package com.transitwidget.alight

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

// 1:1 port of src/alight/tracker.ts. All three ports run the shared cases in
// __tests__/fixtures/alight-trips.json.

data class RouteStop(val seq: Int, val arsId: String, val name: String, val lat: Double, val lng: Double)

data class TripPlan(
  val routeName: String,
  val busRouteId: String,
  val vehId: String,
  val stops: List<RouteStop>,
  val alertBefore: Int,
  val alsoOneBefore: Boolean,
  val vibrate: Boolean,
  val voice: Boolean,
) {
  val dest: RouteStop get() = stops.last()

  fun toJson(): JSONObject = JSONObject()
    .put("routeName", routeName)
    .put("busRouteId", busRouteId)
    .put("vehId", vehId)
    .put("stops", JSONArray(stops.map {
      JSONObject().put("seq", it.seq).put("arsId", it.arsId).put("name", it.name)
        .put("lat", it.lat).put("lng", it.lng)
    }))
    .put("alertBefore", alertBefore)
    .put("alsoOneBefore", alsoOneBefore)
    .put("vibrate", vibrate)
    .put("voice", voice)

  companion object {
    fun parse(o: JSONObject): TripPlan {
      val arr = o.getJSONArray("stops")
      return TripPlan(
        routeName = o.getString("routeName"),
        busRouteId = o.getString("busRouteId"),
        vehId = o.optString("vehId"),
        stops = (0 until arr.length()).map {
          val s = arr.getJSONObject(it)
          RouteStop(s.getInt("seq"), s.optString("arsId"), s.getString("name"), s.getDouble("lat"), s.getDouble("lng"))
        },
        alertBefore = o.getInt("alertBefore"),
        alsoOneBefore = o.getBoolean("alsoOneBefore"),
        vibrate = o.getBoolean("vibrate"),
        voice = o.getBoolean("voice"),
      )
    }
  }
}

sealed class AlightEvent {
  data class Alert(val stopsLeft: Int) : AlightEvent()
  object Arrived : AlightEvent()
}

class AlightTracker(val plan: TripPlan, var passed: Int = 0, val alerted: MutableList<Int> = mutableListOf()) {

  val stopsLeft: Int get() = plan.stops.size - 1 - passed

  /** Alerts due now given the stops left; see dueEvents in tracker.ts. */
  fun dueEvents(): List<AlightEvent> {
    val left = stopsLeft
    if (left <= 0) return listOf(AlightEvent.Arrived)
    val events = mutableListOf<AlightEvent>()
    val marks = if (plan.alsoOneBefore) listOf(plan.alertBefore, 1) else listOf(plan.alertBefore)
    for (mark in marks) {
      if (left <= mark && mark !in alerted) {
        alerted.add(mark)
        if (events.isEmpty()) events.add(AlightEvent.Alert(left))
      }
    }
    return events
  }

  /** Feeds one GPS fix and returns the events it caused. */
  fun update(lat: Double, lng: Double, accuracyM: Double): List<AlightEvent> {
    if (accuracyM > MAX_ACCURACY_M || stopsLeft <= 0) return emptyList()
    val stops = plan.stops
    var next = passed
    if (distanceM(lat, lng, stops[passed + 1].lat, stops[passed + 1].lng) <= REACH_M) next++
    val lastSeg = min(passed + LOOKAHEAD - 1, stops.size - 2)
    var best: Projection? = null
    for (j in passed..lastSeg) {
      val p = project(stops[j], stops[j + 1], lat, lng, j)
      if (p.off <= SNAP_M) {
        best = p
        break
      }
      if (p.off <= MAX_OFF_ROUTE_M && (best == null || p.off < best.off)) best = p
    }
    best?.let {
      val reached = if (it.along >= it.len - REACH_M) it.j + 1 else it.j
      next = max(next, reached)
    }
    if (next == passed) return emptyList()
    passed = next
    return dueEvents()
  }

  private class Projection(val j: Int, val along: Double, val len: Double, val off: Double)

  private fun project(a: RouteStop, b: RouteStop, lat: Double, lng: Double, j: Int): Projection {
    val kx = 111320 * cos(a.lat * Math.PI / 180)
    val ky = 111320.0
    val bx = (b.lng - a.lng) * kx
    val by = (b.lat - a.lat) * ky
    val px = (lng - a.lng) * kx
    val py = (lat - a.lat) * ky
    val len = hypot(bx, by)
    val t = if (len == 0.0) 0.0 else max(0.0, min(1.0, (px * bx + py * by) / (len * len)))
    return Projection(j, t * len, len, hypot(px - t * bx, py - t * by))
  }

  fun alertText(left: Int): String =
    if (left == 1) "다음 정류장 ${plan.dest.name}에서 내리세요."
    else "${left}정거장 남았어요. ${plan.dest.name}에서 내리세요."

  fun speechText(left: Int): String =
    if (left == 1) "다음 정류장은 ${plan.dest.name}입니다. 내릴 준비하세요."
    else "${plan.dest.name} 정류장까지 ${COUNT_WORDS.getOrNull(left) ?: left} 정거장 남았습니다. 내릴 준비하세요."

  companion object {
    const val REACH_M = 60.0
    const val MAX_ACCURACY_M = 100.0
    const val LOOKAHEAD = 3
    const val SNAP_M = 50.0
    const val MAX_OFF_ROUTE_M = 200.0
    private val COUNT_WORDS = listOf("", "한", "두", "세")

    fun distanceM(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
      val rad = Math.PI / 180
      val dLat = (lat2 - lat1) * rad
      val dLng = (lng2 - lng1) * rad
      val a = sin(dLat / 2).let { it * it } +
        cos(lat1 * rad) * cos(lat2 * rad) * sin(dLng / 2).let { it * it }
      return 6371000 * 2 * asin(sqrt(a))
    }
  }
}
