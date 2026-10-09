package com.transitwidget.widget

import org.junit.Assert.assertEquals
import org.junit.Test

class TransitApiTest {

  // Same cases as __tests__/bus.test.ts so the JS and widget parsers stay in sync.
  @Test
  fun parseArrivalMessage() {
    val cases = mapOf(
      "3분12초후[2번째 전]" to 3,
      "12분후[5번째 전]" to 12,
      "45초후[1번째 전]" to 0,
      "곧 도착" to 0,
      "운행종료" to null,
      "출발대기" to null,
      "" to null,
    )
    cases.forEach { (msg, expected) -> assertEquals(msg, expected, TransitApi.parseArrivalMessage(msg)) }
  }

  @Test
  fun loadUsesSamplesWithoutKeys() {
    val config = """
      {"favorites":[
        {"kind":"bus","id":"23285","name":"강남역","routes":["401","6411"]},
        {"kind":"bike","id":"ST-4","name":"102. 망원역 1번출구 앞"}
      ],"keys":{"seoulBus":"","seoulBike":""}}
    """
    assertEquals(
      listOf(
        Place(
          "bus", "23285", "강남역", listOf("401", "6411"),
          listOf(Arrival("401", "2분", true), Arrival("6411", "7분", false)), sample = true,
        ),
        Place("bike", "ST-4", "102. 망원역 1번출구 앞", bikes = 3, sample = true),
      ),
      TransitApi.load(config),
    )
  }

  // "곧 도착" and under 5 minutes are red; ETA-less messages never are.
  @Test
  fun arrivalUrgency() {
    assertEquals(Arrival("1", "곧 도착", true), TransitApi.arrival("1", "곧 도착"))
    assertEquals(Arrival("1", "4분", true), TransitApi.arrival("1", "4분59초후[2번째 전]"))
    assertEquals(Arrival("1", "5분", false), TransitApi.arrival("1", "5분후[3번째 전]"))
    assertEquals(Arrival("1", "운행종료", false), TransitApi.arrival("1", "운행종료"))
  }

  @Test
  fun busNoteWhenNothingChecked() {
    val stop = Place("bus", "1", "강남역", arrivals = listOf(Arrival("401", "3분", true)))
    assertEquals(NO_ROUTE_HINT, WidgetContent.busNote(stop))
    assertEquals(null, WidgetContent.busNote(stop.copy(routes = listOf("401"))))
    assertEquals("도착 정보 없음", WidgetContent.busNote(stop.copy(routes = listOf("146"))))
  }

  @Test
  fun widePick() {
    val places = listOf(
      Place("bus", "1", "A"), Place("bus", "2", "B"),
      Place("bike", "ST-1", "C"), Place("bike", "ST-2", "D"),
    )
    assertEquals("2", WidgetContent.pick(places, "bus:2;bike:ST-2", "bus")?.id)
    assertEquals("ST-2", WidgetContent.pick(places, "bus:2;bike:ST-2", "bike")?.id)
    // Nothing picked, or the pick was removed in the app: first of that kind.
    assertEquals("1", WidgetContent.pick(places, null, "bus")?.id)
    assertEquals("ST-1", WidgetContent.pick(places, "bus:9;bike:ST-9", "bike")?.id)
    assertEquals(null, WidgetContent.pick(places.take(2), "bus:2", "bike"))
  }

  @Test
  fun shortName() {
    assertEquals("망원역 1번출구 앞", WidgetContent.shortName("102. 망원역 1번출구 앞"))
    assertEquals("강남역", WidgetContent.shortName("강남역 (23285)"))
  }

  @Test
  fun configOptions() {
    val config = """
      {"favorites":[
        {"kind":"bus","id":"23285","name":"강남역 (23285)","routes":["401","6411"]},
        {"kind":"bus","id":"14014","name":"망원역 (14014)"},
        {"kind":"bike","id":"ST-4","name":"102. 망원역 1번출구 앞"}
      ],"keys":{"seoulBus":"","seoulBike":""}}
    """
    assertEquals(
      listOf("🚌 강남역" to "bus:23285", "🚌 망원역" to "bus:14014", "🚲 망원역 1번출구 앞" to "bike:ST-4"),
      WidgetContent.options(config, single = false),
    )
    assertEquals(
      listOf(
        "🚌 401 · 강남역" to "bus:23285:401",
        "🚌 6411 · 강남역" to "bus:23285:6411",
        "🚲 망원역 1번출구 앞" to "bike:ST-4",
      ),
      WidgetContent.options(config, single = true),
    )
  }

  @Test
  fun loadWithoutConfigIsEmpty() {
    assertEquals(emptyList<Place>(), TransitApi.load(null))
  }
}
