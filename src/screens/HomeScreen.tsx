import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getBikeCounts } from '../api/bike';
import { directionOf, getBusArrivals } from '../api/bus';
import { isMockBike, isMockBus } from '../config';
import {
  AlightStatus,
  BusArrival,
  Favorite,
  FavoriteKind,
  NearbyStop,
} from '../types';
import NearbyCard from './NearbyCard';

interface Props {
  favorites: Favorite[];
  onAdd: (kind: FavoriteKind) => void;
  onRemove: (fav: Favorite) => void;
  onToggleRoute: (fav: Favorite, route: string) => void;
  onAlight: (fav: Favorite, arrival: BusArrival) => void;
  onNearbyAlight: (stop: NearbyStop, arrival: BusArrival) => void;
  onAddNearby: (stop: NearbyStop) => void;
  /** Opens the bus number first alight flow. */
  onRouteAlert: () => void;
  /** Ride being followed in the background, shown as a banner. */
  ride: AlightStatus | null;
  onOpenRide: () => void;
}

type Live = { bus: Record<string, BusArrival[]>; bike: Map<string, number> };

const formatMinutes = (a: BusArrival) =>
  a.minutes === null
    ? a.message
    : a.minutes === 0
    ? '곧 도착'
    : `${a.minutes}분`;

// Same rule as the widgets: "곧 도착" and under 5 minutes are shown in red.
const isUrgent = (a: BusArrival) => a.minutes !== null && a.minutes < 5;

const NO_ROUTE_HINT = '알려주길 원하는 버스를 선택해보세요.';

