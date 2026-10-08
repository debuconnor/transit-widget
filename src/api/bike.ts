import { KEYS, isMockBike } from '../config';
import { BikeStation } from '../types';
import { fetchJson } from './http';
import { MOCK_BIKE_STATIONS } from './mock';

// Seoul Open Data "서울시 공공자전거 실시간 대여정보" (bikeList).
// The API caps each call at 1000 rows, so we page until a short page.
const PAGE = 1000;

interface BikeListResponse {
  rentBikeStatus?: {
    RESULT: { CODE: string; MESSAGE: string };
    row: {
      stationId: string;
      stationName: string;
      parkingBikeTotCnt: string;
    }[];
  };
  // Errors come back at the top level instead of under rentBikeStatus,
  // either flat or nested under RESULT.
  CODE?: string;
  MESSAGE?: string;
  RESULT?: { CODE: string; MESSAGE: string };
}

export function parseBikeList(res: BikeListResponse): BikeStation[] {
  if (!res.rentBikeStatus) {
    throw new Error(
      res.MESSAGE ?? res.RESULT?.MESSAGE ?? 'Unexpected bike API response',
    );
  }
  return res.rentBikeStatus.row.map(r => ({
    stationId: r.stationId,
    name: r.stationName,
    bikes: Number(r.parkingBikeTotCnt),
  }));
}

async function fetchAllStations(): Promise<BikeStation[]> {
  if (isMockBike()) {
    return MOCK_BIKE_STATIONS;
  }
  const all: BikeStation[] = [];
  for (let start = 1; ; start += PAGE) {
    const res = await fetchJson<BikeListResponse>(
      `http://openapi.seoul.go.kr:8088/${
        KEYS.seoulBike
      }/json/bikeList/${start}/${start + PAGE - 1}/`,
    );
    // An out-of-range page returns INFO-200 (no data) at the top level.
    if ((res.CODE ?? res.RESULT?.CODE) === 'INFO-200') {
      break;
    }
    const page = parseBikeList(res);
    all.push(...page);
    if (page.length < PAGE) {
      break;
    }
  }
  return all;
}

export async function searchBikeStations(
  keyword: string,
): Promise<BikeStation[]> {
  const all = await fetchAllStations();
  return all.filter(s => s.name.includes(keyword));
}

export async function getBikeCounts(
  stationIds: string[],
): Promise<Map<string, number>> {
  const all = await fetchAllStations();
  const wanted = new Set(stationIds);
  return new Map(
    all.filter(s => wanted.has(s.stationId)).map(s => [s.stationId, s.bikes]),
  );
}
