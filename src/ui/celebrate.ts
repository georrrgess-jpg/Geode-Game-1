/** Full-screen reveal celebrations: sunburst, confetti, item art and a queue. */
import { buddyModule } from '../buddy/cast';
import { buddyReady } from '../buddy/draw';
import { masteryProgress } from '../buddy/mastery';
import { BUDDIES, getBuddy, type BuddyId, type BuddyRarity } from '../buddy/roster';
import { FORGE_BONUS } from '../game/forging';
import { CRYSTALS, ERAS, getCrystal, getHammer, getTier, HAMMERS } from '../data/catalog';
import { BUDDY_FORMS, levelRewards } from '../data/rewards';
import {
  buddyCount, buddyForm, CRYSTAL_STAR_BONUS, crackWorth, DISCOVERY_GEMS, HAMMER_LOOK_LEVELS, HAMMER_MASTERY_AT, HAMMER_MASTERY_BONUS,
  MASTERY_STAR_BONUS, masteryStars, MILESTONE_EVERY, MILESTONE_GEMS, POWER_SURGE_MULT, SHARD_BONUS, shardMult, SHELF_BONUS, SHELF_GEMS,
} from '../game/balance';
import { drawEraPreview } from '../render/background';
import { drawBuddyPreview } from '../render/buddyArt';
import { drawCrystal } from '../render/crystalArt';
import { drawGeodePreview } from '../render/geodeRenderer';
import { drawHammerPreview } from '../render/hammerRenderer';
import { drawSprite, preloadSprites, sprite, spriteUrl } from '../render/sprites';
import './celebrate.css';
import { CREAM, formatNum, INK, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { EquippedHammer, HammerId, HammerVisual } from '../shared/types';
import { clamp01, easeOut, easeOutBack, flash, glow, pedestalBase, rays, sparkle, spring } from './art';
import { button as press, centreIn, el, reducedMotion, type Painter, type UiContext } from './dom';
import { setUp } from './hammerStand';
import { CALM_OUT, createHatchEgg, OUT, paintHatched, type Spot } from './hatchShow';
import { createForge, type Forge } from './forge';
import { createEvolve, type Evolve } from './evolve';
import { rewardFrame, type RewardChip } from './frame';
import {
  buddyIcon, coinIcon, crystalsIcon, crystalStarIcon, gemIcon, hammerIcon, masteryStarIcon, shardIcon, starIcon, trophyIcon,
} from './icons';
import { button, stateLine } from './kit';
import { baked, drift, halo, haze, impact, lay, type Light, overhead, plinth, shade, shards, softLayer } from './prizeStage';
import { paintRankHall, RANK_STRIKE, rankForge } from './rankUp';
import { ALL_RANKS, powerCredit, rankAt, unlocksAt } from './sheetRoad';
import { rewardTile } from './text';

export type Reveal =
  | { kind: 'tier'; tier: number }
  | { kind: 'hammer'; id: HammerId }
  | { kind: 'evolve'; visual: HammerVisual; level: number }
  | { kind: 'era'; era: number }
  | { kind: 'crystal'; id: string }
  | { kind: 'shelf-complete'; tier: number }
  | { kind: 'shelf-claim'; tier: number }
  | { kind: 'prestige'; shards: number; total: number }
  | { kind: 'level'; level: number }
  | { kind: 'buddy'; level: number; joined: boolean }
  | { kind: 'hammer-mastery'; id: EquippedHammer; level: number }
  | { kind: 'crystal-star'; id: string; stars: number }
  | { kind: 'mastery-star'; stars: number }
  | { kind: 'hatch'; id: BuddyId; repeat: boolean; mastery: number }
  | { kind: 'forge'; id: HammerId; step: number }
  | { kind: 'chapter'; place: number; at: 3 | 5 };

export interface Celebrations {
  /** urgent: the player caused it from a menu, so show it at once. */
  push(reveal: Reveal, urgent?: boolean): void;
  /** `calm`: nothing is going on, so passive reveals may interrupt. `hold`: show nothing at all. */
  update(calm: boolean, hold: boolean): void;
  dismiss(): void;
  clear(): void;
  readonly active: boolean;
  /** The kind of reveal on screen, if any. */
  readonly kind: Reveal['kind'] | null;
}

interface Actions {
  openShelf(tier: number): void;
  claimLevel(level: number): void;
}

const IGNORE_MS = 450;
/** A great discovery waits for the in-play fanfare, then takes the screen without waiting for calm. */
const DISCOVERY_DELAY_MS = 1900;
/** Where the thing on show stands, in radii under the middle of its stage, if not at the foot of it. */
const STAND: Partial<Record<Reveal['kind'], number>> = { buddy: 0.87, hatch: 0.9, crystal: 0.94, tier: 0.96 };
/** The feet of a hatched buddy in half stages below its middle: 0.86 down the art canvas, which is 1.24 stages high. */
const HATCH_FEET = (0.86 - 0.5) * 1.24 * 2;
const BUDDY_COLOR: Record<BuddyRarity, string> = {
  COMMON: '#48B4F5', RARE: '#2F7BFF', EPIC: '#B44DFF', LEGENDARY: '#FFB62E', CELESTIAL: '#FF5FB8',
};
const PRISM = ['#FF3D9A', '#FFB020', '#FFF07A', '#19F0B4', '#1FDCFF', '#B44DFF'];

function bigStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number): void {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.48;
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 0; i < 10; i++) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[(i + 1) % 10]!;
    ctx.fillStyle = i % 2 === 0 ? '#FFE680' : '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(3, r * 0.06);
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  sparkle(ctx, x - r * 0.22, y - r * 0.3, r * 0.2, '#FFFDF0');
}

