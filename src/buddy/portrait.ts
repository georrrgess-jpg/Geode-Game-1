/**
 * Pictures of buddies outside the bench: the small still, the black shape of somebody not met yet, the egg of a
 * rarity in its nest, and a living figure for pages and cards. Whoever has no pictures of his own is shown by
 * the old form he grew from, or by his egg.
 */
import { goldRockIcon } from '../ui/art';
import { spriteArrived, drawSprite, hasSprite, preloadSprites, spriteUrl } from '../render/sprites';
import { boostIcon, chestIcon, coinIcon, crystalsIcon, gemIcon, geodeIcon, hammerIcon, lanternIcon, shardIcon, starIcon, streakIcon, xpIcon } from '../ui/icons';
import { drawBuddyPreview } from '../render/buddyArt';
import { standIn } from '../render/standin';
import { moduleOf } from './cast';
import { buddyReady, drawBuddyModule, extentOf, gild, type BuddyShow, FORESHORTEN, LIGHT, SWUNG } from './draw';
import { masteryStep } from './mastery';
import { masteryLook, TRICK_FROM, TRICK_TIME } from './stage';
import { lookOf, type BuddySkin, type LookRarity } from './skins';
import { STRIKE_TIME } from './skins/types';
import type { BuddyModule } from './types';
import { getBuddy, OLD_FORMS, type BuddyDef, type BuddyId, type BuddyRarity, type PerkKind } from './roster';

/** Dark, main, light: the style guide's six rarities, with atlas in the colours of Celestial. */
export const HUE: Readonly<Record<LookRarity, readonly [string, string, string]>> = {
  COMMON: ['#4B4038', '#B9AFA3', '#F1EADF'],
  RARE: ['#0C2F72', '#3F9DFF', '#BDE3FF'],
  EPIC: ['#3B1066', '#B05CF5', '#EBCBFF'],
  LEGENDARY: ['#8A3A06', '#FFB62E', '#FFF0B4'],
  CELESTIAL: ['#0B2A5C', '#7FE6FF', '#FFFFFF'],
  PRIMORDIAL: ['#5A0A1E', '#FF7A3D', '#FFE9C2'],
};
export const RARITY_WORD: Readonly<Record<LookRarity, string>> = {
  COMMON: 'Common', RARE: 'Rare', EPIC: 'Epic', LEGENDARY: 'Legendary', CELESTIAL: 'Celestial', PRIMORDIAL: 'Primordial',
};
/** Puts --hue, --hue-dark and --hue-light on whatever is about this rarity. */
export function wearHue(node: HTMLElement, rarity: LookRarity): void {
  const [dark, main, light] = HUE[rarity];
  node.dataset.rarity = rarity;
  node.style.setProperty('--hue', main);
  node.style.setProperty('--hue-dark', dark);
  node.style.setProperty('--hue-light', light);
}

const PERK: Readonly<Record<PerkKind, () => string>> = {
  coins: coinIcon, xp: xpIcon, chipPay: coinIcon, fever: () => goldRockIcon(), feverTime: () => goldRockIcon(), golden: geodeIcon, boostTime: boostIcon,
  radiant: crystalsIcon, recut: shardIcon, extraChip: hammerIcon, streakKeep: streakIcon, gem: gemIcon, luckyPerfect: starIcon,
  chest: chestIcon, digSwing: hammerIcon, digLamp: lanternIcon, borrow: starIcon,
};
export const perkIcon = (id: BuddyId): string => PERK[getBuddy(id).perk.kind]();

const formOf = (id: BuddyId): number => OLD_FORMS.findIndex((f) => f.id === id);
/** Undefined for the look he wears, null for his own, or the id of a look to show him in. */
export type Look = string | null | undefined;
const pictureId = (id: BuddyId, look: Look): string => (look === undefined ? lookOf(id) : look ?? id);

