/**
 * Level 10, 20, 30 ...: the badge drops onto the anvil, the smith's hammer strikes once, and the new number stands on it
 * in hot metal that cools to brass. At level 60 the doors of the hall open first, and every buddy has come to watch.
 */
import { lookOf } from '../../buddy/skins';
import { getBuddy, OLD_FORMS, type BuddyId } from '../../buddy/roster';
import { hammerVisual } from '../../game/balance';
import { levelRewards } from '../../data/rewards';
import { drawBuddyPreview } from '../../render/buddyArt';
import { drawSprite, hasSprite, sprite } from '../../render/sprites';
import { drawStageHammer, wornSkin } from '../../vault/skinArt';
import { easeOutBack, glow, sparkle } from '../art';
import type { UiContext } from '../dom';
import { displayFont } from '../../shared/theme';
import { baked, levelStamp, PLATE_H, PLATE_W } from '../prizeStage';
import { opensNow, rankAt, rankSprite } from '../sheetRoad';
import { rewardTile } from '../text';
import { anvil, clamp01, easeOut, RUG, settle, spotIn, underneath, type BigScene, type Ctx, type Spot } from './hall';

/** The badge touches the anvil, and the hammer the badge. */
const LANDS = 0.2;
const STRIKE = 0.5;
/** The doors take this long at level 60, before anything else. */
const DOORS = 0.85;
/** Air the raised hammer needs beside and over its grip, in lengths, measured over every hammer; skins have wings and crowns. */
const REACH = { plain: { side: 0.98, up: 1.6 }, skin: { side: 1.28, up: 2.05 } } as const;
/** How big the old badge is, waiting for the blow. */
const WAITS = 0.84;
/** The four sparks ring one after the other, on the four notes of the level's tune. */
const NOTES = [0.12, 0.24, 0.36, 0.52] as const;
const FLIGHT = [[-0.98, -0.5], [-0.5, -1.02], [0.5, -1.02], [0.98, -0.5]] as const;

/** The number as it leaves the blow: the same letters as `levelStamp`, white hot. */
function hotNumber(level: number): HTMLCanvasElement {
  return baked(`hot-${level}`, PLATE_W, PLATE_H, (c) => {
    const text = String(level);
    const px = text.length > 2 ? 158 : 200;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.font = displayFont(px);
    c.lineWidth = px * 0.2;
    c.strokeStyle = '#7A1E04';
    c.strokeText(text, PLATE_W / 2, 197);
    c.strokeText(text, PLATE_W / 2, 188);
    const g = c.createLinearGradient(0, 188 - px * 0.4, 0, 188 + px * 0.4);
    g.addColorStop(0, '#FFFBE0');
    g.addColorStop(0.55, '#FFD257');
    g.addColorStop(1, '#FF6A14');
    c.fillStyle = g;
    c.fillText(text, PLATE_W / 2, 188);
  });
}

/**
 * Where the company stands, in radii from the anvil's foot: `out` from the side of the anvil (0) to the edge of the
 * picture (1), y down, size. The lead stands before the anvil; then in order of honour, left and right in turn, two in
 * front and up to four in a row behind, whose feet are just over the heads in front.
 */
const LEAD = { y: 0.42, size: 0.56 } as const;
const PAIRS = [{ out: 0.66, y: 0.36, size: 0.66 }, { out: 1, y: -0.2, size: 0.5 }, { out: 0, y: -0.2, size: 0.5 }] as const;
const COMPANY = 1 + PAIRS.length * 2;

const oldForm = (id: BuddyId): number => OLD_FORMS.findIndex((f) => f.id === id);
const HONOUR = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'CELESTIAL'];

/** Who has come: the lead first, then the rarest. No more than can be told apart. */
function guests(lead: BuddyId | null, owned: readonly string[]): BuddyId[] {
  return (owned as BuddyId[])
    .filter((id) => getBuddy(id) && (hasSprite(`buddy/${id}_still`) || oldForm(id) >= 0))
    .sort((a, b) => Number(b === lead) - Number(a === lead) || HONOUR.indexOf(getBuddy(b).rarity) - HONOUR.indexOf(getBuddy(a).rarity))
    .slice(0, COMPANY);
}

