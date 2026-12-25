/**
 * The looks of the place rules: the mark on the meter, the dressing on the shell, the burst when the
 * mark is hit, and the stars of a shower. Every picture is painted once, while the bench is idle.
 */
import { ruleShown, RULES, SEAL_PAY, MARK_PAY, STAR_REACH, starAt, rigRule, type PlaceRule, type RuleView } from '../game/placeRules';
import { displayFont, formatNum } from '../shared/theme';
import type { RenderView, SoundSystem } from '../shared/types';
import { SIDE_WIDTH, type Stage } from '../shared/layout';
import { bakeGlyphs, bakeWords, calm, drawFigures, drawWords, IdleBaker, type Words } from './fxGold';
import { clamp, easeOutBack, easeOutCubic, starPath, TAU, type Ctx } from './fxMath';
import { gemSprite, glowSprite } from './fxSprites';
import { makeCanvas } from './geodeUtil';
import { addLayer } from './layers';

type Bar = { x: number; y: number; w: number; h: number };
const Q = 2;
const RULE_IDS = Object.keys(RULES) as PlaceRule[];

// ---------------------------------------------------------------- pictures

const pictures = new Map<string, HTMLCanvasElement>();
/** A picture by name, painted the first time it is asked for: the idle baker asks first. */
function pic(name: string, w: number, h: number, paint: (c: Ctx) => void): HTMLCanvasElement {
  let img = pictures.get(name);
  if (!img) {
    img = makeCanvas(w * Q, h * Q);
    const c = img.getContext('2d')!;
    c.scale(Q, Q);
    c.lineJoin = c.lineCap = 'round';
    paint(c);
    pictures.set(name, img);
  }
  return img;
}

const MARK_W = 40;
const MARK_H = 44;
/** A window of coloured glass in a gold mount, as tall as the green one beside it. Drawn as wide as it scores. */
const markPicture = (id: PlaceRule): HTMLCanvasElement => pic(`mark-${id}`, MARK_W, MARK_H, (c) => {
  const [light, mid, deep] = id === 'charged' ? ['#EAFBFF', '#4FC2FF', '#0A5BD6']
    : id === 'sealed' ? ['#FFF9D0', '#FFC72E', '#D9730A']
      : id === 'tidal' ? ['#E2FFFF', '#35D3F2', '#0877B8'] : ['#FFE6F8', '#FF5CC4', '#B80F86'];
  c.fillStyle = '#2B0A1E';
  c.beginPath();
  c.roundRect(0, 0, MARK_W, MARK_H, 9);
  c.fill();
  c.fillStyle = '#FFE08A';
  c.beginPath();
  c.roundRect(1.5, 1.5, MARK_W - 3, MARK_H - 3, 8);
  c.fill();
  c.fillStyle = '#A85A08';
  c.beginPath();
  c.roundRect(3, 3, MARK_W - 6, MARK_H - 6, 6.5);
  c.fill();
  const g = c.createLinearGradient(0, 4, 0, MARK_H - 4);
  g.addColorStop(0, light!);
  g.addColorStop(0.36, mid!);
  g.addColorStop(1, deep!);
  c.fillStyle = g;
  c.beginPath();
  c.roundRect(4, 4, MARK_W - 8, MARK_H - 8, 5.5);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.62)';
  c.beginPath();
  c.roundRect(8, 6.5, MARK_W - 16, 5, 2.5);
  c.fill();
  // the heart of the mark: a four-pointed star of light
  c.fillStyle = '#FFFFFF';
  c.beginPath();
  starPath(c, MARK_W / 2, MARK_H / 2 + 2, 10, 3.2, 4, -Math.PI / 2);
  c.fill();
});

const TAG_W = 50;
const TAG_H = 27;
/** What the mark pays, on a plate with a nose that points down at it. */
const tagPicture = (id: PlaceRule, pay: number): HTMLCanvasElement => pic(`tag-${id}-${pay}`, TAG_W, TAG_H, (c) => {
  const shape = (grow: number): void => {
    c.beginPath();
    c.roundRect(3 - grow, 3 - grow, TAG_W - 6 + grow * 2, 17 + grow * 2, 7 + grow);
    c.moveTo(TAG_W / 2 - 6 - grow, 19);
    c.lineTo(TAG_W / 2, 25 + grow);
    c.lineTo(TAG_W / 2 + 6 + grow, 19);
  };
  c.fillStyle = '#1C0A12';
  shape(2.4);
  c.fill();
  c.fillStyle = RULES[id].hue;
  shape(1);
  c.fill();
  c.fillStyle = '#35102C';
  c.beginPath();
  c.roundRect(4, 4, TAG_W - 8, 15, 6);
  c.fill();
  c.font = displayFont(14);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#FFFFFF';
  c.fillText(`×${pay}`, TAG_W / 2, 12.3);
});

