import AppIntents
import SwiftUI
import WidgetKit

// Three widgets, matching the Android sizes:
//   medium (4x2): one stop on the left, one 따릉이 station on the right
//   small  (2x2): one stop or station, picked in the widget's settings
//   small + lock-screen circle: one bus or one station (iOS has no 1x1 home widget)

struct TransitEntry: TimelineEntry {
  let date: Date
  let places: [TransitAPI.Place]
  var choice: String?

  var sample: Bool { places.contains { $0.sample } }

  /// The medium widget's pick of `kind` ("bus:<arsId>;bike:<id>"), or the first
  /// of that kind when nothing was picked or it was removed. Same as WidgetContent.pick.
  func pick(_ kind: String) -> TransitAPI.Place? {
    let id = choice?.split(separator: ";").map { $0.split(separator: ":").map(String.init) }
      .first { $0.first == kind }?.dropFirst().first
    return places.first { $0.kind == kind && $0.id == id } ?? places.first { $0.kind == kind }
  }

  /// The picked place, or the first one that fits when the pick was removed in the app.
  func place(kinds: Set<String> = ["bus", "bike"]) -> TransitAPI.Place? {
    let parts = choice?.split(separator: ":").map(String.init) ?? []
    return places.first { parts.count >= 2 && $0.kind == parts[0] && $0.id == parts[1] }
      ?? places.first { kinds.contains($0.kind) }
  }
}

private let sampleEntry = TransitEntry(date: Date(), places: [
  .init(kind: "bus", id: "23285", name: "강남역", routes: ["401", "6411"],
        arrivals: [TransitAPI.arrival(route: "6411", msg: "곧 도착"),
                   TransitAPI.arrival(route: "401", msg: "7분후")]),
  .init(kind: "bike", id: "ST-4", name: "102. 망원역 1번출구 앞", bikes: 7),
])

// WidgetKit throttles refreshes (roughly 40-70 per day), so ask for 10 minutes;
// the ↻ button and opening the app reload right away.
private func nextRefresh() -> Date {
  Calendar.current.date(byAdding: .minute, value: 10, to: Date())!
}

/// Reloads the widgets when the ↻ button is tapped (interactive widgets, iOS 17).
struct RefreshIntent: AppIntent {
  static var title: LocalizedStringResource = "새로고침"
  func perform() async throws -> some IntentResult { .result() }
}

private struct RefreshButton: View {
  var body: some View {
    Button(intent: RefreshIntent()) {
      Image(systemName: "arrow.clockwise").font(.caption).foregroundColor(.blue)
    }
    .buttonStyle(.plain)
  }
}

private struct ArrivalLine: View {
  let arrival: TransitAPI.Arrival
  var body: some View {
    HStack {
      Text(arrival.route).font(.caption).lineLimit(1)
      Spacer(minLength: 4)
      Text(arrival.text).font(.caption).bold()
        .foregroundColor(arrival.urgent ? .red : .primary)
    }
  }
}

private struct BusLines: View {
  let place: TransitAPI.Place
  let limit: Int
  var body: some View {
    if let note = place.busNote {
      Text(note).font(.caption2).foregroundColor(.blue)
    } else {
      ForEach(place.selected.prefix(limit), id: \.self) { ArrivalLine(arrival: $0) }
    }
  }
}

private func updatedText(_ entry: TransitEntry) -> some View {
  (Text(entry.date, style: .time) + Text(entry.sample ? " 기준 · 샘플" : " 기준"))
    .font(.system(size: 9)).foregroundColor(.secondary)
}

// MARK: - Medium (4x2)

