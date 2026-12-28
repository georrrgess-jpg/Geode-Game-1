import {
  additive, at, clamp, debris, drift, free, glints, head, heat, HY, mood, mote, orbit, pic, rays, ring, shine, slam,
  soft, sparks, TAU, TRAIL, tuck, type Paint, type SkinModule,
} from './_kit';
import meta from './worldtree.meta';

/** The World Tree's year: its crown, its leaf, and the light it gives. Each step of the streak ladder brings the next season. */
const SEASONS = [
  { crown: 'head', leaf: 'leaf0', glow: '#7dff5a', spark: ['#c8ff7a', '#ff9acc', '#ffffff'], trail: TRAIL(['#2f9a1c', '#8ee63a', '#ffb0da', '#fbffe0'], 'petal', 34, 1.5, 0.34, 0.34) },
  { crown: 'summer', leaf: 'leaf1', glow: '#1ef08a', spark: ['#5cf5a0', '#ffd23c', '#ffffff'], trail: TRAIL(['#04804a', '#1fd070', '#ffd23c', '#f4ffe0'], 'petal', 34, 1.5, 0.34, 0.34) },
  { crown: 'autumn', leaf: 'leaf2', glow: '#ffc02a', spark: ['#ffd23c', '#ff5a1e', '#fff6c0'], trail: TRAIL(['#d8300c', '#ff9414', '#ffd83c', '#fffbe0'], 'petal', 34, 1.5, 0.34, 0.34) },
  { crown: 'winter', leaf: 'leaf3', glow: '#7cd4ff', spark: ['#bfeaff', '#7cc4ff', '#ffffff'], trail: TRAIL(['#2a78e8', '#7cc8ff', '#d8f2ff', '#ffffff'], 'snow', 30, 1.5, 0.34, 0.34) },
] as const;

const seasonOf = (streak: number): number => (streak >= 15 ? 3 : streak >= 10 ? 2 : streak >= 5 ? 1 : 0);

let season = 0;
let seasonClock = 0;
let seasonsWarm = false;

/** The year on the stage: eases towards the streak's season, a second or so for each. */
function yearNow(p: Paint): number {
  if (p.menu) return p.still ? 0 : (p.t * 0.32) % 4;
  const goal = seasonOf(mood.streak);
  const dt = clamp(p.t - seasonClock, 0, 0.05);
  seasonClock = p.t;
  season = p.still ? goal : season < goal ? Math.min(goal, season + dt * 1.6) : Math.max(goal, season - dt * 2.4);
  return season;
}