const ORB = 44;
const orbPicture = (): HTMLCanvasElement => pic('orb', ORB, ORB, (c) => {
  const m = ORB / 2;
  const g = c.createRadialGradient(m, m, 1, m, m, m);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.24, '#E8FAFF');
  g.addColorStop(0.42, 'rgba(92,200,255,0.95)');
  g.addColorStop(0.62, 'rgba(40,130,255,0.42)');
  g.addColorStop(1, 'rgba(40,120,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, ORB, ORB);
  c.fillStyle = '#FFFFFF';
  c.beginPath();
  starPath(c, m, m, 19, 4.2, 4, -Math.PI / 2);
  c.fill();
});

const TAIL = 72;
const tailPicture = (): HTMLCanvasElement => pic('tail', TAIL, 18, (c) => {
  const g = c.createLinearGradient(0, 0, TAIL, 0);
  g.addColorStop(0, 'rgba(230,250,255,0.95)');
  g.addColorStop(0.3, 'rgba(90,195,255,0.7)');
  g.addColorStop(1, 'rgba(40,120,255,0)');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, 2);
  c.quadraticCurveTo(26, 5, TAIL, 9);
  c.quadraticCurveTo(26, 13, 0, 16);
  c.fill();
});

const WATER = 60;
/** Clear water with a bright top, laid over one half of the meter. */
const waterPicture = (): HTMLCanvasElement => pic('water', WATER, 34, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 34);
  g.addColorStop(0, 'rgba(150,245,255,0.85)');
  g.addColorStop(0.3, 'rgba(48,190,240,0.62)');
  g.addColorStop(1, 'rgba(10,90,190,0.7)');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, 6);
  for (let x = 0; x <= WATER; x += 15) c.quadraticCurveTo(x + 7.5, x % 30 ? 10 : 1, x + 15, 6);
  c.lineTo(WATER, 34);
  c.lineTo(0, 34);
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.9)';
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(0, 6);
  for (let x = 0; x <= WATER; x += 15) c.quadraticCurveTo(x + 7.5, x % 30 ? 10 : 1, x + 15, 6);
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.75)';
  c.lineWidth = 1.3;
  for (const [x, y, r] of [[12, 20, 3], [29, 25, 2], [45, 17, 2.6]] as const) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.stroke();
  }
});

/** Points of the glowing seam from the crown to the foot, in radii. */
const SEAM = [-0.06, -0.76, 0.03, -0.62, -0.09, -0.5, -0.02, -0.34, 0.12, -0.22, 0.02, -0.06, 0.09, 0.08, -0.08, 0.22, -0.01, 0.38, -0.12, 0.5, -0.05, 0.62] as const;
const SEAM_TWIGS = [
  [-0.09, -0.5, -0.24, -0.4, -0.27, -0.24, -0.42, -0.14], [0.12, -0.22, 0.29, -0.26, 0.38, -0.12],
  [0.09, 0.08, 0.26, 0.17, 0.3, 0.33, 0.44, 0.4], [-0.08, 0.22, -0.22, 0.25],
] as const;
const VEINS = [
  [-0.5, -0.36, -0.34, -0.2, -0.44, -0.08, -0.2, 0.06, -0.3, 0.22, -0.12, 0.38], [0.1, -0.72, 0.0, -0.5, 0.2, -0.42, 0.08, -0.2, 0.3, -0.04],
  [0.52, 0.06, 0.34, 0.16, 0.44, 0.3, 0.2, 0.4, 0.28, 0.56],
] as const;
const SHELL = 190;
const SHELL_R = 100; // pixels a rock radius takes in the shell pictures

function vein(c: Ctx, pts: readonly number[]): void {
  c.moveTo(SHELL / 2 + pts[0]! * SHELL_R, SHELL / 2 + pts[1]! * SHELL_R);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(SHELL / 2 + pts[i]! * SHELL_R, SHELL / 2 + pts[i + 1]! * SHELL_R);
}

