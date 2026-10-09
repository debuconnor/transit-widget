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
    }
    struct Keys: Decodable {
      let seoulBus: String
      let seoulBike: String
    }
    let favorites: [Favorite]
    let keys: Keys
  }

  struct Row: Hashable {
    let title: String
    let detail: String
  }

  static func loadConfig() -> Config? {
    guard let json = UserDefaults(suiteName: appGroup)?.string(forKey: "config"),
          let data = json.data(using: .utf8)
    else { return nil }
    return try? JSONDecoder().decode(Config.self, from: data)
  }

  static func load() async -> [Row] {
    guard let config = loadConfig() else { return [] }
    let bikeIds = Set(config.favorites.filter { $0.kind == "bike" }.map(\.id))
    var bikeCounts: [String: Int]?
    if !bikeIds.isEmpty && !config.keys.seoulBike.isEmpty {
      bikeCounts = try? await fetchBikeCounts(key: config.keys.seoulBike, ids: bikeIds)
    }

    var rows: [Row] = []
    for fav in config.favorites {
      let detail: String
      if fav.kind == "bus" {
        if config.keys.seoulBus.isEmpty {
          detail = "샘플 · 401 5분 · 6411 곧 도착"
        } else {
          detail = (try? await fetchBusArrivals(key: config.keys.seoulBus, arsId: fav.id))
            ?? "불러오기 실패"
        }
      } else if config.keys.seoulBike.isEmpty {
        detail = "샘플 · 대여 가능 3대"
      } else {
        detail = bikeCounts?[fav.id].map { "대여 가능 \($0)대" } ?? "불러오기 실패"
      }
      rows.append(Row(title: fav.name, detail: detail))
    }
    return rows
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

  private static func fetchBusArrivals(key: String, arsId: String) async throws -> String {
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
    if headerCd == "4" { return "도착 정보 없음" }
    if headerCd != "0" { throw URLError(.cannotParseResponse) }
    let items = (json["msgBody"] as? [String: Any])?["itemList"] as? [[String: Any]] ?? []
    if items.isEmpty { return "도착 정보 없음" }
    return items
      .compactMap { item -> (String, String)? in
        guard let route = item["rtNm"] as? String, let msg = item["arrmsg1"] as? String
        else { return nil }
        return (route, msg)
      }
      .sorted { (parseArrivalMessage($0.1) ?? .max) < (parseArrivalMessage($1.1) ?? .max) }
      .prefix(3)
      .map { route, msg in
        switch parseArrivalMessage(msg) {
        case nil: return "\(route) \(msg)"
        case 0: return "\(route) 곧 도착"
        case let min?: return "\(route) \(min)분"
        }
      }
      .joined(separator: " · ")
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
