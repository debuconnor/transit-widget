import Foundation

/// Native copy of src/api/{bus,bike}.ts: widgets cannot run JS, so they call
/// the Seoul APIs directly. Keep the two in sync.
enum TransitAPI {
  /// group.$(APP_ID_PREFIX), written into Info.plist at build time.
  static let appGroup = Bundle.main.object(forInfoDictionaryKey: "AppGroup") as? String

  struct Config: Decodable {
    struct Favorite: Decodable {
      let kind: String
      let id: String
      let name: String
      /// Bus only: route numbers checked in the app.
      let routes: [String]?
    }
    struct Keys: Decodable {
      let seoulBus: String
      let seoulBike: String
    }
    let favorites: [Favorite]
    let keys: Keys
  }

  static let noRouteHint = "알려주길 원하는 버스를 선택해보세요."

  /// One bus at a stop: "401" + "3분", urgent (red) for "곧 도착" and under 5 minutes.
  struct Arrival: Hashable {
    let route: String
    let text: String
    let urgent: Bool
  }

  /// A favorite with its live data; same shape as Place in TransitApi.kt.
  struct Place: Hashable {
    let kind: String
    let id: String
    let name: String
    var routes: [String] = []
    var arrivals: [Arrival] = []
    var bikes: Int?
    var error: String?
    var sample = false

    var selected: [Arrival] { arrivals.filter { routes.contains($0.route) } }

    /// Why a bus stop shows no arrivals, or nil when it has some to show.
    var busNote: String? {
      if routes.isEmpty { return TransitAPI.noRouteHint }
      if let error { return error }
      if selected.isEmpty { return "도착 정보 없음" }
      return nil
    }
  }

