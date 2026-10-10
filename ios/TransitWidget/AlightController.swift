import AVFoundation
import CoreLocation
import Foundation
import UserNotifications

/// Follows one bus ride with GPS while the app is in the background and alerts
/// N stops before the destination: a notification (with vibration) and, when
/// earphones or Bluetooth audio are connected, speech. Location runs with
/// "while using" permission because it is started from the app's screen
/// (allowsBackgroundLocationUpdates + UIBackgroundModes location, plus a
/// CLBackgroundActivitySession on iOS 17+). Force-quitting the app ends it.
///
/// Called from AlightAlert.mm; status is kept in UserDefaults in the same shape
/// as AlightStatus in src/types.ts.
@objc(AlightController) public final class AlightController: NSObject {
  @objc public static let shared = AlightController()

  private static let statusKey = "alight.status"
  private static let timeout: TimeInterval = 90 * 60
  /// Switch to frequent fixes this many stops before the alert stop.
  private static let nearStops = 3

  private let location = CLLocationManager()
  private let speech = AVSpeechSynthesizer()
  private var tracker: AlightTracker?
  private var startedAt = Date()
  private var timer: Timer?
  private var backgroundSession: AnyObject?
  private var pendingStart: ((String?) -> Void)?

  override private init() {
    super.init()
    location.delegate = self
    location.activityType = .otherNavigation
    location.pausesLocationUpdatesAutomatically = false
    speech.delegate = self
    UNUserNotificationCenter.current().delegate = self
  }

  /// Calls back with nil once following has started, or an error message.
  @objc public func start(_ planJson: String, completion: @escaping (String?) -> Void) {
    guard let data = planJson.data(using: .utf8),
      let plan = try? JSONDecoder().decode(TripPlan.self, from: data)
    else {
      completion("잘못된 경로 정보예요.")
      return
    }
    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
      DispatchQueue.main.async {
        guard granted else {
          completion("알림을 허용해야 하차 알림을 쓸 수 있어요. 설정에서 켜주세요.")
          return
        }
        self.whenLocationAllowed { error in
          if let error {
            completion(error)
            return
          }
          self.begin(plan)
          completion(nil)
        }
      }
    }
  }

  @objc public func stop() {
    finish("stopped")
  }

  @objc public func statusJson() -> String? {
    UserDefaults.standard.string(forKey: Self.statusKey)
  }

  private func whenLocationAllowed(_ done: @escaping (String?) -> Void) {
    switch location.authorizationStatus {
    case .authorizedWhenInUse, .authorizedAlways:
      done(location.accuracyAuthorization == .fullAccuracy ? nil : "정확한 위치를 켜야 정거장을 셀 수 있어요.")
    case .notDetermined:
      pendingStart = done
      location.requestWhenInUseAuthorization()
    default:
      done("위치 권한이 꺼져 있어요. 설정에서 켜주세요.")
    }
  }

  private func begin(_ plan: TripPlan) {
    tracker = AlightTracker(plan: plan)
    startedAt = Date()
    save(ended: nil)
    location.allowsBackgroundLocationUpdates = true
    location.showsBackgroundLocationIndicator = true
    setNearMode(false)
    location.startUpdatingLocation()
    if #available(iOS 17.0, *) {
      // Must be created while the app is in the foreground.
      backgroundSession = CLBackgroundActivitySession()
    }
    timer?.invalidate()
    timer = Timer.scheduledTimer(withTimeInterval: Self.timeout, repeats: false) { [weak self] _ in
      self?.finish("timeout")
    }
    handle(tracker!.dueEvents())
  }

  /// Far from the alert stop: a fix every ~30 m. Near it: every fix.
  private func setNearMode(_ near: Bool) {
    location.desiredAccuracy = near ? kCLLocationAccuracyBest : kCLLocationAccuracyNearestTenMeters
    location.distanceFilter = near ? kCLDistanceFilterNone : 30
  }

  private func handle(_ events: [AlightEvent]) {
    guard let t = tracker else { return }
    for event in events {
      switch event {
      case .alert(let left):
        alert(t, left)
      case .arrived:
        finish("arrived")
        return
      }
    }
  }

  private func alert(_ t: AlightTracker, _ left: Int) {
    let content = UNMutableNotificationContent()
    content.title = "\(t.plan.routeName)번 하차 알림"
    content.body = t.alertText(left)
    // The default sound also vibrates (and only vibrates in silent mode).
    content.sound = t.plan.vibrate ? .default : nil
    UNUserNotificationCenter.current().add(
      UNNotificationRequest(identifier: "alight", content: content, trigger: nil))
    if t.plan.vibrate {
      AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
    }
    if t.plan.voice && earphonesConnected() {
      speak(t.speechText(left))
    }
  }

  private func finish(_ reason: String) {
    guard tracker != nil else { return }
    save(ended: reason)
    tracker = nil
    timer?.invalidate()
    location.stopUpdatingLocation()
    location.allowsBackgroundLocationUpdates = false
    if #available(iOS 17.0, *) {
      (backgroundSession as? CLBackgroundActivitySession)?.invalidate()
    }
    backgroundSession = nil
  }

  private func save(ended: String?) {
    guard let t = tracker,
      let planData = try? JSONEncoder().encode(t.plan),
      let plan = try? JSONSerialization.jsonObject(with: planData)
    else { return }
    var status: [String: Any] = [
      "plan": plan,
      "passed": t.passed,
      "alerted": t.alerted,
      "startedAt": startedAt.timeIntervalSince1970 * 1000,
    ]
    if let ended { status["ended"] = ended }
    if let data = try? JSONSerialization.data(withJSONObject: status) {
      UserDefaults.standard.set(String(data: data, encoding: .utf8), forKey: Self.statusKey)
    }
  }

  /// Wired or any Bluetooth audio output; speakers are not told apart.
  private func earphonesConnected() -> Bool {
    let ports: [AVAudioSession.Port] = [.headphones, .bluetoothA2DP, .bluetoothHFP, .bluetoothLE]
    return AVAudioSession.sharedInstance().currentRoute.outputs.contains { ports.contains($0.portType) }
  }

  private func speak(_ text: String) {
    let session = AVAudioSession.sharedInstance()
    // Lower music while speaking instead of stopping it.
    try? session.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers])
    try? session.setActive(true)
    let utterance = AVSpeechUtterance(string: text)
    utterance.voice = AVSpeechSynthesisVoice(language: "ko-KR")
    speech.speak(utterance)
  }
}