const shellPicture = (id: 'seam' | 'charged'): HTMLCanvasElement => pic(`shell-${id}`, SHELL, SHELL, (c) => {
  const [halo, core] = id === 'seam' ? ['255,70,190', '#FF8ADB'] : ['50,150,255', '#8FE0FF'];
  const trace = (): void => {
    c.beginPath();
    if (id === 'seam') {
      vein(c, SEAM);
      for (const t of SEAM_TWIGS) vein(c, t);
    } else for (const v of VEINS) vein(c, v);
  };
  for (const [w, a] of [[26, 0.09], [18, 0.14], [11, 0.26]] as const) {
    trace();
    c.strokeStyle = `rgba(${halo},${a})`;
    c.lineWidth = w;
    c.stroke();
  }
  trace();
  c.strokeStyle = '#3A0A2C';
  if (id === 'charged') c.strokeStyle = '#06204E';
  c.lineWidth = 7.5;
  c.stroke();
  trace();
  c.strokeStyle = core!;
  c.lineWidth = 5;
  c.stroke();
  c.beginPath();
  if (id === 'seam') vein(c, SEAM);
  else for (const v of VEINS) vein(c, v);
  c.strokeStyle = '#FFFFFF';
  c.lineWidth = 2.4;
  c.stroke();
});

const SEAL = 76;
/** A gold seal with its number, on two ribbon tails. */
const sealPicture = (pay: number): HTMLCanvasElement => pic(`seal-${pay}`, SEAL, SEAL + 16, (c) => {
  const m = SEAL / 2;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(m + s * 3, m + 10);
    c.lineTo(m + s * 25, m + 16);
    c.lineTo(m + s * 23, SEAL + 13);
    c.lineTo(m + s * 14, SEAL + 5);
    c.lineTo(m + s * 5, SEAL + 13);
    c.closePath();
    c.fillStyle = '#C3202F';
    c.strokeStyle = '#4A0710';
    c.lineWidth = 3;
    c.stroke();
    c.fill();
  }
  c.beginPath();
  starPath(c, m, m, 34, 29.5, 14, 0);
  c.strokeStyle = '#4A2404';
  c.lineWidth = 4;
  c.stroke();
  const g = c.createLinearGradient(0, 4, 0, SEAL - 4);
  g.addColorStop(0, '#FFF6B8');
  g.addColorStop(0.45, '#FFC52E');
  g.addColorStop(1, '#C96A06');
  c.fillStyle = g;
  c.fill();
  c.beginPath();
  c.arc(m, m, 23.5, 0, TAU);
  c.fillStyle = '#8A3D05';
  c.fill();
  c.beginPath();
  c.arc(m, m + 1, 21.5, 0, TAU);
  c.fillStyle = '#C8480F';
  c.fill();
  c.font = displayFont(pay === 2 ? 27 : 20);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.strokeStyle = '#4A1604';
  c.lineWidth = 5;
  c.strokeText(`×${pay}`, m, m + 2);
  c.fillStyle = '#FFF4B0';
  c.fillText(`×${pay}`, m, m + 1.5);
});

const STAR = 58;
const starPicture = (): HTMLCanvasElement => pic('star', STAR, STAR, (c) => {
  const m = STAR / 2;
  const cut = (r: number, y = 0): void => {
    c.beginPath();
    starPath(c, m, m + 1.5 + y, r, r * 0.52, 5, -Math.PI / 2);
  };
  cut(22);
  c.strokeStyle = '#6A2E02';
  c.lineWidth = 9;
  c.stroke();
  cut(22);
  c.strokeStyle = '#FFFBE0';
  c.lineWidth = 5;
  c.stroke();
  const g = c.createLinearGradient(0, 6, 0, STAR - 6);
  g.addColorStop(0, '#FFF27A');
  g.addColorStop(0.5, '#FFC21F');
  g.addColorStop(1, '#F07F08');
  c.fillStyle = g;
  c.fill();
  // a lit upper face
  c.save();
  cut(22);
  c.clip();
  c.fillStyle = 'rgba(255,255,255,0.5)';
  c.beginPath();
  c.ellipse(m - 5, m - 10, 17, 9, -0.35, 0, TAU);
  c.fill();
  c.restore();
});

const RING = 64;
const ringPicture = (): HTMLCanvasElement => pic('ring', RING, RING, (c) => {
  for (const [w, a] of [[7, 0.25], [3, 1]] as const) {
    c.strokeStyle = `rgba(255,255,255,${a})`;
    c.lineWidth = w;
    c.beginPath();
    c.arc(RING / 2, RING / 2, 26, 0, TAU);
    c.stroke();
  }
});