/** The picture that stands for him while he stands still, or null when there is none. */
function stillName(id: BuddyId, look?: Look): string | null {
  for (const who of [pictureId(id, look), id]) if (hasSprite(`buddy/${who}_still`)) return `buddy/${who}_still`;
  const form = formOf(id);
  return form >= 0 && hasSprite(`buddy/${form}-idle`) ? `buddy/${form}-idle` : null;
}

/** How long a page waits for a picture before it shows a drawing (ms). */
const SLOW = 700;

function put(box: HTMLElement, name: string): void {
  const img = document.createElement('img');
  img.alt = '';
  img.draggable = false;
  const url = spriteUrl(name);
  if (url) img.src = url;
  else {
    // a picture without an address would show its empty frame
    img.style.visibility = 'hidden';
    const show = (src: string | undefined): void => {
      if (!src) return;
      img.src = src;
      img.style.visibility = '';
    };
    // one that takes long is drawn meanwhile
    const slow = window.setTimeout(() => show(standIn(name)), SLOW);
    void spriteArrived(name).then((late) => {
      window.clearTimeout(slow);
      show(late);
    });
  }
  box.append(img);
}

/** A square with the buddy in it, `px` wide. `shade` shows only his shape, for somebody still to be met. */
export function buddyPortrait(id: BuddyId, px: number, o: { shade?: boolean; look?: Look } = {}): HTMLElement {
  const box = document.createElement('span');
  box.className = `bd-pic${o.shade ? ' is-shade' : ''}`;
  box.style.width = box.style.height = `${px}px`;
  const name = stillName(id, o.look);
  // nobody has seen him yet, not even his shape: his egg keeps the place
  if (!name) box.classList.add('is-egg');
  put(box, name ?? eggName(getBuddy(id).rarity));
  return box;
}

const eggName = (r: BuddyRarity): string => `nest/egg_${r.toLowerCase()}`;
/** Where the shell gives, one line for each crack. */
const CRACKS = ['M55 15l-5 8 8 4-6 8 7 5-4 6', 'M25 38l7 3-2 6 8 3-1 6 6 2', 'M76 44l-7 2 3 6-8 3 2 6-6 3'];

/** The egg of a rarity: a bowl behind it, a bowl before it, and three cracks that are shown by the box's data-cracks. */
export function eggPicture(rarity: BuddyRarity, bowl = true): HTMLElement {
  const box = document.createElement('span');
  box.className = 'bd-egg';
  if (bowl) put(box, 'nest/egg_back');
  const egg = document.createElement('span');
  egg.className = 'bd-egg-shell';
  put(egg, eggName(rarity));
  egg.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 100 100" aria-hidden="true">${CRACKS.map((d) => `<g><path d="${d}"/><path d="${d}"/></g>`).join('')}</svg>`);
  box.append(egg);
  if (bowl) put(box, 'nest/egg_front');
  return box;
}

/** Everything he is drawn with, decoded. */
export const partsReady = (id: BuddyId, look?: Look): Promise<void> =>
  moduleOf(id, look) ? preloadSprites(`buddy/${pictureId(id, look)}_`) : preloadSprites(stillName(id, look) ?? eggName(getBuddy(id).rarity));

/** His still, his old form or his egg, feet at (0, 0), `size` high. */
export function drawStill(ctx: CanvasRenderingContext2D, id: BuddyId, size: number, look?: Look): void {
  const form = formOf(id);
  const still = stillName(id, look);
  if (still && drawSprite(ctx, still, 0, -size * 0.55, size * 1.2)) return;
  if (form >= 0 && drawSprite(ctx, `buddy/${form}-idle`, 0, -size * 0.55, size * 1.2)) return;
  if (drawSprite(ctx, eggName(getBuddy(id).rarity), 0, -size * 0.42, size)) return;
  drawBuddyPreview(ctx, Math.max(0, form), 0, -size * 0.6, size * 1.2, 0);
}

