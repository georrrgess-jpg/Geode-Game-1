/** The workshop behind the geode: six evolving eras, Gold Fever wash and hidden delights. */
import type { BackgroundView, Layout, SecretId } from '../shared/types';
import type { Stage } from '../shared/layout';
import {
  type Ctx, type Geo, circle, clamp, crystal, glow, makeCanvas, paint, poly, rng, shadow, sparkle,
} from './bgPaint';
import { BUTTERFLY_TIME, CatVisits, drawButterfly, drawCat } from './bgCritters';
import { Scene } from './bgScene';

export interface BackgroundArt {
  /** Paint the whole canvas (the full shell, behind the HUD), workshop era, props and fever wash. */
  draw(ctx: CanvasRenderingContext2D, stage: Stage, view: BackgroundView, layout: Layout): void;
  /** Which hidden spot (lamp, window, cat) is under the point, if any is currently pokeable. */
  hitTest(x: number, y: number, stage: Stage, view: BackgroundView): SecretId | null;
  /** Play that spot's reaction animation. */
  poke(id: SecretId, time: number): void;
}

const CROSSFADE = 1.2;
const eraIndex = (era: number): number => clamp(Math.round(era) || 0, 0, 5);

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function stageGeo(stage: Stage, layout: Layout): Geo {
  const { geode, benchY, bar } = stage;
  const r = geode.r;
  const s = clamp(r / 97.5, 0.7, 1.45);
  const top = stage.y;
  const winW = clamp(r * 1.2, 76, layout.width * 0.33);
  const winH = clamp(winW * 1.34, 90, stage.h * 0.31);
  const win = { x: stage.window.x - winW / 2, y: stage.window.y - winH / 2 + 2, w: winW, h: winH };
  const backY = benchY - r * 0.56;
  const frontY = Math.min(benchY + r * 0.4, bar.y - 12);
  const x0 = Math.max(win.x + win.w + 22 * s, geode.x - r * 0.12);
  const x1 = Math.max(x0 + 60, stage.lamp.x - stage.lamp.r - 12 * s);
  return {
    W: layout.width,
    H: layout.height,
    top,
    bottom: stage.y + stage.h,
    s,
    cx: geode.x,
    gy: geode.y,
    r,
    backY,
    benchY,
    frontY,
    lipH: Math.min(13 * s, Math.max(5, bar.y - frontY - 6)),
    win,
    lamp: stage.lamp,
    shelf: { x0, x1, y: Math.max(top + stage.h * 0.3, top + 96 * s) },
    bar,
  };
}

// ---------------------------------------------------------------- Gold Fever

interface FeverArt {
  key: string;
  burst: HTMLCanvasElement;
  edge: HTMLCanvasElement;
  dot: HTMLCanvasElement;
  halo: HTMLCanvasElement;
}

function buildFever(g: Geo): FeverArt {
  const R = g.r * 3;
  const [burst, b] = makeCanvas(R * 2, R * 2, 0.6);
  const rays = 18;
  const grad = b.createRadialGradient(R, R, g.r * 0.6, R, R, R);
  grad.addColorStop(0, 'rgba(255,236,150,0.95)');
  grad.addColorStop(0.5, 'rgba(255,196,60,0.5)');
  grad.addColorStop(1, 'rgba(255,170,30,0)');
  b.fillStyle = grad;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const w = (Math.PI / rays) * (i % 2 ? 0.45 : 0.85);
    b.beginPath();
    b.moveTo(R, R);
    b.arc(R, R, R, a - w / 2, a + w / 2);
    b.closePath();
    b.fill();
  }
  const [edge, e] = makeCanvas(g.W, g.H, 0.5);
  e.translate(g.W / 2, g.gy);
  const half = Math.hypot(g.W / 2, Math.max(g.gy, g.H - g.gy));
  const v = e.createRadialGradient(0, 0, g.r * 1.25, 0, 0, half);
  v.addColorStop(0, 'rgba(255,170,20,0)');
  v.addColorStop(0.55, 'rgba(255,160,20,0.34)');
  v.addColorStop(1, 'rgba(255,200,40,0.85)');
  e.fillStyle = v;
  e.fillRect(-g.W / 2, -g.gy, g.W, g.H);
  const [dot, d] = makeCanvas(32, 32, 1);
  glow(d, 16, 16, 16, '255,210,80', 1);
  sparkle(d, 16, 16, 13, '#fff6c8');
  const [halo, h] = makeCanvas(128, 128, 1);
  glow(h, 64, 64, 64, '255,205,70', 1);
  return { key: `${g.W}x${g.H}:${g.r}:${g.gy}`, burst, edge, dot, halo };
}

