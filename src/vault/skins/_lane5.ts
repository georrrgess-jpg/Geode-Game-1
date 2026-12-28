/** What the skins of lane 5 share: a quiet opening for their bursts, and the gold a Legendary adds at a Perfect. */
import { additive, fleck, hash, mood, ring, scatter, soft, type Ctx } from './_kit';

/** A flash no wider than half the rock and a ring on the bench: the rock stays in sight. */
export function blow(c: Ctx, age: number, u: number, light: string, line: string, reach: number): void {
  if (age < 0.2) {
    const k = 1 - age / 0.2;
    additive(c, () => soft(c, 0, 0, u * (30 + 20 * (1 - k)), light, 0.35 * k));
  }
  if (age < 0.46) {
    const k = age / 0.46;
    const out = 1 - (1 - k) ** 3;
    ring(c, 0, u * 10, u * reach * (0.25 + 0.9 * out), u * 6 * (1 - k), line, 1 - k, 0.45);
  }
}

let warm = false;

/** Only at a Perfect: a gold ring that lifts off the bench, and embers that rise out of it. */
export function gild(c: Ctx, age: number, u: number, seed: number): void {
  if (!warm) {
    // its colours are painted at the rehearsal, not at the first Perfect
    warm = true;
    for (const color of ['#ffb02a', '#ff7a14', '#fff3a0']) soft(c, 0, 0, 0.5, color, 0.02);
  }
  if (!mood.fine || age >= 1.05) return;
  const k = age / 1.05;
  const out = 1 - (1 - k) ** 3;
  ring(c, 0, u * (16 - 46 * k), u * (60 + 108 * out), u * 6 * (1 - k), '#ffc53f', (1 - k) * 0.95, 0.36);
  additive(c, () => scatter(0, u * 10, age, 1.05, 6, u * 210, u * -170, seed + 90, (x, y, life, i) => {
    fleck(c, 'flame', x, y, u * (2.2 + 1.8 * hash(seed + i)), i % 2 ? '#ffb02a' : '#ff7a14', life, i);
  }));
}
