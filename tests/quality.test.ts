import { describe, expect, it } from 'vitest';
import { createQuality } from '../src/render/quality';

const play = (q: ReturnType<typeof createQuality>, seconds: number, ms: number): void => {
  for (let t = 0; t < seconds * 1000; t += ms) {
    q.sample(ms);
    q.settle();
  }
};

describe('picture quality', () => {
  it('is not judged on the first ten seconds', () => {
    const q = createQuality(3);
    play(q, 9.5, 50);
    expect([q.maxDpr, q.lean]).toEqual([1.75, false]);
  });

  it('forgives one bad spell', () => {
    const q = createQuality(3);
    play(q, 10.5, 16.7);
    for (let i = 0; i < 60; i++) q.sample(50);
    play(q, 12, 16.7);
    q.settle();
    expect([q.maxDpr, q.lean]).toEqual([1.75, false]);
  });

  it('gives up effects first, then sharpness, and never goes under 1.5 on a dense screen', () => {
    const q = createQuality(3);
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      play(q, 1, 50);
      seen.add(`${q.maxDpr}${q.lean ? ' lean' : ''}`);
    }
    expect([...seen]).toEqual(['1.75', '1.75 lean', '1.5 lean']);
    const plain = createQuality(2);
    play(plain, 60, 50);
    expect(plain.maxDpr).toBe(1.25);
  });

  it('wins one step back after twenty smooth seconds, once', () => {
    const q = createQuality(3);
    while (!q.lean) play(q, 1, 50);
    play(q, 24, 16.7);
    expect(q.lean).toBe(false);
    while (!q.lean) play(q, 1, 50);
    play(q, 60, 16.7);
    expect(q.lean).toBe(true);
  });

  it('leaves a phone that holds a steady 30 alone', () => {
    const q = createQuality(3);
    play(q, 60, 33.3);
    expect([q.maxDpr, q.lean]).toEqual([1.75, false]);
  });
});
