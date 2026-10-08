import SwiftUI
import WidgetKit

struct TransitEntry: TimelineEntry {
  let date: Date
  let rows: [TransitAPI.Row]
}

struct TransitProvider: TimelineProvider {
  func placeholder(in context: Context) -> TransitEntry {
    TransitEntry(date: Date(), rows: [
      .init(title: "강남역", detail: "401 3분 · 6411 곧 도착"),
      .init(title: "102. 망원역 1번출구 앞", detail: "대여 가능 7대"),
    ])
  }

  func getSnapshot(in context: Context, completion: @escaping (TransitEntry) -> Void) {
    completion(placeholder(in: context))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<TransitEntry>) -> Void) {
    Task {
      let entry = TransitEntry(date: Date(), rows: await TransitAPI.load())
      // WidgetKit throttles refreshes (roughly 40-70 per day), so ask for 10 minutes;
      // tapping the widget opens the app, which reloads it right away.
      let next = Calendar.current.date(byAdding: .minute, value: 10, to: Date())!
      completion(Timeline(entries: [entry], policy: .after(next)))
    }
  }
}

struct TransitWidgetView: View {
  @Environment(\.widgetFamily) var family
  let entry: TransitEntry

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      if entry.rows.isEmpty {
        Text("앱에서 정류장/대여소를 추가하세요").font(.footnote)
      }
      ForEach(entry.rows.prefix(family == .systemSmall ? 2 : 4), id: \.self) { row in
        VStack(alignment: .leading, spacing: 1) {
          Text(row.title).font(.caption).bold().lineLimit(1)
          Text(row.detail).font(.caption2).lineLimit(1)
        }
      }
      Spacer(minLength: 0)
      Text("\(entry.date, style: .time) 기준").font(.system(size: 9)).foregroundColor(.secondary)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .widgetBackground()
  }
}

private extension View {
  @ViewBuilder func widgetBackground() -> some View {
    if #available(iOS 17.0, *) {
      containerBackground(.background, for: .widget)
    } else {
      padding().background(Color(.systemBackground))
    }
  }
}

struct TransitHomeWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "TransitHomeWidget", provider: TransitProvider()) { entry in
      TransitWidgetView(entry: entry)
    }
    .configurationDisplayName("대중교통 알리미")
    .description("버스 도착 시간과 따릉이 대수를 보여줘요.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}

@main
struct TransitWidgetBundle: WidgetBundle {
  var body: some Widget {
    TransitHomeWidget()
  }
}