struct WideWidgetView: View {
  let entry: TransitEntry

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack {
        updatedText(entry)
        Spacer()
        RefreshButton()
      }
      HStack(alignment: .top, spacing: 8) {
        VStack(alignment: .leading, spacing: 2) {
          if let stop = entry.pick("bus") {
            Text("🚌 " + TransitAPI.shortName(stop.name)).font(.caption2).bold()
              .foregroundColor(.secondary).lineLimit(1)
            BusLines(place: stop, limit: 4)
          } else {
            Text("앱에서 버스 정류장을 추가하세요").font(.caption2).foregroundColor(.blue)
          }
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
        Divider()
        VStack(alignment: .leading, spacing: 2) {
          if let station = entry.pick("bike") {
            Text("🚲 " + TransitAPI.shortName(station.name)).font(.caption2).bold()
              .foregroundColor(.secondary).lineLimit(1)
            Text(station.bikes.map { "\($0)대" } ?? "실패")
              .font(.system(size: 30, weight: .bold)).frame(maxWidth: .infinity)
          } else {
            Text("앱에서 따릉이 대여소를 추가하세요").font(.caption2).foregroundColor(.blue)
          }
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
      }
      Spacer(minLength: 0)
    }
    .containerBackground(.background, for: .widget)
  }
}

struct TransitHomeWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(
      kind: "TransitHomeWidget", intent: WideIntent.self,
      provider: ChoiceProvider<WideIntent> { intent in
        [intent.stop?.id, intent.station?.id].compactMap { $0 }.joined(separator: ";")
      }
    ) { entry in
      WideWidgetView(entry: entry)
    }
    .configurationDisplayName("버스 + 따릉이")
    .description("왼쪽은 버스 정류소 하나, 오른쪽은 따릉이 대여소 하나. 위젯을 길게 눌러 편집에서 고르세요.")
    .supportedFamilies([.systemMedium])
  }
}

// MARK: - Settings shared by the small widgets

/// One option in a small widget's settings: "bus:<arsId>", "bus:<arsId>:<route>" or "bike:<id>".
struct PlaceEntity: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "정류소 / 대여소"
  static var defaultQuery = PlaceQuery()
  let id: String
  let label: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(label)") }
}

struct PlaceQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [PlaceEntity] {
    TransitAPI.options(single: false).filter { identifiers.contains($0.id) }
      .map { PlaceEntity(id: $0.id, label: $0.label) }
  }
  func suggestedEntities() async throws -> [PlaceEntity] {
    TransitAPI.options(single: false).map { PlaceEntity(id: $0.id, label: $0.label) }
  }
}

struct SingleEntity: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation = "버스 / 대여소"
  static var defaultQuery = SingleQuery()
  let id: String
  let label: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(label)") }
}

struct SingleQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [SingleEntity] {
    TransitAPI.options(single: true).filter { identifiers.contains($0.id) }
      .map { SingleEntity(id: $0.id, label: $0.label) }
  }
  func suggestedEntities() async throws -> [SingleEntity] {
    TransitAPI.options(single: true).map { SingleEntity(id: $0.id, label: $0.label) }
  }
}

struct PlaceIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "정류소 / 대여소 선택"
  @Parameter(title: "정류소 / 대여소") var place: PlaceEntity?
}

struct StopOptions: DynamicOptionsProvider {
  func results() async throws -> [PlaceEntity] {
    TransitAPI.options(single: false).filter { $0.id.hasPrefix("bus:") }
      .map { PlaceEntity(id: $0.id, label: $0.label) }
  }
}

struct StationOptions: DynamicOptionsProvider {
  func results() async throws -> [PlaceEntity] {
    TransitAPI.options(single: false).filter { $0.id.hasPrefix("bike:") }
      .map { PlaceEntity(id: $0.id, label: $0.label) }
  }
}

struct WideIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "정류소 + 대여소 선택"
  @Parameter(title: "버스 정류소", optionsProvider: StopOptions()) var stop: PlaceEntity?
  @Parameter(title: "따릉이 대여소", optionsProvider: StationOptions()) var station: PlaceEntity?
}

struct SingleIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "버스 / 대여소 선택"
  @Parameter(title: "버스 / 대여소") var item: SingleEntity?
}

struct ChoiceProvider<Intent: WidgetConfigurationIntent>: AppIntentTimelineProvider {
  let choice: (Intent) -> String?

  func placeholder(in context: Context) -> TransitEntry { sampleEntry }

  func snapshot(for configuration: Intent, in context: Context) async -> TransitEntry {
    var entry = sampleEntry
    entry.choice = choice(configuration)
    return entry
  }

