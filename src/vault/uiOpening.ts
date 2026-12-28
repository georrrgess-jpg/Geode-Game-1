/**
 * Opening the vault: the key slides in and turns, and with every clunk of the lock the light in the
 * door's seam climbs a rarity and stops at what the find truly is. The doors swing out on a hall of
 * gold, a reel slows onto a face-down card, and the card flies up and bursts into the skin, once. Ten
 * keys turn over from the plainest to the best. Crafting forges the skin instead. The result is already
 * decided and saved; nothing here can change it.
 *
 * Only transforms, opacity and canvases move. A tap runs it faster; Skip jumps to the result.
 */
import type { UiSound } from '../shared/types';
import { animate, button, el, reducedMotion, type UiContext } from '../ui/dom';
import { skinById, SKINS } from './catalog';
import { cosmosAssets, createCosmos, silhouette, type Cosmos, type Shape } from './cosmos';
import { createFx, PRISM } from './fx';
import { rollRarity, rollSkin } from './model';
import { maxStars, STAR_LOOK, starLine, starsOf } from './stars';
import { art, backBitmap, cardBitmap, cardNode, decodeAll, dustImg, img, keyImg, paintSkin, skinPic, starPip, starRow } from './uiArt';
import { SKIN_RARITIES, SKIN_RARITY, type OpenResult, type SkinDef, type SkinRarity } from './types';

export type After = { kind: 'done' } | { kind: 'again'; count: 1 | 10 } | { kind: 'wear'; id: string };

export interface OpeningOptions {
  /** The very first opening offers Skip only after a moment (a tap still hurries it). */
  first: boolean;
  /** A crafted skin: forged on the anvil of light instead of drawn from the vault. */
  forge?: boolean;
  /** The finds are on screen. */
  seen?(): void;
  keys(): number;
  worn(): string | null;
  /** Copies of a skin in hand, this opening included. */
  owned(id: string): number;
  /** A plain skin found again: the short show, without the reel. */
  brief?: boolean;
}

export interface Opening {
  node: HTMLElement;
  done: Promise<After>;
  /** Escape: skip the show, or leave once it is over. */
  escape(): void;
  close(): void;
}

const REEL_LENGTH = 40;
const REEL_WINNER = 34;
const REEL_SECONDS = 1.9;
const FIRST_SKIP_MS = 1500;
const FAST = 4;
const BRIEF = 1.55;

/** The light in the door's seam, one step a rarity: white, blue, violet, gold, pearl, ember. */
const SEAM = ['#ffffff', '#52bbff', '#d27bff', '#ffc23d', '#ffd9f2', '#ff4a3d'] as const;
/** Each step holds its breath a little longer than the last. */
const HOLD = [0.12, 0.22, 0.34, 0.5, 0.8, 1.1] as const;
const CRACKS = 'M50 0L46 14 54 25 43 39 57 52 45 66 55 79 48 92 51 130M43 39L22 32 8 40M57 52L78 46 94 55M45 66L24 76 12 72M55 79L74 90 90 86M46 14L30 6M48 92L34 108';

const SOUND: Record<SkinRarity, UiSound> = {
  COMMON: 'skinCommon', RARE: 'skinRare', EPIC: 'skinEpic', LEGENDARY: 'skinLegendary', CELESTIAL: 'skinCelestial',
  PRIMORDIAL: 'skinCelestial',
};

const tierOf = (r: SkinRarity): number => SKIN_RARITIES.indexOf(r);

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOut = (k: number): number => 1 - Math.pow(1 - k, 3);
const easeInOut = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeBack = (k: number): number => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

/** Behind the doors: a hall of gold running back to the light. Painted once for the session. */
let hall: HTMLCanvasElement | null = null;
function treasureHall(): HTMLCanvasElement {
  if (hall) return hall;
  const c = document.createElement('canvas');
  c.width = 400;
  c.height = 464;
  hall = c;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const vx = 200;
  const vy = 208;
  const at = (s: number, x: number, y: number): [number, number] => [vx + (x - vx) * s, vy + (y - vy) * s];
  ctx.fillStyle = '#3a1a0c';
  ctx.fillRect(0, 0, 400, 464);
  const poly = (fill: string | CanvasGradient, pts: Array<[number, number]>): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.fill();
  };
  // floor, walls and vault run to one point, each stretch lighter than the one before it
  const steps = [1.25, 0.86, 0.6, 0.42, 0.29, 0.2];
  const wall = ['#5b2a14', '#7a3a1a', '#9a5224', '#c0742f', '#e09a44'];
  const floor = ['#6a3517', '#87481e', '#a96028', '#cf8736', '#efb557'];
  for (let i = 0; i < 5; i++) {
    const a = steps[i]!;
    const b = steps[i + 1]!;
    poly(wall[i]!, [at(a, 0, 0), at(b, 0, 0), at(b, 0, 464), at(a, 0, 464)]);
    poly(wall[i]!, [at(a, 400, 0), at(b, 400, 0), at(b, 400, 464), at(a, 400, 464)]);
    poly(wall[Math.max(0, i - 1)]!, [at(a, 0, 0), at(b, 0, 0), at(b, 400, 0), at(a, 400, 0)]);
    poly(floor[i]!, [at(a, 0, 464), at(b, 0, 464), at(b, 400, 464), at(a, 400, 464)]);
    poly(i % 2 ? '#c8372f' : '#b02a28', [at(a, 128, 464), at(b, 128, 464), at(b, 272, 464), at(a, 272, 464)]);
    poly('#ffcf5a', [at(a, 120, 464), at(b, 120, 464), at(b, 130, 464), at(a, 130, 464)]);
    poly('#ffcf5a', [at(a, 270, 464), at(b, 270, 464), at(b, 280, 464), at(a, 280, 464)]);
  }
  const end = ctx.createRadialGradient(vx, vy, 4, vx, vy, 230);
  end.addColorStop(0, '#fffbe6');
  end.addColorStop(0.2, 'rgba(255,232,150,0.95)');
  end.addColorStop(0.5, 'rgba(255,184,70,0.45)');
  end.addColorStop(1, 'rgba(255,150,40,0)');
  ctx.fillStyle = end;
  ctx.fillRect(0, 0, 400, 464);
  const gems = ['#36e0c8', '#ff5f8f', '#6fb8ff', '#b77dff'];
  let seed = 11;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 4; i >= 0; i--) {
    const s = steps[i]!;
    // an arch, dark within and gold along its edge
    for (const [style, width] of [['#2b1108', 26], ['#8a4a20', 18], ['#ffcf5a', 5]] as const) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width * s;
      ctx.beginPath();
      const [l, t] = at(s, 14, 150);
      const [r] = at(s, 386, 150);
      const [, foot] = at(s, 14, 480);
      ctx.moveTo(l, foot);
      ctx.lineTo(l, t);
      ctx.arc((l + r) / 2, t, (r - l) / 2, Math.PI, 0);
      ctx.lineTo(r, foot);
      ctx.stroke();
    }
    // heaps of coins against both walls, a few jewels on top
    for (const side of [-1, 1]) {
      const n = 90;
      for (let k = 0; k < n; k++) {
        const u = k / n;
        const spread = 118 * (1 - u * 0.86);
        const [x, y] = at(s, 200 + side * (188 - spread * rnd() * 0.9), 470 - u * 128 - rnd() * 8);
        const w = 11 * s;
        if (k % 13 === 9) {
          ctx.fillStyle = gems[(k + i) % 4]!;
          ctx.beginPath();
          ctx.moveTo(x, y - w * 1.2);
          ctx.lineTo(x + w, y);
          ctx.lineTo(x, y + w * 1.2);
          ctx.lineTo(x - w, y);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.7)';
          ctx.fillRect(x - w * 0.4, y - w * 0.4, w * 0.35, w * 0.35);
          continue;
        }
        ctx.fillStyle = '#a85a0c';
        ctx.beginPath();
        ctx.ellipse(x, y + 2 * s, w, w * 0.55, 0, 0, 7);
        ctx.fill();
        ctx.fillStyle = k % 4 ? '#ffc93a' : '#ffe58a';
        ctx.beginPath();
        ctx.ellipse(x, y, w, w * 0.52, 0, 0, 7);
        ctx.fill();
      }
    }
  }
  return c;
}