export default function HomeScreen({
  favorites,
  onAdd,
  onRemove,
  onToggleRoute,
  onAlight,
  onNearbyAlight,
  onAddNearby,
  onRouteAlert,
  ride,
  onOpenRide,
}: Props) {
  const [live, setLive] = useState<Live>({ bus: {}, bike: new Map() });
  const [nearbyKey, setNearbyKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const busFavs = favorites.filter(f => f.kind === 'bus');
      const bikeIds = favorites.filter(f => f.kind === 'bike').map(f => f.id);
      const [busResults, bike] = await Promise.all([
        Promise.all(busFavs.map(f => getBusArrivals(f.id))),
        bikeIds.length ? getBikeCounts(bikeIds) : new Map<string, number>(),
      ]);
      const bus: Live['bus'] = {};
      busFavs.forEach((f, i) => (bus[f.id] = busResults[i]));
      setLive({ bus, bike });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [favorites]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const renderItem = ({ item }: { item: Favorite }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>
          {item.kind === 'bus' ? '🚌' : '🚲'} {item.name}
        </Text>
        <Pressable onPress={() => onRemove(item)} hitSlop={8}>
          <Text style={styles.remove}>삭제</Text>
        </Pressable>
      </View>
      {item.kind === 'bus' ? (
        <>
          {directionOf(live.bus[item.id] ?? []) && (
            <Text style={styles.direction}>
              → {directionOf(live.bus[item.id] ?? [])} 방면
            </Text>
          )}
          {!item.routes?.length && (
            <Text style={styles.hint}>{NO_ROUTE_HINT}</Text>
          )}
          {(live.bus[item.id] ?? []).map(a => {
            const checked = item.routes?.includes(a.route) ?? false;
            return (
              <Pressable
                key={a.route}
                style={styles.routeRow}
                onPress={() => onToggleRoute(item, a.route)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
              >
                <Text style={[styles.check, checked && styles.checked]}>
                  {checked ? '✓' : ''}
                </Text>
                <Text style={styles.line}>{a.route} · </Text>
                <Text style={[styles.line, isUrgent(a) && styles.urgent]}>
                  {formatMinutes(a)}
                </Text>
                <Pressable
                  style={styles.alight}
                  onPress={() => onAlight(item, a)}
                  hitSlop={6}
                >
                  <Text style={styles.alightText}>🔔 하차 알림</Text>
                </Pressable>
              </Pressable>
            );
          })}
        </>
      ) : (
        <Text style={styles.line}>
          대여 가능 {live.bike.get(item.id) ?? '-'}대
        </Text>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      {ride && !ride.ended && (
        <Pressable style={styles.ride} onPress={onOpenRide}>
          <Text style={styles.rideTitle}>
            🚌 {ride.plan.routeName}번 ·{' '}
            {ride.plan.stops[ride.plan.stops.length - 1].name}까지{' '}
            {ride.plan.stops.length - 1 - ride.passed}정거장 ›
          </Text>
          <Text style={styles.rideSub}>
            다음 정류장{' '}
            {
              ride.plan.stops[
                Math.min(ride.passed + 1, ride.plan.stops.length - 1)
              ].name
            }{' '}
            · 눌러서 보기
          </Text>
        </Pressable>
      )}
      {(isMockBus() || isMockBike()) && (
        <Text style={styles.banner}>
          API 키가 없어 샘플 데이터를 보여주는 중이에요.
        </Text>
      )}
      {error && <Text style={styles.error}>불러오기 실패: {error}</Text>}
      <FlatList
        data={favorites}
        keyExtractor={f => `${f.kind}:${f.id}`}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => {
              setNearbyKey(k => k + 1);
              refresh();
            }}
          />
        }
        ListHeaderComponent={
          <NearbyCard
            refreshKey={nearbyKey}
            formatMinutes={formatMinutes}
            isUrgent={isUrgent}
            onAlight={onNearbyAlight}
            onFavorite={onAddNearby}
            isFavorite={stop =>
              favorites.some(f => f.kind === 'bus' && f.id === stop.arsId)
            }
          />
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            자주 가는 정류장이나 대여소를 추가해 보세요.
          </Text>
        }
        ListFooterComponent={
          <Text style={styles.guide}>
            {Platform.OS === 'ios'
              ? '홈 화면을 길게 눌러 + 버튼 → "대중교통 알리미" 위젯을 추가하세요.'
              : '홈 화면을 길게 눌러 위젯 → "대중교통 알리미"를 추가하세요.'}
          </Text>
        }
      />
      <Pressable style={styles.wide} onPress={onRouteAlert}>
        <Text style={styles.buttonText}>🔔 버스 번호로 하차 알림</Text>
      </Pressable>
      <View style={styles.actions}>
        <Pressable
          style={[styles.button, styles.secondary]}
          onPress={() => onAdd('bus')}
        >
          <Text style={styles.secondaryText}>+ 버스 정류장</Text>
        </Pressable>
        <Pressable
          style={[styles.button, styles.secondary]}
          onPress={() => onAdd('bike')}
        >
          <Text style={styles.secondaryText}>+ 따릉이 대여소</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  banner: { backgroundColor: '#fff4d6', padding: 8, marginBottom: 8 },
  error: { color: '#c62828', marginBottom: 8 },
  card: {
    padding: 12,
    marginBottom: 8,
    borderRadius: 8,
    backgroundColor: '#f2f4f7',
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  cardTitle: { fontSize: 16, fontWeight: '600', marginBottom: 4 },
  remove: { color: '#c62828' },
  line: { fontSize: 14, paddingVertical: 2 },
  urgent: { color: '#e53935', fontWeight: '600' },
  direction: { fontSize: 13, color: '#666', marginBottom: 2 },
  hint: { fontSize: 13, color: '#1e6be6', paddingVertical: 2 },
  routeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  alight: {
    marginLeft: 'auto',
    borderWidth: 1,
    borderColor: '#1e6be6',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  alightText: { color: '#1e6be6', fontSize: 12 },
  ride: {
    backgroundColor: '#1e6be6',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  rideTitle: { color: 'white', fontWeight: '700', fontSize: 15 },
  rideSub: { color: 'white', opacity: 0.9, fontSize: 12, marginTop: 2 },
  check: {
    width: 20,
    height: 20,
    marginRight: 8,
    borderWidth: 1.5,
    borderColor: '#9aa3ae',
    borderRadius: 4,
    textAlign: 'center',
    lineHeight: 17,
    color: 'white',
    fontWeight: '700',
    overflow: 'hidden',
  },
  checked: { backgroundColor: '#1e6be6', borderColor: '#1e6be6' },
  empty: { textAlign: 'center', marginTop: 32, color: '#666' },
  guide: { marginTop: 16, color: '#666', fontSize: 13 },
  actions: { flexDirection: 'row', gap: 8, paddingTop: 8 },
  button: {
    flex: 1,
    padding: 14,
    borderRadius: 8,
    backgroundColor: '#1e6be6',
    alignItems: 'center',
  },
  buttonText: { color: 'white', fontWeight: '600' },
  wide: {
    marginTop: 8,
    padding: 14,
    borderRadius: 8,
    backgroundColor: '#1e6be6',
    alignItems: 'center',
  },
  secondary: {
    backgroundColor: 'white',
    borderWidth: 1.5,
    borderColor: '#1e6be6',
    padding: 11,
  },
  secondaryText: { color: '#1e6be6', fontWeight: '600' },
});
