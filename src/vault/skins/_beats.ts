/** Timing the skins of version 8 share: what a blow starts, in play and on show in a menu. */
import { additive, mood, ring, soft, type Ctx, type Paint } from './_kit';

const LONG_AGO = 99;

/** Seconds since the last blow. A menu plays one every `period` seconds; reduced motion never sees one. */
export const sinceBlow = (p: Paint, period = 3.6): number =>
  p.still || p.ghost ? LONG_AGO : p.menu ? ((p.t % period) + period) % period : mood.since;

/** Was that blow a Perfect? On show it always was. */
export const wasFine = (p: Paint): boolean => p.menu || mood.fine;

/** Blows so far, whole. */
export const blowCount = (p: Paint, period = 3.6): number => (p.still ? 0 : p.menu ? Math.floor(p.t / period) : mood.blows);

/** 0..1, quick at first, over `life` seconds. */
export const settle = (age: number, life: number): number => 1 - (1 - Math.min(1, Math.max(0, age / life))) ** 3;

/** The flash of a blow, kept to the middle of the rock so that the crystal stays in sight. */
export function flash(c: Ctx, age: number, u: number, color: string, size = 78): void {
  if (age >= 0.18) return;
  const k = 1 - age / 0.18;
  additive(c, () => soft(c, 0, 0, u * size * (1.1 - 0.4 * k), color, k * 0.6));
}

/** A shock lying on the bench: opens from `from` to `to` in `life` seconds. */
export function shock(c: Ctx, age: number, u: number, life: number, from: number, to: number, width: number, color: string, flat = 0.45): void {
  if (age < 0 || age >= life) return;
  const k = 1 - age / life;
  ring(c, 0, u * 10, u * (from + (to - from) * (1 - k * k * k)), u * width * k, color, k, flat);
}
