/** Prestige: rare and solemn. The hoard turns to light, the light rises into the Great Geode, and its heart pours out star shards. */
import { SHARD_BONUS, shardMult } from '../../game/balance';
import { drawSprite, sprite } from '../../render/sprites';
import { formatNum } from '../../shared/theme';
import { easeOutBack, glow, rays, sparkle } from '../art';
import { coinIcon, shardIcon } from '../icons';
import { baked } from '../prizeStage';
import { clamp01, easeOut, RUG, spotIn, underneath, type BigScene } from './hall';

const COINS = 26;
const POUR = 14;
const RISES = 0.45;
/** The shard is whole. */
const WHOLE = 2.35;

/** The summit in a soft round window, painted once: 780x700, its golden heart in the middle and a little under half way down. */
const HEART = 0.56;
const summit = (img: HTMLImageElement): HTMLCanvasElement => baked('prestige-summit', 780, 700, (c) => {
  c.drawImage(img, 0, 0, 780, 700);
  c.globalCompositeOperation = 'destination-in';
  const g = c.createRadialGradient(390, 300, 160, 390, 300, 298);
  g.addColorStop(0, '#000');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 780, 700);
});

const times = (v: number): string => (v < 1000 ? v.toFixed(1) : formatNum(v));

export function prestigeScene(shards: number, total: number, calm: boolean): BigScene {
  return {
    kicker: 'Starlight prestige',
    title: `+${formatNum(shards)} star shard${shards === 1 ? '' : 's'}`,
    lines: [
      'All you have collected stays, and so does your level.',
      `The road starts over, and each shard pays ${Math.round(SHARD_BONUS * 100)}% more coins.`,
    ],
    chips: [
      { icon: shardIcon(), word: `${formatNum(total)} owned` },
      { icon: coinIcon(), word: `×${times(shardMult(total))} coins, was ×${times(shardMult(Math.max(0, total - shards)))}` },
    ],
    hue: '#FFE9A6',
    strikeAt: WHOLE,
    art: ['hammer/shop_', 'chest/hoard'],
    warm: ['icon/coin', 'icon/shard', 'land/peak'],
    sounds: [[RISES, 'introRise'], [WHOLE, 'starLand']],
    paint(ctx, time, w, h, seconds) {
      const s = spotIn(w, h);
      const age = calm ? 9 : seconds;
      const foot = s.y + s.r * (RUG + 0.1);
      const img = sprite('land/peak');
      const at = s.y - s.r * (img ? 0.2 : 0.26);
      const spent = clamp01((age - RISES) / 1.5);
      const k = age - WHOLE;

      // ---- the Great Geode comes out of the dark as the light reaches it
      if (img) {
        const high = Math.min(s.r * 2.2 * (700 / 780), (at - 4) / HEART); // whole, up to the title and no further
        const wide = high * (780 / 700);
        ctx.save();
        ctx.globalAlpha = easeOut(clamp01((age - 0.2) / 0.9));
        ctx.drawImage(summit(img), s.x - wide / 2, at - high * HEART, wide, high);
        ctx.restore();
        glow(ctx, s.x, at, s.r * 0.75, '#FFE28A', clamp01((age - RISES - 0.7) / 1.2) * (k > 0 ? 0.35 + 0.45 * Math.exp(-2 * k) : 0.7));
      }

      // ---- the hoard, going pale
      if (spent < 1) {
        const size = s.r * 2.7;
        underneath(ctx, s.x, foot, s.r * 0.8, 1 - spent);
        ctx.save();
        ctx.globalAlpha = 1 - spent * spent;
        drawSprite(ctx, 'chest/hoard', s.x + size * 0.006, foot - size * 0.02 - size * 0.043, size);
        ctx.restore();
        glow(ctx, s.x, foot - s.r * 0.15, s.r * (0.5 + 0.5 * spent), '#FFF0B4', 0.75 * Math.sin(spent * Math.PI));
      }

      // ---- coin by coin it turns to light and rises
      if (!calm && age < WHOLE) {
        for (let i = 0; i < COINS; i++) {
          const p = clamp01((age - RISES - i * 0.04) / 0.95);
          if (p <= 0 || p >= 1) continue;
          const side = ((i * 0.618) % 1) * 2 - 1;
          const up = p * p * (3 - 2 * p);
          const x = s.x + side * s.r * 0.8 * (1 - up) + Math.sin(p * 5 + i) * s.r * 0.16 * (1 - up);
          const y = foot - s.r * 0.15 + (at - foot + s.r * 0.15) * up;
          const light = clamp01((p - 0.12) / 0.4);
          const size = s.r * 0.2 * (1 - 0.45 * p);
          if (light < 1) {
            ctx.save();
            ctx.globalAlpha = 1 - light;
            ctx.translate(x, y);
            ctx.scale(Math.cos(p * 9 + i) * 0.8 + 0.2 || 0.1, 1);
            drawSprite(ctx, 'icon/coin', 0, 0, size);
            ctx.restore();
          }
          glow(ctx, x, y, size * 0.9, '#FFE28A', light * 0.9);
          sparkle(ctx, x, y, size * 0.42 * light, '#FFFDF0', p * 6);
        }
      }

      // ---- one shard
      const grown = clamp01((age - 1.05) / (WHOLE - 1.05));
      if (grown <= 0) return;
      // it is born in the heart and comes down to you; with it the small ones pour out over the bench
      const down = img ? s.r * 0.56 * easeOut(clamp01((age - WHOLE + 0.35) / 0.5)) : 0;
      if (img && k > 0 && !calm) {
        for (let i = 0; i < POUR; i++) {
          const p = clamp01((k - i * 0.05) / 0.75);
          if (p <= 0 || p >= 1) continue;
          const side = (((i * 0.618) % 1) * 2 - 1) * s.r * 0.95;
          ctx.save();
          ctx.globalAlpha = Math.min(1, (1 - p) * 4);
          ctx.translate(s.x + side * p, at - Math.sin(p * Math.PI) * s.r * 0.3 + (foot - at) * p * p);
          ctx.rotate(p * 5 + i);
          drawSprite(ctx, 'icon/shard', 0, 0, s.r * 0.24);
          ctx.restore();
        }
      }
      const size = s.r * (img ? 0.8 : 1) * (0.2 + 0.86 * grown * grown + (k > 0 && !calm ? 0.16 * easeOutBack(clamp01(k / 0.3)) : calm ? 0.16 : 0));
      const bob = k > 0.3 && !calm ? Math.sin(time * 1.6) * s.r * 0.02 : 0;
      if (k > 0) {
        rays(ctx, s.x, at + down, s.r * 1.02 * easeOut(k / 0.6), 12, calm ? 0 : time * 0.12, '#FFE9A6', 0.4);
        glow(ctx, s.x, at + down, s.r * 0.9, '#FFE28A', 0.55);
      }
      glow(ctx, s.x, at + down, size * 0.8, '#FFF6DC', 0.4 + 0.4 * grown * (k > 0 ? Math.exp(-2 * k) : 1));
      ctx.save();
      ctx.globalAlpha = clamp01(grown * 2);
      ctx.translate(s.x, at + down + bob);
      ctx.rotate(calm ? 0 : (1 - easeOut(grown)) * -1.4);
      drawSprite(ctx, 'icon/shard', 0, 0, size);
      ctx.restore();
      if (k > 0 && !calm) {
        for (let i = 0; i < 8; i++) {
          const a = time * 0.5 + (i / 8) * Math.PI * 2;
          sparkle(ctx, s.x + Math.cos(a) * s.r * 0.78, at + down + Math.sin(a) * s.r * 0.7, (4 + 3 * Math.sin(time * 3 + i)) * easeOut(k), '#FFF6DC');
        }
      }
    },
  };
}
