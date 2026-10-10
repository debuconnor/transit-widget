import {
  createNavigationContainerRef,
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import {
  createNativeStackNavigator,
  NativeStackNavigationOptions,
} from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, StatusBar, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AlightAlert from './src/native/NativeAlightAlert';
import { currentPosition } from './src/location';
import AlightPickScreen, {
  Boarding,
  DEFAULT_PREFS,
} from './src/screens/AlightPickScreen';
import AlightRideScreen from './src/screens/AlightRideScreen';
import AlightSheet, { SheetTrip } from './src/screens/AlightSheet';
import HomeScreen from './src/screens/HomeScreen';
import RouteSearchScreen from './src/screens/RouteSearchScreen';
import SearchScreen from './src/screens/SearchScreen';
import { loadConfig, saveFavorites, saveRide } from './src/storage/config';
import {
  AlertPrefs,
  AlightStatus,
  BusArrival,
  Favorite,
  FavoriteKind,
  RecentRide,
} from './src/types';
import { C } from './src/ui/colors';
import { MenuButton } from './src/ui/Controls';
import { IOS, IOS_GLASS } from './src/ui/platform';

type PickParams = {
  routeName: string;
  busRouteId: string;
  board: Boarding;
  vehId?: string;
  destArsId?: string;
};

export type RootStack = {
  Home: undefined;
  Search: { kind: FavoriteKind };
  RouteSearch: undefined;
  Pick: PickParams;
  AlightSheet: SheetTrip;
  Ride: undefined;
};

const Stack = createNativeStackNavigator<RootStack>();
const nav = createNavigationContainerRef<RootStack>();

// "강남역 (23285)" -> "강남역"
const stopName = (fav: Favorite) => fav.name.replace(/\s*\(\d+\)$/, '');

/** Alight alert from a stop's arrival row: boarding there, on that route. */
const fromArrival = (name: string, a: BusArrival): PickParams => ({
  routeName: a.route,
  busRouteId: a.busRouteId,
  board: { seq: a.staOrd, name },
  vehId: a.vehId,
});

const ADD_ITEMS = [
  {
    kind: 'bus',
    label: '버스 정류장',
    symbol: 'bus',
    icon: 'directionsBus',
  },
  {
    kind: 'bike',
    label: '따릉이 대여소',
    symbol: 'bicycle',
    icon: 'pedalBike',
  },
] as const;

// Header colors are typed as strings but take PlatformColor too.
const color = (c: unknown) => c as string;

// iOS: transparent bars, so iOS 26 draws Liquid Glass and the scroll edge
// effect over the content (the browser preview's JS header can't, so it
// stays solid there). Android: a flat Material 3 top app bar.
const SCREEN_OPTIONS: NativeStackNavigationOptions = IOS
  ? {
      ...(Platform.OS === 'ios'
        ? { headerTransparent: true }
        : { headerStyle: { backgroundColor: color(C.background) } }),
      headerBackButtonDisplayMode: 'minimal',
      headerLargeTitleShadowVisible: false,
      headerShadowVisible: false,
      contentStyle: { backgroundColor: C.background },
      headerBlurEffect: IOS_GLASS ? undefined : 'systemChromeMaterial',
    }
  : {
      headerStyle: { backgroundColor: color(C.background) },
      headerTintColor: color(C.text),
      headerTitleStyle: { fontSize: 22, fontWeight: '400' },
      headerShadowVisible: false,
      contentStyle: { backgroundColor: C.background },
    };

export default function App() {
  const scheme = useColorScheme();
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [ride, setRide] = useState<AlightStatus | null>(null);
  const [recent, setRecent] = useState<RecentRide[]>([]);
  const [prefs, setPrefs] = useState<AlertPrefs>(DEFAULT_PREFS);

  const refreshRide = useCallback(async () => {
    const json = await AlightAlert.getStatus();
    setRide(json ? (JSON.parse(json) as AlightStatus) : null);
  }, []);

  // The ride is followed natively; poll it while the app is on screen. A ride
  // already going (opened from its notification) lands on its screen.
  const openRunningRide = useCallback(() => {
    AlightAlert.getStatus().then(json => {
      const status = json ? (JSON.parse(json) as AlightStatus) : null;
      setRide(status);
      if (status && !status.ended) {
        nav.navigate('Ride');
      }
    });
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') {
        refreshRide();
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [refreshRide]);

  useEffect(() => {
    // Also re-saves on launch so widgets pick up keys added after install.
    loadConfig().then(config => {
      setFavorites(config.favorites);
      setRecent(config.recent ?? []);
      setPrefs({ ...DEFAULT_PREFS, ...config.prefs });
      saveFavorites(config.favorites);
    });
  }, []);

  const update = (next: Favorite[]) => {
    setFavorites(next);
    saveFavorites(next);
  };

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      primary: color(C.accent),
      background: color(C.background),
    },
  };

  return (
    <SafeAreaProvider>
      <StatusBar
        barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'}
      />
      <NavigationContainer ref={nav} theme={theme} onReady={openRunningRide}>
        <Stack.Navigator screenOptions={SCREEN_OPTIONS}>
          <Stack.Screen
            name="Home"
            options={({ navigation }) => ({
              title: '대중교통 알리미',
              headerLargeTitleEnabled: true,
              // Native UIMenu on iOS, a Material 3 menu on Android.
              unstable_headerRightItems: () => [
                {
                  type: 'menu',
                  label: '추가',
                  icon: { type: 'sfSymbol', name: 'plus' },
                  menu: {
                    items: ADD_ITEMS.map(item => ({
                      type: 'action' as const,
                      label: item.label,
                      icon: { type: 'sfSymbol' as const, name: item.symbol },
                      onPress: () =>
                        navigation.navigate('Search', { kind: item.kind }),
                    })),
                  },
                },
              ],
              headerRight: () => (
                <MenuButton
                  icon="add"
                  label="추가"
                  items={ADD_ITEMS.map(item => ({
                    label: item.label,
                    icon: item.icon,
                    onPress: () =>
                      navigation.navigate('Search', { kind: item.kind }),
                  }))}
                />
              ),
            })}
          >
            {({ navigation }) => (
              <HomeScreen
                favorites={favorites}
                onAlight={(favorite, arrival) =>
                  navigation.navigate(
                    'Pick',
                    fromArrival(stopName(favorite), arrival),
                  )
                }
                onNearbyAlight={(stop, arrival) =>
                  navigation.navigate('Pick', fromArrival(stop.name, arrival))
                }
                onAddNearby={stop =>
                  update([
                    ...favorites,
                    {
                      kind: 'bus',
                      id: stop.arsId,
                      name: `${stop.name} (${stop.arsId})`,
                    },
                  ])
                }
                onRouteAlert={() => navigation.navigate('RouteSearch')}
                ride={ride}
                onOpenRide={() => navigation.navigate('Ride')}
                onToggleRoute={(fav, route) => {
                  const routes = fav.routes ?? [];
                  const next = routes.includes(route)
                    ? routes.filter(r => r !== route)
                    : [...routes, route];
                  update(
                    favorites.map(f =>
                      f.kind === fav.kind && f.id === fav.id
                        ? { ...f, routes: next }
                        : f,
                    ),
                  );
                }}
                onRemove={fav =>
                  update(
                    favorites.filter(
                      f => !(f.kind === fav.kind && f.id === fav.id),
                    ),
                  )
                }
              />
            )}
          </Stack.Screen>
          <Stack.Screen
            name="Search"
            options={({ route }) => ({
              title:
                route.params.kind === 'bus'
                  ? '버스 정류장 추가'
                  : '따릉이 대여소 추가',
            })}
          >
            {({ navigation, route }) => (
              <SearchScreen
                kind={route.params.kind}
                onPick={fav => {
                  const exists = favorites.some(
                    f => f.kind === fav.kind && f.id === fav.id,
                  );
                  if (!exists) {
                    update([...favorites, fav]);
                  }
                  navigation.goBack();
                }}
              />
            )}
          </Stack.Screen>
          <Stack.Screen
            name="RouteSearch"
            options={{
              title: '몇 번 버스 타요?',
              headerLargeTitleEnabled: true,
            }}
          >
            {({ navigation }) => (
              <RouteSearchScreen
                recent={recent}
                onPick={(route, direction, near) =>
                  navigation.navigate('Pick', {
                    routeName: route.name,
                    busRouteId: route.busRouteId,
                    board: { direction, near },
                  })
                }
                onPickRecent={async r =>
                  navigation.navigate('Pick', {
                    routeName: r.routeName,
                    busRouteId: r.busRouteId,
                    board: {
                      direction: r.direction,
                      near: await currentPosition(),
                    },
                    destArsId: r.toArsId,
                  })
                }
              />
            )}
          </Stack.Screen>
          <Stack.Screen
            name="Pick"
            options={({ route }) => ({
              title: `${route.params.routeName} · 어디서 내려요?`,
              headerLargeTitleEnabled: true,
            })}
          >
            {({ navigation, route }) => (
              <AlightPickScreen
                key={`${route.params.busRouteId}:${JSON.stringify(
                  route.params.board,
                )}`}
                {...route.params}
                alertBefore={prefs.alertBefore}
                onDest={trip => navigation.navigate('AlightSheet', trip)}
              />
            )}
          </Stack.Screen>
          <Stack.Screen
            name="AlightSheet"
            options={{
              presentation: 'formSheet',
              sheetAllowedDetents: 'fitToContents',
              sheetGrabberVisible: true,
              sheetCornerRadius: IOS ? undefined : 28,
              headerShown: false,
              contentStyle: {
                backgroundColor: IOS_GLASS ? 'transparent' : C.sheet,
              },
            }}
          >
            {({ navigation, route }) => (
              <AlightSheet
                trip={route.params}
                prefs={prefs}
                onPrefs={setPrefs}
                onClose={() => navigation.goBack()}
                onStart={async (plan, rideInfo) => {
                  await AlightAlert.start(JSON.stringify(plan));
                  setRecent(await saveRide(rideInfo, prefs));
                  await refreshRide();
                  navigation.reset({
                    index: 1,
                    routes: [{ name: 'Home' }, { name: 'Ride' }],
                  });
                }}
              />
            )}
          </Stack.Screen>
          <Stack.Screen
            name="Ride"
            options={{
              title: ride ? `${ride.plan.routeName}번` : '하차 알림',
            }}
          >
            {() =>
              ride ? (
                <AlightRideScreen
                  status={ride}
                  onStop={async () => {
                    await AlightAlert.stop();
                    await refreshRide();
                  }}
                />
              ) : null
            }
          </Stack.Screen>
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
