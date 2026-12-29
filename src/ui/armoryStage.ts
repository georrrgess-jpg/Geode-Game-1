/**
 * The stage of the hammer room: a deep room with a pool of light, and on its stand the hammer the player looks at, bare or in
 * a skin. A finger turns it, a swipe takes the next one, "Try" strikes a small rock right there. One live canvas for both parts of the page.
 */
import { drawHammerPreview } from '../render/hammerRenderer';
import { ROOM } from '../render/hammerSheets';
import { sprite } from '../render/sprites';
import type { HammerVisual } from '../shared/types';
import { drawSkinStanding, skinImageUrl } from '../vault/skinArt';
import { SKIN_BOUNDS } from '../vault/skinBounds';
import { createTryOut } from '../vault/tryOut';
import { load } from '../vault/uiArt';
import { clamp01, easeOut, glow, sparkle } from './art';
import { animate, el, reducedMotion, setClass } from './dom';
import type { SheetContext } from './drawers';
import {
  allHere, createStandArt, crownOf, drawStand, drawStanding, FRAME_TALL, onItsWay, roomReady, STAND_LOW, TURN_LEAST, TURN_MOST, turns,
} from './hammerStand';

/** What stands on the stage. */
export interface Held {
  visual: HammerVisual;
  /** Forge steps to show on it. */
  step: number;
  /** The skin over it, or null for the hammer itself. */
  skin: string | null;
  stars: number;
  /** The colour of the light it stands in. */
  light: string;
  /** Its rarity as a class, `r-epic`, or '' for a bare hammer. */
  rank: string;
}

export interface ArmoryStage {
  node: HTMLElement;
  /** `side`: where the old one leaves to. `hard`: it is taken in the hand and lands as a blow. */
  set(held: Held, side: number, hard: boolean): void;
  /** Resolves when the blows are over or were cut short. */
  tryIt(quick: boolean): Promise<void>;
  stop(): void;
  readonly playing: boolean;
  /** Fetch these ahead: the next ones to be looked at. */
  ahead(visuals: HammerVisual[]): void;
}

/** The picture of a sheet is 512 high and shown at about 230: more pixels than this would add nothing. */
const STAGE_DPR = 2;
/** A finger turns it this many degrees a pixel; let go, it swings back in this long. */
const PER_PX = 0.45;
const BACK_S = 0.42;
/** A swipe: this far, in less than this. Slower than that it is a turn. */
const SWIPE_PX = 60;
const SWIPE_MS = 400;
/** Degrees it turns by itself. With forged parts less: those were rendered from the front only. */
const SWAY = 6;
const SWAY_FORGED = 2;
/** A still leans this much, in radians, for a degree a sheet would turn. */
const LEAN = 0.0022;
/** The old hammer leaves, the new one lands. */
const OUT_S = 0.2;
const IN_S = 0.24;
const STRIKE_S = 0.3;
/** Nothing comes closer to the upper edge than this. */
const EDGE_PX = 3;
/** The page comes up whole; for pictures that do not arrive it does not wait longer than this. */
const WHOLE_MS = 1500;
/** Two motes of dust a second, each in the light this long. */
const DUST = 10;
const DUST_S = 5;

interface StageBox { cx: number; notch: number; tall: number; mid: number; floor: number }
function stageBox(w: number, h: number): StageBox {
  const under = Math.max(4, h * 0.025);
  const over = Math.max(12, h * 0.07);
  const tall = Math.max(1, Math.min((h - under - over) / (FRAME_TALL + STAND_LOW), w * 0.98));
  // where there is height to spare the hammer keeps to the middle
  const base = h - under - Math.max(0, h - under - over - tall * (FRAME_TALL + STAND_LOW)) * 0.4;
  const notch = base - tall * STAND_LOW;
  return { cx: w / 2, notch, tall, mid: notch - tall * 0.6, floor: base - tall * STAND_LOW * 0.42 };
}

/** Where the rug lies in the picture of the room, as a share of its height. */
const RUG = 0.71;
/** The same in the picture of the stage, which is wide instead of high. */
const HALL_RUG = 0.815;
/** The far and the near picture are this much larger than the stage on each side: they shift when the hammer turns. */
const SLACK = 8;

