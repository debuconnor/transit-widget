package com.transitwidget.widget

import com.sun.net.httpserver.HttpServer
import java.net.InetSocketAddress
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

/**
 * Runs TransitApi.load against canned Seoul API responses. The APIs are plain
 * HTTP, so a local server set as the JVM's HTTP proxy answers every request.
 */
class TransitApiFixtureTest {
  private lateinit var server: HttpServer
  private val requests = mutableListOf<String>()
  private var respond: (String) -> Pair<Int, String> = { 404 to "" }

  @Before
  fun startProxy() {
    server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    server.createContext("/") { ex ->
      val url = ex.requestURI.toString()
      requests += url
      val (status, body) = respond(url)
      val bytes = body.toByteArray()
      ex.sendResponseHeaders(status, bytes.size.toLong().coerceAtLeast(1))
      ex.responseBody.use { it.write(bytes) }
    }
    server.start()
    System.setProperty("http.proxyHost", "127.0.0.1")
    System.setProperty("http.proxyPort", server.address.port.toString())
    System.setProperty("http.nonProxyHosts", "")
  }

  @After
  fun stopProxy() {
    server.stop(0)
    System.clearProperty("http.proxyHost")
    System.clearProperty("http.proxyPort")
  }

  private fun config(vararg favs: String) = """
    {"favorites":[${favs.joinToString(",")}],
     "keys":{"seoulBus":"bus+key/=","seoulBike":"bikekey"}}
  """

  private val bus = """{"kind":"bus","id":"23285","name":"강남역","routes":["401","146"]}"""
  private val stop = Place("bus", "23285", "강남역", listOf("401", "146"))
  private fun bike(id: String) = """{"kind":"bike","id":"$id","name":"$id"}"""

  private fun busBody(headerCd: String, items: String?) =
    """{"comMsgHeader":{},"msgHeader":{"headerCd":"$headerCd","headerMsg":"msg"},
        "msgBody":{"itemList":$items}}"""

  @Test
  fun busArrivalsSortedAndFormatted() {
    respond = {
      200 to busBody(
        "0",
        """[
          {"rtNm":"146","arrmsg1":"운행종료","arrmsg2":"운행종료"},
          {"rtNm":"401","arrmsg1":"3분12초후[2번째 전]","arrmsg2":"12분후[5번째 전]"},
          {"rtNm":"6411","arrmsg1":"곧 도착","arrmsg2":"8분후[4번째 전]"},
          {"rtNm":"740","arrmsg1":"출발대기","arrmsg2":"출발대기"}
        ]""",
      )
    }
    assertEquals(
      listOf(
        stop.copy(
          arrivals = listOf(
            Arrival("6411", "곧 도착", true),
            Arrival("401", "3분", true),
            Arrival("146", "운행종료", false),
            Arrival("740", "출발대기", false),
          ),
        ),
      ),
      TransitApi.load(config(bus)),
    )
    // The key is encoded the same way as encodeURIComponent in src/api/bus.ts.
    assertEquals(
      "http://ws.bus.go.kr/api/rest/stationinfo/getStationByUid" +
        "?serviceKey=bus%2Bkey%2F%3D&arsId=23285&resultType=json",
      requests.single(),
    )
  }

  @Test
  fun busNoResultHeader() {
    respond = { 200 to busBody("4", "null") }
    assertEquals(listOf(stop.copy(error = "도착 정보 없음")), TransitApi.load(config(bus)))
  }

  @Test
  fun busErrorHeaderIsAFailure() {
    respond = { 200 to busBody("7", "null") }
    assertEquals(listOf(stop.copy(error = "불러오기 실패")), TransitApi.load(config(bus)))
  }

  @Test
  fun busInvalidKeyIsAFailure() {
    // What ws.bus.go.kr answers today for an unregistered key.
    respond = { 401 to """{"error":"Unauthorized","message":"유효하지 않은 서비스키입니다","status":401}""" }
    assertEquals(listOf(stop.copy(error = "불러오기 실패")), TransitApi.load(config(bus)))
  }

  private fun bikePage(vararg rows: Pair<String, String>) =
    """{"rentBikeStatus":{"list_total_count":${rows.size},
        "RESULT":{"CODE":"INFO-000","MESSAGE":"정상 처리되었습니다."},
        "row":[${rows.joinToString(",") { (id, n) ->
          """{"stationId":"$id","stationName":"$id","parkingBikeTotCnt":"$n"}"""
        }}]}}"""

  @Test
  fun bikePagesUntilFoundAndStopsOnInfo200() {
    val page1 = (1..1000).map { "ST-$it" to "1" }.toTypedArray()
    respond = { url ->
      200 to when {
        url.endsWith("/1/1000/") -> bikePage(*page1)
        url.endsWith("/1001/2000/") -> bikePage("ST-1500" to "7")
        else -> """{"CODE":"INFO-200","MESSAGE":"해당하는 데이터가 없습니다."}"""
      }
    }
    assertEquals(
      listOf(Place("bike", "ST-4", "ST-4", bikes = 1), Place("bike", "ST-1500", "ST-1500", bikes = 7)),
      TransitApi.load(config(bike("ST-4"), bike("ST-1500"))),
    )
    assertEquals(2, requests.size)

    // A station missing from every page stops at the INFO-200 page.
    requests.clear()
    assertEquals(
      listOf(Place("bike", "ST-9999", "ST-9999", error = "불러오기 실패")),
      TransitApi.load(config(bike("ST-9999"))),
    )
    assertEquals(2, requests.size)
  }

  @Test
  fun bikeInvalidKeyIsAFailure() {
    respond = { 200 to """{"RESULT":{"CODE":"INFO-100","MESSAGE":"인증키가 유효하지 않습니다."}}""" }
    assertEquals(listOf(Place("bike", "ST-4", "ST-4", error = "불러오기 실패")), TransitApi.load(config(bike("ST-4"))))
  }

  @Test
  fun bikeXmlErrorIsAFailure() {
    respond = { 200 to "<RESULT><CODE>INFO-100</CODE><MESSAGE><![CDATA[인증키가 유효하지 않습니다.]]></MESSAGE></RESULT>" }
    assertEquals(listOf(Place("bike", "ST-4", "ST-4", error = "불러오기 실패")), TransitApi.load(config(bike("ST-4"))))
  }
}
