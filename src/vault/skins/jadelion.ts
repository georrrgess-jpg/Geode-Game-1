import {
  additive, at, clamp, debris, drift, free, hash, head, headPart, heat, mood, puffs, rays, ring, slam, soft, sparks,
  swung, TAU, TRAIL, tuck, type Ctx, type SkinModule,
} from './_kit';
import meta from './jadelion.meta';

const GOLD = '#ffc53f';
const JADE = '#3cd88c';
/** Where the ball lies under his paw, and where his head sits on his neck. */
const BALL = [-28.3, -96.7] as const;
const NECK = [-7.4, -118] as const;

/** A lucky coin with a square hole, seen from any side: `turn` is how far it has spun. */
function coin(c: Ctx, x: number, y: number, r: number, turn: number, tilt: number): void {
  const w = Math.max(0.14, Math.abs(Math.cos(turn)));
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(w, 1);
  c.fillStyle = '#8a5a08';
  c.beginPath();
  c.arc(r * 0.12, r * 0.12, r * 1.06, 0, TAU);
  c.fill();
  c.fillStyle = w > 0.8 ? '#ffe08a' : '#ffc53f';
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();
  c.strokeStyle = '#c9860e';
  c.lineWidth = r * 0.16;
  c.beginPath();
  c.arc(0, 0, r * 0.74, 0, TAU);
  c.stroke();
  c.fillStyle = '#6a3c06';
  c.fillRect(-r * 0.24, -r * 0.24, r * 0.48, r * 0.48);
  c.restore();
}

