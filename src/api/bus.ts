import { KEYS, isMockBus } from '../config';
import { BusArrival, BusStop, NearbyStop } from '../types';
import { fetchJson } from './http';
import { MOCK_BUS_STOPS, mockBusArrivals } from './mock';

// Seoul bus API (data.go.kr "서울특별시_정류소정보조회 서비스").
const BASE = 'http://ws.bus.go.kr/api/rest/stationinfo';

interface SeoulBusResponse<T> {
  msgHeader: { headerCd: string; headerMsg: string };
  msgBody: { itemList: T[] | null };
}

const url = (op: string, params: Record<string, string>) => {
  const query = Object.entries({
    serviceKey: KEYS.seoulBus,
    resultType: 'json',
    ...params,
  })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  return `${BASE}/${op}?${query}`;
};

async function call<T>(op: string, params: Record<string, string>) {
  const res = await fetchJson<SeoulBusResponse<T>>(url(op, params));
  // headerCd "4" means no result; anything else non-zero is an error.
  if (res.msgHeader.headerCd === '4') {
    return [];
  }
  if (res.msgHeader.headerCd !== '0') {
    throw new Error(res.msgHeader.headerMsg);
  }
  return res.msgBody.itemList ?? [];
}

/**
 * Turns messages like "3분12초후[2번째 전]" or "곧 도착" into whole minutes.
 * Returns null for "운행종료", "출발대기" and anything else without an ETA.
 */
export function parseArrivalMessage(msg: string): number | null {
  if (msg.includes('곧 도착')) {
    return 0;
  }
  const m = msg.match(/(?:(\d+)분)?(?:(\d+)초)?후/);
  if (!m || (m[1] === undefined && m[2] === undefined)) {
    return null;
  }
  return Number(m[1] ?? 0);
}

export async function searchBusStops(keyword: string): Promise<BusStop[]> {
  if (isMockBus()) {
    return MOCK_BUS_STOPS.filter(s => s.name.includes(keyword));
  }
  const items = await call<{ arsId: string; stNm: string }>(
    'getStationByName',
    {
      stSrch: keyword,
    },
  );
  // Virtual stops have arsId "0"; they have no arrivals.
  return items
    .filter(i => i.arsId !== '0')
    .map(i => ({ arsId: i.arsId, name: i.stNm }));
}

/**
 * Stops within `radius` metres of a point, nearest first. Stops without an
 * ARS number (virtual or not stopping, arsId "0") are left out.
 */
export async function getNearbyStops(
  lat: number,
  lng: number,
  radius = 300,
): Promise<NearbyStop[]> {
  if (isMockBus()) {
    return MOCK_BUS_STOPS.map((s, i) => ({ ...s, dist: 80 + i * 90 }));
  }
  const items = await call<{ arsId: string; stationNm: string; dist: string }>(
    'getStationByPos',
    { tmX: String(lng), tmY: String(lat), radius: String(radius) },
  );
  return items
    .filter(i => i.arsId !== '0')
    .map(i => ({ arsId: i.arsId, name: i.stationNm, dist: Number(i.dist) }))
    .sort((a, b) => a.dist - b.dist);
}

export async function getBusArrivals(arsId: string): Promise<BusArrival[]> {
  if (isMockBus()) {
    return mockBusArrivals(arsId);
  }
  const items = await call<{
    rtNm: string;
    arrmsg1: string;
    arrmsg2: string;
    busRouteId: string;
    staOrd: string;
    vehId1: string;
    gpsX: string;
    gpsY: string;
    nxtStn: string;
  }>('getStationByUid', { arsId });
  return items
    .map(i => ({
      route: i.rtNm,
      minutes: parseArrivalMessage(i.arrmsg1),
      message: i.arrmsg1,
      nextMinutes: parseArrivalMessage(i.arrmsg2),
      busRouteId: i.busRouteId,
      staOrd: Number(i.staOrd),
      vehId: i.vehId1,
      nextStop: i.nxtStn,
      stopLat: Number(i.gpsY),
      stopLng: Number(i.gpsX),
    }))
    .sort((a, b) => (a.minutes ?? Infinity) - (b.minutes ?? Infinity));
}

/**
 * Which way a stop faces, from the next stop most of its routes go to:
 * stops across the road from each other share a name but not a next stop.
 */
export function directionOf(arrivals: BusArrival[]): string | null {
  const counts = new Map<string, number>();
  for (const a of arrivals) {
    if (a.nextStop) {
      counts.set(a.nextStop, (counts.get(a.nextStop) ?? 0) + 1);
    }
  }
  let best: string | null = null;
  counts.forEach((n, stop) => {
    if (best === null || n > counts.get(best)!) {
      best = stop;
    }
  });
  return best;
}