type Find = OpenResult & { skin: SkinDef; copies: number };

const cracks = (): string => `<svg class="vo-cracks" viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true"><path class="is-glow" d="${CRACKS}"/><path d="${CRACKS}"/></svg>`;

interface Job {
  t: number;
  seconds: number;
  step(k: number): void;
  done(): void;
}

/** The show's own clock: it can run fast, or be flushed to the end. */
function createClock() {
  let jobs: Job[] = [];
  const clock = {
    skipped: false,
    speed: 1,
    dead: false,
    tween(seconds: number, step: (k: number) => void = () => undefined): Promise<void> {
      if (clock.dead) return new Promise(() => undefined);
      if (clock.skipped || seconds <= 0) {
        step(1);
        return Promise.resolve();
      }
      step(0);
      return new Promise((done) => jobs.push({ t: 0, seconds, step, done }));
    },
    advance(dt: number): void {
      for (const job of jobs.slice()) {
        job.t += dt * clock.speed;
        const k = clamp01(job.t / job.seconds);
        job.step(k);
        if (k >= 1) {
          jobs.splice(jobs.indexOf(job), 1);
          job.done();
        }
      }
    },
    skip(): void {
      clock.skipped = true;
      const all = jobs;
      jobs = [];
      for (const job of all) {
        job.step(1);
        job.done();
      }
    },
    kill(): void {
      clock.dead = true;
      jobs = [];
    },
  };
  return clock;
}

