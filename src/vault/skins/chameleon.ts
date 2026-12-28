import { flash, settle, shock, sinceBlow, wasFine } from './_beats';
import {
  additive, at, clamp, fleck, free, glints, hash, head, headPart, HY, mood, pic, scatter, soft, sparks, TRAIL,
  type Ctx, type Paint, type SkinModule,
} from './_kit';
import meta from './chameleon.meta';

const NAME = 'chameleon';
/** Its own green until the first crystal is found. The game's "nothing yet" is a warm white. */
const GREEN = '#22c065';
const NOTHING = '#fff1dc';
/** What it runs through on show. */
const SHOW = [GREEN, '#ff9a1c', '#2f86f0', '#e8407c', '#9b4de0'] as const;
/** Seconds a new colour takes to spread, and how long after a blow it waits: the break has the stage first. */
const MELT = 0.9;
const WAIT = 1.1;

// ---------------------------------------------------------------- the coat
/**
 * The scales are a grey picture. Its colour is laid on once per change into a canvas that is made with
 * the first frame and used again and again; the frame itself only blits.
 */
interface Coat {
  sides: [HTMLCanvasElement, HTMLCanvasElement] | null;
  on: 0 | 1;
  tint: string;
  since: number;
}
const coats: Record<'stage' | 'menu', Coat> = {
  stage: { sides: null, on: 0, tint: '', since: 0 },
  menu: { sides: null, on: 0, tint: '', since: 0 },
};

/** The colour beside it: a step round the wheel, so the tail is never the hue of the head. */
function beside(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  const max = Math.max(r, g, b);
  const span = max - Math.min(r, g, b);
  const hue = span === 0 ? 0 : max === r ? ((g - b) / span + 6) % 6 : max === g ? (b - r) / span + 2 : (r - g) / span + 4;
  const light = (max + Math.min(r, g, b)) / 2;
  return `hsl(${Math.round(hue * 60 + 52) % 360} ${span < 0.12 ? 20 : 78}% ${Math.round(clamp(light, 0.38, 0.62) * 100)}%)`;
}

function dye(canvas: HTMLCanvasElement, img: HTMLImageElement, tint: string): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const { width: w, height: h } = canvas;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, w, h);
  g.drawImage(img, 0, 0, w, h);
  // overlay: middle greys take the tint, highlights stay white and seams dark
  g.globalCompositeOperation = 'overlay';
  const grad = g.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.15, tint);
  grad.addColorStop(1, beside(tint));
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(img, 0, 0, w, h);
}

function skin(p: Paint, since: number): void {
  const img = pic(NAME, 'skin');
  const box = meta.parts.skin;
  if (!img) return;
  const coat = coats[p.menu ? 'menu' : 'stage'];
  if (!coat.sides) {
    const make = (): HTMLCanvasElement => {
      const v = document.createElement('canvas');
      v.width = img.naturalWidth;
      v.height = img.naturalHeight;
      return v;
    };
    coat.sides = [make(), make()];
  }
  const found = /^#[0-9a-f]{6}$/i.test(mood.tint) && mood.tint.toLowerCase() !== NOTHING ? mood.tint : GREEN;
  const want = p.menu ? SHOW[Math.floor(p.t / 3.6) % SHOW.length]! : found;
  if (coat.tint !== want && !p.ghost && (coat.tint === '' || p.menu || since > WAIT)) {
    const first = coat.tint === '';
    coat.on = coat.on ? 0 : 1;
    coat.tint = want;
    coat.since = first ? -MELT : p.t;
    dye(coat.sides[coat.on], img, want);
  }
  const c = p.ctx;
  // a clock that has gone back is another preview's: show the colour whole
  const age = p.t - coat.since;
  const k = p.still || age < 0 ? 1 : clamp(age / MELT, 0, 1);
  if (k < 1) c.drawImage(coat.sides[coat.on ? 0 : 1], box[0], box[1], box[2], box[3]);
  const base = c.globalAlpha;
  c.globalAlpha = base * k;
  c.drawImage(coat.sides[coat.on], box[0], box[1], box[2], box[3]);
  c.globalAlpha = base;
}

// ---------------------------------------------------------------- what it does
/** Every so many seconds it fades into the branch for a moment, never past half: studs, claws and eyes go with it. */
const HIDE_EVERY = 12;
const HIDE_FOR = 1.5;
const HIDDEN = 0.5;

