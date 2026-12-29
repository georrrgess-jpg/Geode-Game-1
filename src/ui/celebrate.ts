/**
 * What happens when something was reached: which weight it has, the queue, and the full-screen frame of the big ones.
 *
 *   weight   how                                       kinds
 *   small    where it belongs, under 0.7 s, no queue   a plain level (the badge), a goal (its line), stars 1 to 3 (the star
 *                                                      flies to the place's plate), notches 1 to 4, a bronze or silver frame,
 *                                                      crystal finds (the break itself shows them)
 *   middle   a moment over the bench, 1.2 to 1.7 s,    level (a new title that is not a ten), era, chapter at 3, place-star 4
 *            one word, no button (scenes/moment.ts)    and 5, hammer-mastery 5, every fifth mastery-star, crystal-star gold,
 *                                                      shelf-complete, shelf-claim
 *   big      a scene in rewardFrame, 2 to 4 s, one     level 10, 20 ..., tier (after the journey there), chapter at 5,
 *            tap skips it (scenes/, forge.ts)          prestige, hammer, evolve, forge, hatch
 *
 * One after another, never more than three in a row; the rest is said in one line.
 */
import { openCapsule, type CapsuleShow } from '../vault/capsuleShow';
import { openHatch, type HatchOrder, type HatchShow } from '../buddy/hatch';
import { BUDDIES, type BuddyId } from '../buddy/roster';
import { FORGE_BONUS, forgeStep } from '../game/forging';
import { CRYSTALS, ERAS, getHammer, getTier, HAMMERS } from '../data/catalog';
import {
  HAMMER_LOOK_LEVELS, HAMMER_MASTERY_AT, hammerLookForLevel,
  MILESTONE_GEMS, POWER_SURGE_MULT, xpForLevel,
} from '../game/balance';
import { keep, preloadSprites, release } from '../render/sprites';
import './celebrate.css';
import { CREAM } from '../shared/theme';
import type { EquippedHammer, GameEvent, HammerId, HammerVisual } from '../shared/types';
import { clamp01, easeOut, easeOutBack, sparkle } from './art';
import { animate, button as press, centreIn, el, reducedMotion, slam, type Painter, type UiContext } from './dom';
import { allHere, roomUp, setUp } from './hammerStand';
import { createForge, type Forge, type ForgeOptions } from './forge';
import { createEvolve, type Evolve } from './evolve';
import { rewardFrame, type RewardChip } from './frame';
import {
  coinIcon, gemIcon, hammerIcon, trophyIcon,
} from './icons';
import { button, stateLine } from './kit';
import { baked, drift, halo, haze, impact, lay, type Light, overhead, plinth, shade, shards, softLayer } from './prizeStage';
import { chapterScene } from './scenes/chapter';
import { type BigScene, paintHall } from './scenes/hall';
import { levelScene, levelWeight } from './scenes/level';
import { CLOTH, momentFor, type MomentBox, type Playing, playMoment } from './scenes/moment';
import { placeScene } from './scenes/place';
import { prestigeScene } from './scenes/prestige';
import { opensNow, rankSprite, roadIsPaying } from './sheetRoad';

export type Reveal =
  | { kind: 'tier'; tier: number }
  | { kind: 'hammer'; id: HammerId }
  | { kind: 'evolve'; visual: HammerVisual; level: number }
  | { kind: 'era'; era: number }
  | { kind: 'shelf-complete'; tier: number }
  | { kind: 'shelf-claim'; tier: number }
  | { kind: 'prestige'; shards: number; total: number }
  | { kind: 'level'; level: number }
  | { kind: 'hammer-mastery'; id: EquippedHammer; level: number }
  | { kind: 'crystal-star'; id: string; stars: number }
  | { kind: 'mastery-star'; stars: number }
  | { kind: 'hatch'; id: BuddyId; repeat: boolean; mastery: number; skin?: string }
  | { kind: 'forge'; id: HammerId; step: number }
  | { kind: 'chapter'; place: number; at: 3 | 5 }
  | { kind: 'place-star'; place: number; stars: number };

export interface Celebrations {
  /** urgent: the player caused it, so show it at once, or `afterMs` from now. */
  push(reveal: Reveal, urgent?: boolean, afterMs?: number): void;
  /** `calm`: nothing is going on, so passive reveals may interrupt. `hold`: show nothing at all. */
  update(calm: boolean, hold: boolean): void;
  dismiss(): void;
  clear(): void;
  readonly active: boolean;
  /** One of a row has just gone and the next is waiting: it need not wait as long as the first did. */
  readonly inRow: boolean;
  /** The bench the player still sees while a new one waits for its moment. */
  readonly oldEra: number | null;
  /** The kind of reveal on screen, if any. */
  readonly kind: Reveal['kind'] | null;
}

/** Steps with a scene or a moment of their own, and the plain level, which is told by the badge alone (hud.ts): the bench then keeps its ribbon and its flash to itself (main.ts). */
export const toldByScene = (e: GameEvent): boolean =>
  e.type === 'era-up' || e.type === 'level-up' || (e.type === 'star-up' && e.stars >= 4)
  || (e.type === 'hammer-mastery' && e.level >= HAMMER_MASTERY_AT.length) || (e.type === 'crystal-star' && e.stars >= 3)
  || e.type === 'shelf-complete';

