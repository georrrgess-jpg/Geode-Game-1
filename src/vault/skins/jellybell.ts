import { additive, at, debris, drift, free, head, headPart, heat, HY, mood, ring, slam, soft, sparks, swung, TRAIL, type Paint, type SkinModule } from './_kit';
import { crystals, ringing } from './_ringing';
import meta from './jellybell.meta';

/** Strings of beads: where each leaves the bell, and how many beads it has. */
const STRINGS = [[-104, 7], [-92, 6], [-80, 7], [-68, 5], [-57, 6]] as const;
const LINK = 7.2;

/** One string, laid link by link: every link is a little later than the one before. */
function string(p: Paint, j: number, beads: boolean): void {
  const [y0, n] = STRINGS[j]!;
  const c = p.ctx;
  const fold = 1 - p.spread; // near the edge of the screen they hang instead of streaming
  let x = 14;
  let y: number = y0;
  let a = 0.12 + fold * (0.2 + j * 0.05);
  const link = LINK * (1 - 0.24 * fold);
  const size = 1 - 0.16 * fold;
  for (let i = 0; i <= n; i++) {
    if (!beads) {
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    } else if (i < n) free(p, 'bead', x, y, 0, (1.05 - 0.05 * i) * size);
    else free(p, 'drop', x, y, (a - 1.1) * 0.8, 0.85 * size);
    x += Math.cos(a) * link;
    y += Math.sin(a) * link;
    a += 0.14 - p.down * 0.2;
    if (!p.still) a += Math.sin(p.t * 1.9 - i * 0.6 + j * 0.8) * 0.075 + ringing(13, 2.4, i * 0.55) * 0.2;
  }
}

export default {
  def: { id: 'jellybell', name: 'Bell Jelly', rarity: 'EPIC', blurb: 'Rings under water too.' },
  meta,
  voice: 'metal',
  motes: 'bubble',
  half: 56,
  trail: TRAIL(['#0a6a78', '#2cd8c0', '#eafff8'], 'bubble', 16, 1.2, 0.2, 0.5),
  draw(p) {
    const c = p.ctx;
    const pulse = p.still ? 0 : Math.max(0, Math.sin(p.t * 1.7)) ** 3;
    if (!p.ghost) {
      soft(c, -6, HY, 82, '#063a4a', 0.42);
      soft(c, -6, HY, 62, '#2ce0c4', 0.24 + 0.14 * pulse);
      if (!p.still) {
        // it calls softly with every beat
        const u = ((p.t * 1.7 - 1.2) / (Math.PI * 2)) % 1;
        if (u > 0 && u < 0.5) ring(c, 16 + u * 46, HY, 7 + u * 16, 2.2 * (1 - u * 2), '#9ff5e2', (1 - u * 2) * 0.6, 2.3);
      }
      // two frilled arms behind the beads
      for (let j = 0; j < 2; j++) {
        const sway = p.still ? 0 : Math.sin(p.t * 1.5 + j * 2) * 0.1 + ringing(11, 2.2, 0.6) * 0.35;
        free(p, 'arm', 12, j ? -71 : -89, 0.2 + j * 0.21 + (1 - p.spread) * 0.2 - p.down * 0.35 + sway, (1 - j * 0.1 + 0.05 * pulse) * (0.72 + 0.28 * p.spread), 1 - j * 0.1);
      }
      c.strokeStyle = '#ffdc82';
      c.lineWidth = 1.1;
      c.beginPath();
      for (let j = 0; j < STRINGS.length; j++) string(p, j, false);
      c.stroke();
      for (let j = 0; j < STRINGS.length; j++) string(p, j, true);
    }
    at(p, 'haft');
    head(p, () => {
      const hum = p.still ? 0 : ringing(46, 3.4) * 0.035;
      swung(p, 'dome', -10, HY, 0, 1 - pulse * 0.05 + hum, 1 + pulse * 0.035 - hum);
      heat(p, 'dome');
      if (!p.ghost) additive(c, () => soft(c, -14, HY, 30, '#4cf0d0', 0.1 + 0.2 * pulse + (p.still ? 0 : 0.35 * Math.exp(-mood.since * 4))));
      headPart(p, 4.6);
    });
    drift(p, 6, 6, -70, 90, 40, 44, 0.2, '#8ff4e0', 1.3, 61);
    crystals(p, ['#0a5a68', '#2cd4be', '#e4fff6'], -8, HY, 46, 40);
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#6ff0d8', 100);
    // it rings: two soft rings that stand in the air, one after the other (three for a Perfect)
    for (let i = 0; i < (mood.fine ? 3 : 2); i++) {
      const k = (age - i * 0.17) / 0.72;
      if (k <= 0 || k >= 1) continue;
      const out = 1 - (1 - k) ** 2;
      ring(c, 0, u * -14, u * (22 + 142 * out), u * (9 - i * 2) * (1 - k), i ? '#ffe08a' : '#5fe8d0', (1 - k) * 0.85, 0.96);
    }
    debris(c, 'jellybell', 'bead', age, u, 9, 320, 1.5, 1.0, seed + 5);
    debris(c, 'jellybell', 'drop', age, u, 4, 270, 1.4, 1.05, seed + 12);
    sparks(c, age, u, 'bubble', ['#7ff0dc', '#d8fff6'], 8, 210, 7, 1.0, -90, seed + 21);
  },
} satisfies SkinModule;
