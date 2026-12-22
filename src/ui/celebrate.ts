/** Full-screen reveal celebrations: sunburst, confetti, item art and a queue. */
import { CRYSTALS, ERAS, getCrystal, getHammer, getTier } from '../data/catalog';
import { BUDDY_FORMS, levelRewards } from '../data/rewards';
import {
  buddyCount, buddyForm, crackWorth, DISCOVERY_GEMS, HAMMER_LOOK_LEVELS, masteryStars, MILESTONE_EVERY, MILESTONE_GEMS, SHARD_BONUS, shardMult,
  SHELF_BONUS, SHELF_GEMS,
} from '../game/balance';
import { drawEraPreview } from '../render/background';
import { drawBuddyPreview } from '../render/buddyArt';
import { drawCrystal } from '../render/crystalArt';
import { drawGeodePreview } from '../render/geodeRenderer';
import { drawHammerPreview } from '../render/hammerRenderer';
import { drawSprite, sprite } from '../render/sprites';
import './celebrate.css';
import { CREAM, displayFont, formatNum, INK, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { HammerId, HammerVisual } from '../shared/types';
import { clamp01, easeOut, easeOutBack, flash, glow, pedestalBase, rays, sparkle, spring } from './art';
import { button, centreIn, el, reducedMotion, type Painter, type UiContext } from './dom';
import { checkIcon, coinIcon, gemIcon, starIcon, toIcon } from './icons';
import { RANKS, rankFor, rewardTile } from './text';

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
  | { kind: 'buddy'; level: number; joined: boolean };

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
  const rank = rankFor(level);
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

// ---------- content ----------
interface Spec {
  /** 'mythic' | 'epic' turns the card into a full discovery fanfare. */
  rarity?: string;
  ribbon: string;
  name: string;
  line: string;
  chips: string[];
  color: string;
  burstAt: number;
  grand: boolean;
  art: Painter;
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
        chips: [RARITY_LABEL[c.rarity], `${gemIcon()}<span>+${DISCOVERY_GEMS[c.rarity]} gems</span>`],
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
      const rank = rankFor(r.level);
      const rewards = levelRewards(r.level);
      const tier = ctxUi.engine.state().selectedTier;
      const fresh = RANKS.some((x) => x.level === r.level);
      return {
        ribbon: fresh ? 'New Rank' : 'Level Up',
        name: fresh ? rank.name : `Level ${r.level}`,
        line: fresh ? `You reached level ${r.level}. Your reward is waiting.` : `${rank.name}. Your reward is waiting.`,
        chips: rewards.map((x) => {
          const tile = rewardTile(x, tier);
          return `${tile.icon}<span>${tile.label}</span>`;
        }),
        color: rank.hue,
        burstAt: 0.45,
        grand: true,
        art: (ctx, time, w, h, age) => {
          const cx = w / 2;
          const cy = h / 2;
          const R = Math.min(w, h) * 0.34;
          const s = spring(age);
          glow(ctx, cx, cy, R * 1.5, rank.hue, 0.8);
          ctx.save();
          ctx.translate(cx, cy + Math.sin(time * 2) * 4);
          ctx.rotate((1 - easeOut(age / 0.7)) * -1.2 + Math.sin(time * 1.3) * 0.04);
          ctx.scale(s, s);
          if (drawSprite(ctx, `rank/${RANKS.indexOf(rank) + 1}`, 0, 0, R * 2.7)) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.font = displayFont(R * 0.66);
            ctx.lineWidth = Math.max(4, R * 0.13);
            ctx.strokeStyle = INK;
            ctx.strokeText(String(r.level), 0, R * 0.06);
            ctx.fillStyle = CREAM;
            ctx.fillText(String(r.level), 0, R * 0.06);
          } else medal(ctx, 0, 0, R, r.level);
          ctx.restore();
          for (let i = 0; i < 6; i++) {
            const a = time * 0.9 + (i / 6) * Math.PI * 2;
            sparkle(ctx, cx + Math.cos(a) * R * 1.25, cy + Math.sin(a) * R * 1.25, (6 + 4 * Math.sin(time * 4 + i)) * easeOut(age - 0.3), '#FFF8DC');
          }
          flash(ctx, cx, cy, R, age - 0.45);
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
    case 'prestige': {
      return {
        ribbon: 'Starlight Prestige',
        name: `+${formatNum(r.shards)} Star Shard${r.shards === 1 ? '' : 's'}`,
        line: `The workshop begins anew, shining brighter. Each shard adds +${Math.round(SHARD_BONUS * 100)}% coins.`,
        chips: [
          `${starIcon()}<span>${formatNum(r.total)} owned</span>`,
          `${coinIcon()}<span>×${shardMult(r.total).toFixed(1)} coins</span>`,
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
    const ribbon = el('div', 'ribbon reveal-ribbon', spec.ribbon);
    const stage = el('div', 'reveal-stage');
    const art = el('canvas', 'reveal-art');
    stage.appendChild(art);
    const text = el('div', 'reveal-text');
    const name = el('h2', 'reveal-name');
    name.textContent = spec.name;
    const line = el('p', 'reveal-line');
    line.textContent = spec.line;
    const chips = el('div', 'reveal-chips', spec.chips.map((c) => `<span class="chip">${c}</span>`).join(''));
    text.append(name, line, chips);
    const actionsRow = el('div', 'reveal-actions');
    col.append(ribbon, stage, text, actionsRow);
    node.append(bg, col, fx);
    if (spec.rarity) node.appendChild(el('i', 'reveal-flash'));

    const stops: Array<() => void> = [];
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
      const reach = Math.max(w, h) * 0.75;
      const k = easeOut(age / 0.6);
      const spin = calm ? 0 : time * 0.22;
      glow(ctx, c.x, c.y, c.r * 2.3, spec.color, 0.55 * k);
      const hot = spec.rarity === 'mythic';
      if (hot) {
        // prismatic fan behind the rarest finds
        PRISM.forEach((col, i) => rays(ctx, c.x, c.y, reach * k, 4, spin + (i * Math.PI) / 12, col, 0.3));
      }
      rays(ctx, c.x, c.y, reach * k, 16, spin, spec.color, hot ? 0.3 : 0.42);
      rays(ctx, c.x, c.y, reach * 0.72 * k, 11, -spin * 1.5, CREAM, 0.2);
      for (let i = 0; i < 2; i++) {
        const since = age - spec.burstAt - i * 0.14;
        if (since > 0 && since < 0.7) {
          ctx.strokeStyle = i ? CREAM : spec.color;
          ctx.globalAlpha = 1 - since / 0.7;
          ctx.lineWidth = 10 * (1 - since / 0.7) + 1;
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.r * 0.5 + since * c.r * 3.2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      glow(ctx, c.x, c.y, c.r * 1.15, '#FFFFFF', 0.28 * k);
    }));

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

  return {
    push(reveal, urgent = false) {
      // Only the newest level-up is worth showing.
      if (reveal.kind === 'level') {
        const old = queue.findIndex((q) => q.reveal.kind === 'level');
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
}
