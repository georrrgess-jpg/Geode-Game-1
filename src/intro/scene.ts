/**
 * The crystal cavern behind the cinematic and title menu: cached parallax layers,
 * drifting motes, light rays and the screen layout that both canvas and DOM use.
 */
import { drawSprite } from '../render/sprites';
import { INK } from '../shared/theme';

export type Ctx = CanvasRenderingContext2D;

export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Progress of t through [a, b], clamped to 0..1. */
export const span = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;
export const easeIn = (t: number): number => t * t * t;
export const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutBack = (t: number, s = 1.7): number => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
/** Stable pseudo-random in [0, 1) for a given n. */
export const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** A rendered sprite centred on (x, y); `fallback` draws until (or unless) it is ready. */
export function art(
  ctx: Ctx, name: string, x: number, y: number, size: number, rot = 0, fallback?: () => void, flip = false,
): void {
  if (size < 1) return;
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (flip) ctx.scale(-1, 1);
  if (!drawSprite(ctx, name, 0, 0, size)) fallback?.();
  ctx.restore();
}

export function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

const sprites = new Map<string, HTMLCanvasElement>();

/** A gradient painted once; stretching it is far cheaper than building one per frame. */
function lightSprite(rgb: string, size: number): HTMLCanvasElement {
  const key = `${rgb}@${size}`;
  let c = sprites.get(key);
  if (!c) {
    c = canvasOf(size, size);
    const g2 = c.getContext('2d')!;
    const half = size / 2;
    const g = g2.createRadialGradient(half, half, 0, half, half, half);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(0.45, `rgba(${rgb},0.42)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    g2.fillStyle = g;
    g2.fillRect(0, 0, size, size);
    sprites.set(key, c);
  }
  return c;
}

/** Soft additive light. */
export function glow(ctx: Ctx, x: number, y: number, r: number, rgb: string, alpha: number): void {
  if (alpha <= 0.004 || r <= 0.5) return;
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * clamp(alpha);
  ctx.drawImage(lightSprite(rgb, 96), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = before;
}

export function twinkle(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1): void {
  if (alpha <= 0.01 || r <= 0.3) return;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.13, y - r * 0.13, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.13, y + r * 0.13, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.13, y + r * 0.13, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.13, y - r * 0.13, x, y - r);
  ctx.fill();
  ctx.restore();
}

export interface Tones {
  light: string;
  mid: string;
  dark: string;
  glow: string; // "r,g,b"
}

export const VIOLET: Tones = { light: '#F1CCFF', mid: '#B44DFF', dark: '#5A17C4', glow: '190,90,255' };
export const CYAN: Tones = { light: '#DAFFFF', mid: '#1FDCFF', dark: '#0667C2', glow: '40,220,255' };
export const ROSE: Tones = { light: '#FFD9EC', mid: '#FF4F9E', dark: '#B5126A', glow: '255,80,160' };
export const AMBER: Tones = { light: '#FFF7B8', mid: '#FFB400', dark: '#D45A00', glow: '255,180,20' };
export const TEAL: Tones = { light: '#D5FFE9', mid: '#19F0B4', dark: '#04876F', glow: '30,245,180' };
export const GEM_TONES = [VIOLET, CYAN, ROSE, AMBER, TEAL];

/** A faceted crystal spike standing on (x, y), pointing along `angle` (0 = up). */
export function prism(ctx: Ctx, x: number, y: number, w: number, h: number, angle: number, c: Tones, ink = 2): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineJoin = 'round';
  const hw = w / 2;
  const sh = -h * 0.74;
  const face = (pts: number[], fill: string | CanvasGradient): void => {
    ctx.beginPath();
    ctx.moveTo(pts[0]!, pts[1]!);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const body = ctx.createLinearGradient(0, -h, 0, 0);
  body.addColorStop(0, c.light);
  body.addColorStop(0.45, c.mid);
  body.addColorStop(1, c.dark);
  face([-hw, 0, -hw, sh, 0, -h, hw, sh, hw, 0], body);
  face([-hw, 0, -hw, sh, 0, -h, -hw * 0.34, sh * 0.9, -hw * 0.34, 0], c.light);
  face([hw * 0.4, 0, hw * 0.4, sh * 0.92, 0, -h, hw, sh, hw, 0], c.dark);
  face([-hw * 0.34, sh * 0.9, 0, -h, hw * 0.4, sh * 0.92], 'rgba(255,255,255,0.34)');
  ctx.beginPath();
  ctx.moveTo(-hw, 0);
  ctx.lineTo(-hw, sh);
  ctx.lineTo(0, -h);
  ctx.lineTo(hw, sh);
  ctx.lineTo(hw, 0);
  if (ink > 0) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink;
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = Math.max(0.8, w * 0.05);
  ctx.beginPath();
  ctx.moveTo(-hw * 0.64, -h * 0.12);
  ctx.lineTo(-hw * 0.64, sh * 0.82);
  ctx.stroke();
  ctx.restore();
}

// ---------- Layout ----------

export interface TitleLayout {
  w: number;
  h: number;
  landscape: boolean;
  logo: { x: number; y: number; w: number; h: number };
  hero: { x: number; y: number; r: number };
  /** Top of the stone ledge the buddy stands on. */
  ledgeY: number;
  buddy: { x: number; y: number; size: number };
  play: { x: number; y: number; w: number; h: number };
  line: { x: number; y: number; w: number };
  toggles: { x: number; y: number };
  /** Where the cinematic plays out. */
  stage: { x: number; y: number; r: number };
}

export const LOGO_ASPECT = 0.62; // height / width

export function computeTitleLayout(w: number, h: number): TitleLayout {
  const landscape = w > h * 1.1;
  const stage = { x: w / 2, y: h * 0.54, r: Math.min(w * 0.23, h * 0.16, 118) };
  if (landscape) {
    const cx = w * 0.3;
    const lw = Math.min(w * 0.5, h * 0.74, 430);
    const lh = lw * LOGO_ASPECT;
    const ph = clamp(h * 0.155, 54, 74);
    const playY = h * 0.66;
    const ledgeY = h * 0.8;
    const r = Math.min(h * 0.19, w * 0.115, 120);
    const hero = { x: w * 0.73, y: h * 0.45, r };
    return {
      w, h, landscape, stage,
      logo: { x: cx, y: Math.max(lh / 2 + 10, h * 0.3), w: lw, h: lh },
      hero,
      ledgeY,
      buddy: { x: Math.min(w - r * 0.66, hero.x + r * 1.55), y: ledgeY + 2, size: r * 1.15 },
      play: { x: cx, y: playY, w: Math.min(w * 0.38, 270), h: ph },
      line: { x: cx, y: playY + ph / 2 + 28, w: w * 0.5 },
      toggles: { x: cx, y: h - 30 },
    };
  }
  const lw = Math.min(w * 0.9, 470, h * 0.52);
  const lh = lw * LOGO_ASPECT;
  const logoY = Math.max(lh / 2 + 14, h * 0.19);
  const ph = clamp(h * 0.092, 56, 78);
  const togglesY = h - Math.max(32, h * 0.05);
  const lineY = togglesY - Math.max(40, h * 0.056);
  const playY = lineY - 30 - ph / 2;
  const logoBottom = logoY + lh / 2;
  const ledgeY = playY - ph / 2 - Math.max(16, h * 0.036);
  const space = ledgeY - logoBottom;
  const r = clamp(Math.min(w * 0.22, space * 0.34), 34, 112);
  const hero = { x: w * 0.47, y: logoBottom + space * 0.48, r };
  return {
    w, h, landscape, stage,
    logo: { x: w / 2, y: logoY, w: lw, h: lh },
    hero,
    ledgeY,
    buddy: { x: Math.min(w - r * 0.66, hero.x + r * 1.62), y: ledgeY + 2, size: clamp(r * 1.12, 46, 112) },
    play: { x: w / 2, y: playY, w: Math.min(w * 0.72, 310), h: ph },
    line: { x: w / 2, y: lineY, w: w - 24 },
    toggles: { x: w / 2, y: togglesY },
  };
}

// ---------- Cached layers ----------

export const PAD = 26; // spare art around each layer for parallax drift

export interface Layers {
  back: HTMLCanvasElement; // sky, far rock, side walls and their crystal clusters
  ledge: HTMLCanvasElement; // the stone the buddy stands on
  /** Spots on the crystals that sparkle. */
  glints: Array<{ x: number; y: number; r: number; phase: number }>;
}

function rockPath(ctx: Ctx, pts: Array<[number, number]>): void {
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
  ctx.closePath();
}

/** A jagged wall running down one side. side -1 = left, 1 = right. */
function wall(
  ctx: Ctx, w: number, h: number, side: -1 | 1, depth: number, fill: string, edge: string, seed: number,
): Array<[number, number]> {
  const n = 9;
  const baseX = side < 0 ? -PAD : w + PAD;
  const pts: Array<[number, number]> = [[baseX, -PAD]];
  const inner: Array<[number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const bulge = 0.45 + 0.55 * Math.abs(t - 0.45) * 1.8;
    const d = depth * bulge * (0.72 + hash(seed + i) * 0.56);
    const p: [number, number] = [side < 0 ? d : w - d, t * (h + PAD * 2) - PAD];
    pts.push(p);
    inner.push(p);
  }
  pts.push([baseX, h + PAD]);
  rockPath(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Lit facets along the inner edge.
  for (let i = 0; i < inner.length - 1; i++) {
    const [x1, y1] = inner[i]!;
    const [x2, y2] = inner[i + 1]!;
    const back = side * depth * (0.22 + hash(seed + i * 7) * 0.2);
    rockPath(ctx, [[x1, y1], [x2, y2], [x2 + back, (y1 + y2) / 2 + (hash(seed + i * 3) - 0.5) * 30]]);
    ctx.fillStyle = i % 2 ? edge : 'rgba(0,0,0,0.22)';
    ctx.fill();
  }
  return inner;
}

export function buildLayers(l: TitleLayout, dpr: number): Layers {
  const { w, h } = l;
  const make = (): [HTMLCanvasElement, Ctx] => {
    const c = canvasOf((w + PAD * 2) * dpr, (h + PAD * 2) * dpr);
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    ctx.translate(PAD, PAD);
    ctx.lineJoin = 'round';
    return [c, ctx];
  };
  const glints: Layers['glints'] = [];
  const unit = Math.min(w, h * 0.62);

  // ----- back -----
  const [back, b] = make();
  const sky = b.createLinearGradient(0, -PAD, 0, h + PAD);
  sky.addColorStop(0, '#1a0f6b');
  sky.addColorStop(0.3, '#4a18b0');
  sky.addColorStop(0.55, '#a41fae');
  sky.addColorStop(0.74, '#ff4f7d');
  sky.addColorStop(0.86, '#ff9a3c');
  sky.addColorStop(1, '#7a2350');
  b.fillStyle = sky;
  b.fillRect(-PAD, -PAD, w + PAD * 2, h + PAD * 2);
  b.globalCompositeOperation = 'lighter';
  glow(b, w * 0.08, h * 0.12, unit * 0.9, '0,190,255', 0.5);
  glow(b, w * 0.95, h * 0.3, unit * 0.8, '255,40,190', 0.38);
  glow(b, l.hero.x, l.hero.y, Math.max(w, h) * 0.5, '150,80,255', 0.3);
  glow(b, l.hero.x, l.hero.y + l.hero.r * 0.6, l.hero.r * 3.2, '255,190,70', 0.42);
  // Fixed shafts of light and soft bokeh.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.3;
    const reach = Math.max(w, h);
    const fan = b.createRadialGradient(l.hero.x, l.hero.y, 0, l.hero.x, l.hero.y, reach * 0.8);
    fan.addColorStop(0, 'rgba(255,230,190,0.16)');
    fan.addColorStop(1, 'rgba(255,230,190,0)');
    b.fillStyle = fan;
    b.beginPath();
    b.moveTo(l.hero.x, l.hero.y);
    b.lineTo(l.hero.x + Math.cos(a - 0.13) * reach, l.hero.y + Math.sin(a - 0.13) * reach);
    b.lineTo(l.hero.x + Math.cos(a + 0.13) * reach, l.hero.y + Math.sin(a + 0.13) * reach);
    b.closePath();
    b.fill();
  }
  for (let i = 0; i < 34; i++) {
    const r = 2 + hash(i + 900) * unit * 0.035;
    glow(b, hash(i + 910) * w, hash(i + 920) * h * 0.85, r * 2, i % 2 ? '255,214,160' : '160,220,255', 0.35);
  }
  for (let i = 0; i < 60; i++) {
    b.fillStyle = `rgba(255,255,255,${0.25 + hash(i + 940) * 0.6})`;
    b.fillRect(hash(i + 950) * w, hash(i + 960) * h * 0.4, 1.4, 1.4);
  }
  b.globalCompositeOperation = 'source-over';

  // Far arches: two ranges of soft rock.
  for (let layer = 0; layer < 2; layer++) {
    const base = l.ledgeY - h * (0.1 - layer * 0.075);
    const pts: Array<[number, number]> = [[-PAD, h + PAD], [-PAD, base - h * 0.14]];
    for (let i = 0; i <= 12; i++) {
      const x = (i / 12) * w;
      const dip = Math.sin((i / 12) * Math.PI) ** 0.7;
      pts.push([x, base - h * 0.13 * (1 - dip) - hash(layer * 50 + i) * h * 0.075]);
    }
    pts.push([w + PAD, base - h * 0.14], [w + PAD, h + PAD]);
    rockPath(b, pts);
    const ridge = b.createLinearGradient(0, base - h * 0.2, 0, l.ledgeY + h * 0.05);
    ridge.addColorStop(0, layer ? '#4a1786' : '#7426a8');
    ridge.addColorStop(1, layer ? '#2a0f5c' : '#551b85');
    b.fillStyle = ridge;
    b.fill();
  }
  b.save();
  b.globalAlpha = 0.85;
  for (let i = 0; i < 12; i++) {
    const x = hash(i + 3) * w;
    const y = l.ledgeY - h * 0.02 - hash(i + 9) * h * 0.11;
    const s = unit * (0.02 + hash(i + 21) * 0.035);
    prism(b, x, y + s, s * 0.7, s * 2.1, (hash(i + 5) - 0.5) * 0.9, GEM_TONES[i % GEM_TONES.length]!, 1);
  }
  b.restore();
  // Stalactites.
  for (let i = 0; i < 13; i++) {
    const x = (i / 12) * (w + 20) - 10 + (hash(i + 40) - 0.5) * 20;
    const edge = Math.abs(x / w - 0.5) * 2;
    const len = h * (0.025 + hash(i + 60) * 0.05) * (0.5 + edge);
    const half = unit * (0.028 + hash(i + 70) * 0.025);
    rockPath(b, [[x - half, -PAD], [x + half, -PAD], [x + (hash(i) - 0.5) * half, len]]);
    b.fillStyle = '#24105c';
    b.fill();
  }

  // ----- near walls, on the same sheet to keep the frame cheap -----
  const c = b;
  const depth = l.landscape ? w * 0.075 : w * 0.095;
  for (const side of [-1, 1] as const) {
    wall(c, w, h, side, depth * 1.55, '#3b1780', 'rgba(150,120,255,0.42)', side * 17 + 30);
    const clusters: Array<[number, Tones, number]> = side < 0
      ? [[0.2, CYAN, 0.8], [0.57, VIOLET, 1.15], [0.86, AMBER, 0.95]]
      : [[0.12, VIOLET, 0.9], [0.46, ROSE, 0.85], [0.79, TEAL, 1.1]];
    clusters.forEach(([at, tones, scale], k) => {
      const x = side < 0 ? depth * 0.55 : w - depth * 0.55;
      const y = h * at;
      const s = unit * 0.105 * scale;
      c.globalCompositeOperation = 'lighter';
      glow(c, x, y - s * 0.4, s * 2.5, tones.glow, 0.55);
      c.globalCompositeOperation = 'source-over';
      const lean = -side * 0.85;
      prism(c, x, y, s * 0.34, s * 0.95, lean - 0.55, tones);
      prism(c, x, y + s * 0.1, s * 0.3, s * 0.78, lean + 0.6, tones);
      prism(c, x, y + s * 0.05, s * 0.46, s * 1.35, lean, tones);
      glints.push({
        x: x + Math.sin(lean) * s * 1.2, y: y - Math.cos(lean) * s * 1.2, r: s * 0.2, phase: k * 2.1 + side,
      });
    });
    wall(c, w, h, side, depth * 0.62, '#22095c', 'rgba(120,90,220,0.34)', side * 29 + 90);
  }

  // ----- ledge -----
  const [ledge, g] = make();
  const top = l.ledgeY;
  const lip: Array<[number, number]> = [[-PAD, top + 14]];
  for (let i = 0; i <= 10; i++) lip.push([(i / 10) * w, top + (hash(i + 300) - 0.5) * 6 + (i === 0 || i === 10 ? 10 : 0)]);
  lip.push([w + PAD, top + 14]);
  rockPath(g, [...lip, [w + PAD, h + PAD], [-PAD, h + PAD]]);
  const stone = g.createLinearGradient(0, top, 0, h);
  stone.addColorStop(0, '#8a3f8f');
  stone.addColorStop(0.14, '#4c1f6e');
  stone.addColorStop(1, '#190a3c');
  g.fillStyle = stone;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.stroke();
  g.beginPath();
  lip.forEach(([x, y], i) => (i ? g.lineTo(x, y + 3) : g.moveTo(x, y + 3)));
  g.strokeStyle = '#ffd36a';
  g.lineWidth = 3.5;
  g.stroke();
  // Carved seams.
  for (let i = 0; i < 9; i++) {
    const x = hash(i + 500) * w;
    const y = top + 10 + hash(i + 520) * (h - top - 20);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 18 + hash(i) * 30, y + 5 - hash(i + 2) * 12);
    g.lineTo(x + 40 + hash(i + 4) * 30, y + 8);
    g.strokeStyle = 'rgba(10,4,14,0.45)';
    g.lineWidth = 2;
    g.stroke();
  }
  // Little crystals growing from the lip, clear of the middle.
  [0.05, 0.13, 0.9, 0.97].forEach((fx, i) => {
    const s = unit * (i % 2 ? 0.045 : 0.07);
    prism(g, fx * w, top + 8, s * 0.55, s * 1.3, (i < 2 ? -1 : 1) * (0.2 + i * 0.05), GEM_TONES[(i + 1) % 5]!, 1.6);
  });
  return { back, ledge, glints };
}

// ---------- Living details ----------

/** Dust motes that drift upward and twinkle. `energy` 0..1 brightens them. */
export function drawMotes(ctx: Ctx, w: number, h: number, time: number, energy: number, count = 46): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const depth = 0.35 + hash(i + 1) * 0.65;
    const x = hash(i + 11) * w + Math.sin(time * (0.25 + depth * 0.3) + i) * 16 * depth;
    const y = ((((hash(i + 23) * h - time * (6 + depth * 15)) % h) + h) % h);
    const a = energy * depth * (0.45 + 0.55 * Math.sin(time * (1 + hash(i) * 2) + i * 2.4));
    if (a <= 0.02) continue;
    const gold = i % 3 === 0;
    const r = 0.8 + depth * 1.9;
    ctx.fillStyle = gold ? `rgba(255,208,130,${a})` : `rgba(190,170,255,${a * 0.85})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    if (i % 9 === 0) twinkle(ctx, x, y, r * 4, gold ? '#FFE6B0' : '#E2D6FF', a);
  }
  ctx.restore();
}

const sunbursts = new Map<string, HTMLCanvasElement>();

/** Slow sunburst of light. */
export function drawRays(
  ctx: Ctx, x: number, y: number, r: number, time: number, alpha: number, rgb = '255,206,130', n = 14,
): void {
  if (alpha <= 0.005) return;
  const key = `${rgb}:${n}`;
  let art = sunbursts.get(key);
  if (!art) {
    art = canvasOf(512, 512);
    const c = art.getContext('2d')!;
    c.translate(256, 256);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 256);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(0.5, `rgba(${rgb},0.35)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const half = (TAU / n) * (0.14 + hash(i + 2) * 0.24);
      const len = 256 * (0.7 + hash(i + 8) * 0.3);
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a - half) * len, Math.sin(a - half) * len);
      c.lineTo(Math.cos(a + half) * len, Math.sin(a + half) * len);
      c.closePath();
    }
    c.fill();
    sunbursts.set(key, art);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= clamp(alpha);
  ctx.translate(x, y);
  ctx.rotate(time * 0.11);
  ctx.drawImage(art, -r, -r, r * 2, r * 2);
  ctx.restore();
}