extension AlightController: CLLocationManagerDelegate {
  public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    guard let done = pendingStart, manager.authorizationStatus != .notDetermined else { return }
    pendingStart = nil
    whenLocationAllowed(done)
  }

  public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let t = tracker else { return }
    for loc in locations {
      let before = t.passed
      let events = t.update(
        lat: loc.coordinate.latitude, lng: loc.coordinate.longitude,
        // Negative means the fix has no valid position.
        accuracyM: loc.horizontalAccuracy < 0 ? .infinity : loc.horizontalAccuracy)
      if t.passed != before {
        save(ended: nil)
        if t.stopsLeft - t.plan.alertBefore <= Self.nearStops { setNearMode(true) }
      }
      handle(events)
      if tracker == nil { return }
    }
  }
}

extension AlightController: AVSpeechSynthesizerDelegate {
  public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }
}

extension AlightController: UNUserNotificationCenterDelegate {
  /// Show the alert as a banner even while the app is open.
  public func userNotificationCenter(
    _ center: UNUserNotificationCenter, willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    completionHandler([.banner, .sound])
  }
}

/// One position fix for finding nearby stops, with its own CLLocationManager so
/// it never feeds a ride being followed. Called from AlightAlert.mm.
@objc(OneShotLocation) public final class OneShotLocation: NSObject, CLLocationManagerDelegate {
  @objc public static let shared = OneShotLocation()

  /// A fix this recent is used as is.
  private static let maxAge: TimeInterval = 120
  private static let timeout: TimeInterval = 15

  private let manager = CLLocationManager()
  private var waiting: [(String?) -> Void] = []
  private var timer: Timer?

  override private init() {
    super.init()
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
  }

  /// Calls back with {"lat","lng","accuracy"} JSON, or nil without permission or a fix.
  @objc public func get(_ completion: @escaping (String?) -> Void) {
    if let loc = manager.location, -loc.timestamp.timeIntervalSinceNow < Self.maxAge {
      completion(Self.json(loc))
      return
    }
    waiting.append(completion)
    if waiting.count > 1 { return }
    switch manager.authorizationStatus {
    case .notDetermined:
      manager.requestWhenInUseAuthorization()  // continues in the delegate
    case .authorizedWhenInUse, .authorizedAlways:
      request()
    default:
      finish(nil)
    }
  }

  private func request() {
    timer = Timer.scheduledTimer(withTimeInterval: Self.timeout, repeats: false) { [weak self] _ in
      self?.finish(nil)
    }
    manager.requestLocation()
  }

  private func finish(_ json: String?) {
    timer?.invalidate()
    timer = nil
    let done = waiting
    waiting = []
    done.forEach { $0(json) }
  }

  private static func json(_ loc: CLLocation) -> String {
    let c = loc.coordinate
    return "{\"lat\":\(c.latitude),\"lng\":\(c.longitude),\"accuracy\":\(max(loc.horizontalAccuracy, 0))}"
  }

  public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    guard !waiting.isEmpty, timer == nil else { return }
    switch manager.authorizationStatus {
    case .notDetermined: return
    case .authorizedWhenInUse, .authorizedAlways: request()
    default: finish(nil)
    }
  }

  public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    if let loc = locations.last { finish(Self.json(loc)) }
  }

  public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    finish(nil)
  }
}
