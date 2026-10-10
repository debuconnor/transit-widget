import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getBikeCounts } from '../api/bike';
import { directionOf, getBusArrivals } from '../api/bus';
import { isMockBike, isMockBus } from '../config';
import { AlightStatus, BusArrival, Favorite, NearbyStop } from '../types';
import { C } from '../ui/colors';
import { Check, FloatingAction, TonalIconButton } from '../ui/Controls';
import Icon from '../ui/Icon';
import { Leading, Row, Section } from '../ui/List';
import { IOS } from '../ui/platform';
import Minutes from './Minutes';
import NearbyCard from './NearbyCard';

interface Props {
  favorites: Favorite[];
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

const NO_ROUTE_HINT = '알려주길 원하는 버스를 선택해보세요.';

export default function HomeScreen({
  favorites,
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

  const remove = (item: Favorite) => (
    <Pressable
      onPress={() => onRemove(item)}
      hitSlop={8}
      accessibilityLabel={`${item.name} 삭제`}
    >
      {IOS ? (
        <Text style={styles.remove}>삭제</Text>
      ) : (
        <Icon name="delete" size={22} color={C.textSecondary} />
      )}
    </Pressable>
  );

  const renderBus = (item: Favorite) => {
    const arrivals = live.bus[item.id] ?? [];
    const direction = directionOf(arrivals);
    const note = [direction && `→ ${direction} 방면`]
      .concat(item.routes?.length ? [] : [NO_ROUTE_HINT])
      .filter(Boolean)
      .join('\n');
    return (
      <Section key={`bus:${item.id}`} title={item.name} action={remove(item)}>
        {note !== '' && (
          <Row title={note} titleStyle={styles.note} style={styles.noteRow} />
        )}
        {arrivals.map(a => {
          const checked = item.routes?.includes(a.route) ?? false;
          return (
            <Row
              key={a.route}
              onPress={() => onToggleRoute(item, a.route)}
              leading={<Check checked={checked} />}
              title={a.route}
              titleStyle={styles.route}
              trailing={
                <>
                  <Minutes arrival={a} />
                  <TonalIconButton
                    icon="notifications"
                    label={`${a.route} 하차 알림`}
                    onPress={() => onAlight(item, a)}
                  />
                </>
              }
            />
          );
        })}
      </Section>
    );
  };

  const renderBike = (item: Favorite) => (
    <Section key={`bike:${item.id}`} title={item.name} action={remove(item)}>
      <Row
        leading={
          <Leading color={C.container2}>
            <Icon
              name="pedalBike"
              size={IOS ? 20 : 22}
              color={C.onContainer2}
            />
          </Leading>
        }
        title="대여 가능"
        trailing={
          <Text style={styles.count}>{live.bike.get(item.id) ?? '-'}대</Text>
        }
      />
    </Section>
  );

  return (
    <View style={styles.container}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => {
              setNearbyKey(k => k + 1);
              refresh();
            }}
          />
        }
      >
        {ride && !ride.ended && (
          <Section>
            <Row
              onPress={onOpenRide}
              leading={
                <Leading color={C.container}>
                  <Icon
                    name="directionsBusFill"
                    size={IOS ? 20 : 22}
                    color={C.onContainer}
                  />
                </Leading>
              }
              title={`${ride.plan.routeName}번 · ${
                ride.plan.stops[ride.plan.stops.length - 1].name
              }까지 ${ride.plan.stops.length - 1 - ride.passed}정거장`}
              titleStyle={styles.route}
              subtitle={`다음 정류장 ${
                ride.plan.stops[
                  Math.min(ride.passed + 1, ride.plan.stops.length - 1)
                ].name
              }`}
              trailing={
                <Icon name="chevronRight" size={22} color={C.textSecondary} />
              }
            />
          </Section>
        )}
        {(isMockBus() || isMockBike()) && (
          <Text style={styles.banner}>
            API 키가 없어 샘플 데이터를 보여주는 중이에요.
          </Text>
        )}
        {error && <Text style={styles.error}>불러오기 실패: {error}</Text>}
        <NearbyCard
          refreshKey={nearbyKey}
          onAlight={onNearbyAlight}
          onFavorite={onAddNearby}
          isFavorite={stop =>
            favorites.some(f => f.kind === 'bus' && f.id === stop.arsId)
          }
        />
        {favorites.map(f => (f.kind === 'bus' ? renderBus(f) : renderBike(f)))}
        {favorites.length === 0 && (
          <Text style={styles.empty}>
            위 + 버튼으로 자주 가는 정류장이나 대여소를 추가해 보세요.
          </Text>
        )}
        <Text style={styles.guide}>
          {IOS
            ? '홈 화면을 길게 눌러 + 버튼 → "대중교통 알리미" 위젯을 추가하세요.'
            : '홈 화면을 길게 눌러 위젯 → "대중교통 알리미"를 추가하세요.'}
        </Text>
      </ScrollView>
      <FloatingAction
        label="버스 번호로 하차 알림"
        shortLabel="하차 알림"
        icon={IOS ? 'notificationsFill' : 'notifications'}
        onPress={onRouteAlert}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  // Room for the floating action.
  content: { paddingBottom: 120 },
  banner: {
    marginHorizontal: 16,
    marginTop: 12,
    fontSize: 13,
    color: C.textSecondary,
  },
  error: { marginHorizontal: 16, marginTop: 12, color: C.danger },
  remove: { color: C.danger, fontSize: 15 },
  noteRow: { minHeight: 0, paddingBottom: 0 },
  note: { fontSize: 13, color: C.textSecondary },
  route: { fontWeight: IOS ? '600' : '500' },
  count: { fontSize: IOS ? 17 : 16, fontWeight: '600', color: C.text },
  empty: {
    textAlign: 'center',
    marginTop: 32,
    marginHorizontal: 32,
    color: C.textSecondary,
  },
  guide: {
    marginTop: 20,
    marginHorizontal: IOS ? 36 : 16,
    color: C.textSecondary,
    fontSize: 13,
  },
});
