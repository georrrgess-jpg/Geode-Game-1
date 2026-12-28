import {
  additive, at, clamp, drift, free, hash, head, heat, HY, mood, mote, orbit, pic, rays, ring, shine, slam, soft, TAU,
  TRAIL, tuck, type Ctx, type Paint, type SkinModule,
} from './_kit';
import meta from './timeglass.meta';

const SPARK = '#ff9a4c';
const GOLD = '#ffe08a';
const DEEP = '#33140c';
/** How far the two worlds sit from the throat, and the wheel the sun and the moon ride on. */
const BULB = 24.4;
const WHEEL = 55;
/** A Perfect stops the clock this long. */
const HOLD = 0.2;

/** An hourglass among the stars: the outline, then its waist and one star running through it. */
const STARS: ReadonlyArray<readonly [number, number]> = [
  [0.14, 0.08], [0.5, 0.04], [0.86, 0.08], [0.84, 0.26], [0.7, 0.4], [0.55, 0.5], [0.7, 0.6], [0.84, 0.74], [0.86, 0.92],
  [0.5, 0.96], [0.14, 0.92], [0.16, 0.74], [0.3, 0.6], [0.45, 0.5], [0.3, 0.4], [0.16, 0.26],
];

/** A five-pointed star, plain and gold: the sand in this glass. */
function star(c: Ctx, x: number, y: number, r: number, turn: number, color: string, alpha: number): void {
  if (!(alpha > 0.02) || !(r > 0.2)) return;
  const base = c.globalAlpha;
  c.globalAlpha = base * Math.min(1, alpha);
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn + (i * TAU) / 10;
    const d = i % 2 ? r * 0.46 : r;
    c.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d);
  }
  c.closePath();
  c.fill();
  c.globalAlpha = base;
}

let clock = 0;
let seen = 0;

/** The skin's own time on the stage: it stands still for a moment at a Perfect. */
function timeNow(p: Paint): number {
  if (p.still) return 0;
  if (p.menu) return p.t;
  const held = mood.fine && mood.since < HOLD;
  if (!held) clock += clamp(p.t - seen, 0, 0.05);
  seen = p.t;
  return clock;
}

/** A turn that starts heavily, runs over and settles. */
const over = (k: number): number => {
  const e = k < 0.5 ? 4 * k * k * k : 1 - (2 - 2 * k) ** 3 / 2;
  return e + Math.sin(clamp((k - 0.55) / 0.45, 0, 1) * Math.PI) * 0.045;
};

/** The frame turned half round is itself again, but for its light: the last of the turn melts into the still frame. */
function frame(p: Paint, part: string, turn: number, k: number): void {
  const c = p.ctx;
  const base = c.globalAlpha;
  const settled = k >= 1 ? 1 : clamp((k - 0.72) / 0.2, 0, 1);
  if (settled < 1) {
    c.save();
    c.globalAlpha = base * (1 - settled ** 3);
    c.translate(0, HY);
    c.rotate(turn);
    c.translate(0, -HY);
    at(p, part);
    c.restore();
  }
  if (settled > 0) {
    c.save();
    c.globalAlpha = base * settled;
    c.translate(0, HY);
    c.rotate(k >= 1 ? 0 : turn - Math.PI);
    c.translate(0, -HY);
    at(p, part);
    c.restore();
  }
  c.globalAlpha = base;
}

/** Its constellation, `lit` 0 to 1, drawn star by star. */
function sky(c: Ctx, size: number, drawn: number, lit: number): void {
  if (!(lit > 0.02)) return;
  const base = c.globalAlpha;
  const n = STARS.length;
  c.save();
  c.translate(-size / 2, HY - size / 2);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const [color, w, a] of [['#ffa030', 4, 0.35], ['#fff4d8', 1.3, 0.95]] as const) {
    c.globalAlpha = base * lit * a;
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(STARS[0]![0] * size, STARS[0]![1] * size);
    for (let i = 1; i <= n; i++) {
      const k = clamp(drawn * n - i + 1, 0, 1);
      if (k <= 0) break;
      const [ax, ay] = STARS[i - 1]!;
      const [bx, by] = STARS[i % n]!;
      c.lineTo((ax + (bx - ax) * k) * size, (ay + (by - ay) * k) * size);
    }
    c.stroke();
  }
  c.globalAlpha = base;
  for (let i = 0; i < n; i++) {
    const k = clamp(drawn * n - i + 1, 0, 1) * lit;
    mote(c, STARS[i]![0] * size, STARS[i]![1] * size, i % 3 ? 2 : 3.2, SPARK, k);
  }
  c.restore();
}