export interface Reach { left: number; right: number; up: number; /** Height and width at rest. */ tall: number; wide: number; /** The widest side while the arms go up. */ sweep: number }
/** How far from resting to cheering. */
const REACH_AT = [0, 1, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
const REST = [0, 0, 0, 1, 1] as const;

/** A part he does not show is parked this far away and further (`AWAY` in cast/): it is no part of his size. */
const PARKED = 1500;

/** This much of a light's width can be seen. */
const LIT = 0.86;
/** Goes round its joint all the time: it may be anywhere on its circle. */
const ROUND = /^star$/;

/** How far his pictures reach from his feet in drawn units (his own size counted in): resting, and with his arms up. */
export function reachOf(m: BuddyModule, outfit = true): Reach {
  const out: Reach = { left: 0, right: 0, up: 0, tall: 0, wide: 0, sweep: 0 };
  const rest: [number, number] = [0, 0];
  for (const u of REACH_AT) {
    const placed = new Map<string, number[]>();
    for (const p of m.parts) {
      if (p.when === 'effect' || p.when === 'aura' || (p.when === 'outfit' && !outfit)) continue;
      const from = m.poses.idle[p.name] ?? REST;
      const to = m.poses.cheer[p.name] ?? REST;
      const short = [1, 1];
      const [dx, dy, turn, wide, high] = REST.map((rest, i) => (from[i] ?? rest) * (1 - u) + (to[i] ?? rest) * u) as [number, number, number, number, number];
      const [jx, jy] = p.joint;
      // an arm on its way up comes through the front and is seen shorter, as place() in draw.ts draws it
      if (Math.abs(to[2]) > SWUNG) {
        const upright = Math.abs(Math.sin(Math.atan2(p.box[1] + p.box[3] / 2 - jy, p.box[0] + p.box[2] / 2 - jx))) > 0.7;
        short[upright ? 1 : 0] = 1 - FORESHORTEN * Math.sin(u * Math.PI);
      }
      const sx = wide * short[0]!;
      const sy = high * short[1]!;
      const a = Math.cos(turn) * sx;
      const b = Math.sin(turn) * sx;
      const c = -Math.sin(turn) * sy;
      const d = Math.cos(turn) * sy;
      const e = jx + dx - (a * jx + c * jy);
      const f = jy + dy - (b * jx + d * jy);
      const [pa, pb, pc, pd, pe, pf] = (p.parent !== null && placed.get(p.parent)) || [1, 0, 0, 1, 0, 0];
      const at = [pa! * a + pc! * b, pb! * a + pd! * b, pa! * c + pc! * d, pb! * c + pd! * d, pa! * e + pc! * f + pe!, pb! * e + pd! * f + pf!];
      placed.set(p.name, at);
      const light = LIGHT.test(p.name);
      if (Math.abs(at[4]!) > PARKED || Math.abs(at[5]!) > PARKED) continue;
      const far = ROUND.test(p.name) ? Math.hypot(Math.max(jx - p.box[0], p.box[0] + p.box[2] - jx), Math.max(jy - p.box[1], p.box[1] + p.box[3] - jy)) : 0;
      const [bx, y, bw, h] = far ? [jx - far, jy - far, far * 2, far * 2] : p.box;
      // light ends in nothing by itself: only its brighter middle has to stay on the screen, and it makes nobody taller
      const w = light ? bw * LIT : bw;
      const x = bx + (bw - w) / 2;
      for (const px of [x, x + w]) {
        for (const py of [y, y + h]) {
          const gx = (at[0]! * px + at[2]! * py + at[4]!) * m.size;
          const gy = (at[1]! * px + at[3]! * py + at[5]!) * m.size;
          out.sweep = Math.max(out.sweep, Math.abs(gx));
          if (light || (u > 0 && u < 1)) continue;
          out.left = Math.max(out.left, -gx);
          out.right = Math.max(out.right, gx);
          out.up = Math.max(out.up, -gy);
          if (u === 0) {
            out.tall = Math.max(out.tall, -gy);
            rest[0] = Math.min(rest[0], gx);
            rest[1] = Math.max(rest[1], gx);
            out.wide = rest[1] - rest[0];
          }
        }
      }
    }
  }
  return out;
}

const NOBODY: Reach = { left: 60, right: 60, up: 112, tall: 100, wide: 100, sweep: 60 };

/** The size (px for 100 drawn units) at which he fits a room of w by h with his arms up and a hop, whichever way he looks; with `tricks`, his trick too. */
export function fitFigure(id: BuddyId, w: number, h: number, most: number, tricks = false, look?: Look): number {
  const m = moduleOf(id, look);
  const r = m ? reachOf(m) : NOBODY;
  if (m && tricks) {
    // with room for the gold light about him and for leaning
    const all = extentOf(m);
    most = Math.min(most, ((w * 0.43) / (Math.max(all.left, all.right) * m.size)) * 100);
  }
  // half way up he is squashed 8% wider, and he may be leaning to the finger
  return Math.min(most, ((w / 2 - 4) / (r.sweep * 1.08 + r.up * 0.05)) * 100, ((w * 0.86) / (2 * Math.max(r.left, r.right))) * 100, (h / (r.up + 11)) * 100);
}

/** How much of the card's picture somebody may fill: the rarer, the more. */
const SHARE: Readonly<Record<LookRarity, number>> = { COMMON: 0.72, RARE: 0.77, EPIC: 0.82, LEGENDARY: 0.88, CELESTIAL: 1, PRIMORDIAL: 1 };
/** While his arms are out to the sides he may make himself this small (Figure.room). */
const DUCK = 0.78;

/** His size on the prize card, in a picture of w by h. Only the rarest may lift his arms into the `over` px above it, behind his name. */
export function fitCard(id: BuddyId, w: number, h: number, over: number, outfit = false, look?: Look, rarity: LookRarity = getBuddy(id).rarity): number {
  const m = moduleOf(id, look);
  const r = m ? reachOf(m, outfit) : NOBODY;
  const side = Math.min(w * 0.75, h * 0.92);
  return Math.min(
    Math.sqrt((side * side * SHARE[rarity]) / (r.tall * r.wide)) * 100,
    ((w / 2 - 4) / (r.sweep * 1.08 * DUCK + r.up * 0.05)) * 100,
    ((w * 0.92) / (2 * Math.max(r.left, r.right))) * 100,
    (h / (r.tall + 11)) * 100,
    ((h + (rarity === 'CELESTIAL' || rarity === 'PRIMORDIAL' ? over : 0)) / (r.up + 11)) * 100,
  );
}

/** him, her or it, as his own words have it. */
export function themOf(def: BuddyDef): string {
  if (def.whom) return def.whom;
  const own = `${def.blurb} ${def.trick}`;
  return /\b(she|her)\b/i.test(own) ? 'her' : /\b(he|him|his)\b/i.test(own) ? 'him' : /\bits?\b/i.test(own) ? 'it' : 'him';
}

export interface Figure {
  /** Feet at (x, y), `size` px for a buddy of the usual height. */
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, dt: number): void;
  /** Glad to see you: a jump, and his trick once he has learned it. */
  greet(): void;
  /** His trick, learned or not: to look at a look. */
  trick(): void;
  /** One blow into the air before him, and what the look leaves where it lands. */
  strike(effect?: BuddySkin['strike']): void;
  /** -1 far left to 1 far right: he turns to it and leans over a little. */
  look(at: number): void;
  /** Half the px he has to each side: where his arms would swing out further he ducks a little meanwhile. 0 for enough. */
  room: number;
}