const BOLT_W = 70;
const BOLT_H = 220;
/** Lightning from the ceiling to the hammer's mark. Two, so it can jump once. */
const boltPicture = (n: number): HTMLCanvasElement => pic(`bolt-${n}`, BOLT_W, BOLT_H, (c) => {
  const pts = n ? [20, 0, 44, 46, 26, 60, 52, 112, 30, 124, 40, 176, 35, 214] : [48, 0, 26, 52, 46, 66, 18, 118, 42, 132, 28, 178, 35, 214];
  for (const [w, color] of [[22, 'rgba(60,150,255,0.16)'], [13, 'rgba(80,180,255,0.4)'], [7, '#7FD8FF'], [3.4, '#FFFFFF']] as const) {
    c.beginPath();
    c.moveTo(pts[0]!, pts[1]!);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
    c.moveTo(pts[6]!, pts[7]!);
    c.lineTo(n ? 66 : 4, 146);
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke();
  }
});

const pays = new Map<number, Words | null>();
const HALO: Record<PlaceRule, string> = { seam: '#FF7AD2', charged: '#74D8FF', sealed: '#FFCF4A', shower: '#FFE25A', tidal: '#5FE0FF' };

const baker = new IdleBaker([
  () => (bakeGlyphs(), true),
  ...RULE_IDS.map((id) => () => (glowSprite(HALO[id]), markPicture(id), tagPicture(id, MARK_PAY), true)),
  ...SEAL_PAY.map((pay) => () => (tagPicture('sealed', pay), sealPicture(pay), true)),
  ...[MARK_PAY, ...SEAL_PAY].map((pay) => () => (pays.set(pay, bakeWords(`×${pay}`, 30)), true)),
  () => (shellPicture('seam'), true),
  () => (shellPicture('charged'), true),
  () => (orbPicture(), tailPicture(), waterPicture(), ringPicture(), true),
  () => (starPicture(), gemSprite(), glowSprite('#FFFFFF'), true),
  () => (boltPicture(0), boltPicture(1), true),
]);

/** The picture of a rule for its name plate. */
export const ruleIcon = (id: PlaceRule): string => {
  const rock = '<path d="M5 20 3 12l4-7 6-3 6 4 3 8-3 6-7 2z" fill="#8a5a3c" stroke="#2b1206" stroke-width="1.6"/>';
  const art: Record<PlaceRule, string> = {
    seam: `${rock}<path d="m12 3-2 5 4 3-3 4 2 6" fill="none" stroke="#ff4fc0" stroke-width="4.4"/><path d="m12 3-2 5 4 3-3 4 2 6" fill="none" stroke="#fff" stroke-width="1.7"/>`,
    charged: '<path d="M14 1 4 14h6l-2 9L20 9h-7z" fill="#6fd4ff" stroke="#06224e" stroke-width="2"/><path d="m13 4-6 8h5" fill="none" stroke="#fff" stroke-width="1.5"/>',
    sealed: '<circle cx="12" cy="11" r="9.5" fill="#ffc52e" stroke="#4a2404" stroke-width="2"/><circle cx="12" cy="11" r="6" fill="#c8480f"/><path d="m12 7 1.3 2.7 3 .4-2.200 2 .6 3-2.700-1.500-2.700 1.500.6-3-2.200-2 3-.4z" fill="#fff4b0"/>',
    shower: '<path d="M2 4l9 5M1 11l7 2M8 1l5 6" stroke="#ffe88a" stroke-width="2.4"/><path d="m16 7 2 4.300 4.600.5-3.400 3.200 1 4.700-4.200-2.400-4.200 2.400 1-4.700-3.400-3.200 4.600-.5z" fill="#ffd12e" stroke="#6a2e02" stroke-width="1.6"/>',
    tidal: '<path d="M1 15c3-9 9-13 15-10 4 2 5 6 3 8-1-3-4-4-6-2-3 3 0 8 9 8v3H2z" fill="#38cdf0" stroke="#06335c" stroke-width="1.8"/><path d="M4 15c2-6 6-9 10-8" fill="none" stroke="#fff" stroke-width="1.8"/>',
  };
  return `<svg viewBox="0 0 24 24" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${art[id]}</svg>`;
};

// ---------------------------------------------------------------- the meter

let popAt = -9; // when the tag last changed its number
let lastStep = -1;
let lastRock = -1;