export default {
  def: { id: 'jadelion', name: 'Jade Lion', rarity: 'LEGENDARY', blurb: 'Good luck has teeth.' },
  meta,
  voice: 'stone',
  motes: 'petal',
  half: 62,
  trail: TRAIL(['#7a0c12', '#e0322e', '#ffc53f', '#fff3c4'], 'petal', 26, 1.34, 0.26, 0.42),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    tuck(p, 6);
    const since = p.menu || p.still ? 99 : mood.since;
    const fresh = mood.fine ? clamp(1 - since / 0.9, 0, 1) : 0;
    const power = Math.max(p.flash, fresh);
    // the ball: rolls to the edge of the block, thinks about it, and comes back
    const u = (run % 6.4) / 6.4;
    const away = u < 0.34 ? 0 : u < 0.48 ? (1 - Math.cos(((u - 0.34) / 0.14) * Math.PI)) / 2 : u < 0.66 ? 1 + 0.05 * Math.sin((u - 0.48) * 90) : u < 0.8 ? (1 + Math.cos(((u - 0.66) / 0.14) * Math.PI)) / 2 : 0;
    const hop = since < 0.62 ? Math.sin((since / 0.62) * Math.PI) * 15 : 0; // a blow bounces it
    const idle = Math.sin(run * 1.6);
    if (!p.ghost) {
      soft(c, 0, -92, 106, '#3a0a10', 0.42);
      additive(c, () => {
        soft(c, 0, -104, 84, '#1fc878', 0.2 + 0.05 * idle + 0.26 * power);
        rays(c, 0, -96, 30, 82 + 24 * power, 10, GOLD, 0.16 + 0.34 * power, run * 0.12);
      });
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.8);
      const lift = Math.max(away, hop / 15);
      const roll = -away * 9;
      free(p, 'ball', BALL[0] + roll, BALL[1] - hop, roll * 0.108 - (since < 0.62 ? since * 10.13 : 0));
      swung(p, 'paw', -6.6, -110.8, lift * 0.42);
      // the head follows the ball; the mane comes a little later
      const look = -away * 0.05 + idle * 0.012 + p.down * 0.1 - hop * 0.004;
      const lag = Math.sin(run * 1.6 - 0.7) * 0.05 + p.flash * 0.12 * Math.sin(run * 40);
      swung(p, 'mane', NECK[0], NECK[1], look + lag, 1 + 0.012 * idle, 1 - 0.01 * idle);
      c.save();
      c.translate(NECK[0], NECK[1]);
      c.rotate(look);
      c.scale(1 + p.flash * 0.05, 1 + p.flash * 0.05);
      c.translate(-NECK[0], -NECK[1]);
      at(p, 'face');
      heat(p, 'face');
      // one eye winks when the ball comes back, and after a Perfect
      const wink = Math.max(clamp(1 - Math.abs(u - 0.87) / 0.035, 0, 1), mood.fine ? clamp(1 - Math.abs(since - 0.75) / 0.2, 0, 1) : 0);
      if (wink > 0.02 && !p.still) {
        const base = c.globalAlpha;
        c.globalAlpha = base * Math.min(1, wink * 2.4);
        at(p, 'lid');
        c.globalAlpha = base;
      }
      c.restore();
      if (p.ghost) return;
      additive(c, () => {
        soft(c, -12.6, -139, 9 + 4 * power, '#ff4a50', 0.26 + 0.12 * idle + 0.4 * power);
        soft(c, BALL[0] + roll, BALL[1] - hop, 13, GOLD, 0.2 + 0.3 * lift);
        soft(c, 3, -73, 12, JADE, 0.16 + 0.1 * Math.sin(run * 2.1) + 0.4 * power);
      });
    });
    if (p.ghost) return;
    if (fresh > 0) ring(c, 0, -90, 42 + 62 * (1 - fresh), 5 * fresh, GOLD, fresh, 1);
    drift(p, 9 + Math.round(fresh * 6), 0, -70, 104, 60, 50, 0.32, '#ffb43a', 1.5, 111); // embers
  },
  impact(c, seed, age, u) {
    const great = mood.fine;
    slam(c, age, u, '#ffcf5a', great ? 136 : 114);
    if (age < 0.8) {
      const k = 1 - age / 0.8;
      const out = 1 - k ** 3;
      additive(c, () => {
        soft(c, 0, 0, u * (50 + 90 * out), '#1fc878', k * 0.6);
        rays(c, 0, 0, u * 20, u * (60 + 180 * out), 12, GOLD, k * 0.6, age * 0.5);
      });
      // a seal pressed into the bench: two gold rings with bars between them
      ring(c, 0, u * 8, u * (26 + 190 * out), u * 9 * k, GOLD, k, 0.46);
      ring(c, 0, u * 8, u * (18 + 130 * out), u * 4 * k, '#e0322e', k, 0.46);
      const base = c.globalAlpha;
      c.globalAlpha = base * Math.min(1, k * 1.6);
      c.strokeStyle = GOLD;
      c.lineCap = 'round';
      c.lineWidth = u * 5 * k;
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.2 + age * 0.6;
        const n = u * (18 + 142 * out);
        const f = n + u * 26 * out;
        c.moveTo(Math.cos(a) * n, u * 8 + Math.sin(a) * n * 0.46);
        c.lineTo(Math.cos(a) * f, u * 8 + Math.sin(a) * f * 0.46);
      }
      c.stroke();
      c.globalAlpha = base;
    }
    puffs(c, age, 0.6, u, 8, '#d8f4e2', 78, seed + 112);
    sparks(c, age, u, 'shard', ['#1f9e66', JADE, '#b8ffd8', '#0f7a4e'], great ? 12 : 9, 400, 8, 1.1, 640, seed + 113);
    // luck: coins that spin as they fly
    const n = great ? 6 : 3;
    if (age < 1.12) {
      const base = c.globalAlpha;
      c.globalAlpha = base * clamp((1.12 - age) * 4, 0, 1);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI * (0.12 + (0.76 * (i + 0.5)) / n);
        const v = u * (300 + 130 * hash(seed + i * 2.3));
        coin(c, Math.cos(a) * v * age * 0.8, Math.sin(a) * v * age + 430 * u * age * age, u * (9 + 3 * hash(seed + i)), age * (9 + 4 * hash(i)) + i, (i - n / 2) * 0.2);
      }
      c.globalAlpha = base;
    }
    if (great) debris(c, 'jadelion', 'ball', age, u, 1, 380, 0.9, 1.1, seed + 114);
    sparks(c, age, u, 'petal', ['#e0322e', '#ff6a4a', GOLD], 6, 300, 5.4, 1.05, 260, seed + 115);
  },
} satisfies SkinModule;
