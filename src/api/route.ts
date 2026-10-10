import { distanceM } from '../alight/tracker';
import { KEYS, isMockBus } from '../config';
import { BusArrival, BusRoute, RouteStop } from '../types';
import { fetchJson } from './http';

// Seoul bus API (data.go.kr "서울특별시_노선정보조회 서비스"). The operation
// name really is spelled "Staion".
const BASE = 'http://ws.bus.go.kr/api/rest/busRouteInfo';
const URL = `${BASE}/getStaionByRoute`;

interface RouteResponse {
  msgHeader: { headerCd: string; headerMsg: string };
  msgBody: {
    itemList:
      | {
          seq: string;
          arsId: string;
          stationNm: string;
          gpsX: string;
          gpsY: string;
          /** Where the bus is heading from this stop, e.g. "서울역". */
          direction?: string;
        }[]
      | null;
  };
}

/** A run of consecutive stops heading the same way. */
export interface RouteDirection {
  /** Final stop of this run, e.g. "서울역" (shown as "서울역 방면"). */
  name: string;
  /** Index into the route's stops of the first and last stop of the run. */
  from: number;
  to: number;
}

export interface Route {
  stops: RouteStop[];
  directions: RouteDirection[];
}

export interface RouteStops {
  stops: RouteStop[];
  /** True when the route API is not available and stops are made up. */
  sample: boolean;
}

// Stops never change during a session, so each route is fetched once.
const cache = new Map<string, Route>();

/** How many stops after the boarding stop are offered as destinations. */
export const MAX_STOPS_AHEAD = 40;

/**
 * Stops after the boarding stop, starting with it. Falls back to made-up
 * stops when the key is not registered for the route service yet, so the
 * flow can still be tried.
 */
export async function getStopsAhead(arrival: BusArrival): Promise<RouteStops> {
  if (isMockBus() && !cache.has(arrival.busRouteId)) {
    return { stops: sampleStops(arrival), sample: true };
  }
  let all: RouteStop[];
  try {
    all = (await getRoute(arrival.busRouteId)).stops;
  } catch (e) {
    if (e instanceof Error && /HTTP 401|등록되지 않은/.test(e.message)) {
      return { stops: sampleStops(arrival), sample: true };
    }
    throw e;
  }
  const from = all.findIndex(s => s.seq === arrival.staOrd);
  if (from < 0) {
    throw new Error('노선에서 이 정류장을 찾지 못했어요.');
  }
  return { stops: all.slice(from, from + MAX_STOPS_AHEAD + 1), sample: false };
}

/** All stops of a route in order, split into directions. Cached. */
export async function getRoute(busRouteId: string): Promise<Route> {
  let route = cache.get(busRouteId);
  if (!route) {
    route = isMockBus() ? mockRoute() : await fetchRoute(busRouteId);
    cache.set(busRouteId, route);
  }
  return route;
}

async function fetchRoute(busRouteId: string): Promise<Route> {
  const res = await fetchJson<RouteResponse>(
    `${URL}?serviceKey=${encodeURIComponent(
      KEYS.seoulBus,
    )}&busRouteId=${encodeURIComponent(busRouteId)}&resultType=json`,
  );
  if (res.msgHeader.headerCd !== '0') {
    throw new Error(res.msgHeader.headerMsg);
  }
  const items = [...(res.msgBody.itemList ?? [])].sort(
    (a, b) => Number(a.seq) - Number(b.seq),
  );
  return {
    stops: items.map(i => ({
      seq: Number(i.seq),
      arsId: i.arsId,
      name: i.stationNm,
      lat: Number(i.gpsY),
      lng: Number(i.gpsX),
    })),
    directions: splitDirections(items.map(i => i.direction ?? '')),
  };
}

/**
 * Consecutive stops with the same direction form one run. A round-trip route
 * gives two runs (out and back); a circular one gives one.
 */
