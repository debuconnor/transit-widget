import React, { useCallback, useEffect, useState } from 'react';
import { AppState, StatusBar, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AlightAlert from './src/native/NativeAlightAlert';
import AlightRideScreen from './src/screens/AlightRideScreen';
import AlightSetupScreen from './src/screens/AlightSetupScreen';
import HomeScreen from './src/screens/HomeScreen';
import SearchScreen from './src/screens/SearchScreen';
import { loadFavorites, saveFavorites } from './src/storage/config';
import { AlightStatus, BusArrival, Favorite, FavoriteKind } from './src/types';

type Screen =
  | { name: 'home' }
  | { name: 'search'; kind: FavoriteKind }
  | { name: 'alight'; favorite: Favorite; arrival: BusArrival }
  | { name: 'ride' };

const HOME: Screen = { name: 'home' };

export default function App() {
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [screen, setScreen] = useState<Screen>(HOME);
  const [ride, setRide] = useState<AlightStatus | null>(null);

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
    loadFavorites().then(favs => {
      setFavorites(favs);
      saveFavorites(favs);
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
        {screen.name === 'alight' ? (
          <AlightSetupScreen
            favorite={screen.favorite}
            arrival={screen.arrival}
            onCancel={() => setScreen(HOME)}
            onStart={async plan => {
              await AlightAlert.start(JSON.stringify(plan));
              await refreshRide();
              setScreen({ name: 'ride' });
            }}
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
              setScreen({ name: 'alight', favorite, arrival })
            }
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