export default {
  def: { id: 'timeglass', name: 'Glass of Ages', rarity: 'CELESTIAL', blurb: 'It has your name in it. Somewhere.' },
  meta,
  voice: 'star',
  motes: 'star',
  half: 62,
  constellation: STARS,
  trail: TRAIL(['#7a1c10', '#f0701c', '#ffd060', '#fff4cf'], 'star', 40, 1.5, 0.34, 0.34),
  draw(p) {
    const c = p.ctx;
    const run = timeNow(p);
    tuck(p, 8);
    // which way up the glass is: it turns over at every blow, in a menu now and then
    const count = p.still ? 0 : p.menu ? Math.floor(p.t / 5) : mood.blows;
    const since = p.still ? 99 : p.menu ? p.t % 5 : mood.since;
    const k = count ? clamp((since - (!p.menu && mood.fine ? HOLD : 0.05)) / 0.72, 0, 1) : 1;
    const eased = k >= 1 ? 1 : over(k);
    const turn = Math.PI * eased;
    const side = (Math.max(0, count - 1) % 2) * Math.PI + (count ? turn : 0);
    const held = !p.menu && !p.still && mood.fine && since < HOLD;
    const fresh = !p.menu && !p.still && mood.fine ? clamp(1 - (since - HOLD) / 0.8, 0, 1) : 0;
    const power = Math.max(p.flash, fresh, k < 1 ? 0.6 * Math.sin(k * Math.PI) : 0);
    const breath = Math.sin(run * 1.4);

    const wheel = run * 0.1 - side;
    const sunX = Math.cos(wheel - 2.36) * WHEEL;
    const sunY = HY + Math.sin(wheel - 2.36) * WHEEL;
    if (!p.ghost) {
      // a well of warm dark, so brass and starlight show on the pale bench too
      soft(c, 0, -80, 116, DEEP, 0.8);
      additive(c, () => {
        soft(c, 0, -80, 108 + 4 * breath, '#ff8a24', 0.3 + 0.2 * power);
        soft(c, sunX, sunY, 40, '#ffb01e', 0.42);
        soft(c, -sunX, 2 * HY - sunY, 40, '#ffe4b8', 0.3);
        rays(c, 0, -80, 34, 108 + 16 * power, 12, SPARK, 0.2 + 0.3 * power, run * 0.09);
      });
      dust(c, run, p, false);
    }
    free(p, 'ring', 0, HY, wheel);
    if (!p.ghost) {
      free(p, 'sun', sunX, sunY, run * 0.5 + side * 2, 1.02 + 0.05 * breath);
      free(p, 'moon', -sunX, 2 * HY - sunY, Math.sin(run * 0.8) * 0.16, 1.02 - 0.04 * breath);
    }
    head(p, () => frame(p, 'rear', turn, k));
    at(p, 'haft');
    head(p, () => {
      // the two worlds keep their feet down while the glass turns about them
      const dx = Math.cos(side) * BULB;
      const dy = Math.sin(side) * BULB;
      const small = 1 - 0.14 * Math.sin(Math.min(1, k) * Math.PI);
      free(p, 'day', -dx, HY - dy, k < 1 ? Math.sin(k * TAU) * 0.2 : 0, small);
      free(p, 'night', dx, HY + dy, k < 1 ? -Math.sin(k * TAU) * 0.2 : 0, small);
      if (!p.ghost) {
        // stars run from the day into the night, whichever side that is
        for (let i = 0; i < 12; i++) {
          const u = (run * 0.36 + i / 12) % 1;
          const along = (u - 0.5) * 2;
          const wide = 5 + 9 * Math.abs(along) ** 1.6;
          const off = (hash(i * 5.7) - 0.5) * wide + (along > 0.4 ? (along - 0.4) * 14 : 0);
          const x = along * BULB * 0.86;
          const y = off;
          const px = (dx / BULB) * x - (dy / BULB) * (y * 0.4);
          const py = HY + (dy / BULB) * x + y;
          star(c, px, py, 1.5 + 1.1 * hash(i * 3.1), run * 2 + i, i % 3 ? '#ffd65a' : '#fff6d8', Math.min(1, Math.sin(u * Math.PI) * 2.4));
        }
        additive(c, () => {
          soft(c, -dx, HY - dy, 25, '#ffd060', 0.1 + 0.05 * breath);
          soft(c, dx, HY + dy, 25, '#8a6cff', 0.14 - 0.05 * breath);
        });
      }
      frame(p, 'head', turn, k);
      if (!p.ghost && k >= 1) shine(p, 'head', 3.4);
      if (k >= 1 || p.flash > 0.5) heat(p, 'head');
      if (p.ghost) return;
      additive(c, () => soft(c, 1, HY, 13 + 3 * breath + 10 * power, SPARK, 0.36 + 0.5 * power));
    });
    if (p.ghost) return;
    dust(c, run, p, true);
    additive(c, () => {
      if (held) sky(c, 142, clamp(since / 0.12, 0, 1), 1);
      else if (fresh > 0) sky(c, 142 + 30 * (1 - fresh), 1, fresh);
    });
    drift(p, 10, 0, -84, 120, 70, 24, 0.2, '#ffe8b8', 1.3, 121);
  },
  impact(c, seed, now, u) {
    const great = mood.fine;
    // at a Perfect everything that flies hangs in the air for the same moment the glass stands still
    const stop = 0.09;
    const age = great ? (now < stop ? now : now < stop + HOLD ? stop + (now - stop) * 0.06 : now - HOLD * 0.94) : now;
    slam(c, age, u, great ? GOLD : SPARK, great ? 150 : 126);
    if (age < 0.95) {
      const k = 1 - age / 0.95;
      const out = 1 - k ** 3;
      additive(c, () => {
        soft(c, -u * 40 * out, 0, u * (60 + 90 * out), '#ffb01e', k * 0.4);
        soft(c, u * 40 * out, 0, u * (60 + 90 * out), '#ff5a24', k * 0.35);
        rays(c, 0, 0, u * 20, u * (70 + 210 * out), 12, SPARK, k * 0.45, age * 0.6);
      });
      // a clock face opens on the bench; its hands run a whole day and stop
      const r = u * (30 + 84 * out); // as wide as the rock at most
      c.save();
      c.translate(0, u * 8);
      c.scale(1, 0.46);
      const base = c.globalAlpha;
      c.globalAlpha = base * Math.min(1, k * 1.9);
      c.lineCap = 'round';
      c.strokeStyle = GOLD;
      c.lineWidth = u * 7 * (0.3 + 0.7 * k);
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.stroke();
      c.strokeStyle = SPARK;
      c.lineWidth = u * 3 * (0.3 + 0.7 * k);
      c.beginPath();
      c.arc(0, 0, r * 0.84, 0, TAU);
      c.stroke();
      c.strokeStyle = '#fff6d8';
      c.lineWidth = u * 6 * (0.3 + 0.7 * k);
      c.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12;
        const n = i % 3 ? 0.9 : 0.72;
        c.moveTo(Math.cos(a) * r * n, Math.sin(a) * r * n);
        c.lineTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
      }
      const hand = (1 - (1 - Math.min(1, age / 0.8)) ** 2) * TAU;
      for (const [a, far] of [[hand * 2, 0.78], [hand / 3 + seed, 0.5]] as const) {
        c.moveTo(0, 0);
        c.lineTo(Math.sin(a) * r * far, -Math.cos(a) * r * far);
      }
      c.stroke();
      c.restore();
      if (great) {
        ring(c, 0, u * 8, u * (20 + 150 * out), u * 6 * k, GOLD, k, 0.46);
        ring(c, 0, u * 8, u * (10 + 120 * out), u * 4 * k, '#ff7a3c', k, 0.46);
      }
    }
    // the sun and the moon spring out of the blow and go round it once
    if (age < 1) {
      const k = 1 - age;
      const out = 1 - k ** 3;
      const base = c.globalAlpha;
      c.globalAlpha = base * clamp(k * 3, 0, 1) * clamp(age * 12, 0, 1);
      for (let i = 0; i < 2; i++) {
        const part = i ? 'moon' : 'sun';
        const img = pic('timeglass', part);
        const b = meta.parts[part];
        if (!img || !b) continue;
        const a = i * Math.PI + Math.PI + age * 5.2;
        const s = u * (0.9 + 0.5 * out) * (1 + 0.25 * Math.sin(a));
        c.drawImage(img, Math.cos(a) * u * 120 * out + b[0] * s, Math.sin(a) * u * 50 * out - u * 26 * out + b[1] * s, b[2] * s, b[3] * s);
      }
      c.globalAlpha = base;
    }
    // sand: gold stars, thrown up and falling like sand does
    const life = 1.1;
    if (age < life) {
      const n = great ? 22 : 15;
      for (let i = 0; i < n; i++) {
        const own = life * (0.7 + 0.3 * hash(seed + i * 2.7));
        if (age >= own) continue;
        const a = -Math.PI * (0.06 + (0.88 * (i + hash(seed + i))) / n);
        const v = u * (190 + 260 * hash(seed + i * 5.3));
        const drag = (1 - Math.exp(-age * 3)) / 3;
        const left = 1 - age / own;
        const x = Math.cos(a) * v * drag * 1.2;
        const y = Math.sin(a) * v * drag + 300 * u * age * age;
        soft(c, x, y, u * 13 * left, i % 3 ? '#ffb01e' : '#ff6a2c', left * 0.8);
        star(c, x, y, u * (4 + 5 * hash(seed + i * 1.9)) * (0.4 + 0.6 * left), age * 6 + i, i % 3 ? '#ffd65a' : '#fff0d8', left * 2);
      }
    }
  },
} satisfies SkinModule;

/** Star dust on two tipped paths, half of it behind the glass and half before it. */
function dust(c: Ctx, run: number, p: Paint, front: boolean): void {
  for (let i = 0; i < 12; i++) {
    const o = orbit(run, i % 2 ? 0.42 : -0.38, (60 + (i % 3) * 7) * (0.8 + 0.2 * p.spread), 0.36, i % 2 ? 0.62 : -0.5, i * 1.9);
    if (o.depth > 0 !== front) continue;
    const near = 0.7 + 0.3 * o.depth;
    soft(c, o.x, o.y, 7 * near, i % 2 ? '#ffb01e' : SPARK, 0.7);
    star(c, o.x, o.y, (2 + (i % 3) * 0.7) * near, run + i, i % 2 ? '#fff0b4' : '#ffe0c8', 0.95);
  }
}