/** One picture laid over the stage so that its rug lies under the stand. */
function layRoom(c: CanvasRenderingContext2D, pic: HTMLImageElement, rug: number, w: number, h: number): void {
  const { cx, floor } = stageBox(w - SLACK * 2, h);
  const at = cx + SLACK;
  // cropped from the sides and above, never at the stand
  const k = Math.max(w / pic.naturalWidth, floor / (pic.naturalHeight * rug), (h - floor) / (pic.naturalHeight * (1 - rug)));
  c.imageSmoothingQuality = 'high';
  c.drawImage(pic, at - (pic.naturalWidth * k) / 2, floor - pic.naturalHeight * k * rug, pic.naturalWidth * k, pic.naturalHeight * k);
}

/** One curtain, at its own edge of the stage however wide that is. */
const paintCurtain = (side: -1 | 1) => (c: CanvasRenderingContext2D, w: number, h: number): void => {
  const pic = sprite(ROOM.front);
  if (!pic) return;
  const half = pic.naturalWidth / 2;
  const wide = half * (h / pic.naturalHeight) * 1.04;
  // the canvas is half as wide as the stage; the cloth hangs a little over its edge
  const out = Math.min(16, w * 0.07);
  c.imageSmoothingQuality = 'high';
  c.drawImage(pic, side < 0 ? 0 : half, 0, half, pic.naturalHeight, side < 0 ? -out : w - wide + out, -h * 0.02, wide, h * 1.04);
};

/** The room and its lamp: painted once for each size. */
function paintRoom(c: CanvasRenderingContext2D, w: number, h: number): void {
  const { cx, tall, mid } = stageBox(w - SLACK * 2, h);
  const hall = sprite(ROOM.hall);
  const room = hall ?? sprite(ROOM.room);
  if (!room) return;
  layRoom(c, room, hall ? HALL_RUG : RUG, w, h);
  const lamp = sprite(ROOM.lamp);
  if (!lamp) return;
  const wide = tall * 1.6;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = hall ? 0.35 : 1;
  c.drawImage(lamp, cx + SLACK - wide / 2, mid - wide / 2, wide, wide);
  c.restore();
}

/** The new one falls this far onto its stand, in shares of its frame. */
const FALL = 0.3;
/** Room beside a skin for the round buttons. */
const SIDE_PX = 46;

/** A stage lower than this (the smallest phones) shows a skin close up, as its card does: no stand, the haft runs out of the picture. */
const CLOSE_PX = 170;
/** How far down the haft is still seen then, in design units (the grip is 0). */
const CLOSE_LOW = -20;

/** A skin on the stand: as large as its own outline and the stage allow, its foot in the notch. */
function skinBox(id: string, notch: number, w: number, h: number): { unit: number; foot: number } {
  const line = SKIN_BOUNDS[id]?.[2];
  let [wide, top, low] = [62, -128, 24];
  if (line) {
    [wide, top, low] = [0, 0, 0];
    for (let i = 0; i < line.length; i += 2) {
      wide = Math.max(wide, Math.abs(line[i]!));
      top = Math.min(top, line[i + 1]!);
      low = Math.max(low, line[i + 1]!);
    }
  }
  const room = Math.max(60, w / 2 - SIDE_PX) / wide;
  if (h < CLOSE_PX) {
    const unit = Math.min((h - EDGE_PX * 3) / (CLOSE_LOW - top), room) * 100;
    return { unit, foot: notch - h + (CLOSE_LOW / 100) * unit };
  }
  const unit = Math.min((notch - EDGE_PX * 3) / (low - top), room) * 100;
  return { unit, foot: (low / 100) * unit };
}

interface Show {
  now: Held;
  /** What it takes the place of, and to which side that leaves. */
  old: { held: Held; side: number } | null;
  since: number;
  hard: boolean;
  held: boolean;
  degrees: number;
  /** When the finger let go, and at what angle. */
  from: number;
  freed: number;
}

