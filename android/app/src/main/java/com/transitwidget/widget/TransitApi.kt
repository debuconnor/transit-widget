package com.transitwidget.widget

import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import org.json.JSONObject

data class WidgetRow(val title: String, val detail: String)

/**
 * Native copy of src/api/{bus,bike}.ts: widgets cannot run JS, so they call
 * the Seoul APIs directly. Keep the two in sync.
 */
object TransitApi {
  private const val PAGE = 1000

  fun load(configJson: String?): List<WidgetRow> {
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
      val id = fav.getString("id")
      val name = fav.getString("name")
      val detail = when (fav.getString("kind")) {
        "bus" ->
          if (busKey.isEmpty()) "샘플 · 401 5분 · 6411 곧 도착"
          else runCatching { busArrivals(busKey, id) }.getOrElse { "불러오기 실패" }
        else ->
          if (bikeKey.isEmpty()) "샘플 · 대여 가능 3대"
          else bikeCounts?.get(id)?.let { "대여 가능 ${it}대" } ?: "불러오기 실패"
      }
      WidgetRow(name, detail)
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

  private fun busArrivals(key: String, arsId: String): String {
    val res = get(
      "http://ws.bus.go.kr/api/rest/stationinfo/getStationByUid" +
        "?serviceKey=${URLEncoder.encode(key, "UTF-8")}&arsId=$arsId&resultType=json"
    )
    // headerCd "4" means no result; anything else non-zero is an error.
    when (res.optJSONObject("msgHeader")?.optString("headerCd")) {
      "0" -> {}
      "4" -> return "도착 정보 없음"
      else -> throw IllegalStateException("Bus API error")
    }
    val items = res.optJSONObject("msgBody")?.optJSONArray("itemList") ?: return "도착 정보 없음"
    return (0 until items.length()).map { items.getJSONObject(it) }
      .map { it.getString("rtNm") to it.getString("arrmsg1") }
      .sortedBy { parseArrivalMessage(it.second) ?: Int.MAX_VALUE }
      .take(3)
      .joinToString(" · ") { (route, msg) ->
        val min = parseArrivalMessage(msg)
        "$route ${if (min == null) msg else if (min == 0) "곧 도착" else "${min}분"}"
      }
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
