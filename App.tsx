import React, { useCallback, useEffect, useState } from 'react';
import { AppState, StatusBar, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AlightAlert from './src/native/NativeAlightAlert';
import { currentPosition } from './src/location';
import AlightPickScreen, {
  Boarding,
  DEFAULT_PREFS,
} from './src/screens/AlightPickScreen';
import AlightRideScreen from './src/screens/AlightRideScreen';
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

type Screen =
  | { name: 'home' }
  | { name: 'search'; kind: FavoriteKind }
  | { name: 'routeSearch' }
  | {
      name: 'pick';
      routeName: string;
      busRouteId: string;
      board: Boarding;
      vehId?: string;
      destArsId?: string;
    }
  | { name: 'ride' };

// "강남역 (23285)" -> "강남역"
const stopName = (fav: Favorite) => fav.name.replace(/\s*\(\d+\)$/, '');

/** Alight alert from a stop's arrival row: boarding there, on that route. */
const fromArrival = (name: string, a: BusArrival): Screen => ({
  name: 'pick',
  routeName: a.route,
  busRouteId: a.busRouteId,
  board: { seq: a.staOrd, name },
  vehId: a.vehId,
});

const HOME: Screen = { name: 'home' };

export default function App() {
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [screen, setScreen] = useState<Screen>(HOME);
  const [ride, setRide] = useState<AlightStatus | null>(null);
  const [recent, setRecent] = useState<RecentRide[]>([]);
  const [prefs, setPrefs] = useState<AlertPrefs>(DEFAULT_PREFS);

  const refreshRide = useCallback(async () => {
    const json = await AlightAlert.getStatus();
    setRide(json ? (JSON.parse(json) as AlightStatus) : null);
  }, []);

  // The ride is followed natively; poll it while the app is on screen. A ride
  // already going (opened from its notification) lands on its screen.
  useEffect(() => {
    AlightAlert.getStatus().then(json => {
      const status = json ? (JSON.parse(json) as AlightStatus) : null;
      setRide(status);
      if (status && !status.ended) {
        setScreen({ name: 'ride' });
      }
    });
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

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.root}>
        <Text style={styles.title}>대중교통 알리미</Text>
        {screen.name === 'pick' ? (
          <AlightPickScreen
            key={`${screen.busRouteId}:${JSON.stringify(screen.board)}`}
            routeName={screen.routeName}
            busRouteId={screen.busRouteId}
            board={screen.board}
            vehId={screen.vehId}
            destArsId={screen.destArsId}
            prefs={prefs}
            onCancel={() => setScreen(HOME)}
            onStart={async (plan, rideInfo, nextPrefs) => {
              await AlightAlert.start(JSON.stringify(plan));
              setPrefs(nextPrefs);
              setRecent(await saveRide(rideInfo, nextPrefs));
              await refreshRide();
              setScreen({ name: 'ride' });
            }}
          />
        ) : screen.name === 'routeSearch' ? (
          <RouteSearchScreen
            recent={recent}
            onCancel={() => setScreen(HOME)}
            onPick={(route, direction, near) =>
              setScreen({
                name: 'pick',
                routeName: route.name,
                busRouteId: route.busRouteId,
                board: { direction, near },
              })
            }
            onPickRecent={async r =>
              setScreen({
                name: 'pick',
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
        ) : screen.name === 'ride' && ride ? (
          <AlightRideScreen
            status={ride}
            onBack={() => setScreen(HOME)}
            onStop={async () => {
              await AlightAlert.stop();
              await refreshRide();
            }}
          />
        ) : screen.name === 'search' ? (
          <SearchScreen
            kind={screen.kind}
            onCancel={() => setScreen(HOME)}
            onPick={fav => {
              const exists = favorites.some(
                f => f.kind === fav.kind && f.id === fav.id,
              );
              if (!exists) {
                update([...favorites, fav]);
              }
              setScreen(HOME);
            }}
          />
        ) : (
          <HomeScreen
            favorites={favorites}
            onAdd={kind => setScreen({ name: 'search', kind })}
            onAlight={(favorite, arrival) =>
              setScreen(fromArrival(stopName(favorite), arrival))
            }
            onNearbyAlight={(stop, arrival) =>
              setScreen(fromArrival(stop.name, arrival))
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
            onRouteAlert={() => setScreen({ name: 'routeSearch' })}
            ride={ride}
            onOpenRide={() => setScreen({ name: 'ride' })}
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
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'white' },
  title: {
    fontSize: 22,
    fontWeight: '700',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
});