interface Actions {
  /** What a new level has opened. */
  openSkills(): void;
  openPower(): void;
  /** Where a moment may stand right now. */
  box(): MomentBox;
  /** More was waiting than is shown: say it in one line. */
  andMore(text: string): void;
}

const IGNORE_MS = 450;
/** After a show of blows and taps the room itself takes no goodbye for a moment: what was made is seen first. */
const SEEN_MS = 1300;
/** A show waits this long for its pictures, in the dark of its room. */
const MOST_WAIT_MS = 1100;
/** From this much of the XP bar on, the pictures of a tenth level are fetched. */
const SOON = 0.8;
/** Pieces of paper in the air at once. */
const MOST_PAPER = 60;
/** More than this many in one go would be a queue, not a treat. */
const MOST_IN_ROW = 3;
const PRISM = ['#FF3D9A', '#FFB020', '#FFF07A', '#19F0B4', '#1FDCFF', '#B44DFF'];

// ---------- the theatre: the stage every big moment (reveals and reward sequences) is played on ----------
const rgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h.slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [255, 210, 63];
};
const tint = (hex: string, toward: string, k: number, alpha = 1): string => {
  const a = rgb(hex);
  const b = rgb(toward);
  return `rgba(${a.map((v, i) => Math.round(v + (b[i]! - v) * k)).join(',')},${alpha})`;
};

export interface Scene {
  /** Centre and radius of whatever stands on the stage. */
  x: number;
  y: number;
  r: number;
  hue: string;
  time: number;
  age: number;
  /** When the thing on stage bursts into view; rings ripple out from then. */
  burstAt?: number;
  /** Extra colours for the rarest finds. */
  prism?: boolean;
  /** How far under the middle the plate of the plinth lies, in radii. */
  stand?: number;
  /** A great moment throws more splinters. */
  grand?: boolean;
}

const WHEEL_RADIUS = 384;
/** The theatre behind a find is all soft light, so it is painted smaller and scaled up. */
export const BACKDROP_DPR = 1.25;
const wheels = new Map<string, HTMLCanvasElement>();

/**
 * One turn of light shafts, painted once and then only rotated: thirty gradient fills over the
 * whole screen every frame is more than a phone can keep up with.
 */
