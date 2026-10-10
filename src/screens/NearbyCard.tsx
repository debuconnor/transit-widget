import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { directionOf, getBusArrivals, getNearbyStops } from '../api/bus';
import { currentPosition } from '../location';
import { BusArrival, NearbyStop } from '../types';

interface Props {
  /** Changes when the home screen is pulled to refresh. */
  refreshKey: number;
  formatMinutes: (a: BusArrival) => string;
  isUrgent: (a: BusArrival) => boolean;
  onAlight: (stop: NearbyStop, arrival: BusArrival) => void;
  onFavorite: (stop: NearbyStop) => void;
  isFavorite: (stop: NearbyStop) => boolean;
}

/** How many nearby stops are offered as chips. */
const CHIPS = 3;

type State =
  | { kind: 'loading' }
  | { kind: 'noLocation' }
  | { kind: 'none' }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; stops: NearbyStop[] };

/**
 * Arrivals at the stop nearest to the user, found when the app opens: one
 * position fix, one nearby-stops call and one arrivals call (one more per
 * chip tapped).
 */
export default function NearbyCard({
  refreshKey,
  formatMinutes,
  isUrgent,
  onAlight,
  onFavorite,
  isFavorite,
}: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [selected, setSelected] = useState(0);
  const [arrivals, setArrivals] = useState<BusArrival[] | null>(null);

  const locate = useCallback(async () => {
    setState({ kind: 'loading' });
    setArrivals(null);
    const pos = await currentPosition();
    if (!pos) {
      setState({ kind: 'noLocation' });
      return;
    }
    try {
      const stops = (await getNearbyStops(pos.lat, pos.lng)).slice(0, CHIPS);
      setSelected(0);
      setState(stops.length ? { kind: 'ok', stops } : { kind: 'none' });
    } catch (e) {
      setState({
        kind: 'error',
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }, []);

  useEffect(() => {
    locate();
  }, [locate, refreshKey]);

  const stop = state.kind === 'ok' ? state.stops[selected] : null;

  useEffect(() => {
    if (!stop) {
      return;
    }
    let live = true;
    setArrivals(null);
    getBusArrivals(stop.arsId)
      .then(a => live && setArrivals(a))
      .catch(() => live && setArrivals([]));
    return () => {
      live = false;
    };
  }, [stop]);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>📍 지금 가까운 정류장</Text>
        <Pressable onPress={locate} hitSlop={8}>
          <Text style={styles.link}>다시 찾기 ↻</Text>
        </Pressable>
      </View>
      {state.kind === 'loading' && <ActivityIndicator style={styles.pad} />}
      {state.kind === 'noLocation' && (
        <Text style={styles.muted}>
          위치를 허용하면 가까운 정류장 도착정보를 보여줘요.
        </Text>
      )}
      {state.kind === 'none' && (
        <Text style={styles.muted}>300m 안에 버스 정류장이 없어요.</Text>
      )}
      {state.kind === 'error' && (
        <Text style={styles.error}>불러오기 실패: {state.message}</Text>
      )}
      {state.kind === 'ok' && stop && (
        <>
          <View style={styles.chips}>
            {state.stops.map((s, i) => (
              <Pressable
                key={s.arsId}
                style={[styles.chip, i === selected && styles.chipOn]}
                onPress={() => setSelected(i)}
              >
                <Text
                  style={[styles.chipText, i === selected && styles.chipTextOn]}
                  numberOfLines={1}
                >
                  {s.name} · {s.dist}m
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.muted}>
            {stop.arsId}
            {arrivals && directionOf(arrivals)
              ? ` · → ${directionOf(arrivals)} 방면`
              : ''}
          </Text>
          {!arrivals && <ActivityIndicator style={styles.pad} />}
          {arrivals?.length === 0 && (
            <Text style={styles.muted}>도착 정보가 없어요.</Text>
          )}
          {arrivals?.map(a => (
            <View key={a.route} style={styles.row}>
              <Text style={styles.line}>
                <Text style={styles.bold}>{a.route}</Text> ·{' '}
              </Text>
              <Text style={[styles.line, isUrgent(a) && styles.urgent]}>
                {formatMinutes(a)}
              </Text>
              <Pressable
                style={styles.alight}
                onPress={() => onAlight(stop, a)}
                hitSlop={6}
              >
                <Text style={styles.alightText}>🔔 하차 알림</Text>
              </Pressable>
            </View>
          ))}
          {!isFavorite(stop) && (
            <Pressable onPress={() => onFavorite(stop)} hitSlop={6}>
              <Text style={styles.favorite}>☆ 즐겨찾기에 추가</Text>
            </Pressable>
          )}
        </>
      )}
    </View>
  );
}

const BLUE = '#1e6be6';

const styles = StyleSheet.create({
  card: {
    padding: 12,
    marginBottom: 8,
    borderRadius: 8,
    backgroundColor: '#eaf2ff',
    borderWidth: 1.5,
    borderColor: BLUE,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  title: { fontSize: 16, fontWeight: '600' },
  link: { color: BLUE, fontSize: 12 },
  muted: { fontSize: 12, color: '#666', marginBottom: 2 },
  error: { color: '#c62828', fontSize: 13 },
  pad: { marginVertical: 6 },
  chips: { flexDirection: 'row', gap: 6, marginBottom: 6, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#c9d6ee',
    backgroundColor: 'white',
    maxWidth: '100%',
  },
  chipOn: { backgroundColor: BLUE, borderColor: BLUE },
  chipText: { fontSize: 12, color: '#334' },
  chipTextOn: { color: 'white', fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  line: { fontSize: 14 },
  bold: { fontWeight: '700' },
  urgent: { color: '#e53935', fontWeight: '600' },
  alight: {
    marginLeft: 'auto',
    borderWidth: 1,
    borderColor: BLUE,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  alightText: { color: BLUE, fontSize: 12 },
  favorite: { color: BLUE, fontSize: 12, marginTop: 6 },
});
