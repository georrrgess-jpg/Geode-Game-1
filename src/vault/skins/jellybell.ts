import {
  additive, at, debris, drift, free, head, headPart, heat, HY, mood, pic, ring, slam, soft, sparks, swung, TRAIL, type Paint, type SkinModule,
} from './_kit';
import { crystals, ringing } from './_ringing';
import meta from './jellybell.meta';

/** Strings of beads: where each leaves the bell, and how many beads it has. */
const STRINGS = [[-88, 11], [-66, 10]] as const;
const LINK = 6;
/** The arms: root, angle and size; the first streams behind the beads, the others before them. */
const ARMS = [[14, -98, -0.14, 1], [10, -76, 0.14, 0.96], [6, -60, 0.38, 0.8]] as const;
const SLICES = 9;

/** The arm at half its size, near what the bench shows: nine slices cut from the large picture cost three times as much. */
let small: { of: HTMLImageElement; img: HTMLCanvasElement } | null = null;
function smallArm(of: HTMLImageElement): HTMLCanvasElement | HTMLImageElement {
  if (small?.of === of) return small.img;
  const img = document.createElement('canvas');
  img.width = Math.round(of.naturalWidth / 2);
  img.height = Math.round(of.naturalHeight / 2);
  const g = img.getContext('2d');
  if (!g) return of;
  g.imageSmoothingQuality = 'high';
  g.drawImage(of, 0, 0, img.width, img.height);
  small = { of, img };
  return img;
}

/** One ruffled arm, laid in upright slices that lean one after the other, so a wave runs along it. */
function arm(p: Paint, j: number, pulse: number): void {
  const [x, y, turn, size] = ARMS[j]!;
  const img = pic(p.id, 'arm');
  const b = p.meta.parts.arm;
  if (!img || !b) return;
  const c = p.ctx;
  const fold = 1 - p.spread;
  const sway = p.still ? 0 : Math.sin(p.t * 1.3 + j * 1.7) * 0.07 + ringing(10, 2.1, 0.5 + j * 0.3) * 0.3;
  c.save();
  c.translate(x, y);
  c.rotate(turn + fold * (0.22 + j * 0.13) - p.down * 0.35 + sway);
  const k = size * (1 - 0.2 * fold);
  c.scale(k * (1 + 0.06 * pulse), k);
  if (p.still) c.drawImage(img, b[0], b[1], b[2], b[3]);
  else {
    const w = b[2] / SLICES;
    const cloth = p.menu ? img : smallArm(img);
    const cut = cloth.width / SLICES;
    // free at the tip, held at the root
    const at_ = (i: number): number => (i / SLICES) * 3.4 * Math.sin(p.t * 2.1 - i * 0.62 + j * 2.1);
    for (let i = 0; i < SLICES; i++) {
      const from = at_(i);
      const lean = (at_(i + 1) - from) / w;
      const left = b[0] + i * w;
      // a hair wider than its slice, so no seam shows
      const more = i < SLICES - 1 ? 0.35 : 0;
      c.save();
      c.transform(1, lean, 0, 1, 0, from - lean * left);
      c.drawImage(cloth, i * cut, 0, cut + (more * cut) / w, cloth.height, left, b[1], w + more, b[3]);
      c.restore();
    }
  }
  c.restore();
}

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
    } else if (i < n) free(p, 'bead', x, y, 0, (0.74 - 0.03 * i) * size);
    else free(p, 'drop', x, y, (a - 1.1) * 0.8, 0.66 * size);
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
  half: 68,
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
      arm(p, 0, pulse);
      c.strokeStyle = '#ffdc82';
      c.lineWidth = 1.1;
      c.beginPath();
      for (let j = 0; j < STRINGS.length; j++) string(p, j, false);
      c.stroke();
      for (let j = 0; j < STRINGS.length; j++) string(p, j, true);
      arm(p, 1, pulse);
      arm(p, 2, pulse);
      // the frill opens as the bell closes, a little late
      const flare = p.still ? 0 : Math.max(0, Math.sin(p.t * 1.7 - 0.55)) ** 3;
      swung(p, 'skirt', -2, HY, 0, 1 + flare * 0.06, 1 - pulse * 0.08 + flare * 0.07);
    }
    at(p, 'haft');
    head(p, () => {
      const hum = p.still ? 0 : ringing(46, 3.4) * 0.035;
      // it draws in and pushes on: narrower and a little longer
      swung(p, 'dome', -40, HY, 0, 1 + pulse * 0.045 + hum, 1 - pulse * 0.095 - hum);
      heat(p, 'dome');
      if (!p.ghost) additive(c, () => soft(c, -8, HY - 4, 32, '#7dffe0', 0.12 + 0.3 * pulse + (p.still ? 0 : 0.35 * Math.exp(-mood.since * 4))));
      headPart(p, 4.6);
    });
    drift(p, 6, 6, -70, 90, 40, 44, 0.2, '#8ff4e0', 1.3, 61);
    crystals(p, ['#0a5a68', '#2cd4be', '#e4fff6'], -8, HY, 46, 40);
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#6ff0d8', 100);
    // 24 sprites at most at a Perfect: slam 2, rings 3, beads 7, drops 3, bubbles 8
    // it rings: two soft rings that stand in the air, one after the other (three for a Perfect)
    for (let i = 0; i < (mood.fine ? 3 : 2); i++) {
      const k = (age - i * 0.17) / 0.72;
      if (k <= 0 || k >= 1) continue;
      const out = 1 - (1 - k) ** 2;
      ring(c, 0, u * -14, u * (22 + 142 * out), u * (9 - i * 2) * (1 - k), i ? '#ffe08a' : '#5fe8d0', (1 - k) * 0.85, 0.96);
    }
    debris(c, 'jellybell', 'bead', age, u, 7, 320, 1.5, 1.0, seed + 5);
    debris(c, 'jellybell', 'drop', age, u, 3, 270, 1.4, 1.05, seed + 12);
    sparks(c, age, u, 'bubble', ['#7ff0dc', '#d8fff6'], 8, 210, 7, 1.0, -90, seed + 21);
  },
} satisfies SkinModule;
