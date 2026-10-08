export async function fetchJson<T>(url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const text = await res.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      // Seoul Open Data answers some errors (e.g. an invalid key) in XML even
      // on JSON endpoints; surface its message instead of a parse error.
      const msg = text.match(
        /<MESSAGE>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/MESSAGE>/s,
      );
      throw new Error(msg ? msg[1].trim() : 'Unexpected non-JSON response');
    }
  } finally {
    clearTimeout(timer);
  }
}