  /// "102. 망원역 1번출구 앞" → "망원역 1번출구 앞", "강남역 (23285)" → "강남역".
  static func shortName(_ name: String) -> String {
    name.replacingOccurrences(of: #"^\d+\.\s*"#, with: "", options: .regularExpression)
      .replacingOccurrences(of: #"\s*\(\d+\)$"#, with: "", options: .regularExpression)
  }

  /// What a small widget can be set to, as (label, choice id). `single` lists
  /// each checked bus route instead of whole stops. Same as WidgetContent.options.
  static func options(single: Bool) -> [(label: String, id: String)] {
    (loadConfig()?.favorites ?? []).flatMap { fav -> [(label: String, id: String)] in
      let name = shortName(fav.name)
      if fav.kind == "bike" { return [("🚲 \(name)", "bike:\(fav.id)")] }
      if !single { return [("🚌 \(name)", "bus:\(fav.id)")] }
      return (fav.routes ?? []).map { ("🚌 \($0) · \(name)", "bus:\(fav.id):\($0)") }
    }
  }

  static func loadConfig() -> Config? {
    guard let json = UserDefaults(suiteName: appGroup)?.string(forKey: "config"),
          let data = json.data(using: .utf8)
    else { return nil }
    return try? JSONDecoder().decode(Config.self, from: data)
  }

  static func load() async -> [Place] {
    guard let config = loadConfig() else { return [] }
    let bikeIds = Set(config.favorites.filter { $0.kind == "bike" }.map(\.id))
    var bikeCounts: [String: Int]?
    if !bikeIds.isEmpty && !config.keys.seoulBike.isEmpty {
      bikeCounts = try? await fetchBikeCounts(key: config.keys.seoulBike, ids: bikeIds)
    }

    var places: [Place] = []
    for fav in config.favorites {
      var place = Place(kind: fav.kind, id: fav.id, name: fav.name)
      if fav.kind == "bus" {
        place.routes = fav.routes ?? []
        if config.keys.seoulBus.isEmpty {
          place.arrivals = place.routes.enumerated().map { i, route in
            arrival(route: route, msg: "\([2, 7, 12][i % 3])분후")
          }
          place.sample = true
        } else {
          do {
            if let arrivals = try await fetchBusArrivals(key: config.keys.seoulBus, arsId: fav.id) {
              place.arrivals = arrivals
            } else {
              place.error = "도착 정보 없음"
            }
          } catch {
            place.error = "불러오기 실패"
          }
        }
      } else if config.keys.seoulBike.isEmpty {
        place.bikes = 3
        place.sample = true
      } else if let count = bikeCounts?[fav.id] {
        place.bikes = count
      } else {
        place.error = "불러오기 실패"
      }
      places.append(place)
    }
    return places
  }

  /// Same rules as parseArrivalMessage in src/api/bus.ts.
  static func parseArrivalMessage(_ msg: String) -> Int? {
    if msg.contains("곧 도착") { return 0 }
    guard let regex = try? NSRegularExpression(pattern: #"(?:(\d+)분)?(?:(\d+)초)?후"#),
          let m = regex.firstMatch(in: msg, range: NSRange(msg.startIndex..., in: msg))
    else { return nil }
    let minutes = Range(m.range(at: 1), in: msg).map { String(msg[$0]) }
    let seconds = Range(m.range(at: 2), in: msg).map { String(msg[$0]) }
    if minutes == nil && seconds == nil { return nil }
    return minutes.flatMap(Int.init) ?? 0
  }

  private static func getJSON(_ url: URL) async throws -> [String: Any] {
    var request = URLRequest(url: url)
    request.timeoutInterval = 5
    let (data, response) = try await URLSession.shared.data(for: request)
    // An invalid bus key comes back as HTTP 401 with a JSON body.
    if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
      throw URLError(.badServerResponse)
    }
    return (try JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
  }

  static func arrival(route: String, msg: String) -> Arrival {
    let min = parseArrivalMessage(msg)
    let text = min.map { $0 == 0 ? "곧 도착" : "\($0)분" } ?? msg
    return Arrival(route: route, text: text, urgent: min.map { $0 < 5 } ?? false)
  }

  /// Every route at the stop, soonest first; nil when the API has no result.
  private static func fetchBusArrivals(key: String, arsId: String) async throws -> [Arrival]? {
    var comps = URLComponents(string: "http://ws.bus.go.kr/api/rest/stationinfo/getStationByUid")!
    comps.queryItems = [
      URLQueryItem(name: "serviceKey", value: key),
      URLQueryItem(name: "arsId", value: arsId),
      URLQueryItem(name: "resultType", value: "json"),
    ]
    // URLComponents leaves "+" unescaped, which data.go.kr keys can contain.
    comps.percentEncodedQuery = comps.percentEncodedQuery?
      .replacingOccurrences(of: "+", with: "%2B")
    let json = try await getJSON(comps.url!)
    // headerCd "4" means no result; anything else non-zero is an error.
    let headerCd = (json["msgHeader"] as? [String: Any])?["headerCd"] as? String
    if headerCd == "4" { return nil }
    if headerCd != "0" { throw URLError(.cannotParseResponse) }
    guard let items = (json["msgBody"] as? [String: Any])?["itemList"] as? [[String: Any]]
    else { return nil }
    return items
      .compactMap { item -> (String, String)? in
        guard let route = item["rtNm"] as? String, let msg = item["arrmsg1"] as? String
        else { return nil }
        return (route, msg)
      }
      .sorted { (parseArrivalMessage($0.1) ?? .max) < (parseArrivalMessage($1.1) ?? .max) }
      .map { arrival(route: $0.0, msg: $0.1) }
  }

  private static func fetchBikeCounts(key: String, ids: Set<String>) async throws -> [String: Int] {
    let page = 1000
    var found: [String: Int] = [:]
    var start = 1
    // Stop paging once every wanted station is found.
    while found.count < ids.count {
      let url = URL(string: "http://openapi.seoul.go.kr:8088/\(key)/json/bikeList/\(start)/\(start + page - 1)/")!
      let json = try await getJSON(url)
      guard let rows = (json["rentBikeStatus"] as? [String: Any])?["row"] as? [[String: Any]]
      else { break }
      for row in rows {
        if let id = row["stationId"] as? String, ids.contains(id),
           let count = (row["parkingBikeTotCnt"] as? String).flatMap(Int.init) {
          found[id] = count
        }
      }
      if rows.count < page { break }
      start += page
    }
    return found
  }
}
