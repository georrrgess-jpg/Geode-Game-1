/** Full-screen reveal celebrations: sunburst, confetti, item art and a queue. */
import { CRYSTALS, ERAS, getCrystal, getHammer, getTier } from '../data/catalog';
import { BUDDY_FORMS, levelRewards } from '../data/rewards';
import {
  ARTISAN_MAX, buddyCount, buddyForm, CRYSTAL_STAR_BONUS, crackWorth, DISCOVERY_GEMS, HAMMER_LOOK_LEVELS, HAMMER_MASTERY_AT, HAMMER_MASTERY_BONUS,
  MASTERY_STAR_BONUS, masteryStars, MILESTONE_EVERY, MILESTONE_GEMS, SHARD_BONUS, shardMult, SHELF_BONUS, SHELF_GEMS,
} from '../game/balance';
import { drawEraPreview } from '../render/background';
import { drawBuddyPreview } from '../render/buddyArt';
import { drawCrystal } from '../render/crystalArt';
import { drawGeodePreview } from '../render/geodeRenderer';
import { drawHammerPreview } from '../render/hammerRenderer';
import { drawSprite, sprite, spriteUrl } from '../render/sprites';
import './celebrate.css';
import { CREAM, displayFont, formatNum, INK, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { EquippedHammer, HammerId, HammerVisual, Reward } from '../shared/types';
import { clamp01, easeOut, easeOutBack, flash, glow, pedestalBase, rays, sparkle, spring, spriteImg } from './art';
import { button, centreIn, el, reducedMotion, type Painter, type UiContext } from './dom';
import { checkIcon, coinIcon, crystalStarIcon, gemIcon, masteryStarIcon, starIcon, toIcon } from './icons';
import './kit';
import { ALL_RANKS, powerCredit, rankAt, rankSprite, unlocksAt } from './sheetRoad';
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
  | { kind: 'mastery-star'; stars: number };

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

/** The hexagonal rank medal, matching the one in the menus. */
function medal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, level: number): void {
  const rank = rankAt(level);
  const hex = (rr: number, fill: string, line: number): void => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = line;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };
  ctx.save();
  ctx.lineJoin = 'round';
  hex(r, rank.deep, 4.5);
  hex(r * 0.8, rank.hue, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.8);
  ctx.lineTo(x + r * 0.69, y - r * 0.4);
  ctx.lineTo(x, y);
  ctx.lineTo(x - r * 0.69, y - r * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = displayFont(r * 0.82);
  ctx.lineWidth = Math.max(4, r * 0.11);
  ctx.strokeStyle = INK;
  ctx.strokeText(String(level), x, y + r * 0.04);
  ctx.fillStyle = CREAM;
  ctx.fillText(String(level), x, y + r * 0.04);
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

/** Night sky, slow shafts of light, a gilded dais under the art, rings and drifting motes. */
export function paintTheatre(ctx: CanvasRenderingContext2D, w: number, h: number, s: Scene): void {
  const calm = reducedMotion();
  const t = calm ? 0 : s.time;
  const k = easeOut(s.age / 0.7);
  const reach = Math.hypot(w, h) * 0.7;
  const floor = s.y + s.r * 0.98;

  const sky = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, reach);
  sky.addColorStop(0, tint(s.hue, '#2a1466', 0.35));
  sky.addColorStop(0.3, tint(s.hue, '#22104f', 0.78));
  sky.addColorStop(0.65, '#120732');
  sky.addColorStop(1, '#05021a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // shafts of light, uneven on purpose, turning slowly both ways
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const wheel = (which: 'near' | 'far', spin: number): void => {
    const size = reach * k;
    if (size < 1) return;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(spin);
    ctx.drawImage(shaftWheel(which, s.hue, !!s.prism, (s.r * 0.35) / reach), -size, -size, size * 2, size * 2);
    ctx.restore();
  };
  wheel('far', t * 0.09);
  wheel('near', -t * 0.14 + 0.4);

  // a spotlight from the flies
  const beam = ctx.createLinearGradient(0, 0, 0, floor);
  beam.addColorStop(0, 'rgba(255,246,214,0.2)');
  beam.addColorStop(1, 'rgba(255,246,214,0.02)');
  ctx.fillStyle = beam;
  for (const wide of [1.35, 0.8]) {
    ctx.beginPath();
    ctx.moveTo(s.x - s.r * 0.12, 0);
    ctx.lineTo(s.x + s.r * 0.12, 0);
    ctx.lineTo(s.x + s.r * wide, floor);
    ctx.lineTo(s.x - s.r * wide, floor);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // the dais
  const rx = Math.min(w * 0.46, s.r * 1.12);
  const ry = rx * 0.24;
  const grow = easeOut(s.age / 0.45);
  const disc = (dy: number, scale: number, fill: string | CanvasGradient, line = ''): void => {
    ctx.beginPath();
    ctx.ellipse(s.x, floor + dy, rx * scale * grow, ry * scale * grow, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) {
      ctx.strokeStyle = line;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  };
  ctx.save();
  disc(ry * 0.85, 1.1, 'rgba(0,0,0,0.45)');
  const side = ctx.createLinearGradient(s.x - rx, 0, s.x + rx, 0);
  side.addColorStop(0, '#5a3408');
  side.addColorStop(0.35, '#ffd66a');
  side.addColorStop(0.5, '#fff6c8');
  side.addColorStop(0.7, '#d99220');
  side.addColorStop(1, '#4a2a06');
  disc(ry * 0.5, 1, side, '#1b0f30');
  disc(ry * 0.16, 1, side, '#1b0f30');
  const top = ctx.createRadialGradient(s.x, floor, 0, s.x, floor, Math.max(1, rx));
  top.addColorStop(0, tint(s.hue, '#ffffff', 0.45));
  top.addColorStop(0.45, tint(s.hue, '#3a2378', 0.55));
  top.addColorStop(1, '#1a0c44');
  disc(0, 0.95, top, '#fff0b0');
  disc(0, 0.68, 'rgba(0,0,0,0)', tint(s.hue, '#ffffff', 0.5, 0.9));
  ctx.restore();
  // studs round the rim
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + t * 0.25;
    sparkle(ctx, s.x + Math.cos(a) * rx * 0.82 * grow, floor + Math.sin(a) * ry * 0.82 * grow,
      (Math.sin(a) > 0 ? 5 : 3.5) * grow, i % 3 ? '#fff4c8' : tint(s.hue, '#ffffff', 0.4));
  }

  glow(ctx, s.x, s.y, s.r * 1.5, s.hue, 0.42 * k);

  // halo rings, and the shock of the burst
  ctx.save();
  ctx.strokeStyle = tint(s.hue, '#ffffff', 0.55, 1);
  for (let i = 0; i < 3 && !calm; i++) {
    const p = (s.age * 0.42 + i / 3) % 1;
    ctx.globalAlpha = 0.26 * (1 - p) * k;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * (0.7 + p * 1.5), 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 3 && s.burstAt !== undefined; i++) {
    const since = s.age - s.burstAt - i * 0.13;
    if (since <= 0 || since > 0.75) continue;
    ctx.globalAlpha = 1 - since / 0.75;
    ctx.lineWidth = 14 * (1 - since / 0.75) + 1;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * 0.45 + since * s.r * 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // motes of light rising through the whole house
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 34; i++) {
    const p = (t * (0.028 + (i % 5) * 0.009) + i * 0.618) % 1;
    const x = ((i * 0.3819) % 1) * w + Math.sin(t * 0.7 + i) * 14;
    const size = 1.5 + (i % 4) * 1.4;
    glow(ctx, x, h * (1.02 - p * 1.05), size * 3, i % 3 ? s.hue : '#fff4dc', Math.sin(p * Math.PI) * 0.75);
  }
  ctx.restore();

  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(4,1,20,0.55)');
  shade.addColorStop(0.18, 'rgba(4,1,20,0)');
  shade.addColorStop(0.72, 'rgba(4,1,20,0)');
  shade.addColorStop(1, 'rgba(4,1,20,0.7)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
}

// ---------- prize cards: every reward in the game is dealt as one of these ----------
export type LootRarity = 'rare' | 'epic' | 'legend';

export const lootRarity = (x: Reward): LootRarity =>
  x.kind === 'hammer' || x.kind === 'workshop' || (x.kind === 'gems' && x.amount >= 10) ? 'legend'
    : x.kind === 'gems' || x.kind === 'boost' || x.kind === 'fever' || x.kind === 'chest' ? 'epic' : 'rare';

/** The big figure and the word under it. */
export function lootWording(x: Reward, tier: number): [figure: string, word: string] {
  const tile = rewardTile(x, tier);
  const some = (one: string, many: string): string => (x.amount === 1 ? one : many);
  switch (x.kind) {
    case 'coins': return [tile.short, 'Coins'];
    case 'gems': return [tile.short, 'Gems'];
    case 'power': return [`+${x.amount}`, some('Power level', 'Power levels')];
    case 'fortune': return [`+${x.amount}`, some('Fortune level', 'Fortune levels')];
    case 'buddy': return [`+${x.amount}`, some('Buddy level', 'Buddy levels')];
    case 'boost': return ['2× coins', `for ${x.amount} cracks`];
    case 'chest': return [`×${x.amount}`, some('Geode chest', 'Geode chests')];
    case 'hammer': return ['New!', tile.label];
    case 'fever': return ['Fever', 'Gold Fever'];
    case 'workshop': return ['New room', tile.label];
  }
}

export function lootArt(x: Reward, tier: number, ui: UiContext, stops: Array<() => void>): HTMLElement {
  if (x.kind === 'hammer') {
    const c = el('canvas', 'loot-art');
    stops.push(ui.art.add(c, (ctx, time, w, h) => drawHammerPreview(ctx, x.hammer!, w / 2, h / 2, Math.min(w, h), time)));
    return c;
  }
  if (x.kind === 'chest') return spriteImg('chest/closed', 'loot-art', rewardTile(x, tier).icon);
  return el('span', 'loot-art', rewardTile(x, tier).icon);
}

/** A card that flies in face down and turns over. `delay` is in seconds. */
export function lootCard(
  x: Reward, tier: number, delay: number, ui: UiContext, stops: Array<() => void>,
): { node: HTMLElement; figure: HTMLElement } {
  const [figure, word] = lootWording(x, tier);
  const node = el('div', `loot is-${lootRarity(x)} is-${x.kind}`);
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', rewardTile(x, tier).label);
  node.style.setProperty('--d', `${delay}s`);
  const seat = el('span', 'loot-seat');
  seat.appendChild(lootArt(x, tier, ui, stops));
  const big = el('b', figure.length > 6 ? 'is-long' : '', figure);
  const words = el('span', 'loot-words');
  words.append(big, el('small', '', word));
  const face = el('span', 'loot-face');
  face.append(seat, words);
  const flip = el('span', 'loot-flip');
  flip.append(face, el('span', 'loot-back', '<i></i>'));
  node.appendChild(flip);
  return { node, figure: big };
}

// ---------- content ----------
interface Spec {
  /** 'mythic' | 'epic' turns the card into a full discovery fanfare. */
  rarity?: string;
  ribbon: string;
  name: string;
  line: string;
  chips: string[];
  /** A level-up: its own ceremony, with the climb shown and the loot dealt as cards. */
  level?: number;
  loot?: Reward[];
  /** Further markup under the chips. */
  extra?: string;
  color: string;
  burstAt: number;
  grand: boolean;
  art: Painter;
}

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

/** When the falling badge strikes. */
const LEVEL_IMPACT = 0.55;

/** The climb: two levels behind, this one, two ahead, with the light running up to where you are. */
function levelTrack(level: number): HTMLElement {
  const last = ALL_RANKS.length ? ARTISAN_MAX : level;
  const from = Math.max(1, Math.min(level - 2, last - 4));
  const track = el('ol', 'lv-track');
  track.style.setProperty('--at', String(level - from));
  for (let l = from; l < from + 5; l++) {
    const rank = ALL_RANKS.some((x) => x.level === l);
    track.appendChild(el('li', `${l < level ? 'is-done' : l === level ? 'is-now' : ''}${rank ? ' is-rank' : ''}`,
      `<b>${l}</b>${rank && l !== level ? `<small>${rankAt(l).name}</small>` : ''}`));
  }
  return track;
}

function describe(r: Reveal, ctxUi: UiContext): Spec {
  switch (r.kind) {
    case 'tier': {
      const t = getTier(r.tier);
      // what a crack pays with the upgrades held now, as the Map counts it
      const worth = (tier: number): string => {
        const { hammerLevel, tierCracks } = ctxUi.engine.state();
        return formatNum(crackWorth({
          tier, hammerLevel, stars: masteryStars(tierCracks[tier - 1] ?? 0), globalMult: ctxUi.engine.coinMultiplier(),
        }));
      };
      return {
        ribbon: 'New Place Unlocked',
        name: t.place,
        line: `Home of the ${t.name}: richer geodes and six new crystals.`,
        chips: ['A geode pays', `${coinIcon()}<span>${worth(Math.max(1, r.tier - 1))}</span>${toIcon('to')}<span>${worth(r.tier)}</span>`],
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
          flash(ctx, cx, cy, R, k);
        },
      };
    }
    case 'hammer': {
      const hm = getHammer(r.id);
      return {
        ribbon: 'New Hammer',
        name: hm.name,
        line: hm.perk,
        chips: ctxUi.engine.state().equippedHammer === hm.id ? ['Special hammer', `${checkIcon()}<span>Equipped</span>`] : ['Special hammer'],
        color: hm.accent,
        burstAt: 0.55,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const cx = w / 2;
          const cy = h / 2;
          const size = Math.min(w, h) * 0.74;
          const k = clamp01(age / 0.55);
          const e = easeOutBack(k);
          const idle = clamp01((age - 0.7) / 0.4);
          glow(ctx, cx, cy, size * 0.68, hm.accent, 0.75 * k);
          const paint = (rot: number, scale: number, alpha: number): void => {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(cx, cy + Math.sin(time * 2.4) * 5 * idle);
            ctx.rotate(rot + Math.sin(time * 1.6) * 0.07 * idle);
            ctx.scale(scale, scale);
            hammerArt(ctx, hm.id, size, time);
            ctx.restore();
          };
          if (age < 0.5) {
            for (let i = 3; i >= 1; i--) {
              const g = easeOutBack(clamp01((age - i * 0.05) / 0.55));
              paint((1 - g) * -3.4, 0.3 + 0.7 * g, 0.16);
            }
          }
          paint((1 - e) * -3.4, 0.3 + 0.7 * e, 1);
          flash(ctx, cx, cy, size * 0.45, age - 0.55);
        },
      };
    }
    case 'evolve': {
      const i = Math.max(1, HAMMER_LOOK_LEVELS.findIndex((l) => l.visual === r.visual));
      const look = HAMMER_LOOK_LEVELS[i]!;
      const old = HAMMER_LOOK_LEVELS[i - 1]!;
      const color = ({ iron: '#A9C2E8', brass: '#F2B84B', gold: '#FFD23F', plasma: '#C86BFF' } as Record<string, string>)[r.visual] ?? '#FFD23F';
      return {
        ribbon: 'Hammer Evolved',
        name: look.name,
        line: 'Your trusty hammer has a mighty new form.',
        chips: [`Power ${Math.max(r.level, look.level)}`, `${gemIcon()}<span>+${MILESTONE_GEMS} gems</span>`],
        color,
        burstAt: 0.85,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const cx = w / 2;
          const cy = h / 2;
          const size = Math.min(w, h) * 0.74;
          const after = age - 0.85;
          if (after < 0) {
            const k = clamp01(age / 0.85);
            glow(ctx, cx, cy, size * (0.35 + 0.35 * k), '#FFFFFF', k);
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(k * k * k * Math.PI * 6);
            const s = 1 - 0.55 * Math.pow(k, 4);
            ctx.scale(s, s);
            hammerArt(ctx, old.visual, size, time);
            ctx.restore();
            // motes spiralling into the hammer
            for (let n = 0; n < 12; n++) {
              const p = (k * 1.6 + n / 12) % 1;
              const a = n * 2.4 + k * 5;
              sparkle(ctx, cx + Math.cos(a) * (1 - p) * size * 0.65, cy + Math.sin(a) * (1 - p) * size * 0.65, 4 + 5 * p, color);
            }
          } else {
            const s = 1 + 0.35 * Math.exp(-6 * after) * Math.cos(13 * after);
            glow(ctx, cx, cy, size * 0.68, color, 0.85);
            ctx.save();
            ctx.translate(cx, cy + Math.sin(time * 2.4) * 5 * clamp01(after));
            ctx.rotate(Math.sin(time * 1.6) * 0.07);
            ctx.scale(s, s);
            hammerArt(ctx, look.visual, size, time);
            ctx.restore();
          }
          flash(ctx, cx, cy, size * 0.55, after);
        },
      };
    }
    case 'era': {
      const era = ERAS[r.era]!;
      return {
        ribbon: 'Workshop Upgraded',
        name: era.name,
        line: era.blurb,
        chips: [`Artisan Lv.${Math.max(era.minLevel, ctxUi.engine.state().artisanLevel)}`],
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
        ribbon: mythic ? 'MYTHIC FIND!' : epic ? 'EPIC FIND!' : `${RARITY_LABEL[c.rarity]} Discovery`,
        name: c.name,
        line: `${mythic ? 'The rarest treasure of' : 'A new treasure from'} the ${getTier(c.tier).name}. It now rests on your Crystal Shelf.`,
        chips: [
          RARITY_LABEL[c.rarity],
          `${gemIcon()}<span>+${DISCOVERY_GEMS[c.rarity]} gems</span>`,
          `${crystalStarIcon(1)}<span>+${percent(CRYSTAL_STAR_BONUS)}% coins</span>`,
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
          pedestalBase(ctx, cx, cy + size * 0.5, size * 0.4);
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
        ribbon: claimed ? 'Bonus Claimed' : 'Shelf Complete',
        name: `${t.name} Set`,
        line: claimed
          ? 'This museum case now boosts every coin you earn, forever.'
          : 'All six found! Claim the case on your Crystal Shelf.',
        chips: [
          `${coinIcon()}<span>+${Math.round(SHELF_BONUS * 100)}% coins</span>`,
          `${gemIcon()}<span>+${SHELF_GEMS} gems</span>`,
        ],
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
      const fresh = ALL_RANKS.some((x) => x.level === r.level);
      return {
        ribbon: fresh ? 'New Rank!' : 'Level Up!',
        name: fresh ? rank.name : `Level ${r.level}`,
        line: fresh ? `You reached level ${r.level}.` : rank.name,
        chips: unlocksAt(r.level, powerCredit(ctxUi.engine)).map((u) => `${u.icon}<span>${u.text}</span>`),
        level: r.level,
        loot: levelRewards(r.level),
        color: rank.hue,
        burstAt: LEVEL_IMPACT,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const calm = reducedMotion();
          const cx = w / 2;
          const R = Math.min(w, h) * 0.34;
          const after = age - LEVEL_IMPACT;
          const hit = calm || after >= 0;
          // the old badge falls from the flies, strikes, and becomes the new one
          const fall = calm ? 1 : clamp01(age / LEVEL_IMPACT);
          const cy = h / 2 - (1 - fall * fall * fall) * h * 0.8;
          const squash = hit && !calm ? Math.exp(-6 * after) * Math.sin(after * 24) : 0;
          const shown = hit ? r.level : Math.max(1, r.level - 1);
          if (hit) {
            rays(ctx, cx, cy, R * 1.9 * easeOut(after / 0.4 + (calm ? 1 : 0)), 12, time * 0.5, rank.hue, 0.8);
            rays(ctx, cx, cy, R * 1.45 * easeOut(after / 0.5 + (calm ? 1 : 0)), 8, -time * 0.8, '#FFF4C8', 0.5);
          }
          glow(ctx, cx, cy, R * 1.6, rank.hue, hit ? 0.9 : 0.4);
          ctx.save();
          ctx.translate(cx, cy + (hit ? Math.sin(time * 2) * 4 : 0));
          ctx.rotate(hit ? Math.sin(time * 1.3) * 0.04 : (1 - fall) * -0.9);
          ctx.scale(1 + squash * 0.22, 1 - squash * 0.22);
          if (drawSprite(ctx, rankSprite(shown), 0, 0, R * 2.8)) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.font = displayFont(R * 0.8);
            ctx.lineWidth = Math.max(5, R * 0.16);
            ctx.strokeStyle = INK;
            ctx.strokeText(String(shown), 0, R * 0.07);
            ctx.fillStyle = CREAM;
            ctx.fillText(String(shown), 0, R * 0.07);
          } else medal(ctx, 0, 0, R, shown);
          ctx.restore();
          if (!hit) return;
          for (let i = 0; i < 8; i++) {
            const a = time * 0.9 + (i / 8) * Math.PI * 2;
            sparkle(ctx, cx + Math.cos(a) * R * 1.32, cy + Math.sin(a) * R * 1.32, (7 + 5 * Math.sin(time * 4 + i)) * easeOut(after), '#FFF8DC');
          }
          flash(ctx, cx, cy, R * 1.3, after);
        },
      };
    }
    case 'buddy': {
      const count = buddyCount(r.level);
      const form = buddyForm(r.level);
      const def = BUDDY_FORMS[form]!;
      const newForm = !r.joined || r.level === 1 || def.level === r.level;
      return {
        ribbon: r.level === 1 ? 'Meet Your Buddy' : r.joined ? 'A Friend Joins' : 'Buddy Evolved',
        name: newForm ? def.name : `${count} buddies`,
        line: r.level === 1
          ? 'Pip chips each waiting rock for a bonus. Only your hit opens it!'
          : r.joined ? 'Another little helper takes a place on your bench.' : 'A mighty new shape for your little helper.',
        chips: [`Buddy ${r.level}`, ...(r.level % MILESTONE_EVERY === 0 ? [`${gemIcon()}<span>+${MILESTONE_GEMS} gems</span>`] : [])],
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
          pedestalBase(ctx, cx, cy + size * 0.52, size * 0.45);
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
    case 'hammer-mastery': {
      const look = [...HAMMER_LOOK_LEVELS].reverse().find((l) => ctxUi.engine.state().hammerLevel >= l.level) ?? HAMMER_LOOK_LEVELS[0]!;
      const visual: HammerVisual = r.id === 'standard' ? look.visual : r.id;
      const hm = r.id === 'standard' ? null : getHammer(r.id);
      const color = hm?.accent ?? '#FFC93C';
      return {
        ribbon: r.level >= HAMMER_MASTERY_AT.length ? 'Hammer Mastered' : 'Hammer Mastery',
        name: hm?.name ?? 'Trusty Hammer',
        line: `Mastery ${r.level} of ${HAMMER_MASTERY_AT.length}: it pays more for as long as you hold it.`,
        chips: [`${coinIcon()}<span>+${percent(r.level * HAMMER_MASTERY_BONUS)}% coins while equipped</span>`],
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
        ribbon: `${metalName} Star`,
        name: c.name,
        line: `Found again and again: your ${c.name} now wears a ${metalName.toLowerCase()} star.`,
        chips: [`${crystalStarIcon(r.stars)}<span>+${percent(CRYSTAL_STAR_BONUS)}% coins, forever</span>`],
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
        ribbon: 'Mastery Star',
        name: `${formatNum(r.stars)} ${r.stars === 1 ? 'Star' : 'Stars'}`,
        line: 'Past the last level, your craft still grows. Every star pays for ever.',
        chips: [`${masteryStarIcon()}<span>+${percent(r.stars * MASTERY_STAR_BONUS)}% coins</span>`],
        color: '#C79BFF',
        burstAt: 0.7,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const cx = w / 2;
          const cy = h / 2;
          const size = Math.min(w, h) * 0.72;
          const k = easeOutBack(clamp01(age / 0.7));
          glow(ctx, cx, cy, size * 0.75, '#C79BFF', 0.85);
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
        ribbon: 'Starlight Prestige',
        name: `+${formatNum(r.shards)} Star Shard${r.shards === 1 ? '' : 's'}`,
        line: `The workshop begins anew, shining brighter. Each shard adds +${Math.round(SHARD_BONUS * 100)}% coins.`,
        chips: [
          `${starIcon()}<span>${formatNum(r.total)} owned</span>`,
          `${coinIcon()}<span>×${shardMult(Math.max(0, r.total - r.shards)).toFixed(1)}</span>${toIcon('to')}<span>×${shardMult(r.total).toFixed(1)} coins</span>`,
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

export function createCelebrations(host: HTMLElement, ui: UiContext, actions: Actions): Celebrations {
  const queue: Array<{ reveal: Reveal; urgent: boolean; at: number }> = [];
  let current: { node: HTMLElement; close: () => void; readyAt: number; kind: Reveal['kind'] } | null = null;

  const dispose = (node: HTMLElement, stop: Array<() => void>): void => {
    node.removeAttribute('data-testid');
    node.querySelectorAll('[data-testid]').forEach((n) => n.removeAttribute('data-testid'));
    node.classList.add('leaving');
    window.setTimeout(() => {
      stop.forEach((f) => f());
      node.remove();
    }, 190);
  };

  const show = (reveal: Reveal): void => {
    const spec = describe(reveal, ui);
    const calm = reducedMotion();
    const node = el('div', `reveal k-${reveal.kind}`, '', 'reveal');
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-modal', 'true');
    node.setAttribute('aria-label', `${spec.ribbon}: ${spec.name}`);
    node.tabIndex = -1;
    node.style.setProperty('--theme', spec.color);
    node.style.setProperty('--burst', `${Math.min(spec.burstAt, 1.1)}s`);
    if (spec.rarity) node.dataset.rarity = spec.rarity;
    node.addEventListener('pointerdown', (ev) => ev.stopPropagation());

    const bg = el('canvas', 'reveal-bg');
    const fx = el('canvas', 'reveal-fx');
    const col = el('div', 'reveal-col');
    const ladder = spec.level !== undefined;
    const ribbon = ladder
      // the level-up shouts its title, one letter at a time
      ? el('div', 'lv-title', [...spec.ribbon].map((ch, i) => `<span style="--i:${i}">${ch === ' ' ? '&nbsp;' : ch}</span>`).join(''))
      : el('div', 'reveal-ribbon', `<i></i><span>${spec.ribbon}</span>`);
    const stage = el('div', 'reveal-stage');
    const art = el('canvas', 'reveal-art');
    stage.appendChild(art);
    const text = el('div', ladder ? 'reveal-text lv-words' : 'reveal-text kit-framed');
    const name = el('h2', 'reveal-name');
    name.textContent = spec.name;
    const line = el('p', 'reveal-line');
    line.textContent = spec.line;
    const chips = el('div', 'reveal-chips', spec.chips.map((c) => `<span class="chip">${c}</span>`).join(''));
    text.append(name, line);
    if (spec.chips.length && !ladder) text.appendChild(chips);
    if (spec.extra) text.insertAdjacentHTML('beforeend', spec.extra);
    const actionsRow = el('div', 'reveal-actions');
    const artStops: Array<() => void> = [];
    col.append(ribbon, stage);
    if (ladder) {
      col.append(levelTrack(spec.level!), text);
      const loot = spec.loot ?? [];
      if (loot.length) {
        const list = el('div', `loot-list${loot.length > 1 ? ' is-grid' : ''}`);
        list.style.setProperty('--n', String(Math.min(3, loot.length)));
        const tier = ui.engine.state().selectedTier;
        loot.forEach((x, i) => list.appendChild(lootCard(x, tier, LEVEL_IMPACT + 0.25 + i * 0.28, ui, artStops).node));
        col.appendChild(list);
      }
      if (spec.chips.length) col.appendChild(chips);
    } else col.appendChild(text);
    col.appendChild(actionsRow);
    node.append(bg, col, fx);
    if (spec.rarity || ladder) node.appendChild(el('i', 'reveal-flash'));

    const stops: Array<() => void> = [...artStops];
    const extras: HTMLButtonElement[] = [];
    const close = (): void => {
      if (!current || performance.now() < current.readyAt) return;
      current = null;
      ui.sound.ui('close');
      dispose(node, stops);
      ui.lock('reveal', false);
    };

    // Secondary action that makes the next step obvious.
    if (reveal.kind === 'hammer' && ui.engine.state().equippedHammer !== reveal.id) {
      const id = reveal.id;
      extras.push(button('btn btn-gold reveal-extra', 'Equip now', undefined, () => {
        if (performance.now() < (current?.readyAt ?? 0)) return;
        ui.engine.equipHammer(id);
        close();
      }));
    }
    if (reveal.kind === 'shelf-complete') {
      const tier = reveal.tier;
      extras.push(button('btn btn-gold reveal-extra', 'Open shelf', undefined, () => {
        if (performance.now() < (current?.readyAt ?? 0)) return;
        close();
        actions.openShelf(tier);
      }));
    }
    if (reveal.kind === 'level') {
      const level = reveal.level;
      extras.push(button('btn btn-gold reveal-extra', 'Claim reward', undefined, () => {
        if (performance.now() < (current?.readyAt ?? 0)) return;
        close();
        actions.claimLevel(level);
      }));
    }
    const cont = button('btn btn-green reveal-continue', reveal.kind === 'level' ? 'Later' : 'Continue', 'reveal-continue', close);
    cont.disabled = true;
    extras.forEach((b) => (b.disabled = true));
    actionsRow.append(...extras, cont);
    node.addEventListener('click', (ev) => {
      // A tap on the backdrop dismisses, a little later than the button does.
      if (current && ev.target === node && performance.now() > current.readyAt + 300) close();
    });

    host.appendChild(node);
    current = { node, close, readyAt: performance.now() + IGNORE_MS, kind: reveal.kind };
    ui.lock('reveal', true);
    ui.sound.ui('celebrate');
    window.setTimeout(() => {
      cont.disabled = false;
      extras.forEach((b) => (b.disabled = false));
      if (node.isConnected && !node.classList.contains('leaving')) cont.focus({ preventScroll: true });
    }, IGNORE_MS);

    // ---------- backdrop + confetti ----------
    let centre: { x: number; y: number; r: number } | null = null;
    const locate = (): { x: number; y: number; r: number } => {
      if (!centre || centre.r === 0) {
        const c = centreIn(node, stage);
        centre = { x: c.x, y: c.y, r: stage.clientWidth / 2 };
      }
      return centre;
    };
    const onResize = (): void => {
      centre = null;
    };
    window.addEventListener('resize', onResize);
    stops.push(() => window.removeEventListener('resize', onResize));

    stops.push(ui.art.add(bg, (ctx, time, w, h, age) => {
      const c = locate();
      paintTheatre(ctx, w, h, {
        x: c.x, y: c.y, r: c.r, hue: spec.color, time, age, burstAt: spec.burstAt, prism: spec.rarity === 'mythic',
      });
    }, BACKDROP_DPR));

    stops.push(ui.art.add(art, spec.art));

    const confetti: Confetto[] = [];
    const palette = [spec.color, '#FFD23F', CREAM, '#2FE6C8', '#FF6B9D'];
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
    }));
  };

  const api: Celebrations = {
    push(reveal, urgent = false) {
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

  // The great milestones of the long game get the whole screen, once things are calm. The small
  // steps between them are told by the banners over the stage.
  let seenStars = ui.engine.state().masteryStars ?? 0;
  ui.engine.on((e) => {
    if (e.type === 'hammer-mastery' && e.level >= HAMMER_MASTERY_AT.length) api.push({ kind: 'hammer-mastery', id: e.id, level: e.level });
    else if (e.type === 'crystal-star' && e.stars >= 3) api.push({ kind: 'crystal-star', id: e.crystalId, stars: e.stars });
    else if (e.type === 'mastery-star') {
      if (seenStars === 0 || Math.floor(e.stars / 5) > Math.floor(seenStars / 5)) api.push({ kind: 'mastery-star', stars: e.stars });
      seenStars = e.stars;
    } else if (e.type === 'reset') seenStars = 0;
  });
  return api;
}
