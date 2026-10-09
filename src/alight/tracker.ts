import { RouteStop, TripPlan } from '../types';

// Counts stops left on a ride from GPS fixes. Ported 1:1 to Kotlin
// (AlightTracker.kt) and Swift (AlightTracker.swift); all three run the
// shared cases in __tests__/fixtures/alight-trips.json.

/** A fix this far from the next stop counts as being at it. */
export const REACH_M = 60;
/** Fixes less accurate than this are ignored. */
export const MAX_ACCURACY_M = 100;
/** Route segments are checked this many stops ahead. Keeps a stop on the
 * way back of a U-turn route from matching on the way out. */
export const LOOKAHEAD = 3;
/** The first segment (in route order) at least this close wins. */
export const SNAP_M = 50;
/** Otherwise the closest segment wins, up to this far off the route. */
export const MAX_OFF_ROUTE_M = 200;

export type AlightEvent =
  | { kind: 'alert'; stopsLeft: number }
  | { kind: 'arrived' };

export interface TrackerState {
  /** Index into plan.stops of the last stop reached or passed. */
  passed: number;
  /** stopsLeft values already alerted for. */
  alerted: number[];
}

export const initialState = (): TrackerState => ({ passed: 0, alerted: [] });

export function stopsLeft(plan: TripPlan, state: TrackerState): number {
  return plan.stops.length - 1 - state.passed;
}

export function distanceM(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(a));
}

const dist = (lat: number, lng: number, s: RouteStop) =>
  distanceM(lat, lng, s.lat, s.lng);

/** Where a fix falls on the straight line from stop a to stop b. */
function project(a: RouteStop, b: RouteStop, lat: number, lng: number) {
  // Local flat metres around a; fine at stop-to-stop distances.
  const kx = 111320 * Math.cos((a.lat * Math.PI) / 180);
  const ky = 111320;
  const bx = (b.lng - a.lng) * kx;
  const by = (b.lat - a.lat) * ky;
  const px = (lng - a.lng) * kx;
  const py = (lat - a.lat) * ky;
  const len = Math.hypot(bx, by);
  const t =
    len === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / len ** 2));
  return { along: t * len, len, off: Math.hypot(px - t * bx, py - t * by) };
}

/**
 * Alerts that are due now, given the stops left. Pure, so starting a trip
 * can call it before any fix arrives (a destination 2 stops away alerts at
 * once).
 */
export function dueEvents(plan: TripPlan, state: TrackerState): AlightEvent[] {
  const left = stopsLeft(plan, state);
  if (left <= 0) {
    return [{ kind: 'arrived' }];
  }
  const events: AlightEvent[] = [];
  const marks = plan.alsoOneBefore ? [plan.alertBefore, 1] : [plan.alertBefore];
  for (const mark of marks) {
    if (left <= mark && !state.alerted.includes(mark)) {
      state.alerted.push(mark);
      // Two marks crossed by one fix give one alert with the real count.
      if (!events.length) {
        events.push({ kind: 'alert', stopsLeft: left });
      }
    }
  }
  return events;
}

/** Feeds one GPS fix. Mutates state and returns the events it caused. */
export function update(
  plan: TripPlan,
  state: TrackerState,
  lat: number,
  lng: number,
  accuracyM: number,
): AlightEvent[] {
  if (accuracyM > MAX_ACCURACY_M || stopsLeft(plan, state) <= 0) {
    return [];
  }
  const { stops } = plan;
  let passed = state.passed;
  // The next stop itself; never a later one, which could be across the road.
  if (dist(lat, lng, stops[passed + 1]) <= REACH_M) {
    passed++;
  }
  // Segment j runs from stop j to stop j+1.
  const lastSeg = Math.min(state.passed + LOOKAHEAD - 1, stops.length - 2);
  let best: { j: number; along: number; len: number; off: number } | null =
    null;
  for (let j = state.passed; j <= lastSeg; j++) {
    const p = { j, ...project(stops[j], stops[j + 1], lat, lng) };
    if (p.off <= SNAP_M) {
      best = p;
      break;
    }
    if (p.off <= MAX_OFF_ROUTE_M && (!best || p.off < best.off)) {
      best = p;
    }
  }
  if (best) {
    const reached = best.along >= best.len - REACH_M ? best.j + 1 : best.j;
    passed = Math.max(passed, reached);
  }
  if (passed === state.passed) {
    return [];
  }
  state.passed = passed;
  return dueEvents(plan, state);
}

const COUNT_WORDS = ['', '한', '두', '세'];

/** Notification text. */
export function alertText(plan: TripPlan, left: number): string {
  const dest = plan.stops[plan.stops.length - 1].name;
  return left === 1
    ? `다음 정류장 ${dest}에서 내리세요.`
    : `${left}정거장 남았어요. ${dest}에서 내리세요.`;
}

/** What the voice says. */
export function speechText(plan: TripPlan, left: number): string {
  const dest = plan.stops[plan.stops.length - 1].name;
  return left === 1
    ? `다음 정류장은 ${dest}입니다. 내릴 준비하세요.`
    : `${dest} 정류장까지 ${
        COUNT_WORDS[left] ?? left
      } 정거장 남았습니다. 내릴 준비하세요.`;
}
