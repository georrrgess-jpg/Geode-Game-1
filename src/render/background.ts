/** What stands behind the geode: the place and the era's bench in it, the gold of Gold Fever and hidden delights. */
import type { BackgroundView, Layout, SecretId } from '../shared/types';
import type { Stage } from '../shared/layout';
import { type Ctx, type Geo, clamp, glow, makeCanvas, rng, shadow, sparkle } from './bgPaint';
import { GLASS_ASPECT } from './bgArt';
import { MARK_POKE } from './bgAmbient';
import { BUTTERFLY_TIME, CatVisits, drawButterfly, drawCat } from './bgCritters';
import { landmarkRight, placeArtMissing, placeArtReady, placeLook, requestPlaceArt } from './bgPlace';
import { Scene, type LampState } from './bgScene';
import { blit, shellName } from './geodeSprites';
import { rehearse } from './rehearse';
import { preloadSprites, sprite } from './sprites';

export interface BackgroundArt {
  /**
   * Paint one part of the first room, ahead of the first draw(). True once it stands complete; until
   * then call again. Waits (false) for pictures that are still on their way.
   */
  prepare(stage: Stage, view: BackgroundView, layout: Layout): boolean;
  /** Paint the whole canvas (the full shell, behind the HUD): workshop era and props. */
  draw(ctx: CanvasRenderingContext2D, stage: Stage, view: BackgroundView, layout: Layout): void;
  /** Gold Fever: turn a picture draw() has made gold for good, in GILD_STEPS calls. */
  gild(ctx: CanvasRenderingContext2D, step: number): void;
  /** And what moves over it. `mix` is 0..1 as the fever comes and goes. */
  glitter(ctx: CanvasRenderingContext2D, time: number, mix: number): void;
  /** Which hidden spot (lamp, window, cat) is under the point, if any is currently pokeable. */
  hitTest(x: number, y: number, stage: Stage, view: BackgroundView): SecretId | null;
  /** Play that spot's reaction animation. */
  /** True when the scene answers all by itself, so no other sparks are needed. */
  poke(id: SecretId, time: number): boolean;
}

const CROSSFADE = 1.2;
/** Going to another place: the old one slides off while the new one slides in. */
const TRAVEL = 0.7;
const TRAVEL_CALM = 0.3;
const SLIDE = 0.12;
/** A place's picture arriving over its plain colours. */
const ARRIVE = 0.4;
/** A picture that is only being decoded is worth this short wait before setting off. */
const DECODE_WAIT = 0.1;
/** And so are the pieces of a new workshop. */
const PIECES_WAIT = 1.5;
/** When, on the way, the landmark catches the light to greet the player. */
const GREET = 0.62;
/** How far behind the rock's middle the bench begins, in radii: closer out of doors, to show more ground. */
const ROOM_DEPTH = 0.56;
const PLACE_DEPTH = 0.36;
const eraIndex = (era: number): number => clamp(Math.round(era) || 0, 0, 5);

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** One camera for every era: the same window, shelf, bench plane and work mat. */
export function stageGeo(stage: Stage, layout: Layout, outdoors: boolean): Geo {
  const { geode, benchY, bar } = stage;
  const r = geode.r;
  const s = clamp(r / 97.5, 0.7, 1.45);
  const top = stage.y;
  const winH = clamp(clamp(r * 1.22, 76, layout.width * 0.33) * GLASS_ASPECT, 90, stage.h * 0.32);
  const winW = winH / GLASS_ASPECT;
  const winY = Math.max(stage.window.y - winH / 2, top + 58 * s);
  const win = { x: stage.window.x - winW / 2, y: winY, w: winW, h: winH };
  const backY = benchY - r * (outdoors ? PLACE_DEPTH : ROOM_DEPTH);
  const frontY = Math.min(benchY + r * 0.4, bar.y - 14);
  const lipH = clamp(bar.y - frontY - 6, 5, 13 * s);
  // On a wide, short shell the shelf moves out past the hammer instead of hiding behind the geode.
  const wide = layout.width > stage.h * 1.6;
  const x0 = Math.max(win.x + win.w + 15 * s, wide ? geode.x + r * 2.5 : geode.x - r * 0.14);
  const x1 = clamp(stage.lamp.x - stage.lamp.r - 6 * s, x0 + 84 * s, x0 + 170 * s);
  // Out of doors there is no wall for it: behind the rock it stands on the bench like a rack, since
  // cords running down to a hidden shelf would look as if the rock itself hung from them.
  const rack = 50 * s;
  const shelf = outdoors && !wide
    ? { x0: geode.x - rack, x1: geode.x + rack, y: backY, rack: true }
    : { x0, x1, y: Math.max(top + stage.h * 0.25, top + 134 * s) };
  const wainH = clamp(backY - (win.y + win.h) - 16 * s, 22 * s, 58 * s);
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
    lipH,
    win,
    // Hung a little above its tap spot so the resting hammer does not cover it.
    lamp: { x: stage.lamp.x, y: stage.lamp.y - 22 * s, r: stage.lamp.r },
    shelf,
    wainY: backY - wainH,
    mat: {
      cx: geode.x, half: Math.min(layout.width * 0.4, r * 1.22),
      y0: Math.max(backY + 8 * s, benchY - r * 0.3), y1: frontY - 5 * s,
    },
    bar,
  };
}