/** A framed view into a place, `w` wide, standing on its foot at (0, 0). `k`: seconds since it rose. */
function placeCard(ctx: CanvasRenderingContext2D, tier: number, w: number, k: number): void {
  const h = w * 1.18;
  const back = sprite(`place/${tier}-back`);
  const front = sprite(`place/${tier}-front`);
  const map = sprite(`map/${tier}`);
  if (!back && !map) return;
  ctx.save();
  ctx.translate(-w / 2, -h);
  const frame = baked('place-frame', 300, 354, (c) => {
    c.lineJoin = 'round';
    const ring = (inset: number, rad: number, wide: number, ink: string | CanvasGradient): void => {
      c.beginPath();
      c.roundRect(inset, inset, 300 - inset * 2, 354 - inset * 2, rad);
      c.lineWidth = wide;
      c.strokeStyle = ink;
      c.stroke();
    };
    const gold = c.createLinearGradient(0, 0, 300, 354);
    gold.addColorStop(0, '#FFF6C4');
    gold.addColorStop(0.3, '#F6BE3C');
    gold.addColorStop(0.55, '#FFEFA6');
    gold.addColorStop(1, '#A8640C');
    ring(10, 26, 20, INK);
    ring(10, 26, 14, gold);
    ring(17.5, 19, 2, 'rgba(60,26,2,0.7)');
  });
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(w * 0.035, w * 0.035, w * 0.93, h - w * 0.07, w * 0.07);
  ctx.clip();
  ctx.fillStyle = '#0B2A2E';
  ctx.fillRect(0, 0, w, h);
  // the view draws nearer, the front of it faster than the back
  const near = 1 - easeOut(k / 2.6);
  const cover = (img: CanvasImageSource & { width: number; height: number }, grow: number): void => {
    const s = Math.max(w / img.width, h / img.height) * grow;
    ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
  };
  if (back) cover(back, 1.28 - near * 0.16);
  if (back && front) {
    // the front is only the foot of the picture
    const f = (h / back.height) * (1.24 - near * 0.24);
    ctx.drawImage(front, (w - front.width * f) / 2, h - front.height * f * 0.94, front.width * f, front.height * f);
  }
  // the place itself, sharp in front of its soft backdrop
  if (map) {
    const m = w * (0.98 - near * 0.2);
    ctx.drawImage(map, (w - m) / 2, h * 0.54 - m / 2, m, m);
  }
  // a sheen across the glass
  const p = ((k * 0.42) % 1.5) * 1.6 - 0.4;
  if (p < 1.3) {
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(w * p, 0);
    ctx.lineTo(w * (p + 0.16), 0);
    ctx.lineTo(w * (p - 0.12), h);
    ctx.lineTo(w * (p - 0.28), h);
    ctx.fill();
  }
  ctx.restore();
  ctx.drawImage(frame, 0, 0, w, h);
  ctx.restore();
}

/** The rendered hammer when it is ready, the painted one until then. */
function hammerArt(ctx: CanvasRenderingContext2D, id: HammerVisual, size: number, time: number): void {
  if (!drawSprite(ctx, `hammer/${id}`, 0, 0, size)) drawHammerPreview(ctx, id, 0, 0, size, time);
}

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
  line: string;
  /** The rarity, on a ribbon of its own colour under the name. */
  band?: string;
  /** At most three. */
  chips: RewardChip[];
  /** A level-up: its own ceremony. */
  level?: number;
  /** Further markup between the line and the chips. */
  extra?: string;
  color: string;
  burstAt: number;
  grand: boolean;
  art: Painter;
  /** A hammer is not just shown: it is forged, in a sequence of its own (see forge.ts). */
  forge?: { visual: HammerVisual; from?: HammerVisual };
}

const times = (v: number): string => (v < 1000 ? v.toFixed(1) : formatNum(v));
const lower = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
const chip = (icon: string, word: string): RewardChip => ({ icon, word });

/** 0.001 -> "0.1", without the float noise. */
const percent = (v: number): number => Math.round(v * 1000) / 10;

/** The six crystals of a place as little velvet seats: what is in, what is still missing. */
function shelfRow(tier: number, id: string, ui: UiContext): string {
  const found = ui.engine.state().discovered;
  const set = CRYSTALS.filter((c) => c.tier === tier).sort((a, b) => a.slot - b.slot);
  const have = set.filter((c) => (found[c.id] ?? 0) > 0 || c.id === id).length;
  const seats = set.map((c) => {
    const url = spriteUrl(`crystal/${c.id}`);
    const got = (found[c.id] ?? 0) > 0 || c.id === id;
    return `<li class="${got ? 'is-got' : ''}${c.id === id ? ' is-new' : ''}" style="--rar:${RARITY_COLOR[c.rarity]}">${url ? `<img alt="" src="${url}">` : ''}</li>`;
  }).join('');
  return `<div class="reveal-shelf"><small>${getTier(tier).place}: ${have} of ${set.length}</small><ol>${seats}</ol></div>`;
}

