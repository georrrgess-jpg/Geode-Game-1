import {
  additive, at, clamp, debris, free, glints, hash, head, headPart, mood, pic, ring, scatter, slam, soft, sparks, swung, TAU, TRAIL,
  type Ctx, type Paint, type SkinModule,
} from './_kit';
import meta from './owlclock.meta';

const EYES = [[-6, -98.4], [16.4, -99.4]] as const;
const DIAL = [4.7, -69.4] as const;
/** The dial's hinge at its left, and where the pendulum hangs. */
const HINGE = -8.4;
const PIVOT = [3.8, -53.5] as const;
/** The six honey crystals: which way each leans, how far out its foot stands, how tall it is. The outer ones first, so the tall stand in front. */
const HONEY = [[-160, 26, 48], [-20, 26, 48], [-134, 20, 62], [-46, 20, 60], [-104, 12, 80], [-74, 12, 72]] as const;
const NUMERALS = ['XII', 'III', 'VI', 'IX', 'V', 'I'];

const sinceFine = (p: Paint): number => (p.still ? 99 : p.menu ? (p.t + 3) % 5.6 : mood.fine ? mood.since : 99);

/** The door: swings open, stands, claps shut. */
function doorOf(age: number): number {
  if (age >= 1.75) return 0;
  if (age < 0.2) return Math.sin((age / 0.2) * Math.PI * 0.5);
  return age < 1.45 ? 1 : 1 - ((age - 1.45) / 0.3) ** 2;
}

function crystal(c: Ctx, deg: number, foot: number, tall: number, k: number, u: number): void {
  const img = pic('owlclock', 'honey');
  const b = meta.parts.honey;
  if (!img || k <= 0) return;
  // a touch past its height, then still
  const s = ((u * tall) / b[3]) * (1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2);
  const a = (deg * Math.PI) / 180;
  c.save();
  c.translate(Math.cos(a) * u * foot, Math.sin(a) * u * foot * 0.6);
  c.rotate(a + Math.PI / 2);
  c.scale(s * (0.7 + 0.3 * k), s);
  c.drawImage(img, b[0], b[1], b[2], b[3]);
  c.restore();
}

/** One crystal's splinters, from where it stood. */
function shatter(c: Ctx, deg: number, out: number, age: number, u: number, seed: number): void {
  const a = (deg * Math.PI) / 180;
  c.save();
  c.translate(Math.cos(a) * u * out, Math.sin(a) * u * out);
  sparks(c, age, u, 'shard', ['#ffd24a', '#fff4c0', '#e89010'], 3, 300, 8, 0.5, 420, seed);
  c.restore();
}

