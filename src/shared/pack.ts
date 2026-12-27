/**
 * Packs: several small files shipped as one, because the host limits how many files a version holds.
 * A pack is JSON, a record of name to base64 (see vite.art.ts and vite.config.ts).
 */
const RETRY_MS = [0, 1_500, 6_000];

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  const text = atob(base64);
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
}

/** The pack as it is, name to base64. Rejects when it cannot be had, after a few tries. */
export async function fetchRaw(path: string): Promise<Record<string, string>> {
  // fetch() refuses file: URLs, noisily; do not even ask.
  if (typeof location === 'undefined' || location.protocol === 'file:') throw new Error('no files from disk');
  let last: unknown;
  for (const ms of RETRY_MS) {
    if (ms) await wait(ms);
    try {
      const res = await fetch(new URL(path, document.baseURI).href);
      if (!res.ok) throw new Error(`${res.status}: ${path}`);
      return (await res.json()) as Record<string, string>;
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

/** The pack as addresses the page can show, name to blob URL. */
export async function fetchPack(path: string, type: string): Promise<Record<string, string>> {
  const raw = await fetchRaw(path);
  return Object.fromEntries(Object.entries(raw).map(([n, data]) => [n, URL.createObjectURL(new Blob([bytesOf(data)], { type }))]));
}