/** How far each era's shelf reaches below its top, in shelf widths: the first is a plank with stub legs. */
const SHELF_LEGS = [0.15, 0.27, 0.27, 0.27, 0.27, 0.27];

/** Stand the shelf of this era on the bench, where it is used as a rack, or hang it on the side without the landmark. */
function withRack(g: Geo, era: number, tier: number): Geo {
  const { shelf } = g;
  if (!shelf.rack && landmarkRight(tier)) return { ...g, shelf: { ...shelf, x0: g.W - shelf.x1, x1: g.W - shelf.x0 } };
  return shelf.rack ? { ...g, shelf: { ...shelf, y: g.backY - (shelf.x1 - shelf.x0) * SHELF_LEGS[era]! } } : g;
}

// ---------------------------------------------------------------- Gold Fever

interface FeverArt {
  key: string;
  burst: HTMLCanvasElement;
  edge: HTMLCanvasElement;
  dot: HTMLCanvasElement;
  halo: HTMLCanvasElement;
  /** Colour of the grade over the whole stage. */
  wash: string;
}

/** Today's gold with some of the place's own light in it. */
function tinge(gold: readonly [number, number, number], light: string | null): string {
  if (!light) return gold.join();
  const own = light.split(',').map(Number);
  return gold.map((v, i) => Math.round(v * 0.72 + own[i]! * 0.28)).join();
}

const feverKey = (g: Geo, where: number): string => `${g.W}x${g.H}:${g.r}:${g.gy}:${where}`;

function buildFever(g: Geo, where: number): FeverArt {
  const light = where ? placeLook(where).light : null;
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
  v.addColorStop(0, `rgba(${tinge([255, 170, 20], light)},0)`);
  v.addColorStop(0.55, `rgba(${tinge([255, 160, 20], light)},0.34)`);
  v.addColorStop(1, `rgba(${tinge([255, 200, 40], light)},0.85)`);
  e.fillStyle = v;
  e.fillRect(-g.W / 2, -g.gy, g.W, g.H);
  const [dot, d] = makeCanvas(32, 32, 1);
  glow(d, 16, 16, 16, '255,210,80', 1);
  sparkle(d, 16, 16, 13, '#fff6c8');
  const [halo, h] = makeCanvas(128, 128, 1);
  glow(h, 64, 64, 64, '255,205,70', 1);
  return { key: feverKey(g, where), burst, edge, dot, halo, wash: `rgb(${tinge([228, 138, 0], light)})` };
}

/** How many calls of gild() turn a room gold. */
export const GILD_STEPS = 3;