export default {
  def: { id: 'owlclock', name: 'Owl Clock', rarity: 'EPIC', blurb: 'Who is awake? Who?' },
  meta,
  voice: 'wood',
  motes: 'gear',
  half: 55,
  trail: TRAIL(['#0a4f52', '#2cc4b0', '#ffc53f', '#fff4d0'], 'brass', 18, 1.2, 0.2, 0.5),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0.5 : p.t;
    const age = sinceFine(p);
    const door = doorOf(age);
    // one swing a second; the eyes jump from side to side with the tick
    const beat = Math.sin(run * Math.PI);
    const step = Math.floor(run + 0.5);
    const snap = clamp(((run + 0.5) % 1) / 0.12, 0, 1);
    const side = (step % 2 ? 1 : -1) * (2 * snap - 1);
    if (!p.ghost) {
      soft(c, 0, -84, 88, '#0a3c40', 0.45);
      soft(c, 0, -88, 62, '#ffb030', 0.26);
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.6);
      const wide = age < 0.5 ? 1.16 : 1;
      for (const [x, y] of EYES) free(p, 'pupil', x + (p.still ? 0 : side * 2.1), y + (door > 0 ? 1.6 * door : 0), 0, wide);
      if (!p.ghost) {
        additive(c, () => {
          for (const [x, y] of EYES) soft(c, x, y, 13, '#ffc030', 0.2 + 0.25 * door);
          if (door > 0) soft(c, DIAL[0], DIAL[1], 24, '#ffb030', 0.5 * door);
        });
      }
      if (door > 0) {
        // the owlet hops up to the door and calls
        const up = clamp((age - 0.1) / 0.22, 0, 1) * clamp((1.6 - age) / 0.2, 0, 1);
        const hop = Math.abs(Math.sin(age * 9)) * 1.6 * up;
        if (up > 0) free(p, 'owlet', DIAL[0], DIAL[1] + 3 * (1 - up) - hop, 0.1 * Math.sin(age * 9), (0.5 + 0.8 * up) * 1.02, (0.5 + 0.8 * up) * (0.98 + hop * 0.02));
      }
      const w = Math.cos(door * 1.36);
      c.save();
      c.translate(HINGE, 0);
      c.scale(w, 1);
      c.translate(-HINGE, 0);
      at(p, 'dial');
      const spin = p.flash * 5;
      free(p, 'hour', DIAL[0], DIAL[1], run * 0.05 - 0.9 + spin * 0.4);
      free(p, 'minute', DIAL[0], DIAL[1], (step - 1 + snap) * (TAU / 60) + 1.05 + spin);
      c.restore();
    });
    swung(p, 'pendulum', PIVOT[0], PIVOT[1], 0.24 * beat + 0.5 * p.down);
    if (p.ghost) return;
    glints(p, [[-46, -92], [44, -92], [-13, -104], [15, -78]], 5.5, '#ffe08a');
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#ffb830', 74);
    const fine = mood.fine;
    if (age < 0.7) {
      // a clock face of light, its hand sweeping one round
      const k = 1 - age / 0.7;
      const r = u * (60 + 100 * (1 - k ** 3));
      const base = c.globalAlpha;
      ring(c, 0, 0, r, u * 8 * k, '#2cc4b0', k, 0.55);
      c.lineCap = 'round';
      c.strokeStyle = '#fff0c0';
      c.globalAlpha = base * k;
      c.lineWidth = u * 7 * k;
      c.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12;
        const q = i % 3 ? 0.88 : 0.78;
        c.moveTo(Math.cos(a) * r * q, Math.sin(a) * r * q * 0.55);
        c.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96 * 0.55);
      }
      const h = -Math.PI / 2 + (age / 0.7) * TAU;
      c.moveTo(0, 0);
      c.lineTo(Math.cos(h) * r * 0.7, Math.sin(h) * r * 0.7 * 0.55);
      c.stroke();
      c.globalAlpha = base;
    }
    debris(c, 'owlclock', 'gear', age, u, fine ? 6 : 4, 390, 1.7, 1.05, 110 + (seed % 7));
    // the numerals come off the dial
    const base = c.globalAlpha;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `${Math.max(1, Math.round(u * 36))}px "Lilita One", serif`;
    c.lineJoin = 'round';
    scatter(0, 0, age, 1.05, fine ? 5 : 3, u * 430, u * 500, 113 + seed, (x, y, k, i) => {
      c.save();
      c.translate(x, y);
      c.rotate((hash(seed + i) - 0.5) * 1.2 + age * (i % 2 ? 2.4 : -2.4));
      c.globalAlpha = base * Math.min(1, k * 2);
      c.strokeStyle = '#2a130c';
      c.lineWidth = u * 8;
      c.fillStyle = i % 2 ? '#ffd974' : '#7ff0dc';
      const text = NUMERALS[(i + seed) % NUMERALS.length]!;
      c.strokeText(text, 0, 0);
      c.fillText(text, 0, 0);
      c.restore();
    });
    if (fine && age < 0.7) {
      // honey crystals shoot out of the very point he struck, stand, and burst after 400 ms
      if (age < 0.4) {
        const base = c.globalAlpha;
        additive(c, () => soft(c, 0, 0, u * 62, '#ffae20', 0.55 * clamp(age / 0.1, 0, 1)));
        c.globalAlpha = base;
        HONEY.forEach(([deg, foot, tall], i) => crystal(c, deg, foot, tall, clamp((age - i * 0.012) / 0.13, 0, 1), u));
      } else {
        HONEY.forEach(([deg, foot, tall], i) => shatter(c, deg, foot + tall * 0.5, age - 0.4, u, 117 + i));
      }
    } else if (!fine && pic('owlclock', 'gear')) sparks(c, age, u, 'brass', ['#ffc53f', '#2cc4b0'], 8, 380, 5.6, 0.7, 480, 118);
  },
} satisfies SkinModule;