/** Quartz that shoots from free places on the branch at a Perfect: place, lean, size. The picture is twice its size. */
const BUDS = [[-47, -94, -0.62, 0.68], [45, -100, 0.3, 0.74], [30, -60, 2.62, 0.62], [3, -96, -0.1, 0.46], [17, -58, 3.3, 0.5], [52, -86, 0.95, 0.5]] as const;
/** From the root of a crystal, where it turns, to the middle of its picture. */
const ROOT = 15;
const GROWN = 0.4;
const SHARDS = ['#a868ff', '#f2e8ff', '#7a34e0'] as const;

/** They grow one after the other in front of everything, then burst. */
function buds(p: Paint, since: number): void {
  const c = p.ctx;
  BUDS.forEach(([x, y, lean, size], i) => {
    if (since < GROWN) {
      const up = clamp(since / 0.2 - i * 0.1, 0, 1);
      if (up <= 0) return;
      const k = size * settle(up, 1) * (1 + 0.16 * Math.sin(up * Math.PI));
      free(p, 'crystal', x + Math.sin(lean) * ROOT * k, y - Math.cos(lean) * ROOT * k, lean, k);
      return;
    }
    const mx = x + Math.sin(lean) * ROOT * size;
    const my = y - Math.cos(lean) * ROOT * size;
    scatter(mx, my, since - GROWN, 0.44, 3, 130, 190, i * 5, (sx, sy, k, n) => fleck(c, 'shard', sx, sy, 3.8 * k, SHARDS[(n + i) % 3]!, k, n + i));
  });
}

// ---------------------------------------------------------------- the enamel it flings
/** The splash comes ready-made in these colours; the nearest to the coat leads. */
const SPLATS = [['green', GREEN], ['amber', '#ffa81c'], ['blue', '#2f86f0'], ['rose', '#e8407c'], ['violet', '#9b4de0']] as const;
let ledBy = '';
let lead = 0;

function nearest(tint: string): number {
  if (tint !== ledBy) {
    ledBy = tint;
    const v = parseInt(tint.slice(1), 16);
    let best = Infinity;
    SPLATS.forEach(([, hex], i) => {
      const w = parseInt(hex.slice(1), 16);
      const d = Math.hypot((v >> 16) - (w >> 16), ((v >> 8) & 255) - ((w >> 8) & 255), (v & 255) - (w & 255));
      if (d < best) [best, lead] = [d, i];
    });
  }
  return lead;
}

const THROW = 0.9;

/** Five drops of wet enamel: each flies head first with its tail behind, long while it is fast, rounder as it slows, and shrinks away. */
function splashes(c: Ctx, seed: number, age: number, u: number, tint: string): void {
  if (age >= THROW) return;
  const first = nearest(tint);
  const drag = (1 - Math.exp(-age * 2.4)) / 2.4;
  for (let i = 0; i < 5; i++) {
    const part = SPLATS[i % 2 ? (first + 1 + (i >> 1)) % SPLATS.length : first]![0];
    const img = pic(NAME, part);
    const b = meta.parts[part];
    if (!img) return;
    const a = -Math.PI * (0.06 + 0.88 * ((i + 0.25 + 0.5 * hash(seed + i)) / 5));
    const v = u * (290 + 170 * hash(seed + i * 3));
    const vx = Math.cos(a) * v * Math.exp(-age * 2.4);
    const vy = Math.sin(a) * v * Math.exp(-age * 2.4) + u * 360 * age;
    const speed = Math.hypot(vx, vy) / (u * 400);
    const life = THROW * (0.78 + 0.22 * hash(seed + i * 5));
    const s = u * (0.95 + 0.6 * hash(seed + i * 7)) * settle(age, 0.1) * (1 - clamp((age - life * 0.5) / (life * 0.5), 0, 1) ** 1.6);
    if (s <= 0) continue;
    c.save();
    c.translate(Math.cos(a) * v * drag, Math.sin(a) * v * drag + u * 180 * age * age);
    // thrown to the left it is mirrored, so the light stays on its upper side
    if (vx < 0) c.scale(-1, 1);
    c.rotate(Math.atan2(vy, Math.abs(vx)));
    c.scale(s * (0.86 + 0.42 * Math.min(1.2, speed)), s * (1.08 - 0.26 * Math.min(1.2, speed)));
    c.drawImage(img, b[0], b[1], b[2], b[3]);
    c.restore();
  }
}

