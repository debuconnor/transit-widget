package com.transitwidget.widget

import org.json.JSONObject

/** Text rules shared by the widget sizes; plain Kotlin so JVM tests cover them. */
object WidgetContent {

  /** Why a bus stop shows no arrivals, or null when it has some to show. */
  fun busNote(place: Place): String? = when {
    place.routes.isEmpty() -> NO_ROUTE_HINT
    place.error != null -> place.error
    place.selected.isEmpty() -> "도착 정보 없음"
    else -> null
  }

  /** "102. 망원역 1번출구 앞" → "망원역 1번출구 앞", "강남역 (23285)" → "강남역". */
  fun shortName(name: String) =
    name.replace(Regex("""^\d+\.\s*"""), "").replace(Regex("""\s*\(\d+\)$"""), "")

  /**
   * The place of `kind` a 4x2 widget was set to ("bus:<arsId>;bike:<id>"),
   * or the first one of that kind when nothing was picked or it was removed.
   */
  fun pick(places: List<Place>, choice: String?, kind: String): Place? {
    val id = choice?.split(";")?.map { it.split(":") }?.firstOrNull { it[0] == kind }?.getOrNull(1)
    return places.firstOrNull { it.kind == kind && it.id == id } ?: places.firstOrNull { it.kind == kind }
  }

  /**
   * What WidgetConfigActivity offers, as (label, choice) pairs. 2x2 offers
   * every stop and station; 1x1 offers each checked bus route and each station.
   */
  fun options(configJson: String?, single: Boolean): List<Pair<String, String>> {
    val favs = configJson?.let { JSONObject(it).optJSONArray("favorites") } ?: return emptyList()
    return (0 until favs.length()).map { favs.getJSONObject(it) }.flatMap { fav ->
      val kind = fav.getString("kind")
      val id = fav.getString("id")
      val name = shortName(fav.getString("name"))
      when {
        kind == "bike" -> listOf("🚲 $name" to "bike:$id")
        !single -> listOf("🚌 $name" to "bus:$id")
        else -> fav.optJSONArray("routes")
          ?.let { r -> (0 until r.length()).map { r.getString(it) } }.orEmpty()
          .map { route -> "🚌 $route · $name" to "bus:$id:$route" }
      }
    }
  }
}
