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
        {"kind":"bus","id":"23285","name":"강남역"},
        {"kind":"bike","id":"ST-4","name":"102. 망원역 1번출구 앞"}
      ],"keys":{"seoulBus":"","seoulBike":""}}
    """
    assertEquals(
      listOf(
        WidgetRow("강남역", "샘플 · 401 5분 · 6411 곧 도착"),
        WidgetRow("102. 망원역 1번출구 앞", "샘플 · 대여 가능 3대"),
      ),
      TransitApi.load(config),
    )
  }

  @Test
  fun loadWithoutConfigIsEmpty() {
    assertEquals(emptyList<WidgetRow>(), TransitApi.load(null))
  }
}
