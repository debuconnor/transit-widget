import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { getRoute, MAX_STOPS_AHEAD, nearestStop, Route } from '../api/route';
import { Position } from '../location';
import { AlertPrefs, RecentRide, TripPlan } from '../types';

/** Where the ride starts: a known stop, or the stop nearest to the user. */
export type Boarding =
  | { seq: number; name?: string }
  | { direction: string; near: Position | null };

interface Props {
  routeName: string;
  busRouteId: string;
  board: Boarding;
  /** Vehicle of the next bus, when known from an arrival. */
  vehId?: string;
  /** Stop to preselect as the destination (from a recent ride). */
  destArsId?: string;
  prefs: AlertPrefs;
  onCancel: () => void;
  onStart: (
    plan: TripPlan,
    ride: RecentRide,
    prefs: AlertPrefs,
  ) => Promise<void>;
}

const BLUE = '#1e6be6';

export const DEFAULT_PREFS: AlertPrefs = {
  alertBefore: 2,
  alsoOneBefore: false,
  vibrate: true,
  voice: true,
};

/**
 * The route's stops from where the user gets on. Tapping a stop after it
 * opens a sheet with the alert settings and "탑승했어요"; a long press on any
 * stop makes it the boarding stop instead.
 */
export default function AlightPickScreen({
  routeName,
  busRouteId,
  board: initialBoard,
  vehId = '0',
  destArsId,
  prefs: initialPrefs,
  onCancel,
  onStart,
}: Props) {
  const [route, setRoute] = useState<Route | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [board, setBoard] = useState(-1);
  const [dest, setDest] = useState<number | null>(null);
  const [prefs, setPrefs] = useState(initialPrefs);
  const [showOptions, setShowOptions] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    getRoute(busRouteId)
      .then(r => {
        const b = boardingIndex(r, initialBoard);
        if (b < 0) {
          setError('노선에서 이 정류장을 찾지 못했어요.');
          return;
        }
        setRoute(r);
        setBoard(b);
        if (destArsId) {
          const d = r.stops.findIndex(
            (s, i) =>
              i > b && i <= b + MAX_STOPS_AHEAD && s.arsId === destArsId,
          );
          setDest(d > 0 ? d : null);
        }
      })
      .catch(e => setError(e instanceof Error ? e.message : String(e)));
    // Only on open; later changes come from the user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runOf = (i: number) =>
    route!.directions.find(d => i >= d.from && i <= d.to)!;
  // A run's last stop is where it turns; a bus boarding there heads on into
  // the next run.
  const headingOf = (i: number) =>
    runOf(i).to === i && i + 1 < route!.stops.length ? runOf(i + 1) : runOf(i);

  // Two stops before the boarding stop (to move it back), then up to
  // MAX_STOPS_AHEAD after it, across a turnaround if the ride goes on.
  const rows = useMemo(() => {
    if (!route || board < 0) {
      return [];
    }
    const first = Math.max(runOf(board).from, board - 2);
    const last = Math.min(route.stops.length - 1, board + MAX_STOPS_AHEAD);
    return Array.from({ length: last - first + 1 }, (_, k) => first + k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, board]);

  if (error) {
    return (
      <View style={styles.container}>
        <Back onPress={onCancel} />
        <Text style={styles.error}>노선 정보를 못 불러왔어요: {error}</Text>
      </View>
    );
  }
  if (!route) {
    return (
      <View style={styles.container}>
        <Back onPress={onCancel} />
        <ActivityIndicator style={styles.loading} />
      </View>
    );
  }

  const stops = route.stops;
  const boardName =
    'seq' in initialBoard &&
    initialBoard.name &&
    stops[board].seq === initialBoard.seq
      ? initialBoard.name
      : stops[board].name;
  const nameAt = (i: number) => (i === board ? boardName : stops[i].name);
  const alertAt = dest !== null ? dest - prefs.alertBefore : -1;
  const near = 'near' in initialBoard && initialBoard.near;

  const start = async () => {
    const left = dest! - board;
    const plan: TripPlan = {
      routeName,
      busRouteId,
      vehId,
      stops: stops
        .slice(board, dest! + 1)
        .map((s, i) => (i === 0 ? { ...s, name: boardName } : s)),
      ...prefs,
      alsoOneBefore: prefs.alsoOneBefore && prefs.alertBefore > 1 && left > 1,
    };
    const ride: RecentRide = {
      routeName,
      busRouteId,
      direction: headingOf(board).name,
      from: boardName,
      to: stops[dest!].name,
      toArsId: stops[dest!].arsId,
      at: new Date().toISOString(),
    };
    setStarting(true);
    try {
      await onStart(plan, ride, prefs);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStarting(false);
    }
  };

  return (
    <View style={styles.container}>
      <Back onPress={onCancel} />
      <Text style={styles.title}>{routeName} · 어디서 내려요?</Text>
      <Text style={styles.muted}>
        {headingOf(board).name} 방면
        {near ? ' · 내 위치에서 가까운 정류장부터' : ''}
      </Text>
      <FlatList
        style={styles.list}
        data={rows}
        keyExtractor={i => String(stops[i].seq)}
        renderItem={({ item: i }) => {
          const isDest = i === dest;
          const turn = i > board + 1 && runOf(i).from === i;
          return (
            <>
              {turn && (
                <Text style={styles.turn}>
                  ↺ 여기서부터 {runOf(i).name} 방면
                </Text>
              )}
              <Pressable
                onPress={() => i > board && setDest(i)}
                onLongPress={() => {
                  if (dest === null || i < dest) {
                    setBoard(i);
                  }
                }}
                style={[
                  styles.stop,
                  isDest && styles.stopDest,
                  i < board && styles.before,
                ]}
              >
                <View
                  style={[
                    styles.dot,
                    i === board && styles.dotBoard,
                    i === alertAt && i > board && styles.dotAlert,
                    isDest && styles.dotDest,
                  ]}
                />
                <Text
                  style={[
                    styles.stopName,
                    (isDest || i === board) && styles.bold,
                    i < board && styles.dim,
                  ]}
                >
                  {nameAt(i)}
                </Text>
                {i === board && (
                  <Tag text={near ? '📍 여기서 타요' : '탑승'} color={BLUE} />
                )}
                {i === alertAt && i > board && (
                  <Tag text="🔔 여기서 알림" color="#b06000" />
                )}
                {isDest && <Tag text="하차" color="#d93025" />}
              </Pressable>
            </>
          );
        }}
      />
      <Text style={styles.hint}>
        내릴 정류장을 누르세요 · 타는 곳이 다르면 그 정류장을 길게 누르기
      </Text>

      {dest !== null && (
        <>
          <Pressable style={styles.shade} onPress={() => setDest(null)} />
          <View style={styles.sheet}>
            <View style={styles.grab} />
            <Text style={styles.sheetTitle}>
              {boardName} → {stops[dest].name}
            </Text>
            <Text style={styles.muted}>
              {dest - board}정거장 · {routeName}번
              {dest - board <= prefs.alertBefore
                ? ' · 출발하자마자 알려드려요'
                : ` · ${stops[alertAt].name} 지나면 알려드려요`}
            </Text>
            <View style={styles.segment}>
              {[1, 2, 3].map(n => (
                <Pressable
                  key={n}
                  style={[
                    styles.segItem,
                    prefs.alertBefore === n && styles.segOn,
                  ]}
                  onPress={() => setPrefs({ ...prefs, alertBefore: n })}
                >
                  <Text style={prefs.alertBefore === n && styles.bold}>
                    {n}정거장 전
                  </Text>
                </Pressable>
              ))}
            </View>
            {showOptions ? (
              <>
                <Toggle
                  label="📳 진동 알림"
                  value={prefs.vibrate}
                  onChange={vibrate => setPrefs({ ...prefs, vibrate })}
                />
                <Toggle
                  label="🎧 이어폰 끼면 음성으로"
                  value={prefs.voice}
                  onChange={voice => setPrefs({ ...prefs, voice })}
                />
                {prefs.alertBefore > 1 && (
                  <Toggle
                    label="1정거장 전에도 한 번 더"
                    value={prefs.alsoOneBefore}
                    onChange={alsoOneBefore =>
                      setPrefs({ ...prefs, alsoOneBefore })
                    }
                  />
                )}
              </>
            ) : (
              <Pressable
                style={styles.summary}
                onPress={() => setShowOptions(true)}
              >
                <Text style={styles.summaryText}>{summary(prefs)}</Text>
                <Text style={styles.link}>설정 ›</Text>
              </Pressable>
            )}
            <Pressable
              style={[styles.button, starting && styles.disabled]}
              disabled={starting}
              onPress={start}
            >
              <Text style={styles.buttonText}>🚌 탑승했어요</Text>
            </Pressable>
            <Text style={styles.note}>
              앱을 닫아도 알림은 계속돼요. 앱을 완전히 종료하면 꺼져요.
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

function boardingIndex(route: Route, board: Boarding): number {
  if ('seq' in board) {
    return route.stops.findIndex(s => s.seq === board.seq);
  }
  const run =
    route.directions.find(d => d.name === board.direction) ??
    route.directions[0];
  if (!run) {
    return -1;
  }
  // The turn stop before the run also heads this way.
  const from = Math.max(0, run.from - 1);
  return board.near
    ? nearestStop(route.stops, from, run.to, board.near.lat, board.near.lng)
        .index
    : run.from;
}

function summary(p: AlertPrefs) {
  const parts = [
    p.vibrate ? '📳 진동' : '📳 진동 끔',
    p.voice ? '🎧 이어폰 음성' : '🎧 음성 끔',
  ];
  if (p.alsoOneBefore && p.alertBefore > 1) {
    parts.push('1정거장 전 한 번 더');
  }
  return parts.join(' · ');
}

function Back({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <Text style={styles.back}>‹ 뒤로</Text>
    </Pressable>
  );
}

function Tag({ text, color }: { text: string; color: string }) {
  return (
    <Text style={[styles.tag, { color, borderColor: color }]}>{text}</Text>
  );
}

function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.toggle}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  back: { color: BLUE, fontSize: 15, marginBottom: 8 },
  title: { fontSize: 18, fontWeight: '700' },
  muted: { fontSize: 12, color: '#777', marginTop: 2 },
  error: { color: '#c62828', marginTop: 8 },
  loading: { marginTop: 32 },
  list: { marginTop: 8 },
  stop: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  before: { opacity: 0.6 },
  stopDest: { backgroundColor: '#fdeceb', borderRadius: 6 },
  stopName: { flex: 1, fontSize: 15 },
  bold: { fontWeight: '700' },
  dim: { color: '#999' },
  turn: { fontSize: 12, color: '#777', paddingVertical: 6, paddingLeft: 6 },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#bbb',
    marginRight: 10,
  },
  dotBoard: { borderColor: BLUE, backgroundColor: BLUE },
  dotAlert: { borderColor: '#f29900' },
  dotDest: { borderColor: '#d93025', backgroundColor: '#d93025' },
  tag: {
    fontSize: 11,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 6,
    marginLeft: 6,
    overflow: 'hidden',
  },
  hint: { fontSize: 12, color: '#888', textAlign: 'center', marginTop: 8 },
  shade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'white',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 12,
  },
  grab: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#ddd',
    marginBottom: 10,
  },
  sheetTitle: { fontSize: 17, fontWeight: '700' },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#eef0f4',
    borderRadius: 8,
    padding: 3,
    marginVertical: 10,
  },
  segItem: { flex: 1, alignItems: 'center', padding: 7, borderRadius: 6 },
  segOn: { backgroundColor: 'white' },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  summaryText: { fontSize: 13, color: '#555' },
  link: { fontSize: 13, color: BLUE },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  toggleLabel: { flex: 1, fontSize: 14 },
  note: { fontSize: 11, color: '#888', textAlign: 'center', marginTop: 8 },
  button: {
    padding: 14,
    borderRadius: 8,
    backgroundColor: BLUE,
    alignItems: 'center',
  },
  disabled: { opacity: 0.5 },
  buttonText: { color: 'white', fontWeight: '600' },
});
