# 대중교통 알리미 (Transit Widget)

React Native app + iOS/Android home-screen widgets that show Seoul bus arrival
times for pinned stops and the number of 따릉이 bikes at pinned stations.

## Architecture

```
RN app (src/)                         Widgets (native, no JS)
 ├─ search stops / stations            ├─ iOS: ios/TransitWidgetExtension (WidgetKit)
 ├─ show live data                     └─ Android: android/.../widget (AppWidgetProvider)
 └─ save favorites + keys ──WidgetBridge──► shared storage ──► widgets read it and
        (TurboModule)          iOS: App Group UserDefaults      call the APIs themselves
                               Android: SharedPreferences
```

Widgets cannot run JavaScript, so the API calls exist twice: `src/api/*.ts`
for the app, and `TransitAPI.swift` / `TransitApi.kt` for the widgets. Keep
them in sync (arrival-message parsing is covered by `__tests__/bus.test.ts`).

APIs:

| Data | API | Call |
| --- | --- | --- |
| Bus stop search | data.go.kr 서울특별시_정류소정보조회 | `stationinfo/getStationByName` |
| Bus arrivals | same | `stationinfo/getStationByUid` (by ARS number) |
| 따릉이 bikes | data.seoul.go.kr 공공자전거 실시간 대여정보 | `bikeList/{start}/{end}` (1000 rows per page) |

Both APIs are plain HTTP, so iOS ATS and the Android network security config
allow cleartext only for `ws.bus.go.kr` and `openapi.seoul.go.kr`.

## API keys

`npm install` creates `src/config/keys.local.ts` (gitignored). Put the keys
there; while a key is empty the app and widgets show sample data. Use the
**Decoding** key from data.go.kr; the same key needs 정류소정보조회 and
노선정보조회 (stops of a route, for the alight alert) approved. The app copies the keys into shared storage
on launch so the widgets can use them.

## Running

```sh
npm install
npm run android
cd ios && bundle install && bundle exec pod install && cd .. && npm run ios
```

iOS signing: the app's bundle id, the widget's (`<prefix>.widget`) and the App
Group (`group.<prefix>`) all come from the project-level build setting
`APP_ID_PREFIX` (default `com.transitwidget`). Change only that setting and set
your team on both targets.

## Installing on your own phones for free

### Android (nothing to install on the computer)

