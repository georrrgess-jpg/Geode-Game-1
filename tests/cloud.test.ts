import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openCloudBackend } from '../src/save/cloud';

const save = (totalCracks: number, lastSeen: number): string => JSON.stringify({ totalCracks, lastSeen });

function host(stored: string | null, delayMs = 0) {
  const writes: string[] = [];
  const doc = {
    get: () => new Promise((done) => setTimeout(() => done({
      exists: stored !== null, data: () => ({ json: stored }), metadata: { fromCache: false },
    }), delayMs)),
    set: async (d: Record<string, unknown>) => { writes.push(d.json as string); },
  };
  const use = async (name: string) =>
    name === 'db' ? { collection: () => ({ doc: () => doc }) } : { id: async () => 'u1' };
  return { claude: { use }, writes };
}

describe('account save', () => {
  let local: string | null;
  beforeEach(() => {
    vi.useFakeTimers();
    local = null;
    vi.stubGlobal('window', {
      setTimeout, clearTimeout,
      localStorage: { getItem: () => local, setItem: (_k: string, v: string) => { local = v; }, removeItem: () => { local = null; } },
    });
    vi.stubGlobal('document', { visibilityState: 'visible' });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const open = async (claude: ReturnType<typeof host>['claude']) => {
    const opening = openCloudBackend(claude, 10_000);
    await vi.advanceTimersByTimeAsync(10_000);
    return opening;
  };

  it('brings progress back to an empty browser', async () => {
    const h = host(save(50, 100));
    const backend = await open(h.claude);
    expect(backend.getItem('k')).toBe(save(50, 100));
  });

  it('writes later progress to the account', async () => {
    const h = host(null);
    const backend = await open(h.claude);
    backend.setItem('k', save(3, 200));
    await vi.advanceTimersByTimeAsync(5000);
    expect(h.writes).toEqual([save(3, 200)]);
  });

  it('never replaces a further account save with a new game after a slow read', async () => {
    const h = host(save(500, 100), 15_000);
    const backend = await open(h.claude);
    backend.setItem('k', save(0, 900));
    await vi.advanceTimersByTimeAsync(20_000);
    backend.setItem('k', save(1, 950));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(h.writes).toEqual([]);
  });
});