function describe(r: Reveal, ctxUi: UiContext): Spec {
  switch (r.kind) {
    case 'tier': {
      const t = getTier(r.tier);
      void preloadSprites(`place/${t.tier}-`, `map/${t.tier}`);
      // what a crack pays with the upgrades held now, as the Map counts it
      const worth = (tier: number): string => {
        const { hammerLevel, tierCracks } = ctxUi.engine.state();
        return formatNum(crackWorth({
          tier, hammerLevel, stars: masteryStars(tierCracks[tier - 1] ?? 0), globalMult: ctxUi.engine.coinMultiplier(),
        }));
      };
      return {
        ribbon: 'New place',
        name: t.place,
        line: `Home of the ${t.name}: richer geodes and six new crystals.`,
        chips: [chip(coinIcon(), `${worth(r.tier)} a crack, was ${worth(Math.max(1, r.tier - 1))}`), chip(crystalsIcon(), 'Six new crystals')],
        color: t.accent,
        burstAt: 0.9,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const cx = w / 2;
          const cy = h / 2;
          const R = Math.min(w, h) * 0.34;
          const open = age >= 0.9;
          const k = age - 0.9;
          const build = clamp01((age - 0.25) / 0.65);
          const s = open ? 1 + 0.26 * Math.exp(-6 * k) * Math.cos(14 * k) : spring(age);
          glow(ctx, cx, cy, R * 1.45, t.accent, open ? 0.8 : build * 0.9);
          ctx.save();
          ctx.translate(cx + (open ? 0 : Math.sin(age * 58) * build * R * 0.09), cy);
          if (!open) ctx.rotate(Math.sin(age * 43) * build * 0.07);
          ctx.scale(s, s);
          const whole = sprite(`geode/${t.tier}-mythic`);
          const half = sprite(`geode/${t.tier}-half`);
          if (open && half) {
            const apart = R * 0.9 * easeOutBack(clamp01(k / 0.5));
            for (const side of [-1, 1]) {
              ctx.save();
              ctx.translate(side * apart, R * 0.1);
              ctx.rotate(side * 0.24);
              ctx.scale(side > 0 ? -1 : 1, 1);
              ctx.drawImage(half, -R * 1.35, -R * 1.35, R * 2.7, R * 2.7);
              ctx.restore();
            }
          } else if (!open && whole) ctx.drawImage(whole, -R * 1.45, -R * 1.45, R * 2.9, R * 2.9);
          else drawGeodePreview(ctx, t.tier, 0, 0, R, 1, time, { open });
          ctx.restore();
          // the way opens: a view of the new place rises between the halves and lands on the plinth
          const up = reducedMotion() ? 1 : clamp01((k - 0.1) / 0.34);
          if (open && up > 0) {
            const down = k - 0.44;
            const land = down < 0 || reducedMotion() ? 0 : Math.exp(-down * 8) * Math.cos(down * 24) * 0.12;
            ctx.save();
            ctx.translate(cx, cy + R * 1.12 - Math.sin(up * Math.PI) * R * 0.5);
            ctx.scale((0.35 + 0.65 * up) * (1 + land), (0.35 + 0.65 * up) * (1 - land));
            placeCard(ctx, t.tier, R * 1.62, k);
            ctx.restore();
          }
          flash(ctx, cx, cy, R, k);
        },
      };
    }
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
        forge: { visual: hm.id },
      };
    }
    case 'evolve': {
      const i = Math.max(1, HAMMER_LOOK_LEVELS.findIndex((l) => l.visual === r.visual));
      const look = HAMMER_LOOK_LEVELS[i]!;
      const old = HAMMER_LOOK_LEVELS[i - 1]!;
      const color = ({ iron: '#A9C2E8', brass: '#F2B84B', gold: '#FFD23F', plasma: '#C86BFF' } as Record<string, string>)[r.visual] ?? '#FFD23F';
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
    case 'era': {
      const era = ERAS[r.era]!;
      return {
        ribbon: 'New workshop',
        name: era.name,
        line: era.blurb,
        chips: [chip(trophyIcon(), `Level ${Math.max(era.minLevel, ctxUi.engine.state().artisanLevel)}`)],
        color: ['#E8B060', '#D9964A', '#E9C46A', '#E0557A', '#6FD38C', '#9FD8FF'][r.era] ?? '#E9C46A',
        burstAt: 0.35,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const fw = w * 0.8;
          const fh = Math.min(h * 0.76, fw);
          const s = spring(age);
          ctx.save();
          ctx.translate(w / 2, h / 2);
          ctx.scale(s, s);
          ctx.rotate(Math.sin(time * 1.3) * 0.012);
          const x = -fw / 2;
          const y = -fh / 2;
          const frame = (inset: number, rad: number): void => {
            ctx.beginPath();
            ctx.roundRect(x + inset, y + inset, fw - inset * 2, fh - inset * 2, rad);
          };
          ctx.fillStyle = '#C98A2E';
          frame(0, 20);
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = INK;
          ctx.stroke();
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#FFE3A0';
          frame(4, 16);
          ctx.stroke();
          ctx.save();
          frame(10, 11);
          ctx.clip();
          ctx.fillStyle = '#241827';
          ctx.fillRect(x, y, fw, fh);
          // iris wipe with a slow zoom into the new room
          ctx.beginPath();
          ctx.arc(0, 0, easeOut((age - 0.2) / 0.8) * Math.hypot(fw, fh) * 0.55, 0, Math.PI * 2);
          ctx.clip();
          const z = 1 + 0.16 * (1 - easeOut(age / 2.4));
          ctx.scale(z, z);
          drawEraPreview(ctx, r.era, x + 10, y + 10, fw - 20, fh - 20, time);
          ctx.restore();
          ctx.lineWidth = 3;
          ctx.strokeStyle = INK;
          frame(10, 11);
          ctx.stroke();
          for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
            sparkle(ctx, (sx * fw) / 2, (sy * fh) / 2, 8 + 5 * Math.abs(Math.sin(time * 3 + sx + sy * 2)), '#FFF8DC');
          }
          ctx.restore();
        },
      };
    }
    case 'crystal': {
      const c = getCrystal(r.id);
      const mythic = c.rarity === 'MYTHIC';
      const epic = c.rarity === 'EPIC';
      const burst = mythic ? 1.05 : epic ? 0.7 : 0.5;
      const rays2 = mythic ? ['#FF3D9A', '#FFB020', '#FFF07A', '#19F0B4', '#1FDCFF', '#B44DFF'] : [RARITY_COLOR[c.rarity]];
      return {
        rarity: mythic ? 'mythic' : epic ? 'epic' : undefined,
        ribbon: `${RARITY_LABEL[c.rarity]} find`,
        name: c.name,
        line: `${mythic ? 'The rarest treasure of' : 'A new treasure from'} the ${getTier(c.tier).name}. It now rests on your Crystal Shelf.`,
        chips: [
          chip(gemIcon(), `+${DISCOVERY_GEMS[c.rarity]} gems`),
          chip(crystalStarIcon(1), `+${percent(CRYSTAL_STAR_BONUS)}% coins`),
        ],
        extra: shelfRow(c.tier, c.id, ctxUi),
        color: RARITY_COLOR[c.rarity],
        burstAt: burst,
        grand: mythic || epic,
        art: (ctx, time, w, h, age) => {
          const cx = w / 2;
          const cy = h * 0.47;
          const size = Math.min(w, h) * (mythic ? 0.72 : 0.64);
          const after = age - burst;
          const paint = (x: number, y: number, s: number, turn: number, rot: number): void => {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rot);
            ctx.scale(turn, 1);
            if (!drawSprite(ctx, `crystal/${c.id}`, 0, 0, s)) drawCrystal(ctx, c, 0, 0, s, time, { glow: true });
            ctx.restore();
          };
          if (after < 0 && !reducedMotion()) {
            // the build-up: a slow beat in the dark, light and motes drawn inward
            const k = clamp01(age / burst);
            glow(ctx, cx, cy, size * (0.25 + 0.45 * k), '#FFFFFF', k * 0.9);
            for (let n = 0; n < 16; n++) {
              const p = (k * 1.7 + n / 16) % 1;
              const a = n * 2.4 + k * 3;
              sparkle(ctx, cx + Math.cos(a) * (1 - p) * size * 0.75, cy + Math.sin(a) * (1 - p) * size * 0.75,
                3 + 7 * p, rays2[n % rays2.length]!);
            }
            const shiver = Math.sin(age * 55) * k * size * 0.025;
            ctx.save();
            ctx.globalAlpha = 0.9;
            paint(cx + shiver, cy, size * (0.62 - 0.24 * k), Math.cos(k * k * Math.PI * 8) || 0.1, 0);
            ctx.restore();
            return;
          }
          // the reveal: it bursts out huge, spins to face you and keeps turning
          const k = clamp01(after / 0.6);
          const spin = reducedMotion() ? 1 : Math.cos((1 - easeOut(k)) * Math.PI * 4);
          const turn = (Math.abs(spin) < 0.14 ? 0.14 : spin) * (1 - 0.12 * Math.abs(Math.sin(time * 1.7)) * k);
          rays(ctx, cx, cy, size * 0.82 * easeOut(after / 0.4), mythic ? 12 : 9, time * 0.5, RARITY_COLOR[c.rarity], 0.75);
          rays(ctx, cx, cy, size * 0.6 * easeOut(after / 0.4), 8, -time * 0.8, '#FFF8E0', 0.55);
          glow(ctx, cx, cy, size * 0.7, RARITY_COLOR[c.rarity], 0.85);
          const orbit = (front: boolean): void => {
            const n = mythic ? 12 : 7;
            for (let i = 0; i < n; i++) {
              const a = time * 1.3 + (i / n) * Math.PI * 2;
              if (Math.sin(a) > 0 !== front) continue;
              sparkle(ctx, cx + Math.cos(a) * size * 0.6, cy + Math.sin(a) * size * 0.2,
                (front ? 11 : 7) * easeOut(after), rays2[i % rays2.length]!, time * 2);
            }
          };
          orbit(false);
          paint(cx, cy + Math.sin(time * 2) * 5, size * (0.4 + 0.6 * easeOutBack(k)), turn, Math.sin(time * 1.4) * 0.05);
          orbit(true);
          flash(ctx, cx, cy, size * 0.6, after);
        },
      };
    }
    case 'shelf-complete':
    case 'shelf-claim': {
      const t = getTier(r.tier);
      const claimed = r.kind === 'shelf-claim';
      const set = CRYSTALS.filter((c) => c.tier === t.tier).sort((a, b) => a.slot - b.slot);
      return {
        ribbon: claimed ? 'Bonus claimed' : 'Shelf complete',
        name: `${t.name} set`,
        line: claimed
          ? 'This museum case now boosts every coin you earn, forever.'
          : 'All six found! Claim the case on your Crystal Shelf.',
        chips: [chip(coinIcon(), `+${Math.round(SHELF_BONUS * 100)}% coins`), chip(gemIcon(), `+${SHELF_GEMS} gems`)],
        color: claimed ? '#FFD23F' : t.accent,
        burstAt: 1.05,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const cellW = w / 3;
          const size = Math.min(cellW * 0.86, h * 0.34);
          const sweep = ((time * 0.55) % 1.6) - 0.3;
          set.forEach((c, i) => {
            const col = i % 3;
            const row = Math.floor(i / 3);
            const x = cellW * (col + 0.5);
            const y = h * (row === 0 ? 0.3 : 0.72) + (col === 1 ? -h * 0.04 : 0);
            const a = age - 0.12 - i * 0.14;
            pedestalBase(ctx, x, y + size * 0.45, size * 0.46);
            if (a <= 0) return;
            const s = spring(a);
            glow(ctx, x, y, size * 0.72, RARITY_COLOR[c.rarity], 0.6);
            ctx.save();
            ctx.translate(x, y + Math.sin(time * 2 + i) * 3);
            ctx.scale(s, s);
            drawCrystal(ctx, c, 0, 0, size, time, { glow: true });
            ctx.restore();
            flash(ctx, x, y, size * 0.5, a - 0.05);
            const near = 1 - Math.min(1, Math.abs(x / w - sweep) * 5);
            if (near > 0) sparkle(ctx, x + size * 0.22, y - size * 0.26, size * 0.26 * near, '#FFFFFF');
          });
        },
      };
    }
    case 'level': {
      const rank = rankAt(r.level);
      const { selectedTier } = ctxUi.engine.state();
      const opens = unlocksAt(r.level, powerCredit(ctxUi.engine));
      return {
        ribbon: `Level ${r.level}, new title`,
        name: rank.name,
        line: opens.length ? `Now open: ${opens.map((u, i) => (i ? lower(u.text) : u.text)).join(', ')}.` : 'Your prize is waiting.',
        // the prizes; what the level opens is said in the line
        chips: levelRewards(r.level).map((x) => {
          const tile = rewardTile(x, selectedTier);
          return chip(tile.icon, tile.label);
        }),
        level: r.level,
        color: rank.hue,
        burstAt: RANK_STRIKE,
        grand: true,
        art: rankForge(ctxUi, r.level, reducedMotion()),
      };
    }
    case 'buddy': {
      const count = buddyCount(r.level);
      const form = buddyForm(r.level);
      const def = BUDDY_FORMS[form]!;
      const newForm = !r.joined || r.level === 1 || def.level === r.level;
      return {
        ribbon: r.level === 1 ? 'Meet your buddy' : r.joined ? 'A friend joins' : 'Buddy evolved',
        name: newForm ? def.name : `${count} buddies`,
        line: r.level === 1
          ? 'Pip chips each waiting rock for a bonus. Only your hit opens it!'
          : r.joined ? 'Another little helper takes a place on your bench.' : 'A mighty new shape for your little helper.',
        chips: [chip(buddyIcon(), `Buddy level ${r.level}`), ...(r.level % MILESTONE_EVERY === 0 ? [chip(gemIcon(), `+${MILESTONE_GEMS} gems`)] : [])],
        color: '#48B4F5',
        burstAt: 0.6,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const cx = w / 2;
          const cy = h / 2;
          const size = Math.min(w, h) * 0.66;
          const s = spring(age - 0.1);
          rays(ctx, cx, cy, size * 0.95, 10, time * 0.4, '#BDEBFF', 0.6);
          glow(ctx, cx, cy, size * 0.8, '#48B4F5', 0.75);
          ctx.save();
          ctx.translate(cx, cy + size * 0.52);
          ctx.scale(s, s);
          if (!drawSprite(ctx, `buddy/${form}-idle`, 0, -size * 0.52, size * 1.15)) {
            drawBuddyPreview(ctx, form, 0, -size * 0.52, size, time);
          }
          ctx.restore();
          flash(ctx, cx, cy, size * 0.55, age - 0.6);
        },
      };
    }
    case 'hatch': {
      const def = getBuddy(r.id);
      const color = BUDDY_COLOR[def.rarity];
      const { lead, owned } = ctxUi.engine.state().buddies;
      const { have, next } = masteryProgress(owned[r.id]?.rocks ?? 0);
      return {
        ribbon: r.repeat ? 'An old friend again' : 'A new buddy',
        name: def.name,
        band: def.rarity[0] + def.rarity.slice(1).toLowerCase(),
        line: r.repeat ? 'The egg brings you two closer' : def.perk.line,
        chips: [
          chip(trophyIcon(), r.repeat ? `+${r.mastery} rocks together` : next === null ? 'Best friends' : `${have} of ${next} rocks together`),
          ...(lead === r.id ? [chip(buddyIcon(), 'On your bench')] : []),
        ],
        color,
        burstAt: reducedMotion() ? CALM_OUT : OUT,
        grand: true,
        art: () => undefined,
      };
    }
    case 'forge': {
      const hm = getHammer(r.id);
      const step = ['I', 'II', 'III'][r.step - 1] ?? 'III';
      return {
        ribbon: `Forged to ${step}`,
        name: hm.name,
        line: r.step >= 3 ? 'It cannot be forged any further.' : 'New parts, and more coins while you hold it.',
        chips: [chip(coinIcon(), `+${percent(r.step * FORGE_BONUS)}% coins`), chip(hammerIcon(), `Step ${r.step} of 3`)],
        color: hm.accent,
        burstAt: 0.55,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const size = Math.min(w, h) * 0.72;
          const k = easeOutBack(clamp01(age / 0.55));
          glow(ctx, w / 2, h / 2, size * 0.7, hm.accent, 0.8);
          ctx.save();
          ctx.translate(w / 2, h / 2 + Math.sin(time * 2.2) * 5);
          ctx.scale(k, k);
          hammerArt(ctx, r.id, size, time);
          ctx.restore();
          flash(ctx, w / 2, h / 2, size * 0.5, age - 0.55);
        },
      };
    }
    case 'chapter': {
      const t = getTier(r.place);
      const full = r.at === 5;
      return {
        ribbon: full ? 'Chapter complete' : 'Chapter prize',
        name: t.place,
        line: full ? `All five done: ${t.place} gives you its hammer stand and an egg.` : `Three of five done: the trophy of ${t.place} is yours.`,
        chips: full ? [chip(hammerIcon(), 'Hammer stand'), chip(buddyIcon(), 'Place egg')] : [chip(trophyIcon(), 'Bench trophy')],
        color: '#FFC93C',
        burstAt: 0.6,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const size = Math.min(w, h) * 0.72;
          const k = easeOutBack(clamp01(age / 0.6));
          rays(ctx, w / 2, h / 2, size * 0.9, 12, time * 0.25, '#FFE28A', 0.5);
          ctx.save();
          ctx.translate(w / 2, h / 2);
          ctx.scale(k, k);
          if (!drawSprite(ctx, `map/${r.place}`, 0, 0, size)) drawGeodePreview(ctx, r.place, 0, 0, size * 0.4, 1, time);
          ctx.restore();
          flash(ctx, w / 2, h / 2, size * 0.5, age - 0.6);
        },
      };
    }
    case 'hammer-mastery': {
      const look = [...HAMMER_LOOK_LEVELS].reverse().find((l) => ctxUi.engine.state().hammerLevel >= l.level) ?? HAMMER_LOOK_LEVELS[0]!;
      const visual: HammerVisual = r.id === 'standard' ? look.visual : r.id;
      const hm = r.id === 'standard' ? null : getHammer(r.id);
      const color = hm?.accent ?? '#FFC93C';
      return {
        ribbon: r.level >= HAMMER_MASTERY_AT.length ? 'Hammer mastered' : 'Hammer mastery',
        name: hm?.name ?? 'Trusty Hammer',
        line: `Mastery ${r.level} of ${HAMMER_MASTERY_AT.length}: it pays more for as long as you hold it.`,
        chips: [chip(coinIcon(), `+${percent(r.level * HAMMER_MASTERY_BONUS)}% coins`)],
        extra: `<div class="reveal-pips">${HAMMER_MASTERY_AT.map((_, i) => `<span class="${i < r.level ? 'is-on' : ''}">${starIcon('', i >= r.level)}</span>`).join('')}</div>`,
        color,
        burstAt: 0.55,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const size = Math.min(w, h) * 0.72;
          const k = easeOutBack(clamp01(age / 0.55));
          glow(ctx, w / 2, h / 2, size * 0.7, color, 0.8);
          ctx.save();
          ctx.translate(w / 2, h / 2 + Math.sin(time * 2.2) * 5);
          ctx.rotate((1 - k) * -3 + Math.sin(time * 1.5) * 0.06);
          ctx.scale(k, k);
          hammerArt(ctx, visual, size, time);
          ctx.restore();
          flash(ctx, w / 2, h / 2, size * 0.5, age - 0.55);
        },
      };
    }
    case 'crystal-star': {
      const c = getCrystal(r.id);
      const metal = ['#E89A5A', '#CFE0F5', '#FFD23F'][Math.max(0, Math.min(2, r.stars - 1))]!;
      const metalName = ['Bronze', 'Silver', 'Gold'][Math.max(0, Math.min(2, r.stars - 1))]!;
      return {
        ribbon: `${metalName} star`,
        name: c.name,
        line: `Found again and again: your ${c.name} now wears a ${metalName.toLowerCase()} star.`,
        chips: [chip(crystalStarIcon(r.stars), `+${percent(CRYSTAL_STAR_BONUS)}% coins for good`)],
        extra: shelfRow(c.tier, c.id, ctxUi),
        color: metal,
        burstAt: 0.6,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const size = Math.min(w, h) * 0.6;
          const cy = h * 0.52;
          glow(ctx, w / 2, cy, size * 0.8, RARITY_COLOR[c.rarity], 0.85);
          ctx.save();
          ctx.translate(w / 2, cy + Math.sin(time * 2) * 4);
          const k = spring(age);
          ctx.scale(k, k);
          if (!drawSprite(ctx, `crystal/${c.id}`, 0, 0, size)) drawCrystal(ctx, c, 0, 0, size, time, { glow: true });
          ctx.restore();
          const drop = easeOutBack(clamp01((age - 0.35) / 0.45));
          if (drop > 0) {
            const sx = w / 2 + size * 0.42;
            const sy = cy - size * 0.42;
            if (!drawSprite(ctx, `icon/cstar-${Math.max(1, Math.min(3, r.stars))}`, sx, sy, size * 0.5 * drop)) bigStar(ctx, sx, sy, size * 0.22 * drop, 0);
          }
          flash(ctx, w / 2, cy, size * 0.6, age - 0.6);
        },
      };
    }
    case 'mastery-star': {
      return {
        ribbon: 'Mastery star',
        name: `${formatNum(r.stars)} ${r.stars === 1 ? 'star' : 'stars'}`,
        line: 'Past the last level, your craft still grows. Every star pays for ever.',
        chips: [chip(masteryStarIcon(), `+${formatNum(percent(r.stars * MASTERY_STAR_BONUS))}% coins`)],
        color: '#FFD27A',
        burstAt: 0.7,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const cx = w / 2;
          const cy = h / 2;
          const size = Math.min(w, h) * 0.72;
          const k = easeOutBack(clamp01(age / 0.7));
          glow(ctx, cx, cy, size * 0.75, '#FFD27A', 0.85);
          ctx.save();
          ctx.translate(cx, cy + Math.sin(time * 2) * 4);
          ctx.rotate((1 - k) * 4 + Math.sin(time * 1.2) * 0.07);
          ctx.scale(k, k);
          if (!drawSprite(ctx, 'icon/mastery-star', 0, 0, size)) bigStar(ctx, 0, 0, size * 0.45, 0);
          ctx.restore();
          for (let i = 0; i < 8; i++) {
            const a = time * 0.9 + (i / 8) * Math.PI * 2;
            sparkle(ctx, cx + Math.cos(a) * size * 0.56, cy + Math.sin(a) * size * 0.56, (6 + 4 * Math.sin(time * 4 + i)) * easeOut(age - 0.4), '#FFF8DC');
          }
          flash(ctx, cx, cy, size * 0.55, age - 0.7);
        },
      };
    }
    case 'prestige': {
      return {
        ribbon: 'Starlight prestige',
        name: `+${formatNum(r.shards)} star shard${r.shards === 1 ? '' : 's'}`,
        line: `The workshop begins anew, shining brighter. Each shard adds +${Math.round(SHARD_BONUS * 100)}% coins.`,
        chips: [
          chip(shardIcon(), `${formatNum(r.total)} owned`),
          chip(coinIcon(), `×${times(shardMult(r.total))} coins, was ×${times(shardMult(Math.max(0, r.total - r.shards)))}`),
        ],
        color: '#FFD23F',
        burstAt: 1.15,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const cx = w / 2;
          const cy = h / 2;
          const R = Math.min(w, h) * 0.36;
          const after = age - 1.15;
          if (after < 0) {
            glow(ctx, cx, cy, R * (0.4 + age * 0.7), '#FFE680', age / 1.15);
            for (let i = 0; i < 18; i++) {
              const k = clamp01((age - i * 0.025) / 0.85);
              const dist = (1 - k * k) * R * 1.55;
              const a = (i / 18) * Math.PI * 2 + k * 3.4;
              sparkle(ctx, cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, 8 + (i % 3) * 4, i % 2 ? '#FFFFFF' : '#FFD23F', k * 6);
            }
            return;
          }
          const s = 1 + 0.4 * Math.exp(-5 * after) * Math.cos(12 * after);
          glow(ctx, cx, cy, R * 1.45, '#FFD23F', 0.8);
          bigStar(ctx, cx, cy, R * s * spring(after + 0.12), Math.sin(time * 1.2) * 0.08);
          for (let i = 0; i < 6; i++) {
            const a = time * 0.9 + (i / 6) * Math.PI * 2;
            sparkle(ctx, cx + Math.cos(a) * R * 1.22, cy + Math.sin(a) * R * 1.22, 7 + 4 * Math.sin(time * 4 + i), '#FFF8DC');
          }
          flash(ctx, cx, cy, R, after);
        },
      };
    }
  }
}

