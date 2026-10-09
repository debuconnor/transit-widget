import React, { useEffect, useState } from 'react';
import { StatusBar, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import HomeScreen from './src/screens/HomeScreen';
import SearchScreen from './src/screens/SearchScreen';
import { loadFavorites, saveFavorites } from './src/storage/config';
import { Favorite, FavoriteKind } from './src/types';

export default function App() {
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [searching, setSearching] = useState<FavoriteKind | null>(null);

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
        {searching ? (
          <SearchScreen
            kind={searching}
            onCancel={() => setSearching(null)}
            onPick={fav => {
              const exists = favorites.some(
                f => f.kind === fav.kind && f.id === fav.id,
              );
              if (!exists) {
                update([...favorites, fav]);
              }
              setSearching(null);
            }}
          />
        ) : (
          <HomeScreen
            favorites={favorites}
            onAdd={setSearching}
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
