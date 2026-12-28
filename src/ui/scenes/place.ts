/** A new place, seen once the journey there is over: its picture is hung in the hall, and its Titan passes by outside. */
import { getTier } from '../../data/catalog';
import { MOLE_FROM_PLACE } from '../../game/critter';
import { crackWorth, masteryStars } from '../../game/balance';
import { RULES, type PlaceRule } from '../../game/placeRules';
import { sprite, spriteUrl } from '../../render/sprites';
import { titanFor } from '../../titan/data';
import { easeOutBack } from '../art';
import type { UiContext } from '../dom';
import type { RewardChip } from '../frame';
import { coinIcon, crystalsIcon, geodeIcon, trophyIcon } from '../icons';
import { baked } from '../prizeStage';
import { clamp01, easeOut, RUG, spotIn, underneath, type BigScene, type Ctx } from './hall';

/** The picture is up. */
const HUNG = 0.42;
/** The shadow outside takes this long from one side to the other. */
const PASSING = 1.7;

const moleIcon = (): string => {
  const url = spriteUrl('critter/mole-0');
  return url ? `<img alt="" src="${url}">` : trophyIcon();
};

/** The one new thing a place brings, in two or three words. */
function newHere(place: number): RewardChip {
  const rule = (Object.keys(RULES) as PlaceRule[]).find((r) => RULES[r].place === place);
  if (place === MOLE_FROM_PLACE) return { icon: moleIcon(), word: 'New here: the mole' };
  if (rule) return { icon: geodeIcon(), word: `New here: ${RULES[rule].name.toLowerCase()}` };
  return { icon: crystalsIcon(), word: 'Six new crystals' };
}

/** The Titan's outline as one dark shape. */
const outline = (img: HTMLImageElement, place: number): HTMLCanvasElement => baked(`titan-shadow-${place}`, 256, 256, (c) => {
  c.drawImage(img, 0, 0, 256, 256);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#1A0A06';
  c.fillRect(0, 0, 256, 256);
});

/** A framed view into a place, `w` wide, its foot at (0, 0). `k`: seconds since it was hung. */
function view(ctx: Ctx, tier: number, w: number, k: number, calm: boolean): void {
  const h = w * 1.18;
  const back = sprite(`place/${tier}-back`);
  const front = sprite(`place/${tier}-front`);
  const map = sprite(`map/${tier}`);
  ctx.save();
  ctx.translate(-w / 2, -h);
  const frame = baked('place-frame', 600, 708, (c) => {
    c.scale(2, 2);
    c.lineJoin = 'round';
    const ring = (inset: number, rad: number, wide: number, ink: string | CanvasGradient): void => {
      c.beginPath();
      c.roundRect(inset, inset, 300 - inset * 2, 354 - inset * 2, rad);
      c.lineWidth = wide;
      c.strokeStyle = ink;
      c.stroke();
    };
    const metal = (from: string, mid: string, to: string): CanvasGradient => {
      const g = c.createLinearGradient(0, 0, 300, 354);
      g.addColorStop(0, from);
      g.addColorStop(0.3, mid);
      g.addColorStop(0.52, from);
      g.addColorStop(1, to);
      return g;
    };
    ring(12, 24, 23, '#2A130C');
    ring(11, 25, 14, metal('#D8924A', '#9C5A2A', '#5C2F17'));
    ring(5.5, 29, 3, metal('#FFF0B4', '#FFC53F', '#A8620C'));
    ring(18.5, 18, 5, metal('#FFF0B4', '#FFC53F', '#A8620C'));
    ring(22, 15, 1.5, 'rgba(42,19,12,0.8)');
    // a stone set in every corner
    for (const [x, y, dark, main] of [[17, 17, '#0A4F52', '#2CC4B0'], [283, 17, '#7A0F20', '#E5324A'], [17, 337, '#7A0F20', '#E5324A'], [283, 337, '#0A4F52', '#2CC4B0']] as const) {
      const g = c.createRadialGradient(x - 3, y - 4, 1, x, y, 10);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.3, main);
      g.addColorStop(1, dark);
      c.beginPath();
      c.arc(x, y, 12, 0, Math.PI * 2);
      c.fillStyle = '#FFC53F';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = '#2A130C';
      c.stroke();
      c.beginPath();
      c.arc(x, y, 8, 0, Math.PI * 2);
      c.fillStyle = g;
      c.fill();
    }
  });
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(w * 0.06, w * 0.06, w * 0.88, h - w * 0.12, w * 0.05);
  ctx.clip();
  // without its picture the frame holds the place's colour at dusk
  ctx.fillStyle = getTier(tier).accent;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(26, 14, 20, 0.62)';
  ctx.fillRect(0, 0, w, h);
  // the view draws nearer, the front of it faster than the back
  const near = calm ? 0 : 1 - easeOut(k / 2.6);
  if (back) {
    const s = Math.max(w / back.width, h / back.height) * (1.24 - near * 0.12);
    ctx.drawImage(back, (w - back.width * s) / 2, (h - back.height * s) / 2, back.width * s, back.height * s);
  }
  // the one who sleeps here goes by once, behind the island
  const titan = titanFor(tier) ? sprite(`titan/${tier}`) : null;
  const p = (k - 0.35) / PASSING;
  if (titan && !calm && p > 0 && p < 1) {
    const size = w * 0.9;
    ctx.globalAlpha = 0.72 * Math.sin(Math.min(1, p * 1.05) * Math.PI) ** 0.5;
    ctx.drawImage(outline(titan, tier), w * (1.45 - p * 1.95) - size / 2, h * 0.36 - size / 2 + Math.abs(Math.sin(p * Math.PI * 4)) * -w * 0.03, size, size);
    ctx.globalAlpha = 1;
  }
  if (back && front) {
    const f = (h / back.height) * (1.24 - near * 0.24);
    ctx.drawImage(front, (w - front.width * f) / 2, h - front.height * f * 0.94, front.width * f, front.height * f);
  }
  if (map) {
    const m = w * (0.86 - near * 0.16);
    ctx.drawImage(map, (w - m) / 2, h * 0.58 - m / 2, m, m);
  }
  ctx.restore();
  ctx.drawImage(frame, 0, 0, w, h);
  ctx.restore();
}