export function splitDirections(names: string[]): RouteDirection[] {
  const runs: RouteDirection[] = [];
  names.forEach((name, i) => {
    const last = runs[runs.length - 1];
    if (last && last.name === name) {
      last.to = i;
    } else {
      runs.push({ name, from: i, to: i });
    }
  });
  return runs;
}

interface RouteListResponse {
  msgHeader: { headerCd: string; headerMsg: string };
  msgBody: {
    itemList:
      | {
          busRouteId: string;
          busRouteNm: string;
          routeType: string;
          stStationNm: string;
          edStationNm: string;
        }[]
      | null;
  };
}

// routeType codes from the route API; the ones not listed show no label.
const ROUTE_TYPES: Record<string, string> = {
  '1': '공항',
  '2': '마을',
  '3': '간선',
  '4': '지선',
  '5': '순환',
  '6': '광역',
  '7': '인천',
  '8': '경기',
};

/** Routes whose number contains `keyword`, exact matches first. */
export async function searchRoutes(keyword: string): Promise<BusRoute[]> {
  if (isMockBus()) {
    return MOCK_ROUTES.filter(r => r.name.includes(keyword));
  }
  const res = await fetchJson<RouteListResponse>(
    `${BASE}/getBusRouteList?serviceKey=${encodeURIComponent(
      KEYS.seoulBus,
    )}&strSrch=${encodeURIComponent(keyword)}&resultType=json`,
  );
  // headerCd "4" means no result.
  if (res.msgHeader.headerCd === '4') {
    return [];
  }
  if (res.msgHeader.headerCd !== '0') {
    throw new Error(res.msgHeader.headerMsg);
  }
  return (res.msgBody.itemList ?? [])
    .map(i => ({
      busRouteId: i.busRouteId,
      name: i.busRouteNm,
      type: ROUTE_TYPES[i.routeType] ?? '',
      start: i.stStationNm,
      end: i.edStationNm,
    }))
    .sort(
      (a, b) =>
        Number(b.name === keyword) - Number(a.name === keyword) ||
        a.name.length - b.name.length,
    );
}

/** Out 8 stops north-east from 강남역, then back the same way. */
function mockRoute(): Route {
  const out = Array.from({ length: 8 }, (_, i) => ({
    name: i === 0 ? '강남역' : `샘플 정류장 ${i}`,
    lat: 37.4979 + i * 0.0028,
    lng: 127.0276 + i * 0.0028,
  }));
  const back = [...out].reverse();
  const stops = [...out, ...back].map((s, i) => ({
    ...s,
    seq: i + 1,
    arsId: `sample-${i + 1}`,
  }));
  return {
    stops,
    directions: [
      { name: '샘플 정류장 7', from: 0, to: 7 },
      { name: '강남역', from: 8, to: 15 },
    ],
  };
}

const MOCK_ROUTES: BusRoute[] = [
  {
    busRouteId: 'mock-401',
    name: '401',
    type: '간선',
    start: '장지공영차고지',
    end: '서울역',
  },
];

/** About 400 m apart, heading north-east from the boarding stop. */
export function sampleStops(arrival: BusArrival): RouteStop[] {
  return Array.from({ length: 12 }, (_, i) => ({
    seq: arrival.staOrd + i,
    arsId: i === 0 ? '' : `sample-${i}`,
    name: i === 0 ? '탑승 정류장' : `샘플 정류장 ${i}`,
    lat: arrival.stopLat + i * 0.0028,
    lng: arrival.stopLng + i * 0.0028,
  }));
}

/** Index of the stop in `stops[from..to]` closest to a point. */
export function nearestStop(
  stops: RouteStop[],
  from: number,
  to: number,
  lat: number,
  lng: number,
): { index: number; dist: number } {
  let best = { index: from, dist: Infinity };
  for (let i = from; i <= to; i++) {
    const d = distanceM(lat, lng, stops[i].lat, stops[i].lng);
    if (d < best.dist) {
      best = { index: i, dist: d };
    }
  }
  return best;
}