/** Under the needle: the mark a strike can aim for, and the figure it pays. `alpha` is the meter's own. */
export function drawRuleMarks(ctx: Ctx, rect: Bar, view: RenderView, left: number, travel: number, alpha: number): void {
  const v = view.rule;
  if (!v?.id || v.id === 'shower' || view.frenzy) return;
  const id = v.id;
  ruleShown(view.geode.id);
  if (lastRock !== view.geode.id || lastStep !== v.step) {
    lastRock = view.geode.id;
    lastStep = v.step;
    popAt = view.time;
  }
  if (v.half <= 0) return;
  const still = calm();
  const struck = view.lockedNeedle !== null;
  const { y, h } = rect;
  const cy = y + h / 2;
  const x = left + travel * v.center;
  const w = v.half * 2 * travel;
  const base = ctx.globalAlpha;
  const beat = still ? 0.6 : 0.5 + 0.5 * Math.sin(view.time * 5.2);
  const meet = id === 'charged' ? clamp(1 - Math.abs(view.needle - v.spark) / 0.5, 0, 1) : 0;

  if (id === 'tidal') {
    // water over one half of the meter; a hit under it pays
    const from = v.center < 0.5 ? rect.x + 3 : left + travel * 0.5;
    const wide = v.center < 0.5 ? left + travel * 0.5 - from : rect.x + rect.w - 3 - from;
    const img = waterPicture();
    const drift = still ? 0 : (view.time * 12) % (WATER / 2);
    ctx.globalAlpha = alpha * 0.86;
    // whole tiles, cut at the ends inside the picture so no clip is needed
    for (let at = -drift; at < wide; at += WATER) {
      const a = Math.max(0, at);
      const b = Math.min(wide, at + WATER);
      if (b - a > 0.5) ctx.drawImage(img, (a - at) * Q, 0, (b - a) * Q, 34 * Q, from + a, y - 3, b - a, h + 4);
    }
  }

  // light round the mark
  const gw = w * 1.5 + 26;
  ctx.globalAlpha = alpha * (0.35 + 0.35 * beat + 0.3 * meet);
  ctx.drawImage(glowSprite(HALO[id]), x - gw / 2, cy - h * 1.15, gw, h * 2.3);
  // the mark itself. The green keeps showing through a mark that lies on it.
  ctx.globalAlpha = alpha * (id === 'seam' ? 1 : id === 'charged' ? 0.74 + 0.26 * meet : 0.82);
  const tall = h + 12;
  ctx.drawImage(markPicture(id), x - w / 2 - 3, cy - tall / 2, w + 6, tall);
  if (v.first && !still && !struck) {
    const p = (view.time * 1.1) % 1;
    const rw = w + 14 + p * 30;
    ctx.globalAlpha = alpha * (1 - p) * 0.9;
    ctx.drawImage(ringPicture(), x - rw / 2, cy - rw / 2, rw, rw);
  }

  if (id === 'charged' && !struck) {
    const sx = left + travel * v.spark;
    const back = view.needle < v.spark ? 1 : -1; // the tail streams away from the needle it runs to
    const jump = still ? 0 : 1.6 * Math.sin(view.time * 47);
    ctx.save();
    ctx.translate(sx, cy);
    ctx.scale(back, 1);
    ctx.globalAlpha = alpha * 0.9;
    ctx.drawImage(tailPicture(), 0, -9, Math.min(TAIL, 20 + travel * 0.12), 18);
    ctx.restore();
    const size = ORB * (0.92 + 0.3 * meet) + jump;
    ctx.globalAlpha = alpha;
    ctx.drawImage(orbPicture(), sx - size / 2, cy - size / 2, size, size);
  }

  // the figure rides above the needle's head, inside the meter's ends
  const age = view.time - popAt;
  const pop = still ? 1 : easeOutBack(clamp(age / 0.32, 0, 1));
  const lift = v.first && !still && !struck ? 3 * Math.abs(Math.sin(view.time * 4.4)) : 0;
  const tx = clamp(x, rect.x + TAG_W / 2, rect.x + rect.w - TAG_W / 2);
  ctx.globalAlpha = alpha * (struck ? 0.35 : 1);
  ctx.drawImage(tagPicture(id, v.pay), tx - (TAG_W / 2) * pop, y - 22 - TAG_H * pop - lift, TAG_W * pop, TAG_H * pop);
  ctx.globalAlpha = base;
}

// ---------------------------------------------------------------- the shell

