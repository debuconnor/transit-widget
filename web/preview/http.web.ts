/// <reference lib="dom" />
/// <reference types="vite/client" />
// Browser stand-in for src/api/http: sends API calls through the server's
// /proxy, which adds the real keys.
import { fetchJson as direct } from '../../src/api/http';

export function fetchJson<T>(url: string, timeoutMs = 8000): Promise<T> {
  return direct<T>(
    `${import.meta.env.BASE_URL}proxy?u=${encodeURIComponent(url)}`,
    timeoutMs,
  );
}
