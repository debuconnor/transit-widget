import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getRoute, MAX_STOPS_AHEAD, nearestStop, Route } from '../api/route';
import { Position } from '../location';
import { AlertPrefs } from '../types';
import { C } from '../ui/colors';
import { Tag } from '../ui/Controls';
import { Row, Section } from '../ui/List';
import { IOS } from '../ui/platform';
import { SheetTrip } from './AlightSheet';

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
  /** Stops before the destination to alert at, to mark that stop. */
  alertBefore: number;
  /** Opens the alert sheet for the chosen destination. */
  onDest: (trip: SheetTrip) => void;
}

export const DEFAULT_PREFS: AlertPrefs = {
  alertBefore: 2,
  alsoOneBefore: false,
  vibrate: true,
  voice: true,
};

/**
 * The route's stops from where the user gets on. Tapping a stop after it
 * opens the alert sheet (AlightSheet); a long press on any stop makes it the
 * boarding stop instead.
 */
export default function AlightPickScreen({
  routeName,
  busRouteId,
  board: initialBoard,
  vehId = '0',
  destArsId,
  alertBefore,
  onDest,
}: Props) {
  const [route, setRoute] = useState<Route | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [board, setBoard] = useState(-1);
  const [dest, setDest] = useState<number | null>(null);
  // A destination from a recent ride opens the sheet once the route is in.
  const openPreset = useRef(false);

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
          openPreset.current = d > 0;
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

  useEffect(() => {
    if (openPreset.current && route && dest !== null) {
      openPreset.current = false;
      open(dest);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, dest]);

  if (error || !route) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic">
        {error ? (
          <Text style={styles.error}>노선 정보를 못 불러왔어요: {error}</Text>
        ) : (
          <ActivityIndicator style={styles.loading} />
        )}
      </ScrollView>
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
  const alertAt = dest !== null ? dest - alertBefore : -1;
  const near = 'near' in initialBoard && initialBoard.near;

  function open(d: number) {
    setDest(d);
    onDest({
      routeName,
      busRouteId,
      vehId,
      stops: stops
        .slice(board, d + 1)
        .map((s, i) => (i === 0 ? { ...s, name: boardName } : s)),
      direction: headingOf(board).name,
    });
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
    >
      <Text style={styles.subtitle}>
        {headingOf(board).name} 방면
        {near ? ' · 내 위치에서 가까운 정류장부터' : ''}
      </Text>
      <Section
        style={styles.list}
        footer="내릴 정류장을 누르세요 · 타는 곳이 다르면 그 정류장을 길게 누르기"
      >
        {rows.flatMap(i => {
          const isDest = i === dest;
          const turn = i > board + 1 && runOf(i).from === i;
          const row = (
            <Row
              key={stops[i].seq}
              onPress={() => i > board && open(i)}
              onLongPress={() => {
                if (dest === null || i < dest) {
                  setBoard(i);
                }
              }}
              leading={
                <View
                  style={[
                    styles.dot,
                    i === board && styles.dotBoard,
                    i === alertAt && i > board && styles.dotAlert,
                    isDest && styles.dotDest,
                  ]}
                />
              }
              title={nameAt(i)}
              titleStyle={[
                (isDest || i === board) && styles.bold,
                i < board && styles.dim,
              ]}
              trailing={
                <>
                  {i === board && (
                    <Tag
                      text={near ? '여기서 타요' : '탑승'}
                      color={C.accent}
                    />
                  )}
                  {i === alertAt && i > board && (
                    <Tag text="여기서 알림" color={C.warning} />
                  )}
                  {isDest && <Tag text="하차" color={C.danger} />}
                </>
              }
            />
          );
          return turn
            ? [
                <Row
                  key={`turn:${i}`}
                  title={`↺ 여기서부터 ${runOf(i).name} 방면`}
                  titleStyle={styles.turn}
                />,
                row,
              ]
            : [row];
        })}
      </Section>
    </ScrollView>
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

const styles = StyleSheet.create({
  content: { paddingBottom: 40 },
  subtitle: {
    fontSize: IOS ? 15 : 14,
    color: C.textSecondary,
    paddingHorizontal: IOS ? 20 : 16,
    paddingTop: IOS ? 0 : 8,
  },
  error: { color: C.danger, margin: 16 },
  loading: { marginTop: 32 },
  list: { marginTop: 12 },
  bold: { fontWeight: IOS ? '600' : '500' },
  dim: { color: C.textSecondary },
  turn: { fontSize: 13, color: C.textSecondary },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: C.separator,
  },
  dotBoard: { borderColor: C.accent, backgroundColor: C.accent },
  dotAlert: { borderColor: C.warning },
  dotDest: { borderColor: C.danger, backgroundColor: C.danger },
});
