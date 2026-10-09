import route3412 from './fixtures/route-3412.json';
import { getStopsAhead } from '../src/api/route';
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