interface Confetto {
  x: number; y: number; vx: number; vy: number; rot: number; vr: number; size: number; color: string; shape: number; life: number;
}

// ---------- tests: every kind of reveal, with its longest words ----------
const FORCED: Record<Reveal['kind'], (longest: boolean) => Reveal> = {
  tier: () => ({ kind: 'tier', tier: 5 }),
  hammer: (l) => ({ kind: 'hammer', id: (l ? [...HAMMERS].sort((a, b) => b.perk.length + b.name.length - a.perk.length - a.name.length)[0]! : HAMMERS[0]!).id }),
  evolve: () => ({ kind: 'evolve', visual: 'plasma', level: 40 }),
  era: (l) => ({ kind: 'era', era: l ? ERAS.reduce((m, e, i) => (e.blurb.length > ERAS[m]!.blurb.length ? i : m), 0) : 1 }),
  crystal: (l) => {
    const set = CRYSTALS.filter((c) => c.rarity === 'MYTHIC');
    return { kind: 'crystal', id: (l ? set.sort((a, b) => b.name.length - a.name.length)[0]! : set[0]!).id };
  },
  'shelf-complete': (l) => ({ kind: 'shelf-complete', tier: l ? longestTier() : 1 }),
  'shelf-claim': (l) => ({ kind: 'shelf-claim', tier: l ? longestTier() : 1 }),
  prestige: (l) => ({ kind: 'prestige', shards: l ? 98_765 : 3, total: l ? 123_456 : 3 }),
  level: (l) => ({ kind: 'level', level: l ? 30 : 10 }),
  buddy: (l) => ({ kind: 'buddy', level: l ? 20 : 1, joined: !l }),
  'hammer-mastery': () => ({ kind: 'hammer-mastery', id: 'standard', level: HAMMER_MASTERY_AT.length }),
  'crystal-star': (l) => ({ kind: 'crystal-star', id: l ? [...CRYSTALS].sort((a, b) => b.name.length - a.name.length)[0]!.id : CRYSTALS[0]!.id, stars: 3 }),
  'mastery-star': (l) => ({ kind: 'mastery-star', stars: l ? 12_345 : 1 }),
  hatch: (l) => {
    const longest = [...BUDDIES].sort((a, b) => b.name.length + b.perk.line.length - a.name.length - a.perk.line.length)[0]!;
    return { kind: 'hatch', id: l ? longest.id : 'pip', repeat: l, mastery: l ? 200 : 0 };
  },
  forge: (l) => ({ kind: 'forge', id: (l ? [...HAMMERS].sort((a, b) => b.name.length - a.name.length)[0]! : HAMMERS[0]!).id, step: l ? 3 : 1 }),
  chapter: (l) => ({ kind: 'chapter', place: l ? longestTier() : 1, at: l ? 5 : 3 }),
};
const longestTier = (): number => CRYSTALS.map((c) => c.tier).reduce((m, t) => (getTier(t).name.length > getTier(m).name.length ? t : m), 1);

