import { describe, expect, it } from 'vitest';
import { createQuality } from '../src/render/quality';

type Q = ReturnType<typeof createQuality>;

const play = (q: Q, seconds: number, ms: number): void => {
  for (let t = 0; t < seconds * 1000; t += ms) {
    q.sample(ms);
    q.settle();
  }
};
const at = (q: Q): [number, boolean] => [q.maxDpr, q.lean];
const device = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
};

describe('picture quality', () => {
  it('is not judged on the first two seconds', () => {
    const q = createQuality(3, null);
    play(q, 1.95, 60);
    play(q, 5, 16.7);
    expect(at(q)).toEqual([1.75, false]);
  });

  it('helps a slow phone within about three seconds of being judged', () => {
    const q = createQuality(3, null);
    play(q, 2, 45);
    let waited = 0;
    while (!q.lean && waited < 20) {
      play(q, 0.1, 45);
      waited += 0.1;
    }
    expect(waited).toBeLessThan(3.2);
  });

  it('forgives one bad spell', () => {
    const q = createQuality(3, null);
    play(q, 4, 16.7);
    for (let i = 0; i < 30; i++) q.sample(50);
    play(q, 12, 16.7);
    q.settle();
    expect(at(q)).toEqual([1.75, false]);
  });

  it('is not misled by single long frames', () => {
    const q = createQuality(3, null);
    for (let i = 0; i < 1500; i++) {
      q.sample(i % 4 === 0 ? 70 : 16.7);
      q.settle();
    }
    expect(at(q)).toEqual([1.75, false]);
  });

  it('gives up effects first, then sharpness, and never goes under 1.5 on a dense screen', () => {
    const q = createQuality(3, null);
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      play(q, 1, 50);
      seen.add(`${q.maxDpr}${q.lean ? ' lean' : ''}`);
    }
    expect([...seen]).toEqual(['1.75', '1.75 lean', '1.5 lean']);
    const plain = createQuality(2, null);
    play(plain, 60, 50);
    expect(plain.maxDpr).toBe(1.25);
  });

  it('wins one step back after twenty smooth seconds, once', () => {
    const q = createQuality(3, null);
    while (!q.lean) play(q, 1, 50);
    play(q, 24, 16.7);
    expect(q.lean).toBe(false);
    while (!q.lean) play(q, 1, 50);
    play(q, 60, 16.7);
    expect(q.lean).toBe(true);
  });

  it('tries fewer effects once on a phone that holds a steady 30, and gives them back when that wins nothing', () => {
    const own = device();
    const q = createQuality(3, own);
    let tried = false;
    for (let i = 0; i < 60; i++) {
      play(q, 1, 33.3);
      tried ||= q.lean;
    }
    expect(tried).toBe(true);
    expect(at(q)).toEqual([1.75, false]);
    const next = createQuality(3, own);
    for (let i = 0; i < 30; i++) {
      play(next, 1, 33.3);
      expect(next.lean).toBe(false);
    }
  });

  it('keeps fewer effects where they bring a phone back from 30 to full pace', () => {
    const q = createQuality(3, null);
    for (let i = 0; i < 4000; i++) {
      q.sample(q.lean ? 16.7 : 33.3);
      q.settle();
    }
    expect(at(q)).toEqual([1.75, true]);
  });

  it('starts the next sitting where this one ended, and copes with a spoilt note', () => {
    const own = device();
    const q = createQuality(3, own);
    while (!q.lean) play(q, 1, 50);
    expect(createQuality(3, own).lean).toBe(true);
    expect(at(createQuality(3, { getItem: () => '{oops', setItem: () => {} }))).toEqual([1.75, false]);
  });
});
