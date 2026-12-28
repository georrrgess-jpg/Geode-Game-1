/** Which pictures stay decoded when a screen lets its group go. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('virtual:art', () => ({
  inlined: {}, packs: {}, beside: ['skins/phoenix', 'skins/phoenix_wing', 'skins/phoenixling', 'skins/toadstool', 'vault/door'],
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
  vi.useFakeTimers();
  vi.stubGlobal('Image', Picture);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('letting go of the vault', () => {
  it('keeps the worn skin for the bench, so no frame shows the plain hammer', async () => {
    const S = await import('../src/render/sprites');
    const { ofWornSkin, setWornSkin } = await import('../src/vault/skinArt');
    setWornSkin('phoenix');
    await S.keep('skins/');
    const worn = [S.sprite('skins/phoenix'), S.sprite('skins/phoenix_wing')];
    const other = S.sprite('skins/toadstool');
    expect([...worn, other].every(Boolean)).toBe(true);
    S.release('skins/', 0, ofWornSkin);
    vi.advanceTimersByTime(1);
    expect(S.sprite('skins/phoenix')).toBe(worn[0]);
    expect(S.sprite('skins/phoenix_wing')).toBe(worn[1]);
    // the rest went: asked for again it is decoded anew
    expect(S.sprite('skins/phoenixling')).toBeNull();
    expect(S.sprite('skins/toadstool')).toBeNull();
  });

  it('is called off when the screen opens again before its time is up', async () => {
    const S = await import('../src/render/sprites');
    await S.keep('vault/');
    const door = S.sprite('vault/door');
    S.release('vault/', 30);
    vi.advanceTimersByTime(20_000);
    S.hold('vault/');
    vi.advanceTimersByTime(60_000);
    expect(S.sprite('vault/door')).toBe(door);
  });
});