function paintShow(c: CanvasRenderingContext2D, show: Show, time: number, w: number, h: number): void {
  const { cx, notch, tall, floor } = stageBox(w, h);
  const calm = reducedMotion();
  const base = c.globalAlpha;
  const { now } = show;
  const age = time - show.since;
  const start = show.old ? OUT_S * 0.55 : 0;
  const land = start + (show.hard ? STRIKE_S : IN_S);
  const hit = calm ? -1 : age - land;
  const ring = hit > 0 && hit < 0.5 ? Math.exp(-hit * 11) * Math.sin(hit * 46) : 0;

  // the stand gives a little when something lands on it
  if (!now.skin || h >= CLOSE_PX) {
    c.save();
    c.translate(cx, floor);
    c.scale(1 + ring * 0.02, 1 - ring * 0.05);
    drawStand(c, 0, notch - floor, tall);
    c.restore();
  }

  /** One of them, its foot at the origin. */
  const put = (held: Held, degrees: number, flash = 0): void => {
    if (held.skin) {
      const { unit, foot } = skinBox(held.skin, notch, w, h);
      // it has no turntable: it narrows and shears a little, as a thing does that turns
      const a = (degrees * Math.PI) / 180;
      c.transform(Math.cos(a), Math.sin(a) * 0.1, 0, 1, 0, 0);
      if (drawSkinStanding(c, held.skin, 0, -foot, unit, time, held.stars, flash)) return;
      const pic = skinImageUrl(held.skin) ? load(skinImageUrl(held.skin)) : null;
      const box = SKIN_BOUNDS[held.skin]?.[0];
      if (!pic?.complete || !pic.naturalWidth || !box) return;
      const k = (notch - EDGE_PX * 3) / box[5];
      c.drawImage(pic, -(box[2] + box[4] / 2) * k, -(box[3] + box[5]) * k, box[0] * k, box[1] * k);
      return;
    }
    // a still cannot turn: it leans a very little, on its foot
    if (!turns(held.visual)) c.rotate(degrees * LEAN);
    if (!drawStanding(c, held.visual, 0, 0, tall, degrees, held.step) && !onItsWay(held.visual)) drawHammerPreview(c, held.visual, 0, -tall * 0.5, tall * 0.8, 0);
  };
  if (show.old && age < OUT_S && !calm) {
    // whisked away: up off the stand and out to the side, faster and faster
    const k = clamp01(age / OUT_S);
    c.save();
    c.globalAlpha = base * (1 - k * k);
    c.translate(cx + show.old.side * w * 0.42 * k * k, notch - Math.sin(k * Math.PI * 0.6) * 10);
    c.rotate(show.old.side * 0.34 * k * k);
    c.scale(1 - k * 0.12, 1 - k * 0.12);
    put(show.old.held, 0);
    c.restore();
  }
  if (age >= start || calm) {
    const k = calm ? 1 : clamp01((age - start) / (land - start));
    const crown = now.skin ? notch - EDGE_PX * 3 : tall * crownOf(now.visual, now.step);
    // it falls out of the light onto its foot; a blow is seen by its swing, for there is no room above for a high lift
    const lift = k >= 1 ? 0 : show.hard ? Math.sin(Math.min(1, k * 1.3) * Math.PI * 0.77) * tall * 0.05 : tall * FALL * (1 - k * k);
    const cock = k < 1 && show.hard ? Math.sin(Math.min(1, k * 1.3) * Math.PI * 0.77) * -0.16 : 0;
    const back = clamp01((time - show.freed) / BACK_S);
    const spring = show.held ? show.degrees : show.from * (1 - easeOut(back));
    const sway = calm ? 0 : Math.sin(time * 1.257) * (now.step > 0 && !now.skin ? SWAY_FORGED : SWAY) * (show.held ? 0 : back);
    const degrees = spring + sway;
    // where the room above is short it comes in smaller and grows onto its foot, so its crown is never cut
    const lean = Math.abs(cock + ring * 0.02) + (now.skin || turns(now.visual) ? 0 : Math.abs(degrees) * LEAN);
    const give = 1 - ring * 0.06;
    const fit = Math.max(0.05, Math.min(1, (notch - EDGE_PX - lift - Math.sin(lean) * tall * 0.36) / (crown * give)));
    c.save();
    c.globalAlpha = base * (calm || show.hard ? 1 : clamp01(k * 3));
    c.translate(cx, notch - lift);
    c.rotate(cock + ring * 0.02);
    c.scale((1 + ring * 0.03) * fit, give * fit);
    put(now, degrees, hit > 0 && show.hard ? Math.max(0, 1 - hit / 0.22) : 0);
    c.restore();
  }

  if (!calm) {
    // motes rise in the light, in its colour
    for (let i = 0; i < DUST; i++) {
      const p = (time / DUST_S + i / DUST) % 1;
      const seed = i * 2.399;
      const x = cx + Math.sin(seed * 7) * tall * 0.62 + Math.sin(time * 0.5 + seed) * 9;
      const y = notch + tall * (0.1 - p * 0.9) + Math.sin(seed * 3) * 14;
      if (y > 8) glow(c, x, y, 2 + (i % 3), i % 2 ? '#FFE9B8' : now.light, Math.sin(p * Math.PI) * 0.6 * base);
    }
  }
  if (hit < 0 || hit > 0.55) return;
  const p = hit / 0.55;
  // the stand rings, and dust puffs out from under the foot
  c.save();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      glow(c, cx + side * tall * (0.09 + easeOut(p) * (0.12 + i * 0.09)), notch + 6 - i * 6 * p, tall * (0.03 + p * 0.07), '#E8C9A0', (1 - p) * 0.4);
    }
  }
  c.globalAlpha = base * (1 - p);
  c.strokeStyle = show.hard ? '#FFF4DC' : now.light;
  c.lineWidth = (show.hard ? 4 : 2.5) * (1 - p) + 0.5;
  c.beginPath();
  c.ellipse(cx, notch, tall * (0.1 + easeOut(p) * (show.hard ? 0.5 : 0.3)), tall * (0.025 + easeOut(p) * (show.hard ? 0.12 : 0.075)), 0, 0, Math.PI * 2);
  c.stroke();
  if (show.hard) {
    for (let i = 0; i < 15; i++) {
      const a = Math.PI + (i / 14) * Math.PI;
      const d = tall * (0.12 + easeOut(p) * (0.42 + (i % 3) * 0.08));
      const y = notch + Math.sin(a) * d * 0.7 + p * p * 40;
      if (y > 10) sparkle(c, cx + Math.cos(a) * d, y, (9 - (i % 3) * 2) * (1 - p), i % 2 ? '#FFFFFF' : now.light);
    }
  }
  c.restore();
}

