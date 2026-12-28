/** The pictures of a buddy stay while somebody draws them, and go when nobody does. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('virtual:art', () => ({
  inlined: {}, packs: {}, beside: ['buddy/pip_body', 'buddy/golem_body', 'buddyhatch/pip_door', 'buddyhatch/stage_cushion'],
}));

class Picture {
  src = '';
  decoding = '';
  complete = true;
  naturalWidth = 8;
  naturalHeight = 8;
  onerror: unknown = null;
  decode = (): Promise<void> => Promise.resolve();
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal('Image', Picture);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('borrowed pictures', () => {
  it('stay for the page when the hatching over it is done, and go once the page has closed', async () => {
    const S = await import('../src/render/sprites');
    const { borrow } = await import('../src/buddy/stage');
    const page = [borrow('buddy/golem_', 8), borrow('buddyhatch/stage_cushion', 8)];
    const scene = [borrow('buddy/golem_', 30), borrow('buddyhatch/', 30)];
    await S.preloadSprites('buddy/golem_', 'buddyhatch/');
    const [him, felt, door] = ['buddy/golem_body', 'buddyhatch/stage_cushion', 'buddyhatch/pip_door'].map((n) => S.sprite(n));
    expect([him, felt, door].every(Boolean)).toBe(true);
    for (const back of scene) back();
    vi.advanceTimersByTime(31_000);
    expect(S.sprite('buddy/golem_body')).toBe(him);
    expect(S.sprite('buddyhatch/stage_cushion')).toBe(felt);
    expect(S.sprite('buddyhatch/pip_door')).not.toBe(door);
    for (const back of page) (back(), back());
    vi.advanceTimersByTime(8100);
    expect(S.sprite('buddy/golem_body')).not.toBe(him);
    expect(S.sprite('buddyhatch/stage_cushion')).not.toBe(felt);
  });

  it('stay for the bench, whatever a page gives back', async () => {
    const S = await import('../src/render/sprites');
    const { borrow, company } = await import('../src/buddy/stage');
    company(['pip', null, null]);
    await S.preloadSprites('buddy/pip_');
    const him = S.sprite('buddy/pip_body');
    expect(him).toBeTruthy();
    borrow('buddy/pip_', 8)();
    vi.advanceTimersByTime(9000);
    expect(S.sprite('buddy/pip_body')).toBe(him);
    company([null, null, null]);
    vi.advanceTimersByTime(46_000);
    expect(S.sprite('buddy/pip_body')).not.toBe(him);
  });
});
