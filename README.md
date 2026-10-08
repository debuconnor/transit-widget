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
**Decoding** key from data.go.kr. The app copies the keys into shared storage
on launch so the widgets can use them.

## Running

```sh
npm install
npm run android
cd ios && bundle install && bundle exec pod install && cd .. && npm run ios
```

iOS signing: the app (`com.transitwidget`) and widget (`com.transitwidget.widget`)
both use the App Group `group.com.transitwidget`. Set your team on both targets
in Xcode; if you change the bundle ids, register a matching App Group and update
`kAppGroup` in `WidgetBridge.mm` and `appGroup` in `TransitAPI.swift`.

## Refresh limits

- iOS: WidgetKit budgets refreshes (roughly 40–70 per day). The widget asks for
  10 minutes; opening the app reloads it immediately.
- Android: `updatePeriodMillis` cannot go below 30 minutes; the widget has a
  새로고침 button.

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
simulator. Native widget layouts still need Xcode / Android Studio.

Android widget logic has JVM unit tests in `android/app/src/test`
(`./gradlew test`).