let forced: ((reveal: Reveal) => void) | null = null;

/** Put a reveal on screen now, over whatever is there. `level` picks the level or place. For tests and the debug hook only. */
export function forceReveal(kind: Reveal['kind'], o: { longest?: boolean; level?: number } = {}): void {
  const r = FORCED[kind](!!o.longest);
  if (o.level !== undefined) {
    if (r.kind === 'level' || r.kind === 'buddy') r.level = o.level;
    else if (r.kind === 'tier') r.tier = o.level;
  }
  forced?.(r);
}

export function createCelebrations(host: HTMLElement, ui: UiContext, actions: Actions): Celebrations {
  const queue: Array<{ reveal: Reveal; urgent: boolean; at: number }> = [];
  /** Where the nest was when its egg was opened: by the time the page is up it may be gone. */
  let nestAt: Spot | null = null;
  let current: { node: HTMLElement; close: () => void; readyAt: number; kind: Reveal['kind'] } | null = null;

  const show = (reveal: Reveal): void => {
    const spec = describe(reveal, ui);
    const calm = reducedMotion();
    const ladder = spec.level !== undefined;
    const stage = el('div', 'reveal-stage');
    const art = el('canvas', 'reveal-art');
    if (!spec.forge) stage.appendChild(art);
    const extra = spec.extra ? el('div', 'reveal-more', spec.extra) : null;
    const frame = rewardFrame({
      kicker: spec.ribbon, title: spec.name, picture: stage, lines: [spec.line, ...(extra ? [extra] : [])], chips: spec.chips,
      cls: `reveal k-${reveal.kind}`, testid: 'reveal',
    });
    const node = frame.el;
    node.style.setProperty('--theme', spec.color);
    node.style.setProperty('--burst', `${Math.min(spec.burstAt, 1.1)}s`);
    if (spec.rarity) node.dataset.rarity = spec.rarity;
    if (spec.band) {
      const band = el('p', 'reveal-band');
      band.textContent = spec.band;
      frame.head.append(band);
      frame.fit();
    }

    const bg = el('canvas', 'reveal-bg');
    const fx = el('canvas', 'reveal-fx');
    node.prepend(bg);
    if (!spec.forge) node.appendChild(fx);
    if (spec.rarity || ladder) node.appendChild(el('i', 'reveal-flash'));

    const stops: Array<() => void> = [];
    const extras: HTMLButtonElement[] = [];
    let forge: Forge | Evolve | null = null;
    /** A tap on the room while the show runs: a blow of the smith, or the end of the show. */
    const nudge = (): void => {
      if (forge && 'blow' in forge) forge.blow();
      else forge?.skip();
    };
    let skipper: HTMLButtonElement | null = null;
    /** An egg that is still shut: a tap opens it now. */
    let openNow: (() => void) | null = null;
    const close = (): void => {
      // during the forging a dismissal only hurries it along; clear() (readyAt 0) still closes
      if (current && forge && !forge.done && current.readyAt > 0) {
        forge.skip();
        return;
      }
      if (current && openNow && current.readyAt > 0) {
        openNow();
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
    if (reveal.kind === 'hatch' && ui.engine.state().buddies.owned[reveal.id] && ui.engine.state().buddies.lead !== reveal.id) {
      const { id } = reveal;
      extras.push(button({ kind: 'go', label: `Take ${getBuddy(id).whom ?? 'him'} to the bench`, onClick: () => {
        if (performance.now() < (current?.readyAt ?? 0)) return;
        ui.engine.bring(id, 0);
        close();
      } }));
    }
    if (reveal.kind === 'shelf-complete') {
      const tier = reveal.tier;
      extras.push(button({ kind: 'go', label: 'Open shelf', onClick: () => {
        if (performance.now() < (current?.readyAt ?? 0)) return;
        close();
        actions.openShelf(tier);
      } }));
    }
    if (reveal.kind === 'level') {
      const level = reveal.level;
      extras.push(button({ kind: 'claim', label: 'Claim reward', onClick: () => {
        if (performance.now() < (current?.readyAt ?? 0)) return;
        close();
        actions.claimLevel(level);
      } }));
    }
    const cont = button({
      kind: extras.length ? 'quiet' : 'go', label: reveal.kind === 'level' || (reveal.kind === 'hatch' && extras.length) ? 'Later' : reveal.kind === 'evolve' ? 'Take it' : 'Continue', testid: 'reveal-continue', onClick: close,
    });
    cont.disabled = true;
    extras.forEach((b) => (b.disabled = true));
    frame.actions.append(...extras, cont);
    node.addEventListener('click', (ev) => {
      // One tap anywhere that is not a button sends it away.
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
    if (spec.forge) {
      node.classList.add('is-forge');
      skipper = press('reveal-skip', spec.forge.from ? 'Skip' : 'Tap to skip', 'reveal-skip', () => forge?.skip());
      node.appendChild(skipper);
      node.addEventListener('pointerdown', nudge);
    } else if (reveal.kind === 'hatch') {
      node.classList.add('is-hatching');
      node.addEventListener('pointerdown', () => openNow?.());
    } else {
      ui.sound.ui('celebrate');
      if (ladder) {
        window.setTimeout(() => {
          if (current?.node === node) ui.sound.ui('introImpact');
        }, RANK_STRIKE * 1000);
      }
      arm();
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
    const onResize = (): void => {
      centre = null;
    };
    window.addEventListener('resize', onResize);
    stops.push(() => window.removeEventListener('resize', onResize));

    if (spec.forge) {
      const evolving = !!spec.forge.from;
      if (evolving) stops.push(setUp(spec.forge.visual), setUp(spec.forge.from!));
      const show = {
        ...spec.forge,
        accent: spec.color,
        calm: reducedMotion(),
        locate,
        cue(name: 'build' | 'reveal' | 'strike') {
          // an evolution brings its own fanfare with the event (sound.ts)
          if (name === 'build') ui.sound.ui('introRise');
          else if (name === 'strike') ui.sound.ui('introImpact');
          else if (!evolving) ui.sound.ui('forge');
        },
        revealed() {
          node.classList.add('is-revealed');
          skipper?.remove();
          // the tap that skipped must not also dismiss
          if (current?.node === node) current.readyAt = performance.now() + IGNORE_MS;
          arm();
        },
      };
      forge = spec.forge.from ? createEvolve({ ...show, from: spec.forge.from }) : createForge(show);
      // the title and the words are laid out, only unseen, so the hammer knows where to stand
      stops.push(ui.art.add(bg, forge.paint, evolving ? 2 : BACKDROP_DPR));
      return;
    }

    // An egg opens first. `ahead` is what a tap has skipped; all three canvases go by the same clock.
    let ahead = 0;
    let clock = 0;
    let egg: ((ctx: CanvasRenderingContext2D, age: number) => void) | null = null;
    if (reveal.kind === 'hatch') {
      const { id } = reveal;
      const shell = createHatchEgg(id, calm);
      const made = buddyModule(id);
      // its pictures load while the egg still rocks
      if (made) buddyReady(made);
      const from = nestAt;
      nestAt = null;
      let opened = false;
      const open = (): void => {
        if (opened) return;
        opened = true;
        openNow = null;
        node.classList.add('is-revealed');
        if (current?.node !== node) return;
        ui.sound.ui('celebrate');
        // the tap that opened it must not also send it away
        current.readyAt = performance.now() + IGNORE_MS;
        arm();
      };
      openNow = () => {
        ahead = Math.max(ahead, spec.burstAt - clock);
        open();
      };
      egg = (ctx, age) => {
        clock = Math.max(clock, age - ahead);
        const c = locate();
        const size = c.r * 1.2;
        const to = { x: c.x, y: c.y + c.r * HATCH_FEET, size };
        shell.paint(ctx, age, from ?? { x: c.x, y: c.y + c.r * 2.4, size: size * 0.4 }, to);
        if (age >= spec.burstAt) open();
      };
      spec.art = (ctx, time, w, h, age) => paintHatched(ctx, id, spec.color, w, h, time, age + ahead - spec.burstAt, calm);
    }

    stops.push(ui.art.add(bg, (ctx, time, w, h, since) => {
      const age = since + ahead;
      const c = locate();
      if (ladder) return paintRankHall(ctx, w, h, { ...c, time, age, calm });
      paintTheatre(ctx, w, h, {
        x: c.x, y: c.y, r: c.r, hue: spec.color, time, age, burstAt: spec.burstAt, prism: spec.rarity === 'mythic', grand: spec.grand,
        stand: STAND[reveal.kind],
      });
    }, BACKDROP_DPR));

    stops.push(ui.art.add(art, spec.art));

    const confetti: Confetto[] = [];
    const palette = ladder ? ['#FFD23F', CREAM, '#FFA31F', spec.color, '#E8452F'] : [spec.color, '#FFD23F', CREAM, '#2FE6C8', '#FF6B9D'];
    let burstDone = false;
    let lastAge = 0;
    let drizzle = 0;
    stops.push(ui.art.add(fx, (ctx, time, w, h, since) => {
      const age = since + ahead;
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
        const n = calm ? 16 : spec.rarity === 'mythic' ? 180 : spec.grand ? 90 : 50;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const v = 150 + Math.random() * 420;
          make(c.x, c.y, Math.cos(a) * v, Math.sin(a) * v - 220);
        }
      }
      if (burstDone && spec.grand && !calm) {
        drizzle -= dt;
        if (drizzle <= 0 && confetti.length < (spec.rarity === 'mythic' ? 200 : 120)) {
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
      for (let i = 0; i < 9; i++) {
        const phase = (time * 0.8 + i * 0.37) % 1;
        const a = i * 2.39 + Math.floor(time * 0.8 + i * 0.37) * 1.7;
        const d = c.r * (0.7 + ((i * 0.31) % 0.45));
        sparkle(ctx, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.86,
          Math.sin(phase * Math.PI) * (6 + (i % 3) * 3) * easeOut(age - spec.burstAt), '#FFFDF0', phase);
      }
      egg?.(ctx, age);
    }));
  };

  const api: Celebrations = {
    push(reveal, urgent = false) {
      // The whole screen is for the rare moments only. An ordinary level-up is told by the badge
      // and a note on the goal bar, and an Epic find by its showcase on the stage.
      if (reveal.kind === 'level' && !ALL_RANKS.some((x) => x.level === reveal.level)) return;
      if (reveal.kind === 'crystal' && getCrystal(reveal.id).rarity !== 'MYTHIC') return;
      // Only the newest level-up (or Mastery Star) is worth showing.
      if (reveal.kind === 'level' || reveal.kind === 'mastery-star') {
        const old = queue.findIndex((q) => q.reveal.kind === reveal.kind);
        if (old >= 0) queue.splice(old, 1);
      }
      if (queue.length >= 8) queue.shift();
      const at = performance.now();
      if (urgent) queue.unshift({ reveal, urgent, at });
      else queue.push({ reveal, urgent, at });
      ui.root.toggleAttribute('data-reveal-pending', true);
    },
    update(calm, hold) {
      // Tips wait while a find is still to be shown, so none flashes just before it.
      ui.root.toggleAttribute('data-reveal-pending', queue.length > 0);
      if (hold || current || queue.length === 0) return;
      // A level that was already claimed from the Level Road needs no announcement.
      for (let q = queue.length - 1; q >= 0; q--) {
        const r = queue[q]!.reveal;
        if (r.kind === 'level' && ui.engine.state().claimedLevels.includes(r.level)) queue.splice(q, 1);
      }
      // a sell or re-cut choice on screen is never covered
      const offering = ui.root.querySelector('.recut.on') !== null;
      const due = (q: (typeof queue)[number]): boolean =>
        !offering && q.reveal.kind === 'crystal' && getCrystal(q.reveal.id).rarity === 'MYTHIC'
        && performance.now() - q.at >= DISCOVERY_DELAY_MS;
      const i = queue.findIndex((q) => q.urgent || calm || due(q));
      if (i < 0) return;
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
      queue.length = 0;
      if (current) {
        current.readyAt = 0;
        current.close();
      }
    },
    get active() {
      return current !== null;
    },
    get kind() {
      return current?.kind ?? null;
    },
  };

  forced = (reveal) => {
    api.clear();
    show(reveal);
  };

  // The great milestones of the long game get the whole screen, once things are calm. The small
  // steps between them are told by the banners over the stage.
  let seenStars = ui.engine.state().masteryStars ?? 0;
  ui.engine.on((e) => {
    if (e.type === 'hammer-mastery' && e.level >= HAMMER_MASTERY_AT.length) api.push({ kind: 'hammer-mastery', id: e.id, level: e.level });
    else if (e.type === 'crystal-star' && e.stars >= 3) api.push({ kind: 'crystal-star', id: e.crystalId, stars: e.stars });
    else if (e.type === 'mastery-star') {
      if (seenStars === 0 || Math.floor(e.stars / 5) > Math.floor(seenStars / 5)) api.push({ kind: 'mastery-star', stars: e.stars });
      seenStars = e.stars;
    } else if (e.type === 'buddy-hatched') {
      const nest = ui.root.querySelector<HTMLElement>('.nest');
      nestAt = null;
      if (nest?.offsetWidth) {
        const at = centreIn(ui.root, nest);
        nestAt = { x: at.x, y: at.y + nest.offsetHeight * 0.3, size: nest.offsetHeight * 0.6 };
      }
      api.push({ kind: 'hatch', id: e.id, repeat: e.repeat, mastery: e.mastery });
    } else if (e.type === 'hammer-forged') api.push({ kind: 'forge', id: e.id, step: e.step }, true);
    else if (e.type === 'chapter-prize') api.push({ kind: 'chapter', place: e.place, at: e.at });
    else if (e.type === 'reset') seenStars = 0;
  });
  return api;
}