const GLAD = 0.95;
const WINDUP = 0.36;

/** Somebody alive on a page: he breathes, blinks, has his habit, and turns to the finger. */
export function createFigure(id: BuddyId, rocks: number, calm: boolean, look?: Look): Figure {
  const module = moduleOf(id, look);
  const step = masteryStep(rocks);
  const show: BuddyShow = { still: calm };
  let t = 0;
  let glad = 99;
  let gilded = false;
  let asked = false;
  let blow = 99;
  let burst: BuddySkin['strike'];
  let at = 0.3;
  let lean = 0.3;
  let face = 1;
  let turned = 1;
  const widest = module ? reachOf(module).sweep * 1.08 : 0;
  return {
    room: 0,
    greet() {
      if (glad > GLAD * 0.8 && blow > 0.4) {
        glad = 0;
        asked = false;
      }
    },
    trick() {
      if (glad < GLAD * 0.8) return;
      glad = 0;
      blow = 99;
      asked = true;
    },
    strike(effect) {
      if (blow < STRIKE_TIME * 0.7) return;
      burst = effect;
      blow = -WINDUP;
      glad = 99;
    },
    look(v) {
      at = Math.max(-1, Math.min(1, v));
      // a small dead middle, so he does not flutter to and fro
      if (Math.abs(at) > 0.22) turned = at < 0 ? -1 : 1;
    },
    draw(ctx, x, y, size, dt) {
      t += dt;
      glad += dt;
      blow += dt;
      const ease = calm ? 1 : Math.min(1, dt * 9);
      lean += (at - lean) * ease;
      face += (turned - face) * ease;
      ctx.save();
      ctx.translate(x, y);
      const hop = glad < 0.44 && !calm ? Math.sin((glad / 0.44) * Math.PI) * size * 0.1 : 0;
      ctx.translate(0, -hop);
      if (!calm) ctx.transform(1, 0, -lean * 0.05, 1, 0, 0);
      ctx.scale(Math.abs(face) < 0.12 ? (face < 0 ? -0.12 : 0.12) : face, 1);
      let drawn = false;
      if (module) {
        const k = (size / 100) * module.size;
        ctx.save();
        ctx.scale(k, k);
        const duck = this.room > 0 ? Math.max(0, 1 - this.room / ((widest * size) / 100)) : 0;
        masteryLook(step, show);
        // the gold edge of a master is painted a part a frame
        if (show.aura && !gilded) gilded = gild(module);
        show.effect = (asked || step >= TRICK_FROM) && glad < TRICK_TIME;
        show.trick = show.effect && !calm ? glad : undefined;
        if (!buddyReady(module, show)) {
          show.outfit = show.aura = show.effect = false;
          show.trick = undefined;
        }
        const wink = t % 3.9;
        const up = glad < GLAD ? Math.min(1, glad / 0.12, (GLAD - glad) / 0.2) : 0;
        if (duck > 0 && up > 0 && up < 1) {
          const low = 1 - duck * Math.min(1, 1.5 * Math.sin(up * Math.PI));
          ctx.scale(low, low);
        }
        if (blow < 0.5) {
          const [pose, from, much] = blow < -0.07 ? (['windup', 'idle', Math.min(1, (blow + WINDUP) / 0.16)] as const)
            : blow < 0.22 ? (['hit', 'windup', Math.min(1, (blow + 0.07) / 0.07)] as const) : (['hit', 'idle', 1 - (blow - 0.22) / 0.28] as const);
          drawn = drawBuddyModule(ctx, module, pose, from, much, t, show);
        } else if (up > 0 && show.trick === undefined) drawn = drawBuddyModule(ctx, module, 'cheer', 'idle', up, t, show);
        else if (wink < 0.16 && !calm) drawn = drawBuddyModule(ctx, module, 'blink', 'idle', Math.sin((wink / 0.16) * Math.PI), t, show);
        else drawn = drawBuddyModule(ctx, module, 'idle', 'idle', 1, t, show);
        ctx.restore();
      }
      if (!drawn) drawStill(ctx, id, size, look);
      ctx.restore();
      if (module && burst && blow >= 0 && blow < STRIKE_TIME) {
        const k = (size / 100) * module.size;
        ctx.save();
        burst(ctx, x + module.tip[0] * k * (face < 0 ? -1 : 1), y + module.tip[1] * k, blow, size * 0.42);
        ctx.restore();
      }
    },
  };
}