/** On the rock, inside its own wiggle and squash: what kind of rock this is, before a word is read. */
export function drawRuleShell(ctx: Ctx, view: RenderView, stage: Stage, spawnAge: number): void {
  const v = view.rule;
  if (!v?.id || view.frenzy) return;
  const show = clamp((spawnAge - 0.26) / 0.22, 0, 1);
  if (show <= 0) return;
  const { x, y, r } = stage.geode;
  const still = calm();
  const t = view.time;
  const base = ctx.globalAlpha;
  const beat = still ? 0.7 : 0.5 + 0.5 * Math.sin(t * 3.4);
  const k = r / SHELL_R;
  switch (v.id) {
    case 'seam':
    case 'charged': {
      const size = SHELL * k;
      const flicker = v.id === 'charged' && !still && Math.sin(t * 23) + Math.sin(t * 13.7) > 1.3 ? 0.62 : 1;
      ctx.globalAlpha = base * show * (0.3 + 0.35 * beat);
      ctx.drawImage(glowSprite(HALO[v.id]), x - r * 0.72, y - r * 0.95, r * 1.44, r * 1.8);
      ctx.globalAlpha = base * show * (0.86 + 0.14 * beat) * flicker;
      ctx.drawImage(shellPicture(v.id), x - size / 2, y - size / 2, size, size);
      break;
    }
    case 'sealed': {
      if (v.step >= SEAL_PAY.length) break;
      const pop = still ? 1 : easeOutBack(clamp((t - popAt) / 0.32, 0, 1));
      const s = r * 0.68 * (0.7 + 0.3 * pop);
      const hgt = (s * (SEAL + 16)) / SEAL;
      ctx.globalAlpha = base * show * (0.35 + 0.3 * beat);
      ctx.drawImage(glowSprite(HALO.sealed), x - s * 0.95, y + r * 0.08 - s * 0.95, s * 1.9, s * 1.9);
      ctx.globalAlpha = base * show;
      ctx.drawImage(sealPicture(v.pay), x - s / 2, y + r * 0.08 - s / 2, s, hgt);
      break;
    }
    case 'shower':
      // three little stars that circle the rock, passing in front of it
      for (let i = 0; i < 3; i++) {
        const a = (still ? 0.6 : t * 1.5) + (i / 3) * TAU;
        const near = (Math.sin(a) + 1) / 2;
        const s = r * (0.2 + 0.12 * near);
        const px = x + Math.cos(a) * r * 1.02;
        const py = y - r * 0.12 + Math.sin(a) * r * 0.34;
        ctx.globalAlpha = base * show * (0.3 + 0.7 * near);
        ctx.drawImage(glowSprite(HALO.shower), px - s, py - s, s * 2, s * 2);
        ctx.drawImage(starPicture(), px - s / 2, py - s / 2, s, s);
      }
      break;
    case 'tidal': {
      const s = r * 1.3;
      ctx.globalAlpha = base * show * 0.55;
      ctx.drawImage(glowSprite(HALO.tidal), x - r, y - r * 0.5, r * 2, r * 1.6);
      ctx.globalAlpha = base * show * 0.8;
      const bob = still ? 0 : Math.sin(t * 2) * r * 0.03;
      ctx.drawImage(waterPicture(), x - s / 2, y + r * 0.24 + bob, s, r * 0.46);
      break;
    }
  }
  ctx.globalAlpha = base;
}

// ---------------------------------------------------------------- a hit on the mark, and the stars

const HIT_LIFE = 0.75;
let hitAge = 9;
let hitRule: PlaceRule = 'seam';
let hitAt = 0.5;
let hitPay = 1.5;
let told = false;

const spot = { u: 0, v: 0, k: 0 };
const caughtAt = [9, 9, 9, 9, 9];
const caughtX = [0, 0, 0, 0, 0];
const caughtY = [0, 0, 0, 0, 0];
let price = '';
let fullAge = 9;
let showerSeed = -1;
let wasFull = false;

/** The fan of stars stays between the round buttons at the sides, which would hide them and take their taps. */
const starX = (s: Stage, u: number): number =>
  s.geode.x + (u / STAR_REACH) * Math.min(STAR_REACH * s.geode.r, Math.max(60, s.w / 2 - SIDE_WIDTH - 24));
const starY = (s: Stage, v: number): number => Math.max(s.y + 30, s.geode.y + v * s.geode.r);
/** Half of the area a finger can hit: well over 44 px across. */
const reach = (s: Stage): number => Math.max(32, s.geode.r * 0.32);

