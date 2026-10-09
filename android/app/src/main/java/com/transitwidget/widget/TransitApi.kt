package com.transitwidget.widget

import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import org.json.JSONObject

/** One bus at a stop: "401" + "3분", urgent (red) for "곧 도착" and under 5 minutes. */
data class Arrival(val route: String, val text: String, val urgent: Boolean)

/**
 * A favorite with its live data. For a bus stop, `arrivals` holds every route
 * at the stop and `routes` the ones checked in the app; `error` replaces the
 * data when there is none ("불러오기 실패", "도착 정보 없음").
 */
data class Place(
  val kind: String,
  val id: String,
  val name: String,
  val routes: List<String> = emptyList(),
  val arrivals: List<Arrival> = emptyList(),
  val bikes: Int? = null,
  val error: String? = null,
  val sample: Boolean = false,
) {
  val selected get() = arrivals.filter { it.route in routes }
}

const val NO_ROUTE_HINT = "알려주길 원하는 버스를 선택해보세요."

/**
 * Native copy of src/api/{bus,bike}.ts: widgets cannot run JS, so they call
 * the Seoul APIs directly. Keep the two in sync.
 */
object TransitApi {
  private const val PAGE = 1000
  private const val FAILED = "불러오기 실패"
  private const val NO_ARRIVALS = "도착 정보 없음"

  fun load(configJson: String?): List<Place> {
    if (configJson == null) return emptyList()
    val config = JSONObject(configJson)
    val keys = config.getJSONObject("keys")
    val busKey = keys.optString("seoulBus")
    val bikeKey = keys.optString("seoulBike")
    val favs = config.getJSONArray("favorites")

    val bikeIds = (0 until favs.length()).map { favs.getJSONObject(it) }
      .filter { it.getString("kind") == "bike" }.map { it.getString("id") }.toSet()
    val bikeCounts = if (bikeIds.isEmpty() || bikeKey.isEmpty()) emptyMap()
      else runCatching { bikeCounts(bikeKey, bikeIds) }.getOrNull()

    return (0 until favs.length()).map { i ->
      val fav = favs.getJSONObject(i)
      val kind = fav.getString("kind")
      val id = fav.getString("id")
      val name = fav.getString("name")
      if (kind == "bus") {
        val routes = fav.optJSONArray("routes")
          ?.let { r -> (0 until r.length()).map { r.getString(it) } } ?: emptyList()
        val place = Place(kind, id, name, routes)
        when {
          busKey.isEmpty() -> place.copy(arrivals = sampleArrivals(routes), sample = true)
          else -> runCatching { busArrivals(busKey, id) }.fold(
            { if (it == null) place.copy(error = NO_ARRIVALS) else place.copy(arrivals = it) },
            { place.copy(error = FAILED) },
          )
        }
      } else {
        val place = Place(kind, id, name)
        when {
          bikeKey.isEmpty() -> place.copy(bikes = 3, sample = true)
          else -> bikeCounts?.get(id)?.let { place.copy(bikes = it) } ?: place.copy(error = FAILED)
        }
      }
    }
  }

  private fun get(url: String): JSONObject {
    val conn = URL(url).openConnection() as HttpURLConnection
    conn.connectTimeout = 4000
    conn.readTimeout = 4000
    return try {
      JSONObject(conn.inputStream.bufferedReader().readText())
    } finally {
      conn.disconnect()
    }
  }

  /** Same rules as parseArrivalMessage in src/api/bus.ts. */
  fun parseArrivalMessage(msg: String): Int? {
    if (msg.contains("곧 도착")) return 0
    val m = Regex("""(?:(\d+)분)?(?:(\d+)초)?후""").find(msg) ?: return null
    if (m.groupValues[1].isEmpty() && m.groupValues[2].isEmpty()) return null
    return m.groupValues[1].toIntOrNull() ?: 0
  }

  fun arrival(route: String, msg: String): Arrival {
    val min = parseArrivalMessage(msg)
    val text = if (min == null) msg else if (min == 0) "곧 도착" else "${min}분"
    return Arrival(route, text, min != null && min < 5)
  }

  private fun sampleArrivals(routes: List<String>) =
    routes.mapIndexed { i, route -> arrival(route, "${listOf(2, 7, 12)[i % 3]}분후") }

  /** Every route at the stop, soonest first; null when the API has no result. */
  private fun busArrivals(key: String, arsId: String): List<Arrival>? {
    val res = get(
      "http://ws.bus.go.kr/api/rest/stationinfo/getStationByUid" +
        "?serviceKey=${URLEncoder.encode(key, "UTF-8")}&arsId=$arsId&resultType=json"
    )
    // headerCd "4" means no result; anything else non-zero is an error.
    when (res.optJSONObject("msgHeader")?.optString("headerCd")) {
      "0" -> {}
      "4" -> return null
      else -> throw IllegalStateException("Bus API error")
    }
    val items = res.optJSONObject("msgBody")?.optJSONArray("itemList") ?: return null
    return (0 until items.length()).map { items.getJSONObject(it) }
      .map { it.getString("rtNm") to it.getString("arrmsg1") }
      .sortedBy { parseArrivalMessage(it.second) ?: Int.MAX_VALUE }
      .map { (route, msg) -> arrival(route, msg) }
  }

  private fun bikeCounts(key: String, ids: Set<String>): Map<String, Int> {
    val found = mutableMapOf<String, Int>()
    var start = 1
    // Stop paging once every wanted station is found.
    while (found.size < ids.size) {
      val res = get("http://openapi.seoul.go.kr:8088/$key/json/bikeList/$start/${start + PAGE - 1}/")
      val rows = res.optJSONObject("rentBikeStatus")?.optJSONArray("row") ?: break
      for (i in 0 until rows.length()) {
        val row = rows.getJSONObject(i)
        val id = row.getString("stationId")
        if (id in ids) found[id] = row.getString("parkingBikeTotCnt").toInt()
      }
      if (rows.length() < PAGE) break
      start += PAGE
    }
    return found
  }
}
