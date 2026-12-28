/** The hammer room: what stays decoded while a film plays over the page, and when a forge film tells its news. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('virtual:art', () => ({
  inlined: {}, packs: {},
  beside: ['hammer/shop_room', 'hammer/shop_stand', 'hammer/shop_lamp', 'hammer/magnet', 'hammer/gold', 'hammer/gold_turn', 'hammer/iron_turn',
    'hammer/brass_turn', 'hammer/magnet_turn', 'hammer/magnet_forge', 'hammer/fever_forge'],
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

/** Every picture of the room is given in megabytes: one that has gone counts no more. */
const load = async () => {
  const sprites = await import('../src/render/sprites');
  const { createStandArt, setUp } = await import('../src/ui/hammerStand');
  return { count: () => Math.round((sprites.weight().pictures * 1e6) / (8 * 8 * 4)), sprite: sprites.sprite, shop: createStandArt(), setUp };
};
const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

describe('the pictures of the hammer room', () => {
  it('stay for the page when a film over it closes', async () => {
    const { sprite, shop, setUp } = await load();
    shop.show('magnet');
    await settle();
    const names = ['hammer/shop_stand', 'hammer/magnet_turn', 'hammer/magnet_forge'];
    const before = names.map((n) => sprite(n));
    expect(before.every(Boolean)).toBe(true);
    const done = setUp('magnet');
    await settle(2_000);
    done();
    done(); // twice is once
    await settle(60_000);
    expect(names.map((n) => sprite(n))).toEqual(before);
    names.forEach((n, i) => expect(sprite(n)).toBe(before[i]));
  });

  it('stay for the film when the page under it closes, and go when both have closed', async () => {
    const { count, shop, setUp } = await load();
    shop.show('magnet');
    const done = setUp('magnet');
    await settle();
    expect(count()).toBe(5);
    shop.letGo();
    await settle(60_000);
    expect(count()).toBe(5);
    done();
    await settle(60_000);
    expect(count()).toBe(0);
  });

  it('are those of two hammers at most, forged parts included, however far it is leafed', async () => {
    const { count, shop } = await load();
    shop.show('fever'); // parts, and no turntable
    shop.show('magnet');
    await settle(10);
    expect(count()).toBe(3 + 1 + 2);
    for (const v of ['gold', 'iron', 'brass', 'iron', 'gold', 'gold'] as const) {
      shop.show(v);
      await settle(10);
    }
    expect(count()).toBe(3 + 2);
    shop.letGo();
    await settle(60_000);
    expect(count()).toBe(0);
  });
});

describe('the forge film', () => {
  /** A canvas that takes everything and shows nothing. */
  const blank = (): CanvasRenderingContext2D => new Proxy({}, {
    get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => undefined),
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;

  const play = async (calm: boolean, skipAt = Infinity): Promise<string[]> => {
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: blank }) });
    const { createForge } = await import('../src/ui/forge');
    const said: string[] = [];
    const film = createForge({
      visual: 'magnet', step: 1, tool: 'iron', calm, locate: () => ({ x: 195, y: 300, r: 180 }),
      cue: (name) => said.push(name), revealed: () => said.push('words'),
    });
    const g = blank();
    for (let t = 0; t < 3; t += 1 / 60) {
      if (t >= skipAt) film.skip();
      film.paint(g, t, 390, 745, t);
    }
    return said;
  };

  it('strikes three times, then the fanfare and the words together', async () => {
    expect(await play(false)).toEqual(['build', 'strike', 'strike', 'strike', 'reveal', 'words']);
  });
  it('gives the fanfare once when skipped or calm', async () => {
    expect(await play(false, 0.4)).toEqual(['build', 'strike', 'reveal', 'words']);
    expect(await play(true)).toEqual(['reveal', 'words']);
  });
});
