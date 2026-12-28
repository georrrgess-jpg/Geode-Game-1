import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Engine } from '../src/shared/types';
import { slamScale } from '../src/ui/dom';
import { levelOfMax } from '../src/ui/text';
import { createVoice, type Voice, type VoiceKind } from '../src/ui/voice';

/** The stage says one thing at a time (src/ui/voice.ts). */
describe('the voice of the stage', () => {
  let voice: Voice;
  let up: string[];
  let log: string[];
  const say = (kind: VoiceKind, name: string = kind, seconds = 2): (() => void) =>
    voice.say({
      kind,
      seconds,
      show: () => { up.push(name); log.push(`+${name}`); },
      hide: (ms) => { up = up.filter((n) => n !== name); log.push(`-${name} ${ms}`); },
    });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    voice = createVoice();
    [up, log] = [[], []];
    vi.advanceTimersByTime(1000);
  });
  afterEach(() => vi.useRealTimers());

  it('never says two things at once', () => {
    let most = 0;
    for (const kind of ['news', 'toast', 'tip', 'offer', 'find', 'verdict', 'toast', 'verdict'] as const) say(kind, `${kind}${most}`);
    for (let t = 0; t < 30_000; t += 20) {
      vi.advanceTimersByTime(20);
      most = Math.max(most, up.length);
    }
    expect(most).toBe(1);
    expect(voice.busy()).toBe(false);
  });

  it('sends a lesser line away in 120 ms and says it again after', () => {
    say('toast');
    expect(up).toEqual(['toast']);
    say('verdict');
    expect(log).toEqual(['+toast', '-toast 120']);
    vi.advanceTimersByTime(120);
    expect(up).toEqual(['verdict']);
    vi.advanceTimersByTime(2300);
    expect(up).toEqual(['toast']);
  });

  it('keeps tips, toasts and news back until the rock has lain still for 600 ms', () => {
    voice.rockOpen(true);
    for (const kind of ['tip', 'toast', 'news'] as const) say(kind);
    vi.advanceTimersByTime(5000);
    expect(up).toEqual([]);
    voice.rockOpen(false);
    vi.advanceTimersByTime(580);
    expect(up).toEqual([]);
    vi.advanceTimersByTime(40);
    expect(up).toEqual(['tip']);
  });

  it('clears the band for a strike and comes back for the rest of its time', () => {
    say('toast', 'toast', 3);
    vi.advanceTimersByTime(1000);
    voice.rockOpen(true);
    expect(log).toEqual(['+toast', '-toast 120']);
    vi.advanceTimersByTime(1500);
    voice.rockOpen(false);
    vi.advanceTimersByTime(620);
    expect(up).toEqual(['toast']);
    vi.advanceTimersByTime(2020);
    expect(up).toEqual([]);
  });

  it('waits while something covers the bench', () => {
    say('toast');
    voice.hold(true);
    expect(up).toEqual([]);
    vi.advanceTimersByTime(9000);
    expect(up).toEqual([]);
    voice.hold(false);
    expect(up).toEqual(['toast']);
  });

  it('takes a line back, said or not', () => {
    const first = say('toast', 'one');
    const second = say('toast', 'two');
    second();
    first();
    vi.advanceTimersByTime(5000);
    expect(log).toEqual(['+one', '-one 200']);
  });
});

describe('words that fit', () => {
  it('starts a slam no wider than the room there is', () => {
    expect(slamScale(400, 100)).toBe(1.6);
    expect(slamScale(300, 250)).toBeCloseTo(1.2);
    expect(slamScale(200, 250)).toBe(1);
  });

  it('never counts past the highest level', () => {
    const at = (level: number): Engine => ({ upgradeLimit: () => ({ cap: 20 }), state: () => ({ luckLevel: level }) }) as unknown as Engine;
    expect(levelOfMax(at(12), 'luck')).toBe('12 / 20');
    expect(levelOfMax(at(22), 'luck')).toBe('22, highest');
  });
});
