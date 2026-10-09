package com.transitwidget.alight

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

/** Runs the cases shared with the TS and Swift trackers. */
class AlightTrackerTest {
  private val cases: JSONArray by lazy {
    // Gradle runs tests from android/app; the fixture lives at the repo root.
    val file = listOf("../../__tests__/fixtures/alight-trips.json", "__tests__/fixtures/alight-trips.json")
      .map(::File).first { it.exists() }
    JSONArray(file.readText())
  }

  @Test
  fun sharedFixtures() {
    for (i in 0 until cases.length()) {
      val c = cases.getJSONObject(i)
      val name = c.getString("name")
      val tracker = AlightTracker(TripPlan.parse(c.getJSONObject("plan")))
      val events = mutableListOf<String>()
      val passed = mutableListOf<Int>()
      tracker.dueEvents().forEach { events.add(describe(-1, it)) }
      val fixes = c.getJSONArray("fixes")
      for (f in 0 until fixes.length()) {
        val fix = fixes.getJSONArray(f)
        tracker.update(fix.getDouble(0), fix.getDouble(1), fix.getDouble(2))
          .forEach { events.add(describe(f, it)) }
        passed.add(tracker.passed)
      }
      val expected = c.getJSONObject("expected")
      val wantEvents = expected.getJSONArray("events").let { arr ->
        (0 until arr.length()).map {
          val e = arr.getJSONObject(it)
          if (e.getString("kind") == "arrived") "${e.getInt("fix")}:arrived"
          else "${e.getInt("fix")}:alert:${e.getInt("stopsLeft")}"
        }
      }
      val wantPassed = expected.getJSONArray("passed").let { arr -> (0 until arr.length()).map(arr::getInt) }
      assertEquals(name, wantEvents, events)
      assertEquals(name, wantPassed, passed)
    }
  }

  @Test
  fun wording() {
    val plan = TripPlan.parse(cases.getJSONObject(0).getJSONObject("plan"))
    val t = AlightTracker(plan)
    assertEquals("2정거장 남았어요. 정류장7에서 내리세요.", t.alertText(2))
    assertEquals("다음 정류장 정류장7에서 내리세요.", t.alertText(1))
    assertEquals("정류장7 정류장까지 두 정거장 남았습니다. 내릴 준비하세요.", t.speechText(2))
  }

  @Test
  fun planRoundTrips() {
    val plan = TripPlan.parse(cases.getJSONObject(0).getJSONObject("plan"))
    assertEquals(plan, TripPlan.parse(plan.toJson()))
  }

  private fun describe(fix: Int, e: AlightEvent) = when (e) {
    is AlightEvent.Alert -> "$fix:alert:${e.stopsLeft}"
    AlightEvent.Arrived -> "$fix:arrived"
  }
}