/** Paints a canvas once for every size it gets, as soon as its pictures have arrived. */
export function still(cls: string, ready: () => boolean, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void): { node: HTMLCanvasElement; again(): void } {
  const node = el('canvas', cls);
  let tries = 0;
  let timer = 0;
  const draw = (): void => {
    timer = 0;
    const w = node.clientWidth;
    const h = node.clientHeight;
    if (w < 2 || h < 2) return;
    if (!ready()) {
      if (tries++ < 150) timer = window.setTimeout(draw, tries < 40 ? 30 : 300);
      return;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    node.width = Math.round(w * dpr);
    node.height = Math.round(h * dpr);
    const g = node.getContext('2d');
    if (!g) return;
    g.scale(dpr, dpr);
    paint(g, w, h);
    node.classList.add('is-ready');
  };
  const again = (): void => {
    tries = 0;
    if (!timer) draw();
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(again).observe(node);
  else requestAnimationFrame(again);
  return { node, again };
}

export function createArmoryStage(ctx: SheetContext, first: Held, hooks: { whole(on: boolean): void; swipe(by: number): void }): ArmoryStage {
  const art = createStandArt();
  const show: Show = { now: first, old: null, since: -9, hard: false, held: false, degrees: 0, from: 0, freed: -9 };
  let clock = 0;
  let watching = 0;
  let whole = false;
  let fresh = true;
  const trial = createTryOut(ctx, (c, time, w, h) => paintShow(c, show, time, w, h));

  const node = el('section', 'hs-stage ar-stage');
  const room = still('hs-room', roomReady, paintRoom);
  const curtains = ([-1, 1] as const).map((side) => still(`hs-room ar-curtain ${side < 0 ? 'is-left' : 'is-right'}`, roomReady, paintCurtain(side)));
  // light from behind, a turning star for the finest, and the pool on the floor: each fades in with what stands there
  const light = el('div', 'hs-tint ar-light', '<i class="ar-glow"></i><i class="ar-rays"></i><i class="ar-cone"></i><i class="ar-pool"></i>');

  /** The room and the turntables are let go of soon after the page has left the screen, and fetched when it is back. */
  const wake = (then: () => void): void => {
    if (watching) return;
    art.show(show.now.visual);
    // the room, the stand, the hammer and the rack are shown together, once all of them are here
    void Promise.race([allHere([show.now.visual]).catch(() => undefined), new Promise((go) => window.setTimeout(go, WHOLE_MS))]).then(then);
    watching = window.setInterval(() => {
      if (node.isConnected) return;
      window.clearInterval(watching);
      watching = 0;
      art.letGo();
    }, 1000);
  };

  /** The curtains are drawn aside as the page comes up. */
  const part = (): void => {
    if (reducedMotion()) return;
    for (const { node: cloth } of curtains) {
      animate(cloth, [{ transform: 'scaleX(2.3)' }, { transform: 'scaleX(0.93)', offset: 0.72 }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' });
    }
  };

  const live = ctx.canvas('hs-art', (c, time, w, h) => {
    clock = time;
    if (!watching) {
      whole = false;
      hooks.whole(false);
      wake(() => {
        whole = true;
        fresh = true;
        room.again();
        curtains.forEach((one) => one.again());
        hooks.whole(true);
        part();
      });
    }
    if (!whole) return;
    if (fresh) {
      // it swings round to you as you come in: this one can be turned
      fresh = false;
      show.from = reducedMotion() ? 0 : TURN_LEAST * 0.9;
      show.freed = time + 0.15;
    }
    // the wall and the curtains slip past each other as it is turned: that gives the room its depth
    const lean = reducedMotion() ? 0 : Math.round(((show.held ? show.degrees : show.from * (1 - easeOut(clamp01((time - show.freed) / BACK_S)))) / TURN_MOST) * 10) / 10;
    if (lean !== leant) {
      leant = lean;
      room.node.style.transform = `translateX(${lean * 3}px)`;
      curtains.forEach((one) => (one.node.style.transform = `translateX(${lean * -7}px)`));
    }
    if (trial.playing) trial.paint(c, time, w, h);
    else paintShow(c, show, time, w, h);
  }, STAGE_DPR);
  live.setAttribute('role', 'img');
  node.append(room.node, light, live, ...curtains.map((one) => one.node));
  let leant = 0;

  let from: { x: number; t: number } | null = null;
  node.addEventListener('pointerdown', (ev) => {
    if (trial.playing) return;
    from = { x: ev.clientX, t: ev.timeStamp };
    node.setPointerCapture?.(ev.pointerId);
    show.held = true;
    show.degrees = 0;
  });
  node.addEventListener('pointermove', (ev) => {
    if (from) show.degrees = Math.max(TURN_LEAST, Math.min(TURN_MOST, (ev.clientX - from.x) * PER_PX));
  });
  const end = (ev: PointerEvent): void => {
    if (!from) return;
    const { x, t } = from;
    from = null;
    show.held = false;
    show.from = show.degrees;
    show.freed = clock;
    const dx = ev.clientX - x;
    if (ev.type !== 'pointerup' || Math.abs(dx) <= SWIPE_PX || ev.timeStamp - t >= SWIPE_MS) return;
    hooks.swipe(dx < 0 ? 1 : -1);
  };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', end);

  let lit = '';
  const shine = (held: Held): void => {
    const key = `${held.rank} ${held.light}`;
    if (lit === key) return;
    if (lit) animate(light, [{ opacity: 0 }, {}], { duration: 320, easing: 'ease-out' });
    lit = key;
    light.className = `hs-tint ar-light ${held.rank}`;
    light.style.setProperty('--accent', held.light);
  };
  shine(first);
  trial.show(first.skin, first.visual);

  return {
    node,
    set(held, side, hard) {
      const was = show.now;
      const other = was.visual !== held.visual || was.skin !== held.skin;
      if (other || hard) {
        show.old = other ? { held: was, side } : null;
        show.since = clock;
        show.hard = hard;
        show.from = 0;
        art.show(held.visual);
        trial.show(held.skin, held.visual);
      }
      show.now = held;
      shine(held);
    },
    async tryIt(quick) {
      setClass(node, 'is-trying', true);
      await trial.play(quick);
      // only the last one asked for brings the buttons back
      if (!trial.playing) setClass(node, 'is-trying', false);
    },
    stop: () => trial.stop(),
    get playing() {
      return trial.playing;
    },
    ahead: (visuals) => art.ahead(visuals),
  };
}