/** The still part of the fever, laid over a finished picture of the room: a whole-screen layer a call. */
function gildStep(ctx: Ctx, g: Geo, art: FeverArt, step: number): void {
  ctx.save();
  if (step === 0) {
    ctx.fillStyle = art.wash;
    ctx.globalAlpha = 0.26;
    ctx.fillRect(0, 0, g.W, g.H);
    ctx.fillStyle = '#7A2500';
    ctx.globalAlpha = 0.2;
    ctx.fillRect(0, g.top, g.W, g.bottom - g.top);
  } else if (step === 1) {
    const R = g.r * 3;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.76;
    ctx.drawImage(art.burst, g.cx - R, g.gy - R, R * 2, R * 2);
  } else {
    const halo = g.r * 2.1;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.7;
    ctx.drawImage(art.halo, g.cx - halo, g.gy - halo, halo * 2, halo * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.77;
    ctx.drawImage(art.edge, 0, 0, g.W, g.H);
  }
  ctx.restore();
}

/** Rising gold glitter: the one part of the fever that moves over the still gold room. */
function drawGlitter(ctx: Ctx, g: Geo, art: FeverArt, t: number, mix: number, calm: boolean): void {
  const s = g.s;
  const tm = calm ? t * 0.3 : t;
  const was = ctx.globalAlpha;
  const span = g.bottom - g.top;
  for (let i = 0; i < 30; i++) {
    const [speed, side, from, big] = GLITTER[i]!;
    const x0 = i % 3 === 0 ? side * g.W : (side < 0.5 ? side * 0.56 : 0.72 + (side - 0.5) * 0.56) * g.W;
    const k = (tm * speed + from) % 1;
    const size = big * s * (0.65 + 0.35 * Math.sin(tm * 9 + i));
    ctx.globalAlpha = was * mix * Math.min(1, Math.min(k, 1 - k) * 5);
    ctx.drawImage(art.dot, x0 + Math.sin(tm * 2 + i) * 9 * s - size / 2, g.bottom - k * span - size / 2, size, size);
  }
  ctx.globalAlpha = was;
}

const roll = rng(777);
/** Speed, where across, where it starts and size of each speck. */
const GLITTER = Array.from({ length: 30 }, () => [0.14 + roll() * 0.26, roll(), roll(), 11 + roll() * 17] as const);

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

/**
 * A still scene moved sideways above the bench line. The strip it leaves open is filled with its own
 * mirrored edge, so no seam shows. The bench itself stays put: it is the world that goes by.
 */
function drawSlid(ctx: Ctx, img: HTMLCanvasElement, g: Geo, dx: number): void {
  if (Math.abs(dx) < 0.5) {
    ctx.drawImage(img, 0, 0, g.W, g.H);
    return;
  }
  const kx = img.width / g.W;
  const ky = img.height / g.H;
  const h = g.backY;
  ctx.drawImage(img, 0, h * ky, img.width, img.height - h * ky, 0, h, g.W, g.H - h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, g.W, h);
  ctx.clip();
  ctx.drawImage(img, 0, 0, img.width, h * ky, dx, 0, g.W, h);
  const gap = Math.abs(dx) + 1;
  const edge = dx > 0 ? 0 : g.W - gap;
  ctx.translate(dx > 0 ? gap - 0.5 : g.W - gap + 0.5, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(img, edge * kx, 0, gap * kx, h * ky, dx > 0 ? 0 : -gap, 0, gap, h);
  ctx.restore();
}

// ---------------------------------------------------------------- facade

interface Move {
  kind: 'era' | 'travel' | 'arrive';
  from: HTMLCanvasElement;
  at: number;
  time: number;
}

export function createBackground(): BackgroundArt {
  let scene: Scene | null = null;
  let sceneKey = '';
  /** The place the scene was made for, even when its picture is missing and the room stands in. */
  let scenePlace = 0;
  let move: Move | null = null;
  /** The scene to go to, painted a part a frame while the old one stays on show: all at once would stall. */
  let next: { scene: Scene; kind: Move['kind']; place: number } | null = null;
  /** The very first room, painted a part at a time under the title. */
  let first: { scene: Scene; key: string; place: number } | null = null;
  /** When the wait for a decode began, or null. */
  let waiting: number | null = null;
  let fever: FeverArt | null = null;
  let lastTime = 0;
  let lampPoke: number | null = null;
  let markPoke = -99;
  /** The landmark lights up by itself, because the player has just arrived. */
  let greeting = false;
  /** When the bench last set off for another place. */
  let movedAt = -99;
  let flights: Array<{ at: number; variant: number }> = [];
  let flightCount = 0;
  const cat = new CatVisits();
  /** The workshop pieces of an era, once asked for: true when they can be drawn. The walls and windows of the other eras stay packed. */
  const pieces = new Map<string, boolean>();
  const piecesIn = (era: number, where: number): boolean => {
    const key = `${era}|${where ? 1 : 0}`;
    const known = pieces.get(key);
    if (known !== undefined) return known;
    pieces.set(key, false);
    const own = where ? ['shelf', 'bench', 'plinth', 'props', 'lamp'] : ['wall', 'window', 'view', 'shelf', 'bench', 'plinth', 'props', 'lamp'];
    const any = where ? ['scraps', 'cat-'] : ['scraps', 'cat-', 'ivy', 'sparrow', 'wing', 'drop'];
    void preloadSprites(...own.map((n) => `workshop/${n}-${era}`), ...any.map((n) => `workshop/${n}`)).then(() => pieces.set(key, true));
    return false;
  };
  const calm = reducedMotion();
  const lampState: LampState = { poked: null, calm };

  // Geometry only changes with the layout: keep both cameras until it does.
  let geoStage: Stage | null = null;
  let geoKey = '';
  let roomGeo: Geo | null = null;
  let placeGeo: Geo | null = null;

  const catScale = (stage: Stage): number =>
    clamp((stage.y + stage.h - (stage.bar.y + stage.bar.h)) / 66, 0.7, clamp(stage.geode.r / 97.5, 0.82, 1.3));

  const measure = (stage: Stage, layout: Layout): void => {
    if (stage === geoStage) return;
    geoStage = stage;
    geoKey = [layout.width, layout.height, layout.dpr, layout.safeTop, layout.safeBottom].join();
    roomGeo = stageGeo(stage, layout, false);
    placeGeo = stageGeo(stage, layout, true);
  };

  const make = (era: number, where: number, layout: Layout, staged: boolean): Scene =>
    new Scene(where ? withRack(placeGeo!, era, where) : roomGeo!, era, layout.dpr, where, staged);

  /** Put a finished scene on show, moving there from the one before it, if any. */
  const setOff = (made: Scene, kind: Move['kind'] | null, place: number, time: number, layout: Layout): void => {
    let from: HTMLCanvasElement | null = null;
    if (scene && kind === 'era') {
      const [c, sctx] = makeCanvas(layout.width, layout.height, layout.dpr);
      scene.draw(sctx, time, lampState);
      from = c;
    } else if (scene && kind) from = scene.picture;
    const seconds = kind === 'era' ? CROSSFADE : kind === 'arrive' ? ARRIVE : calm ? TRAVEL_CALM : TRAVEL;
    move = from && kind ? { kind, from, at: time, time: seconds } : null;
    if (kind === 'travel') {
      movedAt = time;
      if (!calm && placeArtReady(place)) {
        markPoke = time + TRAVEL * GREET;
        greeting = true;
      }
    }
    scene = made;
    sceneKey = geoKey;
    scenePlace = place;
    waiting = null;
    next = first = null;
  };

  /** The gold for the room on show. */
  const feverArt = (now: Scene): FeverArt => {
    if (!fever || fever.key !== feverKey(now.geo, now.where)) fever = buildFever(now.geo, now.where);
    return fever;
  };
  rehearse('gold room', () => {
    if (scene) feverArt(scene);
  });

  return {
    prepare(stage, view, layout) {
      const era = eraIndex(view.era);
      const place = Math.max(1, Math.round(view.place) || 1);
      measure(stage, layout);
      if (scene && sceneKey === geoKey && scenePlace === place && scene.era === era) return true;
      requestPlaceArt(place);
      const missing = placeArtMissing(place);
      const where = missing ? 0 : place;
      if (!piecesIn(era, where) || (!missing && !placeArtReady(place))) return false;
      if (!first || first.key !== geoKey || first.place !== place || first.scene.era !== era || first.scene.where !== where) {
        first = { scene: make(era, where, layout, true), key: geoKey, place };
        return false;
      }
      if (!first.scene.build()) return false;
      setOff(first.scene, null, place, view.time, layout);
      return true;
    },

    draw(ctx, stage, view, layout) {
      const era = eraIndex(view.era);
      const place = Math.max(1, Math.round(view.place) || 1);
      const time = view.time;
      measure(stage, layout);
      requestPlaceArt(place);
      const rewound = time < lastTime - 1;
      lastTime = time;
      if (rewound) {
        lampPoke = null;
        markPoke = movedAt = -99;
        flights = [];
        move = null;
        waiting = null;
      }
      lampState.poked = lampPoke === null ? null : time - lampPoke;
      lampState.moved = time - movedAt;
      if (move && time - move.at >= move.time) move = null;

      const where = placeArtMissing(place) ? 0 : place;
      const furnished = piecesIn(era, where);
      if (!scene || sceneKey !== geoKey || rewound) {
        // what was painted under the title is finished in one go should Play come early
        const begun = first && first.key === geoKey && first.place === place && first.scene.era === era && first.scene.where === where ? first.scene : null;
        if (begun) while (!begun.build());
        setOff(begun ?? make(era, where, layout, false), null, place, time, layout);
      }
      else {
        // Behind the clouds of a trip the next place is painted already, and waits until they part.
        const goal = scenePlace === place && view.bound ? view.bound : place;
        const early = goal !== place;
        if (early) requestPlaceArt(goal);
        const there = !early ? where : placeArtMissing(goal) ? 0 : goal;
        const kind = scenePlace !== goal ? 'travel'
          : scene.era !== era ? 'era'
            : !move && (scene.where !== where || scene.outdated()) ? 'arrive' : null;
        if (next && (!kind || next.place !== goal || next.scene.era !== era || next.scene.where !== there)) next = null;
        if (!kind || early) waiting = null;
        if (next) {
          if (next.scene.build() && !early) setOff(next.scene, next.kind, place, time, layout);
        } else if (early) {
          if (there && placeArtReady(goal) && piecesIn(era, there)) next = { scene: make(era, there, layout, true), kind: 'travel', place: goal };
        } else if (kind) {
          // a picture that only needs decoding is nearly here: do not set off towards bare colours
          waiting ??= time;
          const here = kind !== 'travel' || !where || placeArtReady(place) || time - waiting >= DECODE_WAIT;
          if (here && (furnished || time - waiting >= PIECES_WAIT)) {
            next = { scene: make(era, where, layout, true), kind, place };
          }
        }
      }

      const now = scene!;
      const geo = now.geo;
      const p = move ? clamp((time - move.at) / move.time, 0, 1) : 1;
      const out = 1 - (1 - p) * (1 - p) * (1 - p);
      if (move && move.kind !== 'era') {
        // Lay the two still pictures over each other, then let the one bench come alive on top.
        const slide = move.kind === 'travel' && !calm ? SLIDE * geo.W : 0;
        if (now.where) {
          now.refresh();
          drawSlid(ctx, now.picture, geo, slide * (1 - out));
        } else now.draw(ctx, time, lampState);
        ctx.save();
        // the old place is still there while it starts to move
        ctx.globalAlpha *= 1 - p * p * (3 - 2 * p);
        drawSlid(ctx, move.from, geo, -slide * out);
        ctx.restore();
        if (now.where) now.live(ctx, time, lampState, p, !!layout.lean);
      } else if (now.where) {
        now.show(ctx, time, lampState, !!layout.lean);
        now.live(ctx, time, lampState, 1, !!layout.lean);
      } else now.draw(ctx, time, lampState);

      if (move && move.kind === 'era') {
        ctx.save();
        ctx.globalAlpha *= 1 - p * p * (3 - 2 * p);
        ctx.drawImage(move.from, 0, 0, layout.width, layout.height);
        ctx.restore();
        drawUpgradeSweep(ctx, geo, p, calm);
      }

      if (now.where) {
        if (time - markPoke < MARK_POKE) now.answer(ctx, time - markPoke, calm, greeting);
      } else if (flights.length) {
        flights = flights.filter((f) => time - f.at < BUTTERFLY_TIME);
        for (const f of flights) {
          const age = time - f.at;
          if (age < 0.5) {
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            glow(ctx, stage.window.x, stage.window.y, geo.win.w * 0.8, '255,246,200', 0.6 * (1 - age / 0.5));
            ctx.restore();
          }
          // A small friend follows the first one across.
          drawButterfly(ctx, geo.win, geo.s * 0.6, age - 0.5, f.variant + 2);
          drawButterfly(ctx, geo.win, geo.s, age, f.variant);
        }
      }

      cat.tick(time);
      const rise = cat.rise(time);
      if (rise > 0) {
        // Sits a little proud of the dock so the basket shows, and stays clear of the screen edge.
        const k = catScale(stage);
        const x = Math.min(stage.cat.x, geo.W - 39 * k);
        drawCat(ctx, x, stage.cat.y + 7 * k, k, rise, time, cat.since(time), era, cat.age(time));
      }
    },

    gild(ctx, step) {
      if (scene) gildStep(ctx, scene.geo, feverArt(scene), step);
    },

    glitter(ctx, time, mix) {
      if (scene && mix > 0) drawGlitter(ctx, scene.geo, feverArt(scene), time, mix, calm);
    },

    hitTest(x, y, stage, view) {
      const inside = (c: { x: number; y: number; r: number }, pad: number): boolean =>
        Math.hypot(x - c.x, y - c.y) <= c.r + pad;
      cat.tick(view.time);
      if (cat.rise(view.time) > 0.5 && inside(stage.cat, 8)) return 'cat';
      if (inside(stage.lamp, 6)) return 'lamp';
      if (!scene?.where) return inside(stage.window, 4) ? 'window' : null;
      // out of doors the landmark is what answers: its own spot counts, clear of the rock
      return !inside(stage.geode, 0) && inside(scene.landmark(), 0) ? 'window' : null;
    },

    poke(id, time) {
      if (id === 'lamp') lampPoke = time;
      else if (id === 'window') {
        markPoke = time;
        greeting = false;
        if (scene?.where) return true;
        if (flights.length >= 3) flights.shift();
        flights.push({ at: time, variant: flightCount++ });
      } else if (id === 'cat') cat.poke(time);
      return false;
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
  const winH = h * 0.37;
  const win = { x: w * 0.18 - winH / GLASS_ASPECT / 2, y: h * 0.17, w: winH / GLASS_ASPECT, h: winH };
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
    frontY: h * 0.86,
    lipH: 10 * s,
    win,
    lamp: { x: w * 0.85, y: h * 0.25, r: h * 0.1 },
    shelf: { x0: w * 0.37, x1: w * 0.69, y: h * 0.33 },
    wainY: h * 0.54,
    mat: { cx: w / 2, half: r * 1.7, y0: h * 0.69, y1: h * 0.84 },
    bar: null,
  };
}

/** A little geode on the thumbnail bench, finer stone for each workshop. */
function previewGeode(ctx: Ctx, g: Geo, era: number): void {
  const { cx, gy, r } = g;
  const img = sprite(shellName(era + 2, 'RARE', false));
  if (!img) return;
  shadow(ctx, cx + r * 0.1, gy + r * 0.86, r * 1.05, r * 0.24, 0.45);
  ctx.save();
  ctx.translate(cx, gy);
  blit(ctx, img, r * 1.08);
  ctx.restore();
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
  previewGeode(ctx, scene.geo, idx);
  ctx.restore();
}