/** One row of the company: 'back' is hidden by the anvil where they meet, 'front' stands before it. */
function company(ctx: Ctx, row: 'back' | 'front', ids: readonly BuddyId[], s: Spot, w: number, h: number, cheer: number, time: number): void {
  // from the side of the anvil to the edge of the picture; on a wide screen they stay together
  const inner = s.r * 0.5;
  const outer = Math.max(inner, Math.min(w / 2 - 4, s.r * 1.75) - s.r * 0.27);
  for (let i = ids.length - 1; i >= 0; i--) {
    const at = i === 0 ? { out: 0, ...LEAD } : PAIRS[(i - 1) >> 1]!;
    if ((at.y < 0) !== (row === 'back')) continue;
    const side = i === 0 ? 0 : i % 2 ? -1 : 1;
    const size = s.r * at.size;
    const x = s.x + side * (inner + (outer - inner) * at.out);
    const y = Math.min(s.y + s.r * (RUG + at.y), h - 5);
    const hop = Math.abs(Math.sin(time * 5 + i * 1.7)) * size * 0.09 * cheer;
    underneath(ctx, x, y, size * 0.45);
    const id = ids[i]!;
    const old = oldForm(id);
    if (drawSprite(ctx, `buddy/${lookOf(id)}_still`, x, y - size * 0.47 - hop, size) || old < 0) continue;
    if (!drawSprite(ctx, `buddy/${old}-idle`, x, y - size * 0.47 - hop, size)) drawBuddyPreview(ctx, old, x, y - size * 0.47 - hop, size * 0.8, time);
  }
}

/** Two quilted doors, hinged at the edges of the screen. */
function doors(ctx: Ctx, w: number, h: number, age: number): void {
  const open = clamp01((age - 0.15) / (DOORS - 0.15));
  if (open >= 1) return;
  const turn = 1 - open * open * (3 - 2 * open);
  const leaf = sprite('chest/stage_room');
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side < 0 ? 0 : w, 0);
    ctx.scale(-side * Math.max(0.02, turn), 1);
    if (leaf) ctx.drawImage(leaf, 0, 0, leaf.width, leaf.height, 0, -h * 0.05, w / 2, h * 1.1);
    else {
      ctx.fillStyle = '#4A2412';
      ctx.fillRect(0, 0, w / 2, h);
    }
    // the light of the hall in the gap
    ctx.fillStyle = '#FFC53F';
    ctx.fillRect(w / 2 - 5, 0, 5, h);
    ctx.fillStyle = `rgba(22,9,3,${0.45 * open})`;
    ctx.fillRect(0, 0, w / 2, h);
    ctx.restore();
  }
}