  func timeline(for configuration: Intent, in context: Context) async -> Timeline<TransitEntry> {
    let entry = TransitEntry(date: Date(), places: await TransitAPI.load(), choice: choice(configuration))
    return Timeline(entries: [entry], policy: .after(nextRefresh()))
  }
}

// MARK: - Small (2x2): one stop or station

struct PlaceWidgetView: View {
  let entry: TransitEntry

  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      if let place = entry.place() {
        HStack {
          Text((place.kind == "bus" ? "🚌 " : "🚲 ") + TransitAPI.shortName(place.name))
            .font(.caption).bold().lineLimit(1)
          Spacer(minLength: 2)
          RefreshButton()
        }
        if place.kind == "bus" {
          BusLines(place: place, limit: 4)
          Spacer(minLength: 0)
        } else {
          Spacer(minLength: 0)
          Text(place.bikes.map { "\($0)대" } ?? "실패")
            .font(.system(size: 34, weight: .bold)).frame(maxWidth: .infinity)
          Spacer(minLength: 0)
        }
      } else {
        Text("앱에서 정류장/대여소를 추가하세요").font(.caption2).foregroundColor(.blue)
        Spacer(minLength: 0)
      }
      updatedText(entry)
    }
    .containerBackground(.background, for: .widget)
  }
}

struct PlaceWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(
      kind: "PlaceWidget", intent: PlaceIntent.self,
      provider: ChoiceProvider<PlaceIntent> { $0.place?.id }
    ) { entry in
      PlaceWidgetView(entry: entry)
    }
    .configurationDisplayName("정류소 / 대여소")
    .description("정류소 하나 또는 대여소 하나. 위젯을 길게 눌러 편집에서 고르세요.")
    .supportedFamilies([.systemSmall])
  }
}

// MARK: - One bus or one station (small + lock-screen circle)

struct SingleWidgetView: View {
  @Environment(\.widgetFamily) var family
  let entry: TransitEntry

  var body: some View {
    let parts = entry.choice?.split(separator: ":").map(String.init) ?? []
    let place = entry.places.first { parts.count >= 2 && $0.kind == parts[0] && $0.id == parts[1] }
    let (label, value, urgent) = Self.content(place: place, route: parts.count > 2 ? parts[2] : nil)

    Button(intent: RefreshIntent()) {
      VStack(spacing: family == .accessoryCircular ? 0 : 4) {
        Text(label).font(family == .accessoryCircular ? .caption2 : .headline).lineLimit(1)
        Text(value)
          .font(.system(size: family == .accessoryCircular ? 14 : 30, weight: .bold))
          .minimumScaleFactor(0.5).lineLimit(1)
          .foregroundColor(urgent ? .red : .primary)
        if family != .accessoryCircular {
          Text(entry.date, style: .time).font(.system(size: 9)).foregroundColor(.secondary)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
    .buttonStyle(.plain)
    .containerBackground(.background, for: .widget)
  }

  static func content(place: TransitAPI.Place?, route: String?) -> (String, String, Bool) {
    guard let place else { return ("–", "편집에서 선택", false) }
    if place.kind == "bike" {
      return (TransitAPI.shortName(place.name), place.bikes.map { "\($0)대" } ?? "실패", false)
    }
    guard let route else { return ("–", "편집에서 선택", false) }
    if let arrival = place.arrivals.first(where: { $0.route == route }) {
      return (route, arrival.text, arrival.urgent)
    }
    return (route, place.error == "불러오기 실패" ? "실패" : "정보 없음", false)
  }
}

struct SingleWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(
      kind: "SingleWidget", intent: SingleIntent.self,
      provider: ChoiceProvider<SingleIntent> { $0.item?.id }
    ) { entry in
      SingleWidgetView(entry: entry)
    }
    .configurationDisplayName("버스 하나 / 대여소 하나")
    .description("버스 하나의 도착 시간 또는 대여소의 따릉이 수. 누르면 새로고침.")
    .supportedFamilies([.systemSmall, .accessoryCircular])
  }
}

@main
struct TransitWidgetBundle: WidgetBundle {
  var body: some Widget {
    TransitHomeWidget()
    PlaceWidget()
    SingleWidget()
  }
}