/** The tongue: out ahead of the hammer, on the rock as it lands, gone in a blink. */
function tongue(p: Paint, since: number): void {
  let out = 0;
  if (p.menu) {
    const u = (since - 1.6) / 0.42;
    out = u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0;
  } else if (p.down > 0.35) {
    out = since < 0.4 ? 1 - settle(since - 0.08, 0.26) : settle(p.down - 0.35, 0.45);
  }
  if (out < 0.03) return;
  const c = p.ctx;
  const x0 = -44;
  const y0 = -102;
  const x = x0 + (-(meta.face + 5) - x0) * out;
  const y = y0 + (HY - y0) * out * out;
  const mx = (x0 + x) / 2 - 4 * out;
  const my = Math.min(y0, y) - 3;
  c.lineCap = 'round';
  for (const [color, w] of [['#5a1420', 5.4], ['#f0647e', 3.6], ['#ffc0c8', 1.1]] as const) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x0, y0);
    c.quadraticCurveTo(mx, my, x, y);
    c.stroke();
  }
  for (const [color, r, d] of [['#5a1420', 5.2, 0], ['#f0647e', 4.2, 0], ['#ffd4da', 1.4, 1.4]] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x - d, y - d, r, 0, Math.PI * 2);
    c.fill();
  }
}

export default {
  def: { id: NAME, name: 'Painted Chameleon', rarity: 'EPIC', blurb: 'Now you see it.' },
  meta,
  voice: 'beast',
  motes: 'leaf',
  half: 60,
  trail: TRAIL(['#0e7a4c', '#22c065', '#ffc62a', '#fff6d0'], 'petal', 20, 1.2, 0.2, 0.5),
  draw(p) {
    const c = p.ctx;
    const since = sinceBlow(p);
    const run = p.still ? 0 : p.t;
    if (!p.ghost) soft(c, 0, -84, 84, '#0c3a30', 0.42);
    at(p, 'haft');
    head(p, () => headPart(p, 4.4));
    // it breathes, and now and then it half vanishes; a blow brings it back at once
    const hide = (run % HIDE_EVERY) - (HIDE_EVERY - HIDE_FOR);
    const hush = p.ghost || p.still || since < 2 || hide <= 0 ? 0 : clamp(Math.sin((hide / HIDE_FOR) * Math.PI) * 1.6, 0, 1) * (1 - clamp(p.down * 5, 0, 1));
    c.save();
    c.translate(0, -96);
    c.scale(1, 1 + 0.012 * Math.sin(run * 2.2));
    c.translate(0, 96);
    const base = c.globalAlpha;
    c.globalAlpha = base * (1 - (1 - HIDDEN) * hush);
    skin(p, since);
    at(p, 'trim');
    // the eyes go their own ways, and both turn to the rock when the hammer falls
    const watch = clamp(p.down * 2, 0, 1);
    const spin = since < 0.7 ? since * 20 : 0;
    const eye = (x: number, y: number, r: number, n: number, k: number): void => {
      const a = spin + Math.sin(run * (0.7 + n * 0.31) + n * 2) * 2.4 + Math.sin(run * (1.9 - n * 0.4)) * 0.6;
      const far = r * (0.5 + 0.5 * Math.abs(Math.sin(run * 0.55 + n)));
      free(p, 'pupil', x + (Math.cos(a) * far) * (1 - watch) - r * 0.9 * watch, y + Math.sin(a) * far * (1 - watch) + r * 0.6 * watch, 0, k);
    };
    eye(-28.9, -113.4, 1.7, 0, 1);
    eye(-35.5, -119.4, 1.3, 1, 0.8);
    c.globalAlpha = base;
    c.restore();
    if (p.ghost) return;
    if (since < 0.85 && wasFine(p)) buds(p, since);
    tongue(p, since);
    glints(p, [[-48, -92], [42, -72], [-22, -124], [14, -120]], 5.5, '#fff0b4');
  },
  impact(c, seed, age, u) {
    const tint = mood.tint.toLowerCase() === NOTHING ? GREEN : mood.tint;
    const cols = [tint, '#ffc62a', '#2f9ff0', '#22c065'];
    flash(c, age, u, tint, 70);
    shock(c, age, u, 0.6, 24, 200, 8, tint, 0.5);
    shock(c, age - 0.09, u, 0.55, 18, 150, 6, cols[1]!, 0.5);
    // scales fly in every colour it knows, wet drops over them
    sparks(c, age, u, 'petal', cols, 14, 340, 8, 1.1, 300, seed + 101);
    splashes(c, seed, age, u, tint);
    if (age < 0.3) additive(c, () => soft(c, 0, 0, u * 40, '#ffffff', (1 - age / 0.3) * 0.3));
  },
} satisfies SkinModule;
