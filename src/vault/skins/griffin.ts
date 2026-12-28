import {
  additive, at, clamp, debris, free, glints, hash, head, headPart, mood, ring, scatter, shine, slam, soft, sparks, swung,
  TRAIL, type Paint, type SkinModule,
} from './_kit';
import meta from './griffin.meta';

/** Where the wings are hung, and where the neck bends. */
const WING = [17, -93] as const;
const NECK = [15, -96] as const;

/** Seconds since the last Perfect; on show in a menu it plays one now and then. */
const sinceFine = (p: Paint): number => (p.still ? 99 : p.menu ? (p.t + 3.6) % 5.4 : mood.fine ? mood.since : 99);

/** 0 to 1 and back: up quickly with a little over-reach, a hold, a soft fall. */
function spreadOf(age: number): number {
  if (age >= 1.7) return 0;
  if (age < 0.26) {
    const u = age / 0.26;
    return 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2;
  }
  return age < 0.95 ? 1 : 0.5 + 0.5 * Math.cos(((age - 0.95) / 0.75) * Math.PI);
}

export default {
  def: { id: 'griffin', name: 'Gilded Griffin', rarity: 'LEGENDARY', blurb: 'Loyal to whoever feeds it gems.' },
  meta,
  voice: 'beast',
  motes: 'spark',
  half: 72,
  trail: TRAIL(['#0a2e94', '#2e7ce8', '#ffc53f', '#fff6d0'], 'petal', 26, 1.3, 0.24, 0.44),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const age = sinceFine(p);
    const open = spreadOf(age);
    const breath = Math.sin(run * 1.6);
    // with little room the wings stand up instead of out; the wind of the swing presses them back
    const fold = -0.3 * (1 - p.spread) + 0.16 * p.down;
    const wave = fold + 0.03 * breath;
    if (!p.ghost) {
      soft(c, 4, -96, 96, '#0a2e94', 0.4);
      additive(c, () => soft(c, 8, -100, 84 + 14 * open, '#ffb62e', 0.24 + 0.16 * open));
      // the far wing, then the near one: the same quills laid over one another fan out as they turn
      swung(p, 'quill', WING[0], WING[1], wave * 1.2 - 0.45 - 1.05 * open, 0.92, 0.92, -3, 0);
      if (open > 0.02) swung(p, 'quill', WING[0], WING[1], wave - 0.62 * open, 1, 1);
    }
    swung(p, 'quill', WING[0], WING[1], wave + 0.3 * open, 1 + 0.05 * open, 1 + 0.05 * open);
    swung(p, 'wing', WING[0], WING[1], wave * 0.8 - 0.1 * open, 1 + 0.06 * open, 1 + 0.06 * open);
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.2);
      // he looks about, preens every so often, and dips his beak to a good blow
      const u = (run + 2) % 9;
      const preen = u < 1.8 ? Math.sin((u / 1.8) * Math.PI) : 0;
      const nod = 0.025 * Math.sin(run * 1.1) - 0.13 * preen + 0.02 * preen * Math.sin(run * 16) - 0.12 * p.flash + 0.12 * open;
      swung(p, 'crest', NECK[0], NECK[1], nod);
      const blink = run % 3.9 < 0.13 || (preen > 0.6 && !p.still);
      if (blink && !p.ghost) swung(p, 'lid', NECK[0], NECK[1], nod);
      if (p.ghost) return;
      shine(p, 'crest', 4.3);
      additive(c, () => soft(c, 1.5, -128, 8, '#58b8ff', 0.3 + 0.12 * breath + 0.3 * open));
    });
    if (p.ghost) return;
    additive(c, () => soft(c, -52, -80, 15, '#3c90ff', 0.4 + 0.12 * breath));
    if (!p.still) {
      // a loose feather or two on the air
      const n = open > 0 ? 7 : 2;
      for (let i = 0; i < n; i++) {
        const v = (run * (0.2 + 0.06 * hash(i + 3)) + hash(i * 3.7)) % 1;
        const base = c.globalAlpha;
        c.globalAlpha = base * Math.sin(v * Math.PI) * (i < 2 ? 0.9 : open);
        free(p, 'feather', 26 + (hash(i * 5.3) - 0.5) * 90 + Math.sin(v * 8 + i) * 7, -128 + v * 104, Math.sin(v * 8 + i) * 0.7 + 0.5, 0.62);
        c.globalAlpha = base;
      }
    }
    glints(p, [[-38, -96], [32, -84], [-20, -138], [24, -122], [0, -30]], 6.5, '#ffe08a');
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#ffc53f', 74);
    const fine = mood.fine;
    if (age < 0.6) {
      const k = 1 - age / 0.6;
      // three claw marks raked across the rock
      const len = u * 128 * Math.min(1, age / 0.09);
      const base = c.globalAlpha;
      c.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const x = u * (-18 + i * 34);
        for (const [color, w, a] of [['#0a2e94', 17, 0.55], ['#5cb0ff', 9, 0.9], ['#fffbe8', 3.4, 1]] as const) {
          c.globalAlpha = base * a * k * k;
          c.strokeStyle = color;
          c.lineWidth = u * w * (0.3 + 0.7 * k);
          c.beginPath();
          c.moveTo(x + u * 24, -u * 62);
          c.quadraticCurveTo(x + u * 24 - len * 0.12, -u * 62 + len * 0.5, x + u * 24 - len * 0.5, -u * 62 + len);
          c.stroke();
        }
      }
      c.globalAlpha = base;
      if (fine) ring(c, 0, u * 12, u * (34 + 230 * (1 - k * k)), u * 7 * k, '#ffc53f', k, 0.44);
    }
    debris(c, 'griffin', 'feather', age, u, fine ? 11 : 6, 430, 2, 1.1, 60 + (seed % 7));
    if (fine) {
      // embers rise after a Perfect
      additive(c, () => scatter(0, 0, age, 1.1, 10, u * 300, -u * 90, 71 + seed, (x, y, k) => soft(c, x, y, u * 10 * k, '#ff9a20', clamp(k * 1.4, 0, 1))));
    } else sparks(c, age, u, 'drop', ['#ffc53f', '#5cb0ff'], 9, 400, 5.4, 0.7, 520, 62);
  },
} satisfies SkinModule;