export default {
  def: { id: 'worldtree', name: 'World Tree', rarity: 'CELESTIAL', blurb: 'A whole season in every swing.', order: 25 },
  meta,
  voice: 'star',
  motes: 'leaf',
  constellation: [
    [0.36, 0.95], [0.45, 0.78], [0.46, 0.6], [0.28, 0.56], [0.12, 0.42], [0.2, 0.24], [0.36, 0.12],
    [0.5, 0.05], [0.64, 0.12], [0.8, 0.24], [0.88, 0.42], [0.72, 0.56], [0.54, 0.6], [0.55, 0.78],
    [0.64, 0.95],
  ],
  get trail() {
    return SEASONS[seasonOf(mood.streak)]!.trail;
  },
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    if (!seasonsWarm) {
      // the seasons change in mid-swing: have every colour's glow painted before that
      seasonsWarm = true;
      for (const s of SEASONS) for (const col of [s.glow, ...s.spark, ...s.trail.bands]) soft(c, 0, HY, 0.5, col, 0.02);
    }
    tuck(p, 9);
    const year = yearNow(p);
    const now = Math.floor(year) % 4;
    const k = year - Math.floor(year);
    const turn = clamp(p.menu ? (k - 0.7) / 0.3 : k, 0, 1);
    const here = SEASONS[now]!;
    const next = SEASONS[(now + 1) % 4]!;
    const lit = turn > 0.5 ? next : here;
    const breath = Math.sin(run * 1.5);
    if (!p.ghost) {
      soft(c, 0, -100, 112, '#0a3a4c', 0.62); // a pool of night, so the light in the tree shows
      additive(c, () => {
        soft(c, 0, -100, 100 + 5 * breath, lit.glow, 0.34 + 0.06 * breath);
        rays(c, 0, -100, 30, 104 + 6 * breath, 10, lit.glow, 0.3, run * 0.16);
      });
    }
    // fireflies on two tipped paths, behind the crown and then before it
    const flies = (front: boolean): void => {
      if (p.ghost) return;
      for (let i = 0; i < 9; i++) {
        // every second one runs along the white-gold ring that art/skins3.py lays round the crown
        const rides = i % 2 === 1;
        const o = rides ? orbit(run, 0.23, 58.5, 0.31, 0.52, i * 1.57) : orbit(run, -0.3, (66 + (i % 3) * 6) * (0.8 + 0.2 * p.spread), 0.34, -0.62 + i * 0.02, i * 2.1);
        if (o.depth > 0 !== front) continue;
        const wink = 0.62 + 0.38 * Math.sin(run * 3.2 + i * 1.7);
        mote(c, o.x, o.y - (rides ? 34 : 18 - Math.sin(run * 2 + i) * 4), 2.1 + 0.7 * o.depth, i % 3 ? '#ffe86a' : lit.glow, wink);
      }
    };
    flies(false);
    at(p, 'haft');
    if (!p.ghost) additive(c, () => soft(c, 0, 11, 19 + 2 * breath, '#3cffb0', 0.24 + 0.1 * breath)); // the seed in the roots
    head(p, () => {
      // the crown leans with the wind and shakes when it lands
      const sway = Math.sin(run * 1.1) * 0.014 + p.flash * 0.05 * Math.sin(run * 60);
      c.save();
      c.translate(0, -62);
      c.rotate(sway);
      c.scale(1 + 0.008 * breath, 1 + 0.012 * breath);
      c.translate(0, 62);
      at(p, here.crown);
      if (turn > 0.01) {
        const base = c.globalAlpha;
        c.globalAlpha = base * turn;
        at(p, next.crown);
        c.globalAlpha = base;
      }
      if (!p.ghost) shine(p, 'head', 3.2);
      heat(p, 'head'); // every crown has the same outline
      c.restore();
    });
    if (p.ghost) return;
    flies(true);
    if (!p.still) {
      // leaves of the season let go, two at a time
      const base = c.globalAlpha;
      for (let i = 0; i < 3; i++) {
        const u = (run * 0.24 + i / 3) % 1;
        c.globalAlpha = base * clamp(u * 7, 0, 1) * clamp((1 - u) * 4, 0, 1);
        free(p, lit.leaf, (i - 1) * 36 + Math.sin(u * 9 + i * 2) * 10, -78 + u * 78, Math.sin(u * 9 + i) * 1.1 + i, 0.42);
      }
      c.globalAlpha = base;
    }
    drift(p, 12, 0, -104, 118, 64, 20, 0.2, lit.glow, 1.5, 75);
    glints(p, [[-52, -86], [2, -116], [40, -108], [-10, -134], [48, -96], [0, 8]], 8, '#fffbd0');
  },
  impact(c, _seed, age, u) {
    const s = SEASONS[seasonOf(mood.streak)]!;
    slam(c, age, u, s.glow, 140);
    const img = pic('worldtree', s.leaf);
    const b = meta.parts[s.leaf];
    if (age < 0.9) {
      const k = 1 - age / 0.9;
      const out = 1 - k ** 3;
      additive(c, () => {
        soft(c, 0, -u * 20, u * (80 + 130 * out), s.glow, k * 0.75);
        rays(c, 0, 0, u * 16, u * (80 + 230 * out), 10, s.glow, k * 0.9, age * 0.7);
      });
      for (let i = 0; i < 2; i++) {
        const t = age - i * 0.12;
        if (t > 0 && t < 0.62) ring(c, 0, u * 10, u * (24 + 300 * t), u * 7 * (1 - t / 0.62), i ? s.spark[0] : s.glow, 1 - t / 0.62, 0.42);
      }
      // two wreaths of leaves open and turn against each other
      if (img && b) {
        const base = c.globalAlpha;
        c.globalAlpha = base * Math.min(1, k * 2.2);
        for (let i = 0; i < 26; i++) {
          const inner = i >= 16;
          const n = inner ? 10 : 16;
          const a = ((i % 16) / n) * TAU + age * (inner ? -2.2 : 1.5);
          const d = u * (inner ? 16 + 92 * out : 24 + 150 * out);
          const size = u * (inner ? 0.95 : 1.25) * (0.5 + 0.5 * Math.min(1, age * 9));
          c.save();
          c.translate(Math.cos(a) * d, Math.sin(a) * d * 0.62 - u * 14 * out);
          c.rotate(a + (inner ? -0.5 : Math.PI + 0.5));
          c.drawImage(img, b[0] * size, b[1] * size, b[2] * size, b[3] * size);
          c.restore();
        }
        c.globalAlpha = base;
      }
    }
    debris(c, 'worldtree', s.leaf, age, u, 12, 400, 0.95, 1.14, 76);
    sparks(c, age, u, 'star', s.spark, 32, 390, 4.6, 1.1, 90, 77);
  },
} satisfies SkinModule;