/** What a place brings: its pay, its new thing and its Titan. The journey there tells them (travel.ts). */
export function placeFacts(ui: UiContext, tier: number): RewardChip[] {
  const { hammerLevel, tierCracks } = ui.engine.state();
  const worth = (n: number): number => crackWorth({
    tier: n, hammerLevel, stars: masteryStars(tierCracks[n - 1] ?? 0), globalMult: ui.engine.coinMultiplier(),
  });
  const more = tier > 1 ? worth(tier) / Math.max(1, worth(tier - 1)) : 1;
  const said = more >= 3 ? String(Math.round(more)) : more.toFixed(1).replace(/\.0$/, '');
  return [
    { icon: coinIcon(), word: more > 1.05 ? `Rocks pay ${said} times more` : 'Richer rocks' },
    newHere(tier),
    ...(titanFor(tier) ? [{ icon: trophyIcon(), word: 'A Titan sleeps here' }] : []),
  ];
}

export function placeScene(ui: UiContext, tier: number, calm: boolean): BigScene {
  const t = getTier(tier);
  return {
    kicker: 'New place',
    title: t.place,
    lines: [],
    chips: placeFacts(ui, tier),
    hue: t.accent,
    strikeAt: HUNG,
    art: ['hammer/shop_', ...(titanFor(tier) ? [`titan/${tier}`] : [])],
    warm: [`map/${tier}`, `place/${tier}-`],
    sounds: [[HUNG - 0.04, 'placeSeal']],
    paint(ctx, _time, w, h, seconds) {
      const s = spotIn(w, h);
      const age = calm ? 9 : seconds;
      const k = age - HUNG;
      const foot = Math.min(s.y + s.r * (RUG + 0.24), h - s.r * 0.16);
      // nail, cord and frame are all seen, however low the row is
      const cord = Math.min(s.r * 0.5, foot * 0.16);
      const wide = Math.min(s.r * 1.56, (foot - cord - 14) / 1.18);
      // it comes down on its cord and swings to rest
      const down = easeOutBack(clamp01(age / HUNG));
      const sway = k > 0 && !calm ? Math.exp(-3.2 * k) * Math.sin(k * 9) * 0.035 : 0;
      underneath(ctx, s.x, foot + s.r * 0.05, wide * 0.5, down);
      ctx.save();
      // from as high as the row has room for, never over its upper edge
      ctx.globalAlpha = clamp01(age / 0.14);
      ctx.translate(s.x, foot - wide * 1.18 - Math.max(0, Math.min(s.r * 1.4, foot - wide * 1.18 - cord - 12)) * (1 - down));
      ctx.rotate(sway);
      for (const ink of ['#2A130C', '#FFC53F'] as const) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = ink === '#2A130C' ? 5 : 2;
        ctx.beginPath();
        ctx.moveTo(-wide * 0.3, 6);
        ctx.lineTo(0, -cord);
        ctx.lineTo(wide * 0.3, 6);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, -cord, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#FFC53F';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#2A130C';
      ctx.stroke();
      ctx.translate(0, wide * 1.18);
      view(ctx, tier, wide, Math.max(0, k), calm);
      ctx.restore();
    },
  };
}
