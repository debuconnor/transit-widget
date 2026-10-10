import React, { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getRoute, nearestStop, Route, searchRoutes } from '../api/route';
import { currentPosition, Position } from '../location';
import { BusRoute, RecentRide } from '../types';

interface Props {
  recent: RecentRide[];
  onPick: (route: BusRoute, direction: string, near: Position | null) => void;
  onPickRecent: (ride: RecentRide) => void;
  onCancel: () => void;
}

const BLUE = '#1e6be6';

// Web pages open the map app instead when it is installed (universal / app
// links), and still work when it is not.
const MAPS = [
  { name: '카카오맵', url: 'https://map.kakao.com/' },
  { name: '네이버 지도', url: 'https://map.naver.com/' },
];

/** Picked route with its directions; the nearest one is preselected. */
interface Picked {
  route: BusRoute;
  detail: Route | null;
  direction: string;
  near: Position | null;
  /** Nearest stop in the preselected direction, when the position is known. */
  closest?: { name: string; dist: number };
  error?: string;
}

/** Bus number first: pick a route and its direction, then where to get off. */
export default function RouteSearchScreen({
  recent,
  onPick,
  onPickRecent,
  onCancel,
}: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<BusRoute[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);

  const search = async () => {
    const q = query.trim();
    if (!q) {
      return;
    }
    setLoading(true);
    setError(null);
    setPicked(null);
    try {
      setResults(await searchRoutes(q));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  // One route API call (cached) and one position fix per pick.
  const pick = async (route: BusRoute) => {
    setPicked({ route, detail: null, direction: '', near: null });
    try {
      const [detail, near] = await Promise.all([
        getRoute(route.busRouteId),
        currentPosition(),
      ]);
      let direction = detail.directions[0]?.name ?? '';
      let closest: Picked['closest'];
      if (near) {
        for (const d of detail.directions) {
          const n = nearestStop(detail.stops, d.from, d.to, near.lat, near.lng);
          if (!closest || n.dist < closest.dist) {
            direction = d.name;
            closest = { name: detail.stops[n.index].name, dist: n.dist };
          }
        }
      }
      setPicked({ route, detail, direction, near, closest });
    } catch (e) {
      setPicked({
        route,
        detail: null,
        direction: '',
        near: null,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  };

  const renderRoute = ({ item }: { item: BusRoute }) => {
    const open = picked?.route.busRouteId === item.busRouteId;
    const names = picked?.detail
      ? [...new Set(picked.detail.directions.map(d => d.name))]
      : [];
    return (
      <Pressable
        style={[styles.result, open && styles.resultOpen]}
        onPress={() => !open && pick(item)}
      >
        <Text style={styles.routeName}>
          {item.name} <Text style={styles.type}>{item.type}</Text>
        </Text>
        <Text style={styles.muted}>
          {item.start} ↔ {item.end}
        </Text>
        {open && !picked.detail && !picked.error && (
          <ActivityIndicator style={styles.small} />
        )}
        {open && picked.error && (
          <Text style={styles.error}>노선을 못 불러왔어요: {picked.error}</Text>
        )}
        {open && picked.detail && (
          <>
            <View style={styles.dirs}>
              {names.map(name => (
                <Pressable
                  key={name}
                  style={[
                    styles.dir,
                    picked.direction === name && styles.dirOn,
                  ]}
                  onPress={() => setPicked({ ...picked, direction: name })}
                >
                  <Text
                    style={[
                      styles.dirText,
                      picked.direction === name && styles.dirTextOn,
                    ]}
                  >
                    {name} 방면
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.muted}>
              {picked.closest
                ? `📍 가까운 정류장 ${picked.closest.name} · ${Math.round(
                    picked.closest.dist,
                  )}m 기준 추천`
                : '📍 위치를 몰라서 첫 정류장부터 보여줘요'}
            </Text>
          </>
        )}
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <Pressable onPress={onCancel} hitSlop={8}>
        <Text style={styles.back}>‹ 뒤로</Text>
      </Pressable>
      <Text style={styles.title}>몇 번 버스 타요?</Text>
      <Text style={styles.muted}>서울 시내버스 번호</Text>
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={search}
          placeholder="버스 번호 입력"
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="characters"
        />
        <Pressable style={styles.searchButton} onPress={search}>
          <Text style={styles.buttonText}>찾기</Text>
        </Pressable>
      </View>
      {loading && <ActivityIndicator style={styles.small} />}
      {error && <Text style={styles.error}>검색 실패: {error}</Text>}
      {results ? (
        <FlatList
          data={results}
          keyExtractor={r => r.busRouteId}
          renderItem={renderRoute}
          ListEmptyComponent={
            <Text style={styles.empty}>그 번호의 버스가 없어요.</Text>
          }
        />
      ) : (
        <FlatList
          data={recent}
          keyExtractor={r => `${r.busRouteId}:${r.toArsId}`}
          ListHeaderComponent={
            <>
              <View style={styles.maps}>
                <Text style={styles.bold}>몇 번 탈지 모르겠어요?</Text>
                <Text style={styles.mapsText}>
                  이 앱은 길찾기가 없어요. 지도앱에서 번호 확인하고 돌아오세요.
                </Text>
                <View style={styles.mapButtons}>
                  {MAPS.map(m => (
                    <Pressable
                      key={m.name}
                      style={styles.ghost}
                      onPress={() => Linking.openURL(m.url)}
                    >
                      <Text style={styles.ghostText}>{m.name} 열기</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              {recent.length > 0 && (
                <Text style={styles.section}>최근 탄 버스</Text>
              )}
            </>
          }
          renderItem={({ item }) => (
            <Pressable style={styles.result} onPress={() => onPickRecent(item)}>
              <Text style={styles.routeName}>
                {item.routeName}{' '}
                <Text style={styles.badge}> {item.direction} 방면 </Text>
              </Text>
              <Text style={styles.muted}>
                {item.from} → {item.to} · {shortDate(item.at)}
              </Text>
            </Pressable>
          )}
        />
      )}
      {picked?.detail && (
        <Pressable
          style={styles.button}
          onPress={() => onPick(picked.route, picked.direction, picked.near)}
        >
          <Text style={styles.buttonText}>다음 · 내릴 곳 고르기</Text>
        </Pressable>
      )}
    </View>
  );
}

function shortDate(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const days = Math.round(
    (new Date(today.toDateString()).getTime() -
      new Date(d.toDateString()).getTime()) /
      86400000,
  );
  return days === 0
    ? '오늘'
    : days === 1
    ? '어제'
    : `${d.getMonth() + 1}/${d.getDate()}`;
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  back: { color: BLUE, fontSize: 15, marginBottom: 8 },
  title: { fontSize: 18, fontWeight: '700' },
  muted: { fontSize: 12, color: '#777', marginTop: 2 },
  bold: { fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8, marginVertical: 12 },
  input: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: BLUE,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  searchButton: {
    backgroundColor: BLUE,
    borderRadius: 8,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  small: { marginVertical: 8 },
  error: { color: '#c62828', marginVertical: 4 },
  empty: { textAlign: 'center', marginTop: 24, color: '#666' },
  result: {
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  resultOpen: {
    backgroundColor: '#eaf2ff',
    borderRadius: 10,
    paddingHorizontal: 10,
    borderBottomWidth: 0,
  },
  routeName: { fontSize: 16, fontWeight: '700' },
  type: { fontSize: 12, color: BLUE, fontWeight: '400' },
  badge: {
    fontSize: 11,
    color: 'white',
    backgroundColor: BLUE,
    fontWeight: '400',
  },
  dirs: { flexDirection: 'row', gap: 6, marginTop: 8, marginBottom: 4 },
  dir: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#c9d6ee',
    backgroundColor: 'white',
  },
  dirOn: { backgroundColor: BLUE, borderColor: BLUE },
  dirText: { fontSize: 13 },
  dirTextOn: { color: 'white', fontWeight: '600' },
  maps: {
    backgroundColor: '#fff8e8',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  mapsText: { fontSize: 12, color: '#666', marginVertical: 6 },
  mapButtons: { flexDirection: 'row', gap: 8 },
  ghost: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: BLUE,
    backgroundColor: 'white',
  },
  ghostText: { color: BLUE, fontWeight: '600', fontSize: 13 },
  section: { fontSize: 12, color: '#888', marginBottom: 2 },
  button: {
    padding: 14,
    borderRadius: 8,
    backgroundColor: BLUE,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonText: { color: 'white', fontWeight: '600' },
});