export function levelScene(ui: UiContext, level: number, calm: boolean): BigScene {
  const state = ui.engine.state();
  const rank = rankAt(level);
  const last = level >= 60;
  const from = last && !calm ? DOORS : 0;
  const before = rankSprite(level - 1);
  const after = rankSprite(level);
  const isNew = rankAt(level - 1) !== rank;
  const opens = opensNow(ui.engine, level);
  const here = last ? guests(state.buddies.lead, Object.keys(state.buddies.owned)) : [];
  const prizes = levelRewards(level).map((x) => rewardTile(x, state.selectedTier));

  /** What the picture row worked out, for the part that is painted over the whole screen (it is painted right after). */
  const now = { s: spotIn(0, 0), w: 0, age: -1, time: 0 };

  const badge = (ctx: Ctx, picture: string, x: number, y: number, size: number, struck: boolean): void => {
    if (drawSprite(ctx, picture, x, y, size)) return;
    ctx.fillStyle = struck ? rank.hue : '#8A6A44';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) ctx.lineTo(x + Math.sin((i * Math.PI) / 3) * size * 0.36, y - Math.cos((i * Math.PI) / 3) * size * 0.36);
    ctx.fill();
  };
  /** (the badges leave air under them in their pictures) */
  const restOf = (s: Spot): number => s.y + s.r * (RUG - 1.9 * 0.24 - 1.32 * 0.35);

  const paint: BigScene['paint'] = (ctx, time, w, h, seconds) => {
    const s = spotIn(w, h);
    const age = calm ? 9 : seconds - from;
    const k = age - STRIKE;
    const struck = k >= 0;
    const floor = s.y + s.r * RUG;
    const wide = s.r * 1.9;
    const top = floor - wide * 0.24;
    now.s = s;
    now.w = w;
    now.age = age;
    now.time = time;
    const cheer = calm ? 0 : clamp01(k * 3);
    company(ctx, 'back', here, s, w, h, cheer, time);

    // ---- the anvil gives a little under the blow
    const give = settle(k) * s.r * 0.03;
    underneath(ctx, s.x, floor + wide * 0.07, wide * 0.42);
    anvil(ctx, s.x, top + give, wide);
    company(ctx, 'front', here, s, w, h, cheer, time);

    const size = s.r * 1.32;
    const rest = restOf(s);
    if (struck) {
      glow(ctx, s.x, rest, s.r * 0.95, rank.hue, 0.42 * easeOut(k / 0.4));
      glow(ctx, s.x, rest + size * 0.18, s.r * 0.75, '#FF8A2A', 0.7 * Math.exp(-2.4 * k));
    }

    // ---- the badge: is struck, and is the next one. While it falls it is `over`'s
    if (age < LANDS) return;
    const squash = settle(age - LANDS) * 0.6 + settle(k) * 0.9;
    const lift = struck && !calm ? Math.sin(clamp01(k / 0.42) * Math.PI) * s.r * 0.16 : 0;
    const y = rest + give - lift;
    const big = struck ? 1 : WAITS;
    ctx.save();
    ctx.translate(s.x, y + size * 0.35);
    ctx.scale(big * (1 + squash * 0.16), big * (1 - squash * 0.16));
    badge(ctx, struck ? after : before, 0, -size * 0.35, size, struck);
    if (struck) {
      // the number is beaten into it, and cools
      const press = clamp01(k / 0.09);
      const plate = size * 0.8 * (1.3 - 0.3 * press);
      const tall = plate * (PLATE_H / PLATE_W);
      const py = -size * 0.31;
      ctx.globalAlpha = press;
      ctx.drawImage(levelStamp(level), -plate / 2, py - tall * 0.5, plate, tall);
      const heat = calm ? 0 : clamp01(1 - (k - 0.12) / 0.85);
      if (heat > 0) {
        ctx.globalAlpha = heat;
        ctx.drawImage(hotNumber(level), -plate / 2, py - tall * 0.5, plate, tall);
      }
    }
    ctx.restore();
    if (calm || !struck) return;

    // ---- sparks: a small spray, and the four that ring
    if (k < 0.6) {
      for (let i = 0; i < 14; i++) {
        const a = -Math.PI * (0.08 + 0.84 * ((i * 0.618) % 1));
        const d = s.r * (0.3 + 0.8 * easeOut(k / 0.6) * (0.55 + (i % 4) * 0.15));
        sparkle(ctx, s.x + Math.cos(a) * d, rest + Math.sin(a) * d * 0.9 + k * k * s.r * 0.9, s.r * 0.055 * (1 - k / 0.6), i % 3 ? '#FFC24A' : '#FFF6DC', a);
      }
    }
    // (their rings stay whole on a narrow screen and under a low title)
    const spread = Math.min(s.r, w / 2 - 4 - s.r * 0.25);
    const rise = Math.min(s.r * 0.86, (rest - 4 - s.r * 0.25) / 1.02);
    for (let i = 0; i < 4; i++) {
      const [fx, fy] = FLIGHT[i]!;
      const p = clamp01(k / (NOTES[i]! + 0.12));
      const x = s.x + fx * spread * easeOut(p);
      const yy = rest + fy * rise * easeOut(p) + size * 0.12 * (1 - p);
      const rung = k - NOTES[i]! - 0.12;
      if (rung < 0) {
        glow(ctx, x, yy, s.r * 0.1, '#FF9A2E', 1);
        sparkle(ctx, x, yy, s.r * 0.07, '#FFF6DC', k * 9);
      } else if (rung < 0.7) {
        const out = easeOut(rung / 0.7);
        ctx.save();
        ctx.globalAlpha = 1 - rung / 0.7;
        ctx.strokeStyle = '#FFE28A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, yy, s.r * (0.05 + 0.2 * out), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        sparkle(ctx, x, yy, s.r * 0.17 * easeOutBack(clamp01(rung / 0.14)) * (1 - out * 0.8), '#FFF0B4', out);
      }
    }
  };

  /** What flies in from above belongs to the whole screen, so the edge of the picture row never cuts it. */
  const over: BigScene['over'] = (ctx, w, h, at, seconds) => {
    if (last) doors(ctx, w, h, seconds);
    const { s, age, time } = now;
    const k = age - STRIKE;
    const gone = clamp01((k - 0.1) / 0.24);
    if (age <= 0 || gone >= 1) return;
    const size = s.r * 1.32;
    const rest = restOf(s);
    ctx.save();
    ctx.translate(at.x - s.x, at.y - s.y);
    if (age < LANDS) {
      const fall = age / LANDS;
      const drop = Math.max(0, Math.min(s.r * 1.7, rest + at.y - s.y - size * 0.5));
      ctx.save();
      ctx.globalAlpha = clamp01(age * 9);
      ctx.translate(s.x, rest + size * 0.35 - (1 - fall * fall) * drop);
      ctx.scale(WAITS, WAITS);
      badge(ctx, before, 0, -size * 0.35, size, false);
      ctx.restore();
    }

    // ---- the one blow: held high and well inside the edge, and only the swing carries it over the badge
    if (age > 0.02) {
      const reach = wornSkin() ? REACH.skin : REACH.plain;
      const length = Math.min(s.r * 0.86, now.w * 0.36, (rest - size * 0.2 + at.y - s.y - 4) / (reach.up - 0.2));
      const raise = easeOut((age - 0.02) / 0.3);
      const swing = clamp01((age - 0.41) / 0.09);
      const down = swing * swing;
      const hits = { x: s.x + size * 0.12 + length * 0.8, y: rest - size * 0.2 + length * 0.32 };
      const held = { x: Math.min(hits.x, s.x + now.w / 2 - 8 - length * reach.side), y: hits.y - length * 0.12 * raise };
      const struck = k >= 0;
      drawStageHammer(ctx, hammerVisual(state.hammerLevel, state.equippedHammer), {
        x: held.x + (hits.x - held.x) * down,
        y: held.y + (hits.y - held.y) * down - gone * s.r * 0.08,
        angle: struck ? -1.4 + easeOut(k / 0.3) * 0.7 : 0.14 * raise - 1.54 * down,
        length,
        squash: struck ? 1 - Math.max(0, settle(k)) * 0.3 : 1,
        electric: 0,
        flash: struck ? Math.max(0, 1 - k / 0.12) * 0.6 : 0,
        alpha: clamp01((age - 0.02) / 0.12) * (1 - gone),
      }, time);
    }
    ctx.restore();
  };

  return {
    kicker: isNew ? `Level ${level}, new title` : `Level ${level}`,
    title: rank.name,
    lines: ui.engine.state().claimedLevels.includes(level) ? [] : ['Your level prize waits behind your badge.'],
    chips: (opens.length ? opens.map((u) => ({ icon: u.icon, word: u.text })) : prizes.map((p) => ({ icon: p.icon, word: p.label }))).slice(0, 3),
    hue: rank.hue,
    strikeAt: from + STRIKE,
    paint,
    over: calm ? undefined : over,
    art: ['hammer/shop_', ...(last ? ['chest/stage_room'] : [])],
    warm: [before, after, ...here.map((id) => `buddy/${lookOf(id)}_still`)],
    sounds: [[from + LANDS, 'press'], [from + STRIKE - 0.03, 'introImpact'], ...(last ? [[0.1, 'vaultDoor'] as const] : [])],
  };
}

/** Whether a level is told by a scene, by a moment over the bench, or by the badge alone. */
export const levelWeight = (level: number): 'big' | 'middle' | 'small' =>
  (level % 10 === 0 ? 'big' : level > 1 && rankAt(level) !== rankAt(level - 1) ? 'middle' : 'small');
