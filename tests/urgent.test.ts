import { describe, expect, it } from 'vitest';
import { Arranger } from '../src/audio/music';
import { LAYER_INSTRUMENTS, urgentNotes } from '../src/audio/score';

describe('the drum of the last part of a Titan fight', () => {
  const bars = Array.from({ length: 32 }, (_, i) => urgentNotes('Dm', i, 4, i));

  it('beats twice in every beat of the piece, and stays inside its beat', () => {
    for (const notes of bars) {
      expect(notes.filter((n) => n.inst === 'kick').map((n) => n.late)).toEqual([0, 0.5]);
      expect(notes.every((n) => n.late >= 0 && n.late < 1)).toBe(true);
      expect(notes.length).toBeLessThanOrEqual(11);
    }
  });

  it('gathers before it is at its full weight', () => {
    const weight = (i: number): number => bars[i]!.find((n) => n.inst === 'kick')!.vel;
    expect(weight(0)).toBeLessThan(weight(8));
    expect(weight(8)).toBe(weight(31));
  });

  it('asks only for instruments that are mixed ahead', () => {
    for (const n of bars.flat()) expect(LAYER_INSTRUMENTS).toContain(n.inst);
  });

  it('never outlives the fight', () => {
    const arranger = new Arranger(() => 0.5);
    const on = (): boolean => (arranger as unknown as { urgent: boolean }).urgent;
    arranger.setScene('titan');
    arranger.setUrgent(true);
    expect(on()).toBe(true);
    arranger.setScene('game');
    expect(on()).toBe(false);
  });
});
