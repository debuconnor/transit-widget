import { KEYS, isMockBus } from '../config';
import { BusArrival, RouteStop } from '../types';
import { fetchJson } from './http';

// Seoul bus API (data.go.kr "서울특별시_노선정보조회 서비스"). The operation
// name really is spelled "Staion".
const URL = 'http://ws.bus.go.kr/api/rest/busRouteInfo/getStaionByRoute';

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
        }[]
      | null;
  };
}

export interface RouteStops {
  stops: RouteStop[];
  /** True when the route API is not available and stops are made up. */
  sample: boolean;
}

// Stops never change during a session, so each route is fetched once.
const cache = new Map<string, RouteStop[]>();

/** How many stops after the boarding stop are offered as destinations. */
export const MAX_STOPS_AHEAD = 40;

/**
 * Stops after the boarding stop, starting with it. Falls back to made-up
 * stops when the key is not registered for the route service yet, so the
 * flow can still be tried.
 */
export async function getStopsAhead(arrival: BusArrival): Promise<RouteStops> {
  let all = cache.get(arrival.busRouteId);
  if (!all) {
    if (isMockBus()) {
      return { stops: sampleStops(arrival), sample: true };
    }
    try {
      all = await fetchRouteStops(arrival.busRouteId);
    } catch (e) {
      if (e instanceof Error && /HTTP 401|등록되지 않은/.test(e.message)) {
        return { stops: sampleStops(arrival), sample: true };
      }
      throw e;
    }
    cache.set(arrival.busRouteId, all);
  }
  const from = all.findIndex(s => s.seq === arrival.staOrd);
  if (from < 0) {
    throw new Error('노선에서 이 정류장을 찾지 못했어요.');
  }
  return { stops: all.slice(from, from + MAX_STOPS_AHEAD + 1), sample: false };
}

export async function fetchRouteStops(
  busRouteId: string,
): Promise<RouteStop[]> {
  const res = await fetchJson<RouteResponse>(
    `${URL}?serviceKey=${encodeURIComponent(
      KEYS.seoulBus,
    )}&busRouteId=${encodeURIComponent(busRouteId)}&resultType=json`,
  );
  if (res.msgHeader.headerCd !== '0') {
    throw new Error(res.msgHeader.headerMsg);
  }
  return (res.msgBody.itemList ?? [])
    .map(i => ({
      seq: Number(i.seq),
      arsId: i.arsId,
      name: i.stationNm,
      lat: Number(i.gpsY),
      lng: Number(i.gpsX),
    }))
    .sort((a, b) => a.seq - b.seq);
}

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