function shaftWheel(which: 'near' | 'far', hue: string, prism: boolean, hollow: number): HTMLCanvasElement {
  const inner = Math.round(Math.min(0.6, Math.max(0.02, hollow)) * 20) / 20;
  const key = which === 'near' ? `near|${inner}` : `far|${hue}|${prism}|${inner}`;
  const hit = wheels.get(key);
  if (hit) return hit;
  if (wheels.size >= 6) wheels.clear();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = WHEEL_RADIUS * 2;
  wheels.set(key, canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.globalCompositeOperation = 'lighter';
  const R = WHEEL_RADIUS;
  const [n, alpha, width, color]: [number, number, number, (i: number) => string] =
    which === 'near' ? [9, 0.14, 0.05, () => '#fff4dc']
      : prism ? [18, 0.3, 0.1, (i) => PRISM[i % PRISM.length]!]
        : [13, 0.24, 0.115, () => hue];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.sin(i * 7.3) * 0.12;
    const half = width * (0.45 + 0.55 * Math.abs(Math.sin(i * 3.7)));
    const long = R * (0.55 + 0.45 * Math.abs(Math.cos(i * 2.9)));
    const g = ctx.createRadialGradient(R, R, R * inner, R, R, Math.max(R * inner + 1, long));
    g.addColorStop(0, tint(color(i), '#ffffff', 0.25, alpha));
    g.addColorStop(1, tint(color(i), '#ffffff', 0, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(R, R);
    ctx.arc(R, R, long, a - half, a + half);
    ctx.closePath();
    ctx.fill();
  }
  return canvas;
}

/** One night per colour: a pool of it in the middle, the dark of the house round it. */
const night = (hue: string): HTMLCanvasElement => baked(`night-${hue}`, 192, 192, (c) => {
  const g = c.createRadialGradient(96, 96, 0, 96, 96, 96);
  g.addColorStop(0, tint(hue, '#135a58', 0.35));
  g.addColorStop(0.3, tint(hue, '#0c3c3e', 0.74));
  g.addColorStop(0.68, tint(hue, '#07232a', 0.94));
  g.addColorStop(1, '#080f12');
  c.fillStyle = g;
  c.fillRect(0, 0, 192, 192);
});

/** (painted every frame: the one light of the theatre is kept, not made anew) */
const beam: Light = { from: '#FFD23F', to: '#FFD23F', at: -1 };
const SPLINTERS = ['#FFD23F', '#FF6AD5', '#2FE6C8', '#7DB4FF'];

/** A deep night, slow shafts of light, the plinth under the art, rings, splinters and drifting sparkle. */
export function paintTheatre(ctx: CanvasRenderingContext2D, w: number, h: number, s: Scene): void {
  const calm = reducedMotion();
  const t = calm ? 0 : s.time;
  const k = easeOut(s.age / 0.7);
  const reach = Math.hypot(w, h) * 0.7;
  const floor = s.y + s.r * (s.stand ?? 0.98);
  const since = s.burstAt === undefined ? s.age : s.age - s.burstAt;
  const lit = calm || since >= 0 ? 1 : 0.4;
  beam.from = beam.to = s.hue;

  const back = softLayer(w, h);
  back.fillStyle = '#080f12';
  back.fillRect(0, 0, w, h);
  back.drawImage(night(s.hue), s.x - reach, s.y - reach, reach * 2, reach * 2);
  // shafts of light, uneven on purpose, turning slowly both ways
  back.save();
  back.globalCompositeOperation = 'lighter';
  const size = reach * k * (0.72 + 0.28 * lit);
  if (size > 1) {
    for (const [which, spin] of [['far', t * 0.09], ['near', 0.4 - t * 0.14]] as const) {
      back.save();
      back.translate(s.x, s.y);
      back.rotate(spin);
      back.drawImage(shaftWheel(which, s.hue, !!s.prism, (s.r * 0.35) / reach), -size, -size, size * 2, size * 2);
      back.restore();
    }
  }
  back.restore();
  overhead(back, s.x, floor, s.r * 0.92, beam, s.age, 0.3 + 0.35 * lit, calm);
  halo(back, s.hue, s.x, s.y, s.r * 1.5, s.r * 1.5, 0.5 * k * lit);
  haze(back, s.x, floor + s.r * 0.3, s.r * 0.95, '#9FE8DC', t, 0.18, calm);
  lay(ctx, w, h);

  // the plinth rises into its place
  const rise = calm ? 1 : easeOutBack(clamp01(s.age / 0.42));
  plinth(ctx, s.hue, s.x, floor + (1 - rise) * s.r * 0.5, Math.min(w * 0.36, s.r * 0.86) * (0.8 + 0.2 * rise));

  // halo rings, and the shock of the burst
  if (!calm) {
    ctx.save();
    ctx.strokeStyle = tint(s.hue, '#ffffff', 0.55, 1);
    for (let i = 0; i < 3; i++) {
      const p = (s.age * 0.42 + i / 3) % 1;
      ctx.globalAlpha = 0.24 * (1 - p) * k;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (0.7 + p * 1.5), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 3 && s.burstAt !== undefined; i++) {
      const gone = since - i * 0.13;
      if (gone <= 0 || gone > 0.75) continue;
      ctx.globalAlpha = 1 - gone / 0.75;
      ctx.lineWidth = 14 * (1 - gone / 0.75) + 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 0.45 + gone * s.r * 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    if (s.burstAt !== undefined) {
      impact(ctx, s.x, s.y, s.r * 1.5, since);
      SPLINTERS[0] = s.hue;
      shards(ctx, s.x, s.y, since, s.prism ? 44 : s.grand ? 26 : 14, s.r * 0.9, SPLINTERS);
    }
    drift(ctx, w, floor, s.x, s.r, s.hue, s.time, s.prism ? 34 : 26);
  }
  shade(ctx, w, h);
}

// ---------- content ----------
interface Spec {
  /** 'mythic' | 'epic' turns the card into a full discovery fanfare. */
  rarity?: string;
  ribbon: string;
  name: string;
  line: string | string[];
  /** At most three. */
  chips: RewardChip[];
  /** Played in the smith's hall, with its own sounds. */
  scene?: BigScene;
  /** Further markup between the line and the chips. */
  extra?: string;
  color: string;
  burstAt: number;
  grand: boolean;
  art: Painter;
  /** A hammer is not just shown: it is forged, in a sequence of its own (see forge.ts). */
  forge?: Pick<ForgeOptions, 'visual' | 'from' | 'step' | 'tool' | 'gems' | 'has'>;
}

const chip = (icon: string, word: string): RewardChip => ({ icon, word });

/** 0.001 -> "0.1", without the float noise. */
const percent = (v: number): number => Math.round(v * 1000) / 10;

/** The big ones. A hatching has a stage of its own (buddy/hatch.ts); everything else is a moment (scenes/moment.ts) and never comes here. */
function describe(r: Exclude<Reveal, { kind: 'hatch' }>, ctxUi: UiContext): Spec {
  const calm = reducedMotion();
  switch (r.kind) {
    case 'level': return staged(levelScene(ctxUi, r.level, calm));
    case 'tier': return staged(placeScene(ctxUi, r.tier, calm));
    case 'chapter': return staged(chapterScene(ctxUi, r.place, calm));
    case 'prestige': return staged(prestigeScene(r.shards, r.total, calm));
    default: throw new Error(`${r.kind} is a moment, not a scene`);
    case 'hammer': {
      const hm = getHammer(r.id);
      return {
        ribbon: hm.digFloor ? 'Deep Dig treasure' : 'New hammer',
        name: hm.name,
        line: hm.perk,
        chips: hm.digFloor ? [chip(trophyIcon(), `Floor ${hm.digFloor}`)] : [],
        extra: ctxUi.engine.state().equippedHammer === hm.id ? stateLine('In your hand').outerHTML : undefined,
        color: hm.accent,
        burstAt: 0.75,
        grand: true,
        art: () => {},
        forge: { visual: hm.id, gems: !hm.digFloor, has: forgeStep(ctxUi.engine.state(), hm.id) },
      };
    }
    case 'evolve': {
      const i = Math.max(1, HAMMER_LOOK_LEVELS.findIndex((l) => l.visual === r.visual));
      const look = HAMMER_LOOK_LEVELS[i]!;
      const old = HAMMER_LOOK_LEVELS[i - 1]!;
      const color = ({ iron: '#A9C2E8', brass: '#F2B84B', gold: '#FFD23F', plasma: '#2CC4B0' } as Record<string, string>)[r.visual] ?? '#FFD23F';
      return {
        ribbon: 'New hammer',
        name: look.name,
        line: 'Every hit pays more from now on.',
        chips: [
          chip(hammerIcon(), `Power ${Math.max(r.level, look.level)}`), chip(coinIcon(), `+${Math.round((POWER_SURGE_MULT - 1) * 100)}% coins`),
          chip(gemIcon(), `+${MILESTONE_GEMS} gems`),
        ],
        color,
        burstAt: 0.75,
        grand: true,
        art: () => {},
        forge: { visual: look.visual, from: old.visual },
      };
    }
    case 'forge': {
      const hm = getHammer(r.id);
      const step = ['I', 'II', 'III'][r.step - 1] ?? 'III';
      return {
        ribbon: `Forged to ${step}`,
        name: hm.name,
        line: `+${percent(FORGE_BONUS)}% coins while you hold it`,
        chips: [],
        color: hm.accent,
        burstAt: 0.55,
        grand: true,
        art: () => {},
        forge: { visual: hm.id, step: r.step, tool: hammerLookForLevel(ctxUi.engine.state().hammerLevel) },
      };
    }
  }
}

/** A scene from src/ui/scenes, in the frame. */
const staged = (b: BigScene): Spec => ({
  ribbon: b.kicker, name: b.title, line: b.lines, extra: b.extra, chips: b.chips, color: b.hue, burstAt: b.strikeAt, grand: false, art: b.paint, scene: b,
});

interface Confetto {
  x: number; y: number; vx: number; vy: number; rot: number; vr: number; size: number; color: string; shape: number; life: number;
}

// ---------- tests: every kind of reveal, with its longest words ----------
const FORCED: Record<Reveal['kind'], (longest: boolean) => Reveal> = {
  tier: () => ({ kind: 'tier', tier: 5 }),
  hammer: (l) => ({ kind: 'hammer', id: (l ? [...HAMMERS].sort((a, b) => b.perk.length + b.name.length - a.perk.length - a.name.length)[0]! : HAMMERS[0]!).id }),
  evolve: () => ({ kind: 'evolve', visual: 'plasma', level: 40 }),
  era: (l) => ({ kind: 'era', era: l ? ERAS.reduce((m, e, i) => (e.blurb.length > ERAS[m]!.blurb.length ? i : m), 0) : 1 }),
  'shelf-complete': (l) => ({ kind: 'shelf-complete', tier: l ? longestTier() : 1 }),
  'shelf-claim': (l) => ({ kind: 'shelf-claim', tier: l ? longestTier() : 1 }),
  prestige: (l) => ({ kind: 'prestige', shards: l ? 98_765 : 3, total: l ? 123_456 : 3 }),
  level: (l) => ({ kind: 'level', level: l ? 30 : 10 }),
  'hammer-mastery': () => ({ kind: 'hammer-mastery', id: 'standard', level: HAMMER_MASTERY_AT.length }),
  'crystal-star': (l) => ({ kind: 'crystal-star', id: l ? [...CRYSTALS].sort((a, b) => b.name.length - a.name.length)[0]!.id : CRYSTALS[0]!.id, stars: 3 }),
  'mastery-star': (l) => ({ kind: 'mastery-star', stars: l ? 12_345 : 1 }),
  hatch: (l) => {
    const longest = [...BUDDIES].sort((a, b) => b.name.length + b.perk.line.length - a.name.length - a.perk.line.length)[0]!;
    return { kind: 'hatch', id: l ? longest.id : 'pip', repeat: l, mastery: l ? 200 : 0 };
  },
  forge: (l) => ({ kind: 'forge', id: (l ? [...HAMMERS].sort((a, b) => b.name.length - a.name.length)[0]! : HAMMERS[0]!).id, step: l ? 3 : 1 }),
  chapter: (l) => ({ kind: 'chapter', place: l ? longestTier() : 1, at: l ? 5 : 3 }),
  'place-star': (l) => ({ kind: 'place-star', place: l ? longestTier() : 1, stars: l ? 5 : 4 }),
};
const longestTier = (): number => CRYSTALS.map((c) => c.tier).reduce((m, t) => (getTier(t).name.length > getTier(m).name.length ? t : m), 1);

let again: ((id: BuddyId) => void) | null = null;
/** Plays a buddy's hatching once more, over the page that asks for it. */
export const seeHatchAgain = (id: BuddyId): void => again?.(id);

/** The unlock scene of a look: with its card, or only the scene once more. Over whatever asks for it. */
export const seeDebut = (buddy: BuddyId, skin: string, scene = false): void => debut?.(buddy, skin, scene);
/** The full buddy capsule opens, over whatever asks for it. `after` once it is over, its unlock scene included. */
export const seeCapsule = (after?: () => void): void => capsule?.(after);
let capsule: ((after?: () => void) => void) | null = null;

let debut: ((buddy: BuddyId, skin: string, scene: boolean) => void) | null = null;

let forced: ((reveal: Reveal) => void) | null = null;

/** Put a reveal on screen now, over whatever is there. `level` picks the level or place. For tests and the debug hook only. */
export function forceReveal(kind: Reveal['kind'], o: { longest?: boolean; level?: number } = {}): void {
  const r = FORCED[kind](!!o.longest);
  if (o.level !== undefined) {
    if (r.kind === 'level') r.level = o.level;
    else if (r.kind === 'tier') r.tier = o.level;
    else if (r.kind === 'era') r.era = o.level;
    else if (r.kind === 'chapter') r.at = o.level === 3 ? 3 : 5;
  }
  forced?.(r);
}

export function createCelebrations(host: HTMLElement, ui: UiContext, actions: Actions): Celebrations {
  const queue: Array<{ reveal: Reveal; urgent: boolean; at: number }> = [];
  let current: { node: HTMLElement; close: () => void; readyAt: number; kind: Reveal['kind'] } | null = null;
  /** Shown one after another since the last stretch of play. */
  let row = 0;
  let oldEra: number | null = null;

  /** The stage of a hatching: it closes itself, and clear() ends it at once. */
  const hatching = (order: HatchOrder, after?: () => void): void => {
    const run: { show?: HatchShow } = {};
    const mine = {
      get node() {
        return run.show!.node;
      },
      close: () => (mine.readyAt === 0 ? run.show?.end() : run.show?.dismiss()),
      readyAt: 1,
      kind: 'hatch' as const,
    };
    run.show = openHatch(host, ui, order, () => {
      if (current === mine) current = null;
      ui.lock('reveal', false);
      after?.();
    });
    current = mine;
    ui.lock('reveal', true);
  };

  const show = (reveal: Reveal): void => {
    if (reveal.kind === 'hatch') return hatching(reveal);
    const moment = momentFor(reveal, ui);
    if (moment) {
      let playing: Playing | null = null;
      const now = { node: host, readyAt: 0, kind: reveal.kind, close: (): void => playing?.close() };
      current = now;
      playing = playMoment(host, ui, moment, actions.box(), () => {
        if (current === now) current = null;
      }, () => {
        if (reveal.kind === 'era') oldEra = null;
      });
      now.node = playing.node;
      return;
    }
    const spec = describe(reveal, ui);
    const calm = reducedMotion();
    const { scene } = spec;
    const stage = el('div', 'reveal-stage');
    const art = el('canvas', 'reveal-art');
    if (!spec.forge) stage.appendChild(art);
    const extra = spec.extra ? el('div', 'reveal-more', spec.extra) : null;
    const frame = rewardFrame({
      kicker: spec.ribbon, title: spec.name, picture: stage, lines: [...[spec.line].flat(), ...(extra ? [extra] : [])], chips: spec.chips,
      cls: `reveal k-${reveal.kind}${scene ? ' is-hall' : ''}`, testid: 'reveal',
    });
    const node = frame.el;
    node.style.setProperty('--theme', spec.color);
    node.style.setProperty('--burst', `${Math.min(spec.burstAt, 1.1)}s`);
    if (spec.rarity) node.dataset.rarity = spec.rarity;

    const bg = el('canvas', 'reveal-bg');
    const fx = el('canvas', 'reveal-fx');
    node.prepend(bg);
    if (!spec.forge) node.appendChild(fx);
    if (spec.rarity) node.appendChild(el('i', 'reveal-flash'));

    const stops: Array<() => void> = [];
    const extras: HTMLButtonElement[] = [];
    let forge: Forge | Evolve | null = null;
    /** What must be decoded before the clock of the show starts. */
    let pictures: Promise<unknown> = Promise.resolve();
    /** A tap on the room while the show runs: a blow of the smith, or the end of the show. */
    const nudge = (): void => {
      if (forge && 'blow' in forge) forge.blow();
      else forge?.skip();
    };
    let skipper: HTMLButtonElement | null = null;
    /** From when on a tap on the room itself closes the card. */
    let roomFrom = 0;
    const close = (): void => {
      // during the forging a dismissal only hurries it along; clear() (readyAt 0) still closes
      if (current && forge && !forge.done && current.readyAt > 0) {
        forge.skip();
        return;
      }
      if (!current || performance.now() < current.readyAt) return;
      current = null;
      ui.sound.ui('close');
      void frame.close().then(() => stops.forEach((f) => f()));
      ui.lock('reveal', false);
    };

    // What makes the next step obvious; the way out is then the quiet one.
    if (reveal.kind === 'hammer' && ui.engine.state().equippedHammer !== reveal.id) {
      const id = reveal.id;
      extras.push(button({ kind: 'go', label: 'Equip now', onClick: () => {
        if (performance.now() < (current?.readyAt ?? 0)) return;
        ui.engine.equipHammer(id);
        close();
      } }));
    }
    if (reveal.kind === 'level') {
      // the first thing the level opened is one tap away; the prize itself waits at the badge
      const opened = opensNow(ui.engine, reveal.level).map((u) => u.key);
      const go: [string, () => void] | null = opened.includes('row') || opened.includes('skill') ? ['Open skills', actions.openSkills]
        : opened.includes('power') ? ['Raise Power', actions.openPower] : null;
      if (go) {
        extras.push(button({ kind: 'go', label: go[0], onClick: () => {
          if (performance.now() < (current?.readyAt ?? 0)) return;
          close();
          go[1]();
        } }));
      }
    }
    const cont = button({
      kind: extras.length ? 'quiet' : 'go', label: reveal.kind === 'level' && extras.length ? 'Later' : reveal.kind === 'evolve' ? 'Take it' : 'Continue', testid: 'reveal-continue', onClick: close,
    });
    cont.disabled = true;
    extras.forEach((b) => (b.disabled = true));
    frame.actions.append(...extras, cont);
    node.addEventListener('click', (ev) => {
      // One tap anywhere that is not a button sends it away. While the smith works a tap is his blow (nudge), nothing more
      if (performance.now() < roomFrom || (forge && !forge.done)) return;
      if (current && !(ev.target as Element).closest('button') && performance.now() > current.readyAt) close();
    });

    host.appendChild(node);
    current = { node, close, readyAt: performance.now() + IGNORE_MS, kind: reveal.kind };
    ui.lock('reveal', true);
    const arm = (): void => {
      window.setTimeout(() => {
        cont.disabled = false;
        extras.forEach((b) => (b.disabled = false));
        if (node.isConnected && !node.classList.contains('leaving')) cont.focus({ preventScroll: true });
      }, IGNORE_MS);
    };
    const onShow = (then: () => void): void => {
      // until then only the dark, warm room is there. What is decoded already costs no frame
      node.classList.add('is-waiting');
      const from = performance.now();
      void Promise.race([pictures.catch(() => undefined), new Promise((late) => window.setTimeout(late, MOST_WAIT_MS))]).then(() => {
        if (current?.node !== node) return;
        node.classList.remove('is-waiting');
        // after a wait the frame has long faded in: the room comes out of the dark by itself
        if (performance.now() - from > 60) for (const c of [bg, art]) animate(c, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
        current.readyAt = performance.now() + IGNORE_MS;
        try {
          then();
        } catch (err) {
          console.warn('reveal failed', err);
          current.readyAt = 0;
          close();
        }
      });
    };
    if (spec.forge) {
      node.classList.add('is-forge');
      skipper = press('reveal-skip', spec.forge.from ? 'Skip' : 'Tap to skip', 'reveal-skip', () => forge?.skip());
      node.appendChild(skipper);
      node.addEventListener('pointerdown', nudge);
    } else {
      for (const group of scene?.art ?? []) void keep(group);
      stops.push(() => scene?.art.forEach((group) => release(group)));
      if (scene) pictures = preloadSprites(...scene.art, ...scene.warm).then(() => scene.prepare?.());
    }

    // ---------- backdrop + confetti ----------
    let centre: { x: number; y: number; r: number } | null = null;
    const locate = (): { x: number; y: number; r: number } => {
      if (!centre || centre.r === 0) {
        const c = centreIn(node, stage);
        centre = { x: c.x, y: c.y, r: Math.min(stage.clientWidth, stage.clientHeight) / 2 };
      }
      return centre;
    };
    /** Where the walnut board begins, if it lies under the picture and not beside it; it slides in from a little below. */
    let end = 0;
    const endOf = (h: number): number => {
      if (end <= 0) end = frame.foot.offsetLeft < frame.picture.offsetWidth ? frame.foot.offsetTop + 14 : h;
      return end;
    };
    const onResize = (): void => {
      end = 0;
      centre = null;
    };
    window.addEventListener('resize', onResize);
    stops.push(() => window.removeEventListener('resize', onResize));

    if (spec.forge) {
      const evolving = !!spec.forge.from;
      stops.push(setUp(spec.forge.visual));
      if (evolving) stops.push(setUp(spec.forge.from!));
      const show = {
        ...spec.forge,
        calm: reducedMotion(),
        locate,
        cue(name: 'build' | 'reveal' | 'strike') {
          // an evolution brings its own fanfare with the event (sound.ts)
          if (spec.forge!.step) {
            // the work first, then the fanfare
            if (name === 'strike') ui.sound.ui('step');
            else if (name === 'reveal') ui.sound.ui('hammerForged');
          } else if (name === 'build') ui.sound.ui('introRise');
          else if (name === 'strike') ui.sound.ui('introImpact');
          else if (!evolving) ui.sound.ui('forge');
        },
        revealed() {
          node.classList.add('is-revealed');
          slam(node.querySelector<HTMLElement>('.rf-title')!);
          skipper?.remove();
          // the tap that skipped must not also dismiss
          if (current?.node === node) current.readyAt = performance.now() + IGNORE_MS;
          roomFrom = performance.now() + SEEN_MS;
          arm();
        },
      };
      pictures = allHere([spec.forge.visual, spec.forge.from].filter((v) => v !== undefined), spec.forge.tool);
      forge = spec.forge.from ? createEvolve({ ...show, from: spec.forge.from, accent: spec.color }) : createForge(show);
      // the title and the words are laid out, only unseen, so the hammer knows where to stand
      const { paint } = forge;
      onShow(() => stops.push(ui.art.add(bg, paint, evolving ? 2 : BACKDROP_DPR)));
      return;
    }

    onShow(() => {
      if (!scene) ui.sound.ui('celebrate');
      for (const [at, name] of scene?.sounds ?? []) {
        window.setTimeout(() => {
          if (current?.node === node) ui.sound.ui(name);
        }, calm ? 0 : at * 1000);
      }
      arm();
      stops.push(ui.art.add(bg, (ctx, time, w, h, age) => {
        const c = locate();
        if (scene) {
          paintHall(ctx, w, h, { ...c, end: endOf(h), time, age, hue: spec.color, strikeAt: spec.burstAt, calm });
          return;
        }
        paintTheatre(ctx, w, h, {
          x: c.x, y: c.y, r: c.r, hue: spec.color, time, age, burstAt: spec.burstAt, prism: spec.rarity === 'mythic', grand: spec.grand,
        });
      }, BACKDROP_DPR));

      stops.push(ui.art.add(art, spec.art));

      const confetti: Confetto[] = [];
      const palette = scene ? ['#FFC53F', CREAM, '#2CC4B0', '#E5324A', spec.color] : [spec.color, '#FFD23F', CREAM, '#2FE6C8', '#FF6B9D'];
      let burstDone = false;
      let lastAge = 0;
      let drizzle = 0;
      stops.push(ui.art.add(fx, (ctx, time, w, h, age) => {
        const dt = Math.min(0.05, Math.max(0, age - lastAge));
        lastAge = age;
        const c = locate();
        const make = (x: number, y: number, vx: number, vy: number): void => {
          confetti.push({
            x, y, vx, vy, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, size: 6 + Math.random() * 7,
            color: palette[confetti.length % palette.length]!, shape: confetti.length % 3, life: 3.4,
          });
        };
        if (!burstDone && age >= spec.burstAt) {
          burstDone = true;
          const n = calm ? 0 : scene ? 30 : MOST_PAPER;
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const v = 150 + Math.random() * 420;
            make(c.x, c.y, Math.cos(a) * v, Math.sin(a) * v - 220);
          }
        }
        if (burstDone && spec.grand && !calm) {
          drizzle -= dt;
          if (drizzle <= 0 && confetti.length < MOST_PAPER) {
            drizzle = 0.09;
            make(Math.random() * w, -10, (Math.random() - 0.5) * 40, 60 + Math.random() * 60);
          }
        }
        for (let i = confetti.length - 1; i >= 0; i--) {
          const p = confetti[i]!;
          p.life -= dt;
          p.vx *= 1 - 1.9 * dt;
          p.vy = p.vy * (1 - 1.9 * dt) + 420 * dt;
          p.x += p.vx * dt + Math.sin(time * 5 + p.rot) * 0.6;
          p.y += p.vy * dt;
          p.rot += p.vr * dt;
          if (p.life <= 0 || p.y > h + 20) {
            confetti.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = Math.min(1, p.life);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          if (p.shape === 2) sparkle(ctx, 0, 0, p.size * 0.9, p.color);
          else {
            ctx.scale(1, Math.abs(Math.cos(time * 7 + p.rot)) * 0.85 + 0.15);
            ctx.fillStyle = p.color;
            if (p.shape === 0) ctx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
            else {
              ctx.beginPath();
              ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }
        if (scene?.over) scene.over(ctx, w, h, c, age);
        for (let i = 0; i < 9 && !scene; i++) {
          const phase = (time * 0.8 + i * 0.37) % 1;
          const a = i * 2.39 + Math.floor(time * 0.8 + i * 0.37) * 1.7;
          const d = c.r * (0.7 + ((i * 0.31) % 0.45));
          sparkle(ctx, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.86,
            Math.sin(phase * Math.PI) * (6 + (i % 3) * 3) * easeOut(age - spec.burstAt), '#FFFDF0', phase);
        }
      }));
    });
  };

  /** The next great show is near: its pictures are decoded before it is reached, and kept until it is over or far again. */
  let near: { key: string; letGo: Array<() => void> } = { key: '', letGo: [] };
  let looked = 0;
  const lookAhead = (): void => {
    if (performance.now() - looked < 500) return;
    looked = performance.now();
    const s = ui.engine.state();
    const next = HAMMER_LOOK_LEVELS.find((l) => l.level === s.hammerLevel + 1);
    const waits = queue.find((q) => q.reveal.kind === 'evolve')?.reveal;
    const visual = waits?.kind === 'evolve' ? waits.visual : next?.visual;
    const ten = queue.find((q) => q.reveal.kind === 'level' && levelWeight(q.reveal.level) === 'big')?.reveal;
    const level = ten?.kind === 'level' ? ten.level : s.artisanLevel + 1;
    const levelNear = !!ten || (levelWeight(level) === 'big' && s.artisanXp > xpForLevel(s.artisanLevel) * SOON);
    const key = `${visual ?? ''} ${levelNear ? level : ''}`;
    if (key === near.key) return;
    const before = near.letGo;
    near = { key, letGo: [] };
    if (visual) {
      const old = HAMMER_LOOK_LEVELS[Math.max(0, HAMMER_LOOK_LEVELS.findIndex((l) => l.visual === visual) - 1)]!.visual;
      near.letGo.push(setUp(visual), setUp(old));
      void allHere([visual, old]);
    }
    if (levelNear) {
      near.letGo.push(roomUp());
      void allHere([]);
      void preloadSprites(rankSprite(level - 1), rankSprite(level));
    }
    before.forEach((f) => f());
  };

  /** Keeps the three heaviest, in the order they came, and says the rest in one line. */
  const trim = (): void => {
    if (queue.length <= MOST_IN_ROW) return;
    const light = queue.filter((q) => !q.urgent && momentFor(q.reveal, ui));
    const out = light.slice(0, queue.length - MOST_IN_ROW);
    for (const q of out) {
      queue.splice(queue.indexOf(q), 1);
      if (q.reveal.kind === 'era') oldEra = null;
    }
    const words = out.map((q) => momentFor(q.reveal, ui)!.word);
    if (words.length) actions.andMore(words.length > 2 ? `${words.length} more steps done` : words.join(', '));
  };

  /** A new bench waits this long at most for the picture of its cloth. */
  const CLOTH_WAIT_MS = 1500;
  let clothBy = 0;

  const api: Celebrations = {
    push(reveal, urgent = false, afterMs = 0) {
      // The whole screen is for the rare moments only. An ordinary level-up is told by the badge
      // and a note on the goal bar, and an Epic find by its showcase on the stage.
      if (reveal.kind === 'level' && levelWeight(reveal.level) === 'small') return;
      if (reveal.kind === 'era') {
        // two benches at once: the first is skipped, the oldest stays on show
        oldEra ??= Math.max(0, reveal.era - 1);
        clothBy = performance.now() + CLOTH_WAIT_MS;
        void preloadSprites(CLOTH).then(() => (clothBy = 0));
        const old = queue.findIndex((q) => q.reveal.kind === 'era');
        if (old >= 0) queue.splice(old, 1);
      }
      // Only the newest level-up (or Mastery Star) is worth showing, but a new title never pushes out a tenth level.
      if (reveal.kind === 'level' || reveal.kind === 'mastery-star') {
        const lesser = reveal.kind === 'level' && levelWeight(reveal.level) !== 'big';
        const old = queue.findIndex((q) => q.reveal.kind === reveal.kind && !(lesser && q.reveal.kind === 'level' && levelWeight(q.reveal.level) === 'big'));
        if (old >= 0) queue.splice(old, 1);
      }
      const at = performance.now() + afterMs;
      if (urgent) queue.unshift({ reveal, urgent, at });
      else queue.push({ reveal, urgent, at });
      ui.root.toggleAttribute('data-reveal-pending', true);
    },
    update(calm, hold) {
      // Tips wait while a find is still to be shown, so none flashes just before it.
      ui.root.toggleAttribute('data-reveal-pending', queue.length > 0);
      if (!current) lookAhead();
      if (hold || current) return;
      if (queue.length === 0) {
        row = 0;
        return;
      }
      // A level that was already claimed from the Level Road needs no announcement.
      for (let q = queue.length - 1; q >= 0; q--) {
        const r = queue[q]!.reveal;
        if (r.kind === 'level' && ui.engine.state().claimedLevels.includes(r.level)) queue.splice(q, 1);
      }
      const i = queue.findIndex((q) => (q.urgent ? performance.now() >= q.at : calm) && !(q.reveal.kind === 'era' && performance.now() < clothBy));
      if (i < 0) return;
      if (!queue[i]!.urgent && row === 0) trim();
      row = row >= MOST_IN_ROW ? 1 : row + 1;
      const [next] = queue.splice(i, 1);
      if (!next) return;
      try {
        show(next.reveal);
      } catch (err) {
        // A broken reveal must never stall the game loop.
        console.warn('reveal failed', err);
        current = null;
        ui.lock('reveal', false);
      }
    },
    dismiss() {
      current?.close();
    },
    clear() {
      queue.length = row = 0;
      oldEra = null;
      if (current) {
        current.readyAt = 0;
        current.close();
      }
    },
    get active() {
      return current !== null;
    },
    get inRow() {
      return row > 0 && row < MOST_IN_ROW && queue.length > 0;
    },
    get oldEra() {
      return oldEra;
    },
    get kind() {
      return current?.kind ?? null;
    },
  };

  again = (id) => {
    if (!current) hatching({ id, repeat: false, mastery: 0, again: true });
  };
  debut = (id, skin, scene) => {
    if (!current) hatching({ id, repeat: false, mastery: 0, skin, again: scene });
  };
  capsule = (after) => {
    if (current) return;
    const run: { show?: CapsuleShow | null } = {};
    const mine = {
      get node() {
        return run.show!.node;
      },
      close: () => (mine.readyAt === 0 ? run.show?.end() : run.show?.dismiss()),
      readyAt: 1,
      kind: 'hatch' as const,
    };
    run.show = openCapsule(host, ui, (kept) => {
      if (current === mine) current = null;
      if (kept) return hatching({ id: kept.buddy, repeat: false, mastery: 0, skin: kept.id }, after);
      ui.lock('reveal', false);
      after?.();
    });
    if (!run.show) return;
    current = mine;
    ui.lock('reveal', true);
  };
  forced = (reveal) => {
    api.clear();
    show(reveal);
  };

  // What the engine says by itself; what the player does in a menu is pushed by the HUD.
  let seenStars = ui.engine.state().masteryStars ?? 0;
  ui.engine.on((e) => {
    if (e.type === 'hammer-mastery' && e.level >= HAMMER_MASTERY_AT.length) api.push({ kind: 'hammer-mastery', id: e.id, level: e.level });
    else if (e.type === 'crystal-star' && e.stars >= 3) api.push({ kind: 'crystal-star', id: e.crystalId, stars: e.stars });
    else if (e.type === 'mastery-star') {
      if (seenStars === 0 || Math.floor(e.stars / 5) > Math.floor(seenStars / 5)) api.push({ kind: 'mastery-star', stars: e.stars });
      seenStars = e.stars;
    } else if (e.type === 'buddy-hatched') api.push({ kind: 'hatch', id: e.id, repeat: e.repeat, mastery: e.mastery }, true); // asked for with a tap
    else if (e.type === 'look-won') api.push({ kind: 'hatch', id: e.buddy, repeat: false, mastery: 0, skin: e.id });
    else if (e.type === 'hammer-forged') {
      if (!roadIsPaying()) api.push({ kind: 'forge', id: e.id, step: e.step }, true); // the Journey tells its own
    } else if (e.type === 'star-up' && e.stars >= 4) api.push({ kind: 'place-star', place: e.tier, stars: e.stars });
    else if (e.type === 'chapter-prize') api.push({ kind: 'chapter', place: e.place, at: e.at });
    else if (e.type === 'reset') seenStars = ui.engine.state().masteryStars ?? 0;
  });
  return api;
}
