/// <reference types="node" />
// Local check page: runs the app's own src/api code in Node so API logic can
// be verified without Xcode or the Android SDK. Run with `npm run web`.
// Keys come from SEOUL_BUS_KEY / SEOUL_BIKE_KEY, else src/config/keys.local.ts.
import { existsSync, readFileSync } from 'fs';
import { createServer } from 'http';
import { extname, join, normalize } from 'path';
import { getBikeCounts, searchBikeStations } from '../src/api/bike';
import { getBusArrivals, searchBusStops } from '../src/api/bus';
import { KEYS, isMockBike, isMockBus } from '../src/config';
import { proxy } from './proxy';

KEYS.seoulBus = process.env.SEOUL_BUS_KEY ?? KEYS.seoulBus;
KEYS.seoulBike = process.env.SEOUL_BIKE_KEY ?? KEYS.seoulBike;

const PORT = Number(process.env.PORT ?? 8090);
const page = readFileSync(join(__dirname, 'index.html'));
// App screens built by `vite build` (see the "web" script), served at /app/.
const appDir = join(__dirname, 'preview', 'dist');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
};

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
  if (url.pathname === '/app/proxy') {
    await proxy(req, res, KEYS);
    return;
  }
  if (url.pathname === '/app' || url.pathname.startsWith('/app/')) {
    const rel = normalize(url.pathname.slice(5) || 'index.html');
    const file = join(appDir, rel.startsWith('..') ? 'index.html' : rel);
    const path =
      existsSync(file) && extname(file) ? file : join(appDir, 'index.html');
    res.writeHead(200, {
      'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream',
    });
    res.end(readFileSync(path));
    return;
  }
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
