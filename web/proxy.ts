/// <reference types="node" />
// Lets the browser preview run the app's own API code against the real APIs
// without the keys ever reaching the browser: the preview builds URLs with
// placeholder keys and this swaps in the real ones server-side.
import type { IncomingMessage, ServerResponse } from 'http';

export const KEY_PLACEHOLDERS = {
  seoulBus: '__SEOUL_BUS_KEY__',
  seoulBike: '__SEOUL_BIKE_KEY__',
};

const ALLOWED_HOSTS = ['ws.bus.go.kr', 'openapi.seoul.go.kr:8088'];

export async function proxy(
  req: IncomingMessage,
  res: ServerResponse,
  keys: { seoulBus: string; seoulBike: string },
) {
  const target = new URL(req.url ?? '', 'http://localhost').searchParams.get(
    'u',
  );
  let url: URL;
  try {
    url = new URL(target ?? '');
  } catch {
    res.writeHead(400).end('bad url');
    return;
  }
  if (url.protocol !== 'http:' || !ALLOWED_HOSTS.includes(url.host)) {
    res.writeHead(403).end('host not allowed');
    return;
  }
  const real = url.href
    .replace(KEY_PLACEHOLDERS.seoulBus, encodeURIComponent(keys.seoulBus))
    .replace(KEY_PLACEHOLDERS.seoulBike, keys.seoulBike);
  try {
    const upstream = await fetch(real, { signal: AbortSignal.timeout(8000) });
    res.writeHead(upstream.status, {
      'Content-Type': upstream.headers.get('content-type') ?? 'text/plain',
    });
    res.end(await upstream.text());
  } catch (e) {
    res.writeHead(502).end(e instanceof Error ? e.message : String(e));
  }
}