function drawFever(ctx: Ctx, g: Geo, art: FeverArt, t: number, mix: number, calm: boolean): void {
  const s = g.s;
  const tm = calm ? t * 0.3 : t;
  const pulse = 0.5 + 0.5 * Math.sin(tm * 6);
  ctx.save();
  // Warm grade over everything.
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = `rgba(255,170,0,${0.44 * mix})`;
  ctx.fillRect(0, 0, g.W, g.H);
  ctx.globalCompositeOperation = 'screen';
  // Turning sunburst and heartbeat glow behind the geode.
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = `rgba(196,132,6,${(0.29 + pulse * 0.07) * mix})`;
  ctx.fillRect(0, 0, g.W, g.H);
  const R = g.r * 3;
  for (const [spin, a, k] of [[0.34, 0.85, 1], [-0.22, 0.6, 0.82]] as const) {
    ctx.save();
    ctx.translate(g.cx, g.gy);
    ctx.rotate(tm * spin);
    ctx.globalAlpha = mix * a * (0.85 + pulse * 0.15);
    ctx.drawImage(art.burst, -R * k, -R * k, R * 2 * k, R * 2 * k);
    ctx.restore();
  }
  ctx.globalAlpha = mix * 0.55;
  const halo = g.r * (1.85 + pulse * 0.2);
  ctx.drawImage(art.halo, g.cx - halo, g.gy - halo, halo * 2, halo * 2);
  ctx.globalAlpha = mix * (0.62 + 0.3 * pulse);
  ctx.drawImage(art.edge, 0, 0, g.W, g.H);
  // Rising gold glitter.
  const rand = rng(777);
  const span = g.bottom - g.top;
  for (let i = 0; i < 30; i++) {
    const speed = 0.14 + rand() * 0.26;
    const side = rand();
    const x0 = i % 3 === 0 ? side * g.W : (side < 0.5 ? side * 0.56 : 0.72 + (side - 0.5) * 0.56) * g.W;
    const k = (tm * speed + rand()) % 1;
    const size = (11 + rand() * 17) * s * (0.65 + 0.35 * Math.sin(tm * 9 + i));
    ctx.globalAlpha = mix * Math.min(1, Math.min(k, 1 - k) * 5);
    ctx.drawImage(art.dot, x0 + Math.sin(tm * 2 + i) * 9 * s - size / 2, g.bottom - k * span - size / 2, size, size);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- transition

function drawUpgradeSweep(ctx: Ctx, g: Geo, p: number, calm: boolean): void {
  if (calm) return;
  const s = g.s;
  const bell = Math.sin(Math.PI * p);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const x = -g.W * 0.5 + p * g.W * 2;
  const grad = ctx.createLinearGradient(x - 75 * s, 0, x + 75 * s, 41 * s);
  grad.addColorStop(0, 'rgba(255,220,130,0)');
  grad.addColorStop(0.5, `rgba(255,220,120,${0.6 * bell})`);
  grad.addColorStop(1, 'rgba(255,220,130,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, g.W, g.H);
  const rand = rng(31337);
  for (let i = 0; i < 44; i++) {
    const sx = rand() * g.W;
    const sy = g.top + rand() * (g.bottom - g.top);
    const delay = (sx / g.W) * 0.45 + rand() * 0.15;
    const k = (p - delay) / 0.38;
    if (k <= 0 || k >= 1) continue;
    sparkle(ctx, sx, sy - k * 18 * s, Math.sin(Math.PI * k) * (6 + rand() * 9) * s, i % 3 ? '#fff3bd' : '#ffffff');
  }
  ctx.restore();
}

// ---------------------------------------------------------------- facade

export function createBackground(): BackgroundArt {
  let scene: Scene | null = null;
  let sceneKey = '';
  let snapshot: HTMLCanvasElement | null = null;
  let fadeStart = 0;
  let fever: FeverArt | null = null;
  let feverMix = 0;
  let lastTime = 0;
  let lampPoke: number | null = null;
  let flights: Array<{ at: number; variant: number }> = [];
  let flightCount = 0;
  const cat = new CatVisits();
  const calm = reducedMotion();

  const catScale = (stage: Stage): number =>
    clamp((stage.y + stage.h - (stage.bar.y + stage.bar.h)) / 66, 0.7, clamp(stage.geode.r / 97.5, 0.82, 1.3));

  return {
    draw(ctx, stage, view, layout) {
      const era = eraIndex(view.era);
      const time = view.time;
      const geo = stageGeo(stage, layout);
      const key = [layout.width, layout.height, layout.dpr, layout.safeTop, layout.safeBottom].join();
      const dt = clamp(time - lastTime, 0, 0.1);
      const rewound = time < lastTime - 1;
      lastTime = time;
      if (rewound) {
        lampPoke = null;
        flights = [];
        snapshot = null;
      }
      const lampState = { poked: lampPoke === null ? null : time - lampPoke, calm };

      if (!scene || scene.era !== era || sceneKey !== key) {
        if (scene && scene.era !== era && sceneKey === key && !rewound) {
          const [c, sctx] = makeCanvas(layout.width, layout.height, layout.dpr);
          scene.draw(sctx, time, lampState);
          snapshot = c;
          fadeStart = time;
        } else {
          snapshot = null;
        }
        scene = new Scene(geo, era, layout.dpr);
        sceneKey = key;
      }

      scene.draw(ctx, time, lampState);

      if (snapshot) {
        const p = (time - fadeStart) / CROSSFADE;
        if (p >= 1) snapshot = null;
        else {
          ctx.save();
          ctx.globalAlpha *= 1 - p * p * (3 - 2 * p);
          ctx.drawImage(snapshot, 0, 0, layout.width, layout.height);
          ctx.restore();
          drawUpgradeSweep(ctx, geo, p, calm);
        }
      }

      flights = flights.filter((f) => time - f.at < BUTTERFLY_TIME);
      for (const f of flights) {
        const age = time - f.at;
        if (age < 0.5) {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          glow(ctx, stage.window.x, stage.window.y, geo.win.w * 0.8, '255,246,200', 0.6 * (1 - age / 0.5));
          ctx.restore();
        }
        drawButterfly(ctx, geo.win, geo.s, age, f.variant);
      }

      feverMix = clamp(feverMix + (view.feverActive ? dt * 3.2 : -dt * 2), 0, 1);
      // A frozen or first frame still shows the wash.
      if (view.feverActive && dt === 0) feverMix = 1;
      if (feverMix > 0) {
        if (!fever || fever.key !== `${geo.W}x${geo.H}:${geo.r}:${geo.gy}`) fever = buildFever(geo);
        drawFever(ctx, geo, fever, time, feverMix, calm);
      }

      cat.tick(time);
      const rise = cat.rise(time);
      if (rise > 0) drawCat(ctx, stage.cat.x, geo.bottom, catScale(stage), rise, time, cat.since(time), era);
    },

    hitTest(x, y, stage, view) {
      const inside = (c: { x: number; y: number; r: number }, pad: number): boolean =>
        Math.hypot(x - c.x, y - c.y) <= c.r + pad;
      cat.tick(view.time);
      if (cat.rise(view.time) > 0.5 && inside(stage.cat, 8)) return 'cat';
      if (inside(stage.lamp, 6)) return 'lamp';
      if (inside(stage.window, 4)) return 'window';
      return null;
    },

    poke(id, time) {
      if (id === 'lamp') lampPoke = time;
      else if (id === 'window') {
        if (flights.length >= 3) flights.shift();
        flights.push({ at: time, variant: flightCount++ });
      } else if (id === 'cat') cat.poke(time);
    },
  };
}

// ---------------------------------------------------------------- previews

const previews = new Map<string, Scene>();
const PREVIEW_CACHE = 12;

function previewGeo(w: number, h: number): Geo {
  const s = clamp(Math.min(h / 300, w / 460), 0.2, 1.4);
  const r = h * 0.17;
  const benchY = h * 0.75;
  return {
    W: w,
    H: h,
    top: 0,
    bottom: h,
    s,
    cx: w / 2,
    gy: benchY - r * 0.82,
    r,
    backY: h * 0.65,
    benchY,
    frontY: h * 0.85,
    lipH: 10 * s,
    win: { x: w * 0.06, y: h * 0.16, w: w * 0.18, h: h * 0.37 },
    lamp: { x: w * 0.855, y: h * 0.25, r: h * 0.1 },
    shelf: { x0: w * 0.37, x1: w * 0.69, y: h * 0.35 },
    bar: null,
  };
}

/** A little geode on the thumbnail bench. */
function previewGeode(ctx: Ctx, g: Geo): void {
  const { cx, gy, r } = g;
  shadow(ctx, cx + r * 0.1, gy + r * 0.86, r * 1.05, r * 0.24, 0.45);
  const pts: Array<[number, number]> = [
    [-1, 0.25], [-0.82, -0.45], [-0.28, -0.86], [0.42, -0.8], [0.94, -0.28], [0.98, 0.42], [0.5, 0.86], [-0.52, 0.84],
  ];
  poly(ctx, pts.map(([x, y]) => [cx + x * r, gy + y * r] as const));
  const grad = ctx.createLinearGradient(cx - r, gy - r, cx + r, gy + r);
  grad.addColorStop(0, '#d6d3da');
  grad.addColorStop(0.5, '#8f8a9c');
  grad.addColorStop(1, '#4b4660');
  paint(ctx, grad, 2.2);
  poly(ctx, [[cx - r * 0.52, gy - r * 0.3], [cx + r * 0.08, gy - r * 0.56], [cx + r * 0.62, gy - r * 0.08],
    [cx + r * 0.36, gy + r * 0.5], [cx - r * 0.34, gy + r * 0.46]]);
  paint(ctx, '#3a1f5c', 1.8);
  crystal(ctx, cx - r * 0.18, gy + r * 0.38, r * 0.25, r * 0.62, -0.3, '#b07bff');
  crystal(ctx, cx + r * 0.24, gy + r * 0.36, r * 0.22, r * 0.54, 0.36, '#5fd8ff');
  crystal(ctx, cx + r * 0.03, gy + r * 0.42, r * 0.28, r * 0.76, 0.03, '#ff8fd0');
  sparkle(ctx, cx + r * 0.02, gy - r * 0.26, r * 0.2, '#ffffff');
  circle(ctx, cx - r * 0.55, gy - r * 0.5, r * 0.07);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fill();
}

/** Small scene thumbnail of an era, for reveal cards and menus. */
export function drawEraPreview(
  ctx: CanvasRenderingContext2D, era: number, x: number, y: number, w: number, h: number, time: number,
): void {
  if (w < 4 || h < 4) return;
  const idx = eraIndex(era);
  const m = ctx.getTransform?.();
  // Pixel ratio and size are snapped so a spring scale-in does not rebuild the cache every frame.
  const dpr = !m || Math.hypot(m.a, m.b) > 1.2 ? 2 : 1;
  const cw = Math.max(40, Math.round(w / 40) * 40);
  const ch = Math.max(20, Math.round((cw * h) / w / 10) * 10);
  const key = `${idx}:${cw}x${ch}@${dpr}`;
  let scene = previews.get(key);
  if (!scene) {
    scene = new Scene(previewGeo(cw, ch), idx, dpr);
    previews.set(key, scene);
    if (previews.size > PREVIEW_CACHE) previews.delete(previews.keys().next().value!);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x, y);
  ctx.scale(w / cw, h / ch);
  scene.draw(ctx, time, { poked: null, calm: reducedMotion() });
  previewGeode(ctx, scene.geo);
  ctx.restore();
}