function drawStars(ctx: Ctx, v: RuleView, stage: Stage): void {
  const s = v.shower;
  const still = calm();
  const r = Math.max(24, stage.geode.r * 0.24);
  for (let i = 0; i < s.n; i++) {
    const age = caughtAt[i]!;
    if (s.caught[i]) {
      if (age > 0.7) continue;
      const k = age / 0.7;
      const x = caughtX[i]!;
      const y = caughtY[i]!;
      const ring = r * (1.6 + 2.6 * easeOutCubic(k));
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.drawImage(ringPicture(), x - ring / 2, y - ring / 2, ring, ring);
      ctx.globalAlpha = (1 - k) ** 2;
      ctx.drawImage(glowSprite('#FFFFFF'), x - r * 1.5, y - r * 1.5, r * 3, r * 3);
      // splinters of light flying out
      const out = r * (0.6 + 2 * easeOutCubic(k));
      const bit = r * 0.5 * (1 - k);
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * TAU + i;
        ctx.drawImage(starPicture(), x + Math.cos(a) * out - bit / 2, y + Math.sin(a) * out - bit / 2, bit, bit);
      }
      ctx.globalAlpha = clamp((1 - k) * 3, 0, 1);
      drawFigures(ctx, price, clamp(x, 40, stage.w - 40), y - 26 * easeOutCubic(k), 20);
      continue;
    }
    if (!starAt(s.seed, i, s.n, s.t, spot)) continue;
    const x = starX(stage, spot.u);
    const y = starY(stage, spot.v);
    const inn = clamp(spot.k / 0.1, 0, 1);
    const fade = inn * clamp((1 - spot.k) / 0.12, 0, 1);
    // where it was a moment ago: a short tail
    if (!still) {
      for (let j = 3; j >= 1; j--) {
        if (!starAt(s.seed, i, s.n, s.t - j * 0.045, spot)) continue;
        const q = r * (1.1 - j * 0.22);
        ctx.globalAlpha = fade * (0.34 - j * 0.08);
        ctx.drawImage(starPicture(), starX(stage, spot.u) - q / 2, starY(stage, spot.v) - q / 2, q, q);
      }
    }
    ctx.globalAlpha = fade * 0.85;
    ctx.drawImage(glowSprite(HALO.shower), x - r * 1.7, y - r * 1.7, r * 3.4, r * 3.4);
    // a slow ring says it can be tapped
    const p = still ? 0.5 : (s.t * 1.3 + i * 0.2) % 1;
    const ring = r * (1.9 + p * 1.1);
    ctx.globalAlpha = fade * (1 - p) * 0.8;
    ctx.drawImage(ringPicture(), x - ring / 2, y - ring / 2, ring, ring);
    ctx.globalAlpha = fade;
    const size = r * 1.75 * (still ? 1 : 0.6 + 0.4 * easeOutBack(inn));
    if (still) ctx.drawImage(starPicture(), x - size / 2, y - size / 2, size, size);
    else {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(s.t * 3 + i * 1.7) * 0.35);
      ctx.drawImage(starPicture(), -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }
  if (fullAge < 1) {
    const x = stage.geode.x;
    const y = stage.geode.y - stage.geode.r * (0.75 + 0.25 * easeOutCubic(clamp(fullAge / 0.4, 0, 1)));
    const k = easeOutBack(clamp(fullAge / 0.25, 0, 1));
    ctx.globalAlpha = clamp((1 - fullAge) * 4, 0, 1);
    ctx.drawImage(glowSprite('#74D8FF'), x - 44, y - 44, 88, 88);
    ctx.drawImage(gemSprite(), x - 34 * k, y - 15 * k, 30 * k, 30 * k);
    drawFigures(ctx, '+1', x + 14, y, 26 * k);
  }
  ctx.globalAlpha = 1;
}

/** The mark was hit: its colour bursts out of the rock, its figure jumps off the meter. */
function drawHit(ctx: Ctx, stage: Stage): void {
  const k = hitAge / HIT_LIFE;
  const still = calm();
  const { x, y, r } = stage.geode;
  const out = easeOutCubic(clamp(k * 1.5, 0, 1));
  const halo = glowSprite(HALO[hitRule]);
  ctx.globalAlpha = (1 - k) ** 2 * 0.9;
  ctx.drawImage(halo, x - r * 1.7, y - r * 1.7, r * 3.4, r * 3.4);
  if (hitRule === 'charged' && hitAge < 0.34) {
    const { impact } = stage.hammer;
    const top = stage.y + 2;
    const w = r * 0.62;
    ctx.globalAlpha = still ? 0.8 * (1 - hitAge / 0.34) : 1 - (hitAge / 0.34) ** 3;
    ctx.drawImage(boltPicture(!still && hitAge > 0.09 && hitAge < 0.19 ? 1 : 0), impact.x - w / 2, top, w, impact.y - top + 6);
  }
  if (!still) {
    // rays of the rule's own colour, thrown out in a ring
    const ring = r * (1.2 + 2.4 * out);
    ctx.globalAlpha = (1 - k) ** 1.5;
    ctx.drawImage(ringPicture(), x - ring / 2, y - ring / 2, ring, ring);
    const bit = r * 0.42 * (1 - k);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.3;
      const d = r * (0.7 + 1.05 * out * (i % 2 ? 1 : 0.78));
      ctx.drawImage(halo, x + Math.cos(a) * d - bit, y + Math.sin(a) * d - bit, bit * 2, bit * 2);
      ctx.drawImage(orbPicture(), x + Math.cos(a) * d - bit / 2, y + Math.sin(a) * d - bit / 2, bit, bit);
    }
  }
  // the streak's words stand in the middle of this line: the figure keeps to its own side of them
  const aside = (stage.bar.w - 18) * (hitAt - 0.5);
  const bx = clamp(x + (aside < 0 ? Math.min(aside, -88) : Math.max(aside, 88)), stage.bar.x + 30, stage.bar.x + stage.bar.w - 30);
  const pop = easeOutBack(clamp(hitAge / 0.2, 0, 1));
  ctx.globalAlpha = clamp((1 - k) * 3, 0, 1);
  drawWords(ctx, pays.get(hitPay) ?? null, bx, stage.bar.y - 34 - 16 * out, pop);
  ctx.globalAlpha = 1;
}

