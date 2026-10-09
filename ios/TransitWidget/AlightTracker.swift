import Foundation

// 1:1 port of src/alight/tracker.ts. All three ports run the shared cases in
// __tests__/fixtures/alight-trips.json.

struct RouteStop: Codable, Equatable {
  let seq: Int
  let arsId: String
  let name: String
  let lat: Double
  let lng: Double
}

struct TripPlan: Codable, Equatable {
  let routeName: String
  let busRouteId: String
  let vehId: String
  let stops: [RouteStop]
  let alertBefore: Int
  let alsoOneBefore: Bool
  let vibrate: Bool
  let voice: Bool

  var dest: RouteStop { stops[stops.count - 1] }
}

enum AlightEvent: Equatable {
  case alert(stopsLeft: Int)
  case arrived
}

final class AlightTracker {
  static let reachM = 60.0
  static let maxAccuracyM = 100.0
  static let lookahead = 3
  static let snapM = 50.0
  static let maxOffRouteM = 200.0
  private static let countWords = ["", "한", "두", "세"]

  let plan: TripPlan
  private(set) var passed: Int
  private(set) var alerted: [Int]

  init(plan: TripPlan, passed: Int = 0, alerted: [Int] = []) {
    self.plan = plan
    self.passed = passed
    self.alerted = alerted
  }

  var stopsLeft: Int { plan.stops.count - 1 - passed }

  /// Alerts due now given the stops left; see dueEvents in tracker.ts.
  func dueEvents() -> [AlightEvent] {
    let left = stopsLeft
    if left <= 0 { return [.arrived] }
    var events: [AlightEvent] = []
    let marks = plan.alsoOneBefore ? [plan.alertBefore, 1] : [plan.alertBefore]
    for mark in marks where left <= mark && !alerted.contains(mark) {
      alerted.append(mark)
      if events.isEmpty { events.append(.alert(stopsLeft: left)) }
    }
    return events
  }

  /// Feeds one GPS fix and returns the events it caused.
  func update(lat: Double, lng: Double, accuracyM: Double) -> [AlightEvent] {
    if accuracyM > Self.maxAccuracyM || stopsLeft <= 0 { return [] }
    let stops = plan.stops
    var next = passed
    if Self.distanceM(lat, lng, stops[passed + 1].lat, stops[passed + 1].lng) <= Self.reachM {
      next += 1
    }
    let lastSeg = min(passed + Self.lookahead - 1, stops.count - 2)
    var best: (j: Int, along: Double, len: Double, off: Double)?
    if passed <= lastSeg {
      for j in passed...lastSeg {
        let p = Self.project(stops[j], stops[j + 1], lat, lng)
        if p.off <= Self.snapM {
          best = (j, p.along, p.len, p.off)
          break
        }
        if p.off <= Self.maxOffRouteM && (best == nil || p.off < best!.off) {
          best = (j, p.along, p.len, p.off)
        }
      }
    }
    if let b = best {
      next = max(next, b.along >= b.len - Self.reachM ? b.j + 1 : b.j)
    }
    if next == passed { return [] }
    passed = next
    return dueEvents()
  }

  func alertText(_ left: Int) -> String {
    left == 1
      ? "다음 정류장 \(plan.dest.name)에서 내리세요."
      : "\(left)정거장 남았어요. \(plan.dest.name)에서 내리세요."
  }

  func speechText(_ left: Int) -> String {
    if left == 1 { return "다음 정류장은 \(plan.dest.name)입니다. 내릴 준비하세요." }
    let count = left < Self.countWords.count ? Self.countWords[left] : String(left)
    return "\(plan.dest.name) 정류장까지 \(count) 정거장 남았습니다. 내릴 준비하세요."
  }

  static func distanceM(_ lat1: Double, _ lng1: Double, _ lat2: Double, _ lng2: Double) -> Double {
    let rad = Double.pi / 180
    let dLat = (lat2 - lat1) * rad
    let dLng = (lng2 - lng1) * rad
    let a = pow(sin(dLat / 2), 2) + cos(lat1 * rad) * cos(lat2 * rad) * pow(sin(dLng / 2), 2)
    return 6_371_000 * 2 * asin(sqrt(a))
  }

  private static func project(_ a: RouteStop, _ b: RouteStop, _ lat: Double, _ lng: Double)
    -> (along: Double, len: Double, off: Double)
  {
    let kx = 111_320 * cos(a.lat * Double.pi / 180)
    let ky = 111_320.0
    let bx = (b.lng - a.lng) * kx
    let by = (b.lat - a.lat) * ky
    let px = (lng - a.lng) * kx
    let py = (lat - a.lat) * ky
    let len = hypot(bx, by)
    let t = len == 0 ? 0 : max(0, min(1, (px * bx + py * by) / (len * len)))
    return (t * len, len, hypot(px - t * bx, py - t * by))
  }
}
