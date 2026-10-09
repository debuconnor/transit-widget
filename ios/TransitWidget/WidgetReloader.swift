import Foundation
import WidgetKit

/// Lets the Objective-C++ bridge ask WidgetKit to refresh (WidgetCenter is Swift-only).
@objc(WidgetReloader) public class WidgetReloader: NSObject {
  @objc public static func reloadAll() {
    WidgetCenter.shared.reloadAllTimelines()
  }
}
