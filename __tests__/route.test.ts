import route3412 from './fixtures/route-3412.json';
import {
  getRoute,
  getStopsAhead,
  nearestStop,
  searchRoutes,
  splitDirections,
} from '../src/api/route';
import { getNearbyStops } from '../src/api/bus';
import { BusArrival } from '../src/types';

jest.mock('../src/config', () => ({
  KEYS: { seoulBus: 'k', seoulBike: '' },
  isMockBus: () => false,
}));

// Real getStaionByRoute response for 3412 (trimmed to stops 57-64).
const arrival = (busRouteId: string): BusArrival => ({
  route: '3412',
  minutes: 5,
  message: '',
  nextMinutes: null,
  busRouteId,
  staOrd: 59,
  vehId: '124031097',
  nextStop: '신논현역6번출구',
  stopLat: 37.499338,
  stopLng: 127.027257,
});

const respond = (status: number, body: unknown) =>
  (global.fetch = jest.fn().mockResolvedValue({
    ok: status === 200,
    status,
    text: async () => JSON.stringify(body),
  }) as never);

it('starts at the boarding stop and keeps route order', async () => {
  respond(200, route3412);
  const { stops, sample } = await getStopsAhead(arrival('100100224'));
  expect(sample).toBe(false);
  expect(stops.map(s => s.seq)).toEqual([59, 60, 61, 62, 63, 64]);
  expect(stops[0]).toEqual({
    seq: 59,
    arsId: '23285',
    name: '강남역11번출구',
    lat: 37.499338,
    lng: 127.027257,
  });
  expect(stops[1].name).toBe('신논현역6번출구');
});

it('falls back to sample stops while the key lacks the route service', async () => {
  respond(401, {
    message: '유효하지 않은 서비스키입니다: 등록되지 않은 서비스키',
  });
  const { stops, sample } = await getStopsAhead(arrival('other-route'));
  expect(sample).toBe(true);
  expect(stops).toHaveLength(12);
  expect(stops[0].lat).toBe(37.499338);
});

it('splits the route into directions where the heading changes', async () => {
  respond(200, route3412);
  const { stops, directions } = await getRoute('3412-directions');
  expect(directions).toEqual([
    { name: '강남역', from: 0, to: 2 },
    { name: '강동차고지', from: 3, to: 7 },
  ]);
  expect(stops[3].name).toBe('신논현역6번출구');
});

it('keeps a circular route as one direction', () => {
  expect(splitDirections(['A', 'A', 'A'])).toEqual([
    { name: 'A', from: 0, to: 2 },
  ]);
});

it('finds the nearest stop within one direction only', async () => {
  respond(200, route3412);
  const { stops } = await getRoute('3412-nearest');
  const at = stops[5];
  expect(nearestStop(stops, 0, 7, at.lat, at.lng)).toEqual({
    index: 5,
    dist: 0,
  });
  expect(nearestStop(stops, 0, 2, at.lat, at.lng).index).toBe(2);
});

it('lists routes by number with the exact match first', async () => {
  respond(200, {
    msgHeader: { headerCd: '0', headerMsg: '' },
    msgBody: {
      itemList: [
        {
          busRouteId: '100100389',
          busRouteNm: '9401',
          routeType: '6',
          stStationNm: '구미동차고지',
          edStationNm: '서울역',
        },
        {
          busRouteId: '100100062',
          busRouteNm: '401',
          routeType: '3',
          stStationNm: '장지공영차고지',
          edStationNm: '서울역',
        },
      ],
    },
  });
  const routes = await searchRoutes('401');
  expect(routes.map(r => r.name)).toEqual(['401', '9401']);
  expect(routes[0]).toEqual({
    busRouteId: '100100062',
    name: '401',
    type: '간선',
    start: '장지공영차고지',
    end: '서울역',
  });
});

it('finds no route without an error', async () => {
  respond(200, {
    msgHeader: { headerCd: '4', headerMsg: '결과가 없습니다.' },
    msgBody: { itemList: null },
  });
  expect(await searchRoutes('99999')).toEqual([]);
});

it('lists nearby stops nearest first, without virtual ones', async () => {
  // Trimmed real getStationByPos response around 강남역.
  respond(200, {
    msgHeader: { headerCd: '0', headerMsg: '' },
    msgBody: {
      itemList: [
        { arsId: '22167', stationNm: '강남역9번출구', dist: '88' },
        { arsId: '22339', stationNm: '강남역8번출구', dist: '79' },
        { arsId: '0', stationNm: '강남역10번출구(미정차)', dist: '92' },
      ],
    },
  });
  expect(await getNearbyStops(37.4979, 127.0276)).toEqual([
    { arsId: '22339', name: '강남역8번출구', dist: 79 },
    { arsId: '22167', name: '강남역9번출구', dist: 88 },
  ]);
  const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
  expect(url).toContain('getStationByPos');
  expect(url).toContain('tmX=127.0276');
  expect(url).toContain('tmY=37.4979');
});
