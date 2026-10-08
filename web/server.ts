/// <reference types="node" />
// Local check page: runs the app's own src/api code in Node so API logic can
// be verified without Xcode or the Android SDK. Run with `npm run web`.
// Keys come from SEOUL_BUS_KEY / SEOUL_BIKE_KEY, else src/config/keys.local.ts.
import { readFileSync } from 'fs';
import { createServer } from 'http';
import { join } from 'path';
import { getBikeCounts, searchBikeStations } from '../src/api/bike';
import { getBusArrivals, searchBusStops } from '../src/api/bus';
import { KEYS, isMockBike, isMockBus } from '../src/config';

KEYS.seoulBus = process.env.SEOUL_BUS_KEY ?? KEYS.seoulBus;
KEYS.seoulBike = process.env.SEOUL_BIKE_KEY ?? KEYS.seoulBike;

const PORT = Number(process.env.PORT ?? 8090);
const page = readFileSync(join(__dirname, 'index.html'));

const routes: Record<string, (q: URLSearchParams) => Promise<unknown>> = {
  '/api/status': async () => ({ mockBus: isMockBus(), mockBike: isMockBike() }),
  '/api/bus/search': q => searchBusStops(q.get('q') ?? ''),
  '/api/bus/arrivals': q => getBusArrivals(q.get('arsId') ?? ''),
  '/api/bike/search': q => searchBikeStations(q.get('q') ?? ''),
  '/api/bike/counts': async q =>
    Object.fromEntries(await getBikeCounts((q.get('ids') ?? '').split(','))),
};

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const route = routes[url.pathname];
  if (!route) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(page);
    return;
  }
  try {
    const body = JSON.stringify(await route(url.searchParams));
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(body);
  } catch (e) {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({ error: e instanceof Error ? e.message : String(e) }),
    );
  }
}).listen(PORT, () => console.log(`Check page: http://localhost:${PORT}`));
