import { BikeStation, BusArrival, BusStop } from '../types';

export const MOCK_BUS_STOPS: BusStop[] = [
  { arsId: '02123', name: '서울역버스환승센터' },
  { arsId: '23285', name: '강남역' },
  { arsId: '14014', name: '망원역' },
];

export const mockBusArrivals = (arsId: string): BusArrival[] => {
  const seed = Number(arsId.replace(/\D/g, '')) || 1;
  return ['401', '6411', 'N13'].map((route, i) => ({
    route,
    minutes: (seed + i * 4) % 15,
    message: '',
    nextMinutes: ((seed + i * 4) % 15) + 9,
    busRouteId: `mock-${route}`,
    staOrd: 5,
    vehId: '0',
    nextStop: '신논현역',
    stopLat: 37.4979,
    stopLng: 127.0276,
  }));
};

export const MOCK_BIKE_STATIONS: BikeStation[] = [
  { stationId: 'ST-4', name: '102. 망원역 1번출구 앞', bikes: 7 },
  { stationId: 'ST-10', name: '108. 서교동 사거리', bikes: 2 },
  { stationId: 'ST-1365', name: '2301. 강남역 10번출구', bikes: 0 },
];