let hooked = false;
let live: RuleView | undefined;
/** Tests ask for a rock with a rule, and read its mark: __GEODE_DEBUG__.forceRule('seam'), .rule. */
function hook(): void {
  hooked = true;
  const debug = window.__GEODE_DEBUG__;
  if (debug) Object.defineProperty(debug, 'forceRule', {
    enumerable: false, configurable: true,
    value: (id: PlaceRule) => {
      rigRule(id);
      debug.forceRarity('COMMON');
    },
  });
  if (debug) Object.defineProperty(debug, 'rule', { enumerable: false, configurable: true, get: () => live });
}

addLayer({
  handle(e, view) {
    if (e.type === 'reset') hitAge = fullAge = 9;
    if (e.type === 'spawn') told = false;
    if (e.type === 'impact' && view.rule?.hit && !told) {
      told = true;
      hitAge = 0;
      hitAt = view.rule.won.at;
      hitPay = view.rule.won.pay;
      hitRule = view.rule.won.id;
    }
  },

  update(dt, view) {
    if (!hooked) hook();
    live = view.rule;
    hitAge += dt;
    fullAge += dt;
    for (let i = 0; i < caughtAt.length; i++) caughtAt[i]! += dt;
    const v = view.rule;
    if (v?.id === 'shower' && view.phase === 'IDLE') ruleShown(view.geode.id);
    const s = v?.shower;
    if (s && s.t >= 0) {
      if (showerSeed !== s.seed || s.t < 0.1) {
        showerSeed = s.seed;
        wasFull = false;
        price = `+${formatNum(s.coins)}`;
      }
      if (s.full && !wasFull) {
        wasFull = true;
        fullAge = 0;
      }
    }
    baker.tick(view.phase === 'IDLE' && !view.split && view.time - view.geode.spawnedAt > 0.7);
  },

  drawFront(ctx, view, stage) {
    if (view.recut || view.frenzy) return;
    if (hitAge < HIT_LIFE) drawHit(ctx, stage);
    if (view.rule && view.rule.shower.t >= 0) drawStars(ctx, view.rule, stage);
  },

  pointer(x, y, view, stage) {
    const s = view.rule?.shower;
    if (!s || s.t < 0 || view.recut || view.frenzy) return null;
    let best = -1;
    let near = reach(stage);
    for (let i = 0; i < s.n; i++) {
      if (s.caught[i] || !starAt(s.seed, i, s.n, s.t, spot)) continue;
      const d = Math.hypot(x - starX(stage, spot.u), y - starY(stage, spot.v));
      if (d < near) {
        near = d;
        best = i;
      }
    }
    if (best < 0) return null;
    starAt(s.seed, best, s.n, s.t, spot);
    s.caught[best] = true;
    caughtAt[best] = 0;
    caughtX[best] = starX(stage, spot.u);
    caughtY[best] = starY(stage, spot.v);
    return 'block';
  },
});

let heardHit = false;
let heardStep = 0;
let heardPieces = 0;
/** Once a frame: the sounds of a mark hit, a seal stepping down and a star caught. */
export function ruleSounds(sound: Pick<SoundSystem, 'ui'>, view: RenderView): void {
  const v = view.rule;
  if (!v) return;
  // the hammer has to land first: the strike is judged as the needle stops, a moment earlier
  const hit = v.hit === true && view.hitAge !== null;
  if (hit && !heardHit) sound.ui('ruleHit');
  heardHit = hit;
  const step = v.id === 'sealed' ? v.step : 0;
  if (step > heardStep) sound.ui('sealStep');
  heardStep = step;
  const got = v.shower.t >= 0 ? v.shower.got : 0;
  if (got > heardPieces) sound.ui(v.shower.full ? 'starLand' : 'rulePiece');
  heardPieces = got;
}