The `Android APK` workflow builds a release APK (JS bundled, arm64 only,
signed with the repo's debug keystore) in GitHub Actions.

1. Optional: add repo secrets `SEOUL_BUS_KEY` (data.go.kr *Decoding* key) and
   `SEOUL_BIKE_KEY` (secrets or variables) under Settings → Secrets and variables → Actions. Without
   them the app shows sample data.
2. Actions → Android APK → Run workflow (it also runs on every push to `main`).
3. On the phone, sign in to github.com, open Releases → `android-latest`, tap
   `transit-widget.apk`, and allow installing from the browser when asked.
   The APK contains the API keys, so don't share it.

### iPhone (Mac + Xcode + free Apple ID)

A free Apple ID ("Personal Team") can install to your own iPhone, but the
install expires after 7 days (re-run from Xcode to renew) and allows 3 apps
per device and 10 App IDs per 7 days. This app uses 2 App IDs (app + widget).

1. Install Xcode from the App Store, then `npm install` and
   `cd ios && bundle install && bundle exec pod install`.
2. Put the keys in `src/config/keys.local.ts`.
3. Open `ios/TransitWidget.xcworkspace`. Xcode → Settings → Accounts → add
   your Apple ID.
4. Select the project → Build Settings → set `APP_ID_PREFIX` to something only
   you use, e.g. `com.<github-login>.transitwidget` (`com.transitwidget` is
   probably taken).
5. For both targets (TransitWidget, TransitWidgetExtension) → Signing &
   Capabilities → Team = your Personal Team.
6. Connect the iPhone by cable, enable Developer Mode on it (Settings →
   Privacy & Security), pick it as the run destination, choose the Release
   scheme configuration (Product → Scheme → Edit Scheme → Run → Build
   Configuration) so the JS is bundled, and press Run.
7. On the iPhone: Settings → General → VPN & Device Management → trust your
   Apple ID.

## Widgets

| Size | Android | iOS | Shows |
| --- | --- | --- | --- |
| 4x2 | 버스 + 따릉이 | medium | one bus stop on the left half, one 따릉이 station on the right |
| 2x2 | 정류소 / 대여소 | small | one stop or one station |
| 1x1 | 버스 하나 / 대여소 하나 | small + lock-screen circle (iOS has no 1x1 home widget) | one bus (route + minutes) or one station's bike count; tap to refresh |

Only the bus routes checked on the app's home screen are shown; with none
checked the widgets say "알려주길 원하는 버스를 선택해보세요." "곧 도착" and
under 5 minutes are red. Every widget asks what to show when added (the 4x2 asks for a stop, then a station), so several widgets can show different places
(Android: a picker screen, reopened by long-pressing the widget on Android 12+;
iOS: Edit Widget). The widget extension needs iOS 17 for that; the app itself
still runs on iOS 15.1.

## Refresh limits

- iOS: WidgetKit budgets refreshes (roughly 40–70 per day). The widgets ask for
  10 minutes; the ↻ button and opening the app reload them immediately.
- Android: `updatePeriodMillis` cannot go below 30 minutes; the widgets have a
  새로고침 / ↻ button, and the 1x1 refreshes when tapped.

## Alight alert (하차 알림)

Tap 🔔 하차 알림 next to a route on a favorite stop, pick where to get off and
tap 탑승했어요. The app then follows the ride with GPS in the background and
alerts N stops (1–3, default 2) before the destination with a notification and
vibration, plus speech when earphones or Bluetooth audio are connected.

- Stops left are counted against the route's stops (`getStaionByRoute`) in
  `src/alight/tracker.ts`, ported 1:1 to `AlightTracker.kt` and
  `AlightTracker.swift`; all three run `__tests__/fixtures/alight-trips.json`.
- Android: location foreground service (`AlightService`), started from the
  app's screen so only while-in-use location is needed.
- iOS: `CLLocationManager` with background updates (`UIBackgroundModes`
  location, audio for speech) and a `CLBackgroundActivitySession` on iOS 17+.
  Force-quitting the app stops the alert.
- It stops by itself on arrival or after 90 minutes.

## API check page (no Xcode / Android SDK needed)

```sh
npm run web            # http://localhost:8090
SEOUL_BIKE_KEY=... SEOUL_BUS_KEY=... npm run web   # or use keys.local.ts
```

Runs the app's own `src/api` code in Node behind a small local server (the
Seoul APIs don't allow browser CORS), with a page to search stops/stations and
see arrivals and bike counts. It checks the JS logic only; the widgets' Swift
and Kotlin copies still need a device build.

## App screen preview

`npm run preview` renders the RN app in a browser (react-native-web, port
8091) with an in-memory WidgetBridge, for checking screen layouts without a
simulator. API calls go through a `/app/proxy` that adds the keys server-side
(`web/proxy.ts`), and the alight alert runs on a simulated ride or the
browser's GPS. `npm run web` builds it and serves it at `/app/` (this is what
the Render test site runs). Native widget layouts still need Xcode / Android Studio.
Add `?os=android` to the address for the Android look (iOS look by default).
The preview only approximates both: navigation bars, sheets and Liquid Glass
are native on the phones.

## Native look

App screens follow each platform: iOS uses native navigation bars, large
titles, search and sheets (`react-native-screens`), system colors and, on
iOS 26 built with Xcode 26, Liquid Glass buttons (`@callstack/liquid-glass`).
Android uses Material 3 roles from `android/app/src/main/res/values*/colors.xml`,
which follow the wallpaper on Android 12+ and dark mode. Shared pieces live in
`src/ui/`. After pulling this, run `bundle exec pod install` in `ios/` again.

Android widget logic has JVM unit tests in `android/app/src/test`
(`./gradlew test`).