export function playOpening(host: HTMLElement, ui: UiContext, results: OpenResult[], opts: OpeningOptions): Opening {
  const { sound } = ui;
  const calm = reducedMotion();
  const clock = createClock();
  const finds = results.map((r) => ({ ...r, skin: skinById(r.skinId)!, copies: 1 }));
  // the copies in hand as each one came out: a skin found twice in ten keys counts up twice
  const later = new Map<string, number>();
  for (const find of finds.slice().reverse()) {
    const after = later.get(find.skinId) ?? 0;
    find.copies = Math.max(1, opts.owned(find.skinId) - after);
    later.set(find.skinId, after + 1);
  }
  /** Finest first by rarity, and a new skin before one already owned. */
  const worth = (f: OpenResult): number => tierOf(f.rarity) * 2 + (f.duplicate ? 0 : 1);
  const best = finds.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  const pace = opts.brief ? BRIEF : 1;

  const node = el('div', 'vo', '', 'vault-opening');
  node.setAttribute('role', 'dialog');
  node.setAttribute('aria-modal', 'true');
  node.setAttribute('aria-label', opts.forge ? 'Forging the skin' : 'Opening the vault');

  const room = el('div', 'vo-room');
  room.style.backgroundImage = `url(${art('room')})`;
  const stage = el('div', 'vo-stage');
  const gate = el('div', 'vo-gate');
  const light = el('i', 'vo-light');
  const leaves = el('div', 'vo-leaves');
  const left = el('div', 'vo-leaf is-left');
  const right = el('div', 'vo-leaf is-right');
  // half of the lock rides on each door, so the wheel parts with them and leaves no hole
  const halves = [left, right].map((leaf) => {
    const half = el('div', 'vo-half');
    const at = el('div', 'vo-half-lock');
    const parts = [img(art('dial'), 'vo-dial'), img(art('wheel'), 'vo-wheel'), img(art('keyhole'), 'vo-keyhole')];
    at.append(...parts);
    half.appendChild(at);
    leaf.append(img(art('door'), ''), half, el('i', 'vo-shade'));
    return { half, parts };
  });
  const seam = el('div', 'vo-seam');
  const halo = el('div', 'vo-halo');
  for (let i = 0; i < SEAM.length; i++) {
    seam.appendChild(el('i', `s${i}`));
    halo.appendChild(el('i', `s${i}`));
  }
  leaves.append(left, right);
  const lock = el('div', 'vo-lock');
  const dial = img(art('dial'), 'vo-dial');
  const hub = el('div', 'vo-hub');
  const keyhole = img(art('keyhole'), 'vo-keyhole');
  const bow = img(art('keybow'), 'vo-bow');
  hub.append(img(art('wheel'), 'vo-wheel'), keyhole, bow);
  lock.append(dial, hub);
  const flyKey = img(art('key'), 'vo-key');
  const back = treasureHall();
  back.className = 'vo-hall';
  back.setAttribute('aria-hidden', 'true');
  gate.append(back, light, leaves, seam, halo, img(art('surround'), 'vo-surround'), lock, flyKey);
  stage.append(gate);

  const dim = el('i', 'vo-dim');
  const fxCanvas = el('canvas', 'vo-fx');
  const reelBox = el('div', 'vo-reel');
  const reelCanvas = el('canvas');
  reelBox.append(reelCanvas, el('i', 'vo-pointer is-top'), el('i', 'vo-pointer is-bottom'));
  reelBox.hidden = true;
  const content = el('div', 'vo-content');
  const skip = button('vo-skip', 'Skip', 'vault-skip', () => clock.skip());
  skip.hidden = opts.first || calm;
  const skipTimer = opts.first && !calm
    ? window.setTimeout(() => {
      if (!finished) skip.hidden = false;
    }, FIRST_SKIP_MS)
    : 0;
  const hint = el('p', 'vo-hint', 'Tap to hurry');
  hint.hidden = calm;
  node.append(room, stage, dim, fxCanvas, reelBox, content, skip, hint);
  host.appendChild(node);

  // ---------------------------------------------------------- geometry
  let W = 0;
  let H = 0;
  let gateW = 0;
  let wide = false;
  const fx = createFx(fxCanvas);
  function measure(): void {
    W = node.clientWidth || 390;
    H = node.clientHeight || 844;
    wide = W > H * 1.15;
    gateW = Math.min(W * 0.96, ((wide ? H * 0.92 : H * 0.6) * 248) / 284, 480);
    node.classList.toggle('is-wide', wide);
    node.style.setProperty('--gate', `${gateW}px`);
    node.style.setProperty('--cy', `${centreY()}px`);
    fx.resize(W, H);
  }
  const centreY = (): number => H * (wide ? 0.5 : 0.46);
  measure();
  const onResize = (): void => measure();
  window.addEventListener('resize', onResize);

  // ---------------------------------------------------------- what the show canvas holds
  // gold until the reel has stopped: nothing on screen may give the find away
  const show = { glow: 0, rays: 0, aurora: 0, stars: 0, beam: 0, tier: 0, color: '#ffd76a', rarity: 'COMMON' as SkinRarity, y: 0.46, x: 0.5, shower: 0, core: 0, cosmos: 0, arrived: false, forge: 0 };
  let cosmos: Cosmos | null = null;
  let shape: Shape | null = null;
  const sky = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), s: 2 + Math.random() * 5, p: Math.random() * 6.3 }));
  let portrait: { canvas: HTMLCanvasElement; id: string; stars: number } | null = null;

  /** The crafted shape on the anvil of light: dust spirals in and it fills with gold from the foot up. */
  function anvil(ctx: CanvasRenderingContext2D, time: number, x: number, y: number): void {
    const k = show.forge;
    const size = gateW * 0.82;
    for (let i = 0; i < 26; i++) {
      const fall = (time * 0.9 + i / 26) % 1;
      const a = i * 2.4 + fall * 5;
      const r = (1 - fall) * Math.max(W, H) * 0.42 + size * 0.12;
      fx.glow(x + Math.cos(a) * r, y + Math.sin(a) * r, 4 + 7 * fall, i % 3 ? '#ffd23f' : '#fff4dc', clamp01(k * 4) * clamp01((1 - fall) * 3));
    }
    if (!shape) return;
    const left = x - size / 2;
    const top = y - size / 2;
    ctx.globalAlpha = clamp01(k * 5);
    ctx.drawImage(shape.rim, left, top, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top + size * (1 - k), size, size * k);
    ctx.clip();
    ctx.drawImage(shape.white, left, top, size, size);
    ctx.restore();
    ctx.globalAlpha = 1;
    fx.glow(x, top + size * (1 - k), size * 0.34, '#ffb01f', 0.8 * clamp01(k * 4), 0.22);
  }

  function scene(ctx: CanvasRenderingContext2D, time: number): void {
    const x = W * show.x;
    const y = H * show.y;
    const celestial = show.rarity === 'CELESTIAL';
    if (cosmos && show.cosmos > 0) {
      cosmos.paint(ctx, { w: W, h: H, x, y, base: Math.min(W * 0.36, H * 0.2), time, k: show.cosmos, after: show.arrived ? 1 : 0 },
        (sx, sy, color) => fx.emit({ kind: 'spark', x: sx, y: sy, color, size: 4 + Math.random() * 4, life: 0.45 }));
    }
    if (show.forge > 0) anvil(ctx, time, x, y);
    const color = celestial ? 'prism' : show.color;
    const reach = Math.max(W, H);
    if (show.stars > 0 && !cosmos) {
      for (const s of sky) fx.glow(s.x * W, s.y * H, s.s * (0.7 + 0.5 * Math.sin(time * 3 + s.p)), '#ffffff', show.stars * 0.9);
    }
    if (celestial && !cosmos) {
      fx.aurora(H * 0.14, W * 1.5, H * 0.34, '#5ce1ff', show.aurora * 0.75, 0);
      fx.aurora(H * 0.24, W * 1.3, H * 0.3, '#ff5fa8', show.aurora * 0.55, 2.2);
      fx.aurora(H * 0.83, W * 1.4, H * 0.3, '#9b7bff', show.aurora * 0.6, 4.1);
    }
    fx.beam(x, -20, y + gateW * 0.45, gateW * (celestial ? 0.9 : 0.66), celestial ? '#aefcff' : show.color, show.beam);
    if (show.rays > 0) {
      fx.rays({ x, y, r: reach * 0.62, color, alpha: 0.75, speed: 0.22, n: celestial ? 18 : 12 + show.tier * 2 }, show.rays);
      if (show.tier >= 2) fx.rays({ x, y, r: reach * 0.42, color: celestial ? '#ffffff' : SKIN_RARITY[show.rarity].glow, alpha: 0.5, speed: -0.34, n: 9 }, show.rays);
    }
    fx.glow(x, y, gateW * (0.55 + show.tier * 0.06), show.color, show.glow);
    if (show.core > 0) fx.glow(x, y, gateW * (0.06 + 0.34 * show.core) * (1 + 0.08 * Math.sin(time * 24)), '#ffffff', show.core);
    if (show.shower > 0) {
      const colours = celestial ? PRISM : [SKIN_RARITY[show.rarity].glow, show.color, '#fff4dc'];
      if (Math.random() < show.shower * 0.35) {
        fx.emit({ kind: 'star', x: Math.random() * W, y: Math.random() * H * 0.9, color: colours[(Math.random() * colours.length) | 0]!, size: 5 + Math.random() * 10, life: 0.7 + Math.random() * 0.8, vy: 14 });
      }
      if (show.tier >= 3 && Math.random() < show.shower * 0.22) {
        fx.emit(celestial
          ? { kind: 'confetti', x: Math.random() * W, y: -10, color: PRISM[(Math.random() * PRISM.length) | 0]!, size: 9, vy: 130 + Math.random() * 90, vx: (Math.random() - 0.5) * 50, spin: (Math.random() - 0.5) * 10, life: 4 }
          : { kind: 'coin', x: Math.random() * W, y: -10, color: '#ffd23f', size: 8, vy: 220 + Math.random() * 120, g: 260, spin: 9, life: 2.4 });
      }
    }
  }

  let last = performance.now();
  let raf = 0;
  // Once a Celestial is out, its turning sky and its living portrait are two large pictures repainted
  // for as long as the player looks. A device that cannot keep up paints them on alternate frames.
  let late = 0;
  let judged = 0;
  let turns = false;
  let skyTurn = false;
  let held = 0;
  const loop = (now: number): void => {
    // a slow phone keeps time with fewer frames, rather than playing the show in slow motion
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    if (!turns && cosmos && show.arrived) {
      // judged a second or so at a time: one frame in five missed is a device that needs the help
      if (now - last > 22) late++;
      if (++judged === 45) {
        turns = late > 9;
        judged = late = 0;
      }
    }
    last = now;
    clock.advance(dt);
    skyTurn = !turns || !skyTurn;
    held += dt;
    if (skyTurn) {
      if (!calm) fx.frame(held * Math.min(2, clock.speed), scene);
      held = 0;
    }
    if (portrait && (!turns || !skyTurn)) drawPortrait(now / 1000);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  function drawPortrait(time: number): void {
    const { canvas, id, stars } = portrait!;
    const size = canvas.clientWidth;
    if (size < 2) return;
    // the living portrait is the costliest thing on screen: 1.5 device pixels is sharp enough
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    paintSkin(ctx, id, size / 2, size / 2, size, time, stars);
  }

  const play = (kind: Parameters<typeof sound.ui>[0]): void => {
    if (!clock.skipped && !clock.dead) sound.ui(kind);
  };

  node.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    if (!(ev.target as HTMLElement).closest('button:not(.vo-slot)')) clock.speed = FAST;
  });

  // ---------------------------------------------------------- the key, the lock and the doors
  const centred = (n: HTMLElement, turn: number, scale = 1, dx = 0, dy = 0): void => {
    n.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${turn}deg) scale(${scale})`;
  };

  function ratchet(from: number, to: number, apply: (deg: number) => void, seconds: number): Promise<void> {
    let notch = Math.round(from / 20);
    return clock.tween(seconds, (k) => {
      const deg = from + (to - from) * easeInOut(k);
      apply(deg);
      const n = Math.round(deg / 20);
      if (n !== notch) {
        notch = n;
        play('reelTick');
      }
    });
  }

  async function unlock(): Promise<void> {
    centred(dial, 0);
    hub.style.transform = 'rotate(0deg)';
    bow.style.opacity = '0';
    await clock.tween(0.12, (k) => {
      gate.style.opacity = String(k);
      gate.style.transform = `translate(-50%, -50%) scale(${0.9 + 0.1 * easeOut(k)})`;
      flyKey.style.opacity = '0';
    });
    // the key comes up from the player's hand into the keyhole
    const drop = H - centreY();
    await clock.tween(0.4, (k) => {
      const e = easeInOut(k);
      flyKey.style.opacity = String(clamp01(k * 4) * clamp01((1 - k) * 5));
      centred(flyKey, -130 + 130 * e, 1.7 - 1.25 * e, Math.sin(e * Math.PI) * gateW * 0.18, drop * (1 - e));
      bow.style.opacity = String(clamp01((k - 0.75) * 4));
    });
    flyKey.style.opacity = '0';
    bow.style.opacity = '1';
    play('vaultKey');
    await clock.tween(0.06);
    await clock.tween(0.24, (k) => centred(bow, 90 * easeBack(k)));
    fx.ring(W / 2, centreY(), gateW * 0.06, gateW * 0.3, 0.4, '#fff2c0', 7);
    await ratchet(0, 140, (d) => centred(dial, d), 0.24);
    await climb();
  }

  let dialAt = 140;
  let hubAt = 0;

  /** One clunk of the lock, one step of light, and no step the find does not reach. */
  async function climb(): Promise<void> {
    const top = tierOf(best.rarity);
    for (let i = 0; i <= top; i++) {
      const fromDial = dialAt;
      const fromHub = hubAt;
      dialAt -= 60;
      hubAt -= 100;
      await Promise.all([
        ratchet(fromDial, dialAt, (d) => centred(dial, d), 0.2 + i * 0.03),
        ratchet(fromHub, hubAt, (d) => (hub.style.transform = `rotate(${d}deg)`), 0.22 + i * 0.03),
      ]);
      const line = seam.children[i] as HTMLElement;
      const ring = halo.children[i] as HTMLElement;
      const before = [seam.children[i - 1], halo.children[i - 1]] as Array<HTMLElement | undefined>;
      const color = SEAM[i]!;
      play('sealStep');
      if (!clock.skipped) {
        const y = centreY();
        fx.ring(W / 2, y, gateW * 0.2, gateW * (0.4 + i * 0.09), 0.5, color, 7 + i * 2);
        for (const end of [-1, 1]) fx.burst(W / 2, y + end * gateW * 0.32, 4 + i * 4, [color, '#ffffff'], 150 + i * 70, 'star');
      }
      await clock.tween(HOLD[i]!, (k) => {
        const lit = clamp01(k * 5);
        line.style.opacity = ring.style.opacity = String(lit);
        for (const old of before) if (old) old.style.opacity = String(1 - lit);
        line.style.transform = `scaleX(${1 + 1.3 * Math.pow(1 - k, 3)})`;
        gate.style.transform = `translate(-50%, -50%) scale(${1 + (0.012 + i * 0.006) * Math.pow(1 - k, 2) * Math.cos(k * 9)})`;
      });
    }
    // the key has done its work
    await clock.tween(0.1, (k) => (bow.style.opacity = String(1 - k)));
  }

  /** Both leaves hinge out toward the player, `turn` degrees from shut. */
  function doors(turn: number): void {
    left.style.transform = `rotateY(${-turn}deg)`;
    right.style.transform = `rotateY(${turn}deg)`;
    for (const leaf of [left, right]) (leaf.lastElementChild as HTMLElement).style.opacity = String(Math.min(0.5, turn / 190));
  }

  async function swing(): Promise<void> {
    play('vaultDoor');
    const info = SKIN_RARITY[best.rarity];
    fx.burst(W / 2, centreY(), 16, ['#fff2c0', SEAM[tierOf(best.rarity)]!], 300, 'star');
    for (const { half, parts } of halves) {
      half.style.opacity = '1';
      centred(parts[0]!, dialAt);
      centred(parts[1]!, hubAt);
      centred(parts[2]!, hubAt);
    }
    lock.style.opacity = '0';
    // the hall takes the colour the seam has already shown
    show.color = info.color;
    show.rarity = best.rarity;
    node.style.setProperty('--light', info.color);
    node.classList.toggle('is-celestial', best.rarity === 'CELESTIAL');
    const jolt = gateW * 0.012;
    await clock.tween(0.14, (k) => (gate.style.transform = `translate(calc(-50% + ${Math.sin(k * 20) * jolt * (1 - k)}px), -50%)`));
    show.y = centreY() / H;
    leaves.classList.add('is-swinging');
    // first a crack of light between them, then the whole weight of them
    await clock.tween(0.24, (k) => {
      doors(14 * easeOut(k));
      light.style.opacity = String(k);
      halo.style.opacity = String(1 - k);
      seam.style.transform = `scaleX(${1 + 4 * k})`;
      seam.style.opacity = String(1 - k * k);
    });
    await clock.tween(0.8, (k) => {
      doors(14 + 92 * easeInOut(k));
      light.style.opacity = String(1 - 0.3 * k);
      back.style.transform = `scale(${1 + 0.12 * easeOut(k)})`;
      show.glow = 0.26 * clamp01(k * 2 - 1);
    });
    await clock.tween(0.14);
  }

  /** The find comes out: the light takes its colour in full. */
  function kindle(find: Find): void {
    const info = SKIN_RARITY[find.rarity];
    show.rarity = find.rarity;
    show.tier = tierOf(find.rarity);
    show.color = info.color;
    show.rays = 0.7;
    show.glow = 0.55;
    node.style.setProperty('--light', info.color);
    node.classList.toggle('is-celestial', find.rarity === 'CELESTIAL');
    if (clock.skipped) return;
    const colours = find.rarity === 'CELESTIAL' ? PRISM : [info.color, info.glow, '#ffffff'];
    fx.flash(info.glow, 0.24, 0.16 + show.tier * 0.05);
    fx.burst(W / 2, centreY(), 12 + show.tier * 6, colours, 300 + show.tier * 60, 'star');
    fx.ring(W / 2, centreY(), gateW * 0.2, Math.max(W, H) * 0.5, 0.6, info.color, 9);
  }

  // ---------------------------------------------------------- the face-down card
  interface Fly { node: HTMLElement; x: number; y: number; s: number; w: number; crack(k: number): void; put(x: number, y: number, s: number, turn?: number, wide?: number): void }

  /** One big face-down card that flies to the centre: its rim lit in what it truly holds. */
  function flyCard(find: Find, x: number, y: number, width: number): Fly {
    const w = Math.round(Math.min(W * (wide ? 0.2 : 0.46), H * (wide ? 0.44 : 0.27)));
    const card = el('div', `vo-fly r-${find.rarity.toLowerCase()}`,
      `<i class="vo-fly-light"></i><span class="vo-back is-lit">${keyImg('vo-back-key')}<i class="vo-rim"></i>${cracks()}</span>`);
    card.style.width = `${w}px`;
    card.style.height = `${Math.round(w * 1.3)}px`;
    card.style.marginLeft = `${-w / 2}px`;
    card.style.marginTop = `${-Math.round(w * 1.3) / 2}px`;
    const lines = card.querySelector<SVGElement>('.vo-cracks')!;
    const lit = card.querySelector<HTMLElement>('.vo-fly-light')!;
    const fly: Fly = {
      node: card, x, y, s: width / w, w,
      put(px, py, s, turn = 0, flat = 1) {
        fly.x = px;
        fly.y = py;
        fly.s = s;
        card.style.transform = `translate(${px}px, ${py}px) rotate(${turn}deg) scale(${s * flat}, ${s})`;
      },
      crack(k) {
        lines.style.opacity = String(clamp01(k * 1.5));
        lit.style.opacity = String(0.35 + 0.65 * k);
        lit.style.transform = `scale(${1 + 0.35 * k})`;
      },
    };
    fly.put(x, y, fly.s);
    node.insertBefore(card, skip);
    return fly;
  }

  /** It shakes harder and harder and light breaks through its face. */
  const rattle = (fly: Fly, seconds: number, force: number, also: (k: number) => void = () => undefined): Promise<void> => {
    const { x, y, s } = fly;
    return clock.tween(seconds, (k) => {
      const p = force * (0.25 + 0.75 * k);
      fly.put(x + Math.sin(k * seconds * 71) * p, y + Math.cos(k * seconds * 57) * p * 0.6, s * (1 + 0.07 * k), Math.sin(k * seconds * 47) * p * 0.45);
      fly.crack(k);
      also(k);
    });
  };

  // ---------------------------------------------------------- the reel
  async function reel(find: Find): Promise<Fly> {
    // every card on the strip is drawn at the true odds; only the one that was won is placed, face down
    const strip: SkinDef[] = [];
    for (let i = 0; i < REEL_LENGTH; i++) {
      const rarity = rollRarity(Math.random());
      let id = rollSkin(rarity, Math.random());
      // the odds pick the rarity, and a skin never stands beside itself
      for (let tries = 0; tries < 6 && (id === strip[i - 1]?.id || id === strip[i - 2]?.id); tries++) id = rollSkin(rarity, Math.random());
      strip.push(skinById(id)!);
    }
    const cardW = Math.round(Math.min(gateW * 0.36, 150));
    const cardH = Math.round(cardW * 1.3);
    const step = cardW + 4;
    const height = cardH + 24;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    reelCanvas.width = Math.round(W * dpr);
    reelCanvas.height = Math.round(height * dpr);
    reelCanvas.style.height = `${height}px`;
    reelBox.style.height = `${height}px`;
    const bitmaps = new Map(SKINS.map((s) => [s.id, cardBitmap(s, Math.round(cardW * dpr), Math.round(cardH * dpr))]));
    const faceDown = backBitmap(find.rarity, Math.round(cardW * dpr), Math.round(cardH * dpr));
    const ctx = reelCanvas.getContext('2d')!;
    const travel = REEL_WINNER * step + (Math.random() - 0.5) * cardW * 0.7;
    let under = -1;
    let at = 0;
    const draw = (grow = 0): void => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, reelCanvas.width, reelCanvas.height);
      const first = Math.max(0, Math.floor((at - W / 2) / step));
      const lastCard = Math.min(REEL_LENGTH - 1, Math.ceil((at + W / 2) / step));
      for (let i = first; i <= lastCard; i++) {
        const winner = grow > 0 && i === REEL_WINNER;
        const s = winner ? 1 + 0.1 * grow : 1;
        ctx.globalAlpha = grow > 0 && !winner ? Math.max(0, 1 - 0.75 * grow) : 1;
        const x = W / 2 + i * step - at;
        ctx.drawImage(i === REEL_WINNER ? faceDown : bitmaps.get(strip[i]!.id)!, (x - (cardW * s) / 2) * dpr, (height / 2 - (cardH * s) / 2) * dpr, cardW * s * dpr, cardH * s * dpr);
      }
      ctx.globalAlpha = 1;
    };
    reelBox.hidden = false;
    clock.speed = clock.speed === FAST ? FAST : 1;
    await clock.tween(0.15, (k) => {
      reelBox.style.opacity = String(k);
      reelBox.style.transform = `translateY(-50%) scale(${0.85 + 0.15 * easeOut(k)})`;
      show.rays = 0.3 * k;
      draw();
    });
    await clock.tween(REEL_SECONDS, (k) => {
      at = travel * (1 - Math.pow(1 - k, 4));
      const now = Math.round(at / step);
      if (now !== under) {
        under = now;
        play('reelTick');
      }
      draw();
    });
    play('reelStop');
    // settle onto the winner
    const from = at;
    const home = REEL_WINNER * step;
    await clock.tween(0.18, (k) => {
      at = from + (home - from) * easeOut(k);
      draw();
    });
    kindle(find);
    await clock.tween(0.24, (k) => draw(easeBack(k)));
    // the card lifts off the strip, still face down, and the strip sinks away under it
    const fly = flyCard(find, W / 2, centreY(), cardW * 1.1);
    play('cardFlip');
    void clock.tween(0.16, (k) => {
      reelBox.style.opacity = String(1 - k);
      if (k >= 1) reelBox.hidden = true;
    });
    return fly;
  }

  // ---------------------------------------------------------- the reveal
  function tag(find: Find): string {
    return find.duplicate
      ? `<span class="vo-tag is-dup">Copy ${find.copies} ${dustImg()} +${find.dust} dust</span>
        <span class="vo-stars" data-testid="vault-result-stars">${starRow(starsOf(find.skin.id, find.copies - 1), maxStars(find.skin.id))}</span><p class="vo-next">${starLine(find.skin.id, find.copies - 1)}</p>`
      : '<span class="vo-tag is-new">New</span>';
  }

  /** A copy that reaches a star: it falls out of the light and lands in its place on the row. */
  async function landStar(card: HTMLElement, find: Find): Promise<void> {
    const line = card.querySelector<HTMLElement>('.vo-next');
    const row = card.querySelector<HTMLElement>('.vo-stars');
    if (!line || !row) return;
    const now = starsOf(find.skin.id, find.copies);
    if (now === starsOf(find.skin.id, find.copies - 1)) {
      line.textContent = starLine(find.skin.id, find.copies);
      return;
    }
    const pip = row.children[now - 1]!;
    const box = pip.getBoundingClientRect();
    const frame = node.getBoundingClientRect();
    const x = box.left - frame.left + box.width / 2;
    const y = box.top - frame.top + box.height / 2;
    const star = el('div', 'vo-star-fly', starPip(true));
    star.style.left = `${x}px`;
    star.style.top = `${y}px`;
    node.insertBefore(star, skip);
    await clock.tween(0.5, (k) => {
      const far = 1 - k * k * k;
      star.style.opacity = String(clamp01(k * 5));
      star.style.transform = `translate(-50%, -50%) translate(${-W * 0.16 * far}px, ${-H * 0.3 * far}px) rotate(${-210 * far}deg) scale(${1 + 4.2 * far})`;
    });
    star.remove();
    pip.classList.add('is-on');
    line.textContent = `Star ${now}: ${STAR_LOOK[now - 1]}`;
    line.classList.add('is-up');
    card.classList.toggle('is-gilded', now >= 4);
    sound.ui('starLand');
    if (calm || clock.skipped) return;
    fx.burst(x, y, 26, ['#ffd23f', '#fff4dc', '#ffb01f'], 300, 'star');
    fx.ring(x, y, 8, gateW * 0.36, 0.5, '#ffd23f', 8);
    animate(pip, [{ transform: 'scale(2)' }, { transform: 'scale(0.86)', offset: 0.55 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
    animate(row, [{ transform: 'none' }, { transform: 'scale(1.14)', offset: 0.35 }, { transform: 'none' }], { duration: 300 });
    animate(line, [{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240 });
  }

  async function reveal(find: Find, fly?: Fly): Promise<void> {
    const tier = tierOf(find.rarity);
    const info = SKIN_RARITY[find.rarity];
    const color = info.color;
    show.tier = tier;
    show.rarity = find.rarity;
    show.color = color;
    clock.speed = clock.speed === FAST && fly ? FAST : pace;
    content.replaceChildren();
    const card = el('div', `vo-reveal r-${find.rarity.toLowerCase()}${starsOf(find.skin.id, find.copies - 1) >= maxStars(find.skin.id) ? ' is-gilded' : ''}`);
    const pic = el('canvas', 'vo-portrait');
    pic.setAttribute('aria-hidden', 'true');
    const banner = el('p', 'vo-rarity');
    banner.append(...[...info.label.toUpperCase()].map((c) => el('span', '', c)));
    banner.setAttribute('aria-label', info.label);
    const words = el('div', 'vo-words', `<h2 data-testid="vault-result-name"></h2><p class="vo-blurb"></p>${tag(find)}`);
    words.querySelector('h2')!.textContent = find.skin.name;
    words.querySelector('p')!.textContent = find.skin.blurb;
    const figure = el('div', 'vo-figure');
    figure.append(img(art('plinth'), 'vo-plinth'), pic);
    const text = el('div', 'vo-text');
    text.append(banner, words);
    card.append(figure, text);
    card.style.visibility = 'hidden';
    content.appendChild(card);

    // where the figure really sits, so rays and sparks come from behind it
    const box = figure.getBoundingClientRect();
    const frame = node.getBoundingClientRect();
    const fxX = box.left - frame.left + box.width / 2;
    const fxY = box.top - frame.top + box.height * 0.44;
    const fromRays = show.rays;
    const fromGlow = show.glow;
    const toDim = [0.35, 0.45, 0.6, 0.72, 0.72][tier]!;
    const start = fly ? { x: fly.x, y: fly.y, s: fly.s } : null;
    const dimFrom = Number(dim.style.opacity) || 0;
    await clock.tween(fly ? 0.36 : 0.18, (k) => {
      if (fly && start) {
        const e = easeInOut(k);
        fly.put(start.x + (fxX - start.x) * e, start.y + (fxY - start.y) * e - Math.sin(k * Math.PI) * H * 0.03, start.s + (1 - start.s) * easeBack(k), Math.sin(k * Math.PI) * -7);
        fly.crack(0);
      }
      dim.style.opacity = String(dimFrom + (toDim - dimFrom) * k);
      gate.style.opacity = String(opts.forge ? 0 : 1 - 0.75 * k);
      show.rays = fromRays * (1 - k);
      show.glow = fromGlow * (1 - k);
      show.x = 0.5 + (fxX / W - 0.5) * k;
      show.y = centreY() / H + (fxY / H - centreY() / H) * k;
    });

    // the rarest finds hold their breath first
    if (fly && tier < 3) await rattle(fly, [0.16, 0.26, 0.55][tier]!, [2, 4, 7][tier]!, (k) => (show.glow = 0.6 * k));
    if (fly && tier === 4) await rattle(fly, 0.7, 8, (k) => (show.core = 0.5 * k));
    /** Edge on and gone: what it held is there in the same breath. */
    const turnOver = async (): Promise<void> => {
      if (!fly) return;
      play('cardFlip');
      const { x, y, s } = fly;
      await clock.tween(0.11, (k) => fly.put(x, y, s * (1 + 0.1 * k), 0, Math.max(0.02, 1 - k)));
      fly.node.remove();
    };
    if (tier === 4) await turnOver();
    if (tier === 3) {
      const at = fly && { x: fly.x, y: fly.y, s: fly.s };
      await clock.tween(1.1, (k) => {
        if (fly && at) {
          fly.put(at.x + Math.sin(k * 80) * 8 * k, at.y + Math.cos(k * 63) * 5 * k, at.s * (1 + 0.1 * k), Math.sin(k * 52) * 4 * k);
          fly.crack(k);
        }
        show.beam = k;
        show.glow = 0.7 * k * (0.8 + 0.2 * Math.sin(k * 30));
        if (Math.random() < 0.8) {
          fx.emit({ kind: 'ember', x: fxX + (Math.random() - 0.5) * gateW * 0.7, y: fxY + gateW * 0.45, vy: -(120 + Math.random() * 260), color: Math.random() < 0.5 ? '#ffd23f' : '#ff7a12', size: 3 + Math.random() * 6, life: 0.9 });
        }
      });
    } else if (tier === 4 && !calm) {
      // a galaxy opens: rings spin up, crystals fall into it and the hammer gathers out of the light
      cosmos ??= createCosmos(find.skin.id);
      show.rays = show.glow = show.beam = 0;
      play('vaultDoor');
      let beat = 0;
      let tick = 0;
      await clock.tween(3, (k) => {
        show.cosmos = Math.max(0.001, k);
        show.glow = 0.3 * k * k;
        show.core = 0.25 * clamp01(k * 1.4 - 0.4);
        show.rays = 0.5 * clamp01(k * 1.6 - 0.6);
        const ticks = Math.floor(k * k * 26);
        if (ticks !== tick) {
          tick = ticks;
          play('reelTick');
        }
        if (beat < 4 && k > [0.3, 0.55, 0.75, 0.9][beat]!) {
          fx.ring(fxX, fxY, Math.max(W, H) * 0.6, gateW * 0.1, 0.45, PRISM[beat * 1]!, 7);
          play('reelStop');
          beat += 1;
        }
      });
      show.core = 0;
    }
    if (cosmos) {
      show.cosmos = 1;
      show.arrived = true;
    }
    if (tier < 4) await turnOver();
    portrait = { canvas: pic, id: find.skin.id, stars: starsOf(find.skin.id, find.copies) };

    sound.ui(SOUND[find.rarity]);
    card.style.visibility = '';
    if (!calm) {
      const white = tier >= 4 ? '#ffffff' : tier === 3 ? '#fff0c0' : info.glow;
      fx.flash(white, [0.25, 0.35, 0.45, 0.7, 1.3][tier]!, [0.25, 0.4, 0.55, 0.9, 1][tier]!);
      const colours = tier === 4 ? PRISM : [color, info.glow, '#ffffff'];
      fx.burst(fxX, fxY, [14, 26, 44, 70, 110][tier]!, colours, [260, 380, 480, 620, 760][tier]!, tier === 0 ? 'spark' : 'star');
      if (tier >= 2) fx.burst(fxX, fxY, [0, 0, 46, 70, 100][tier]!, colours, 560, 'confetti', 520);
      if (tier >= 3) fx.burst(fxX, fxY, 40, tier === 4 ? PRISM : ['#ffd23f'], 520, tier === 4 ? 'streak' : 'coin', 420);
      for (let i = 0; i < [1, 1, 2, 3, 6][tier]!; i++) {
        window.setTimeout(() => {
          if (!clock.dead) fx.ring(fxX, fxY, gateW * 0.1, Math.max(W, H) * (0.4 + i * 0.09), 0.7 + i * 0.08, tier === 4 ? PRISM[i]! : i % 2 ? '#fff4dc' : color, 12);
        }, calm ? 0 : i * 130);
      }
    }
    show.beam = tier === 3 ? 0.7 : tier === 4 ? 0.55 : 0;
    const rays = [0.25, 0.55, 0.75, 0.9, 1][tier]!;
    const glow = [0.35, 0.5, 0.6, 0.7, 0.75][tier]!;
    show.shower = [0, 0.25, 0.5, 0.8, 1][tier]!;
    show.aurora = 0;
    animate(figure, [{ transform: 'scale(0.2)', opacity: 0 }, { transform: 'scale(1.14)', opacity: 1, offset: 0.6 }, { transform: 'scale(1)', opacity: 1 }], { duration: 520 + tier * 60, easing: 'cubic-bezier(.2,.8,.3,1)' });
    banner.querySelectorAll('span').forEach((letter, i) => {
      animate(letter, [{ transform: 'translateY(-40px) scale(2.4)', opacity: 0 }, { transform: 'translateY(4px) scale(0.92)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 340, delay: 160 + i * (tier >= 3 ? 70 : 28), fill: 'backwards', easing: 'ease-out' });
    });
    animate(words, [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: 380 + tier * 90, fill: 'backwards', easing: 'ease-out' });
    if (tier >= 2 && !calm) {
      const power = [0, 0, 5, 9, 14][tier]!;
      animate(node, Array.from({ length: 9 }, (_, i) => ({ transform: i === 8 || i === 0 ? 'none' : `translate(${(i % 2 ? 1 : -1) * power * (1 - i / 8)}px, ${(i % 3 - 1) * power * (1 - i / 8)}px)` })), { duration: 380 + tier * 70 });
    }
    await clock.tween(0.45 + tier * 0.18, (k) => {
      show.rays = rays * k;
      show.glow = glow * k;
      if (tier === 4) show.aurora = k;
    });
    clock.speed = 1; // a hurried show ends at an easy pace
    if (find.duplicate) await landStar(card, find);
  }

  // ---------------------------------------------------------- choices
  let choose: ((after: After) => void) | null = null;

  function offer(buttons: Array<{ cls: string; html: string; id: string; pick(): void }>): void {
    skip.hidden = true;
    hint.hidden = true;
    const row = el('div', 'vo-actions');
    for (const b of buttons) row.appendChild(button(`vo-btn ${b.cls}`, b.html, b.id, () => b.pick()));
    content.appendChild(row);
    animate(row, [{ transform: 'translateY(30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, delay: 120, fill: 'backwards' });
    row.querySelector<HTMLElement>('button:last-child')?.focus({ preventScroll: true });
  }

  function endButtons(done: (after: After) => void, won: Find | null): void {
    choose = done;
    const count: 1 | 10 = won ? 1 : 10;
    const buttons: Parameters<typeof offer>[0] = [];
    opts.seen?.();
    if (!opts.forge && opts.keys() >= count) {
      buttons.push({ cls: 'is-again', html: `${keyImg()}<span>Open ${count === 10 ? '10 more' : 'again'}</span>`, id: 'vault-again', pick: () => done({ kind: 'again', count }) });
    }
    if (won && opts.worn() !== won.skin.id) {
      buttons.push({ cls: 'is-wear', html: '<span>Wear it</span>', id: 'vault-wear-won', pick: () => done({ kind: 'wear', id: won.skin.id }) });
    }
    buttons.push({ cls: 'is-done', html: '<span>Done</span>', id: 'vault-done', pick: () => done({ kind: 'done' }) });
    offer(buttons);
  }

  // ---------------------------------------------------------- ten at once
  async function ten(): Promise<void> {
    portrait = null;
    const grid = el('div', 'vo-ten', '', 'vault-summary');
    // three, four, three on a phone and two rows of five when wide, as large as the screen allows
    const room = wide ? (H - 150) / 2 : (H - 212) / 3;
    const cardW = Math.floor(Math.min((room - 22) / 1.3, (W - (wide ? 44 : 38)) / (wide ? 5 : 4), 118));
    grid.style.setProperty('--card', `${cardW}px`);
    // plainest first, the best kept back in the middle of the table
    const rest = finds.filter((f) => f !== best).sort((a, b) => worth(a) - worth(b));
    const placed = [...rest.slice(0, wide ? 2 : 4), best, ...rest.slice(wide ? 2 : 4)];
    const title = el('h2', 'vo-ten-title', 'Your ten finds');
    title.setAttribute('role', 'status');
    let naming = 0;
    const cards = placed.map((find) => {
      const box = button(`vo-slot r-${find.rarity.toLowerCase()} is-down-face`, '', '', () => {
        if (!finished) return;
        sound.ui('tap');
        title.innerHTML = `<span></span><small class="r-${find.rarity.toLowerCase()}">${SKIN_RARITY[find.rarity].label}</small>`;
        title.firstElementChild!.textContent = find.skin.name;
        animate(title, [{ transform: 'scale(0.8)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 180 });
        window.clearTimeout(naming);
        naming = window.setTimeout(() => (title.textContent = 'Your ten finds'), 2600);
      });
      box.removeAttribute('data-testid');
      box.setAttribute('aria-label', `${find.skin.name}, ${SKIN_RARITY[find.rarity].label}, ${find.duplicate ? `${find.dust} dust` : 'new'}`);
      const turn = el('span', 'vo-turn');
      const back = el('span', 'vo-back', `${keyImg('vo-back-key')}<i class="vo-rim"></i>${cracks()}`);
      turn.append(cardNode(el('span'), find.skin, false, true), back);
      const label = el('span', `vo-slot-tag${find.duplicate ? '' : ' is-new'}`, find.duplicate ? `${dustImg()}+${find.dust}` : 'New');
      const star = starsOf(find.skin.id, find.copies);
      const up = star > starsOf(find.skin.id, find.copies - 1);
      if (up) turn.appendChild(el('span', 'vo-up', `${starPip(true)}${star}`));
      box.append(turn, label);
      return { box, turn, back, find, up };
    });
    // the wide table is two even rows; the tall one is three, four, three
    const rows = wide ? [5, 5] : [3, 4, 3];
    let next = 0;
    for (const n of rows) {
      const row = el('div', 'vo-row');
      for (let i = 0; i < n; i++) row.appendChild(cards[next++]!.box);
      grid.appendChild(row);
    }
    content.classList.add('is-ten');
    content.replaceChildren(title, grid);
    reelBox.hidden = true;
    const fromRays = show.rays;
    await clock.tween(0.3, (k) => {
      dim.style.opacity = String(0.62 * k);
      gate.style.opacity = String(1 - 0.8 * k);
      show.rays = fromRays * (1 - k);
      show.glow = 0.22 * (1 - k);
    });
    cards.forEach(({ box }, i) => {
      animate(box, [{ transform: 'translateY(-60px) scale(0.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, delay: clock.skipped ? 0 : i * 45, fill: 'backwards', easing: 'cubic-bezier(.3,1.4,.5,1)' });
    });
    await clock.tween(0.62);
    const frame = node.getBoundingClientRect();
    // read once: nothing on the table moves from its place while the cards turn
    const spots = new Map(cards.map((c) => {
      const at = c.turn.getBoundingClientRect();
      return [c, { x: at.left - frame.left + at.width / 2, y: at.top - frame.top + at.height / 2 }] as const;
    }));
    const open = async (card: (typeof cards)[number]): Promise<void> => {
      const { box, turn, back, find, up } = card;
      const tier = tierOf(find.rarity);
      const { x, y } = spots.get(card)!;
      const rim = back.querySelector<HTMLElement>('.vo-rim')!;
      const lines = back.querySelector<SVGElement>('.vo-cracks')!;
      const quick = !clock.skipped;
      // the rim says it first, in its own colour
      await clock.tween([0.08, 0.13, 0.2, 0.28, 0.34][tier]!, (k) => (rim.style.opacity = String(k)));
      if (tier >= 2) {
        play('reelStop');
        await clock.tween(0.34 + tier * 0.06, (k) => {
          lines.style.opacity = String(clamp01(k * 1.4));
          turn.style.transform = `translate(${Math.sin(k * 40) * 4 * k}px, ${Math.cos(k * 33) * 2 * k}px) rotate(${Math.sin(k * 28) * 3.5 * k}deg) scale(${1 + 0.1 * k})`;
        });
      }
      play('cardFlip');
      await clock.tween(0.09, (k) => (turn.style.transform = `perspective(420px) rotateY(${90 * k}deg) scale(${1 + 0.08 * k})`));
      box.classList.remove('is-down-face');
      await clock.tween(0.13, (k) => (turn.style.transform = k < 1 ? `perspective(420px) rotateY(${-90 * (1 - easeOut(k))}deg) scale(${1.08 - 0.08 * k})` : ''));
      if (!quick) return;
      if (tier >= 1) {
        fx.burst(x, y, 6 + tier * 9, tier === 4 ? PRISM : [SKIN_RARITY[find.rarity].color, '#fff4dc'], 140 + tier * 70, 'star');
        fx.ring(x, y, cardW * 0.4, cardW * (0.95 + tier * 0.3), 0.5, SKIN_RARITY[find.rarity].color, 6);
      }
      if (up) {
        play('starLand');
        fx.burst(x + cardW * 0.34, y - cardW * 0.5, 10, ['#ffd23f', '#fff4dc'], 170, 'star');
      }
      await clock.tween([0.03, 0.08, 0.26, 0.4, 0.5][tier]!);
    };
    const finest = cards.find((c) => c.find === best)!;
    for (const card of cards.filter((c) => c !== finest).sort((a, b) => worth(a.find) - worth(b.find))) await open(card);
    // the last one never turns over on the table: it rises and opens into its own moment, once
    if (!clock.skipped && !calm) {
      const { x, y } = spots.get(finest)!;
      await clock.tween(0.3);
      play('sealStep');
      const fly = flyCard(best, x, y, cardW);
      finest.turn.style.visibility = 'hidden';
      kindle(best);
      show.rays = 0;
      show.glow = 0;
      const { s: from } = fly;
      await clock.tween(0.42, (k) => {
        const e = easeInOut(k);
        fly.put(x + (W / 2 - x) * e, y + (centreY() - y) * e, from + (0.92 - from) * easeBack(k), Math.sin(k * Math.PI) * 8);
        grid.style.opacity = String(1 - e);
        title.style.opacity = String(1 - e);
        show.rays = 0.4 * k;
      });
      content.classList.remove('is-ten');
      await reveal(best, fly);
      await new Promise<void>((resume) => {
        offer([{ cls: 'is-done', html: '<span>See all ten</span>', id: 'vault-see-all', pick: resume }]);
        continueShow = resume;
      });
      continueShow = null;
      portrait = null;
      cosmos = null;
      show.rays = show.glow = show.beam = show.shower = show.aurora = show.stars = show.cosmos = 0;
      finest.turn.style.visibility = '';
      grid.style.opacity = title.style.opacity = '';
      content.classList.add('is-ten');
      content.replaceChildren(title, grid);
      animate(grid, [{ transform: 'scale(0.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240 });
    } else {
      sound.ui(SOUND[best.rarity]);
    }
    for (const { box } of cards) box.classList.remove('is-down-face');
    finest.box.classList.add('is-finest');
    dim.style.opacity = '0.7';
    const dust = finds.reduce((sum, f) => sum + f.dust, 0);
    const fresh = finds.filter((f) => !f.duplicate).length;
    const risen = cards.filter((c) => c.up).length;
    content.appendChild(el('p', 'vo-total', `<b>${fresh} new${risen ? `, ${risen} ${risen === 1 ? 'star' : 'stars'} earned` : ''}</b>${dust ? ` <span>${dustImg()} +${dust} dust</span>` : ''}`));
  }

  // ---------------------------------------------------------- forging
  async function forge(find: Find): Promise<void> {
    shape = silhouette(find.skin.id, SKIN_RARITY[find.rarity].glow, '#ffcf4a'); // molten gold
    gate.style.opacity = '0';
    show.y = centreY() / H;
    play('forge');
    let blows = 0;
    await clock.tween(2.2, (k) => {
      dim.style.opacity = String(0.66 * clamp01(k * 4));
      show.forge = Math.max(0.001, k);
      if (blows < 3 && k > [0.3, 0.55, 0.8][blows]!) {
        blows += 1;
        play('mineHit');
        play('reelStop');
        fx.flash('#ffd27a', 0.22, 0.2 + blows * 0.08);
        fx.ring(W / 2, centreY(), gateW * 0.12, gateW * (0.4 + blows * 0.12), 0.45, '#ffd23f', 9);
        fx.burst(W / 2, centreY() + gateW * 0.2, 14 + blows * 8, ['#fff4dc', '#ffd23f', '#ff7a12'], 420, 'spark', 620);
      }
    });
    kindle(find);
    await clock.tween(0.2, (k) => (show.forge = Math.max(0, 1 - k)));
  }

  // ---------------------------------------------------------- run
  let continueShow: (() => void) | null = null;
  let finished = false;

  const urls = [art('door'), art('surround'), art('dial'), art('wheel'), art('keyhole'), art('keybow'), art('key'), art('plinth'), art('room'),
    ...SKIN_RARITIES.map((r) => art(`frame-${r.toLowerCase()}`)), ...SKINS.map((s) => skinPic(s.id)),
    ...(best.rarity === 'CELESTIAL' ? cosmosAssets() : [])];

  const done = new Promise<After>((resolve) => {
    const settle = (after: After): void => {
      choose = null;
      resolve(after);
    };
    void (async () => {
      gate.style.opacity = '0';
      // decode first, so no frame of the show waits for a picture
      await Promise.race([decodeAll(urls), new Promise((r) => window.setTimeout(r, 700))]);
      last = performance.now();
      if (!calm && best.rarity === 'CELESTIAL') cosmos = createCosmos(best.skin.id);
      if (calm) {
        clock.skipped = true;
        gate.style.opacity = opts.forge ? '0' : '0.2';
        dim.style.opacity = '0.7';
      } else if (opts.forge) {
        await forge(finds[0]!);
      } else {
        clock.speed = Math.max(clock.speed, pace);
        await unlock();
        await swing();
      }
      if (finds.length === 1) {
        let fly: Fly | undefined;
        if (!calm && !opts.forge) fly = opts.brief ? flyCard(finds[0]!, W / 2, centreY(), gateW * 0.12) : await reel(finds[0]!);
        await reveal(finds[0]!, fly);
        finished = true;
        endButtons(settle, finds[0]!);
      } else {
        await ten();
        finished = true;
        endButtons(settle, null);
      }
    })();
  });

  // asked for now, so the living portrait has every part of it decoded when its moment comes
  const primer = document.createElement('canvas').getContext('2d');
  if (primer) paintSkin(primer, best.skin.id, 0, 0, 8, 0);

  return {
    node,
    done,
    escape() {
      if (continueShow) continueShow();
      else if (finished) choose?.({ kind: 'done' });
      else if (!skip.hidden) clock.skip();
    },
    close() {
      clock.kill();
      cancelAnimationFrame(raf);
      window.clearTimeout(skipTimer);
      window.removeEventListener('resize', onResize);
      node.remove();
    },
  };
}
