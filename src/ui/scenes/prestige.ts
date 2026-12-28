/**
 * Prestige: the grandest moment of the game, and the slowest. The hoard turns to light, the light goes to the wall, the wall
 * opens on the Great Geode, and out of its golden heart comes a star shard, down to the bench.
 */
import { SHARD_BONUS, shardMult } from '../../game/balance';
import { drawSprite, sprite } from '../../render/sprites';
import { formatNum } from '../../shared/theme';
import { glow, rays, sparkle, spriteHtml } from '../art';
import {
  buddyIcon, cloverIcon, coinIcon, crystalsIcon, gemIcon, hammerIcon, hammersIcon, keyIcon, mapIcon, shardIcon, xpIcon,
} from '../icons';
import { baked } from '../prizeStage';
import { clamp01, easeOut, RUG, settle, spotIn, underneath, type BigScene, type Ctx } from './hall';

const COINS = 26;
const POUR = 14;
/** Seconds: the coins rise, the wall opens and is open, the shard is born, the shard has landed. */
const RISES = 0.45;
const OPENS = 1.05;
const OPEN = 2.5;
const BORN = 2.75;
const LANDS = 3.8;

/** The part of land/peak (780x700) that is shown: from above the geode down into the clouds. */
const PIC = { w: 780, top: 2, h: 628 };
/** The golden heart in that part, and where the geode's own edge ends. */
const HEART = (398 - PIC.top) / PIC.h;
const smooth = (p: number): number => p * p * (3 - 2 * p);

/** Its lower edge goes over into the table. */
function fadeFoot(c: Ctx, w: number, h: number): void {
  c.globalCompositeOperation = 'destination-in';
  const g = c.createLinearGradient(0, h * 0.86, 0, h);
  g.addColorStop(0, '#000');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

const summit = (img: HTMLImageElement | null): HTMLCanvasElement => baked(img ? 'prestige-summit' : 'prestige-sky', PIC.w, PIC.h, (c) => {
  if (img) c.drawImage(img, 0, -PIC.top, 780, 700);
  else {
    const g = c.createLinearGradient(0, 0, 0, PIC.h);
    g.addColorStop(0, '#3E9BD0');
    g.addColorStop(0.62, '#FFE9A6');
    g.addColorStop(1, '#FFF6DC');
    c.fillStyle = g;
    c.fillRect(0, 0, PIC.w, PIC.h);
  }
  fadeFoot(c, PIC.w, PIC.h);
});

/** Brass and wood round it, as round the view into a new place, with a stone in both upper corners. */
const frame = (): HTMLCanvasElement => baked('prestige-frame', PIC.w, PIC.h, (c) => {
  const ring = (inset: number, rad: number, wide: number, ink: string | CanvasGradient): void => {
    c.beginPath();
    c.roundRect(inset, inset, PIC.w - inset * 2, PIC.h + 80, rad);
    c.lineWidth = wide;
    c.strokeStyle = ink;
    c.stroke();
  };
  const metal = (from: string, mid: string, to: string): CanvasGradient => {
    const g = c.createLinearGradient(0, 0, PIC.w, PIC.h);
    g.addColorStop(0, from);
    g.addColorStop(0.3, mid);
    g.addColorStop(0.52, from);
    g.addColorStop(1, to);
    return g;
  };
  ring(20, 46, 38, '#2A130C');
  ring(19, 47, 24, metal('#D8924A', '#9C5A2A', '#5C2F17'));
  ring(9, 54, 5, metal('#FFF0B4', '#FFC53F', '#A8620C'));
  ring(32, 34, 8, metal('#FFF0B4', '#FFC53F', '#A8620C'));
  ring(38, 29, 3, 'rgba(42,19,12,0.8)');
  for (const [x, dark, main] of [[31, '#0A4F52', '#2CC4B0'], [PIC.w - 31, '#7A0F20', '#E5324A']] as const) {
    const g = c.createRadialGradient(x - 5, 25, 2, x, 31, 17);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.3, main);
    g.addColorStop(1, dark);
    for (const [r, ink] of [[23, '#2A130C'], [20, '#FFC53F'], [14, g]] as const) {
      c.beginPath();
      c.arc(x, 31, r, 0, Math.PI * 2);
      c.fillStyle = ink;
      c.fill();
    }
  }
  fadeFoot(c, PIC.w, PIC.h);
});

/** One wing of the wall: walnut boards with a brass edge and half a star, which is whole while the wall is shut. */
const wing = (): HTMLCanvasElement => baked('prestige-wing', PIC.w / 2, PIC.h, (c) => {
  const w = PIC.w / 2;
  const boards = 5;
  for (let i = 0; i < boards; i++) {
    const g = c.createLinearGradient((i * w) / boards, 0, ((i + 1) * w) / boards, 0);
    g.addColorStop(0, '#3A1D0E');
    g.addColorStop(0.08, i % 2 ? '#8A5128' : '#7C4622');
    g.addColorStop(0.9, i % 2 ? '#6B3A1C' : '#613317');
    g.addColorStop(1, '#2A130C');
    c.fillStyle = g;
    c.fillRect((i * w) / boards, 0, w / boards + 1, PIC.h);
  }
  const brass = c.createLinearGradient(0, 0, 0, PIC.h);
  brass.addColorStop(0, '#FFF0B4');
  brass.addColorStop(0.3, '#F2B23A');
  brass.addColorStop(1, '#8E5210');
  c.fillStyle = '#2A130C';
  c.fillRect(w - 20, 0, 20, PIC.h);
  c.fillRect(0, PIC.h * 0.13, w, 30);
  c.fillRect(0, PIC.h * 0.72, w, 30);
  c.fillStyle = brass;
  c.fillRect(w - 16, 0, 13, PIC.h);
  c.fillRect(0, PIC.h * 0.13 + 4, w, 22);
  c.fillRect(0, PIC.h * 0.72 + 4, w, 22);
  c.beginPath();
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI / 2 + (i / 8) * Math.PI;
    const r = i % 2 ? 54 : i % 4 ? 100 : 158;
    c.lineTo(w + Math.cos(a) * r, PIC.h * 0.44 - Math.sin(a) * r);
  }
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = 16;
  c.strokeStyle = '#2A130C';
  c.stroke();
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = '#FFF0B4';
  c.stroke();
  fadeFoot(c, w, PIC.h);
});

const times = (v: number): string => (v < 1000 ? v.toFixed(1) : formatNum(v));
const card = (cls: string, head: string, icons: string[], words: string): string =>
  `<section class="${cls}"><h3>${head}</h3><div aria-hidden="true">${icons.map((i) => `<i>${i}</i>`).join('')}</div><p>${words}</p></section>`;

export function prestigeScene(shards: number, total: number, calm: boolean): BigScene {
  return {
    kicker: 'Starlight prestige',
    title: `+${formatNum(shards)} star shard${shards === 1 ? '' : 's'}`,
    lines: [`Each shard pays ${Math.round(SHARD_BONUS * 100)}% more coins, for good.`],
    extra: `<div class="pg-two">${
      card('is-kept', 'You keep', [hammersIcon(), crystalsIcon(), gemIcon(), keyIcon(), xpIcon()], 'Hammers, skins, buddies, crystals, gems, keys, stars, your level')
    }${
      card('is-again', 'Begins again', [coinIcon(), mapIcon(), hammerIcon(), cloverIcon(), buddyIcon()], 'Coins, places, and the levels of Power, Fortune and Buddy')
    }</div>`,
    chips: [
      { icon: spriteHtml('land/shard', '', shardIcon()), word: `${formatNum(total)} owned` },
      { icon: coinIcon(), word: `×${times(shardMult(total))} coins, was ×${times(shardMult(Math.max(0, total - shards)))}` },
    ],
    hue: '#FFE9A6',
    strikeAt: LANDS,
    art: ['hammer/shop_', 'chest/hoard'],
    warm: ['icon/coin', 'icon/shard', 'land/peak', 'land/shard'],
    sounds: [[RISES, 'introRise'], [LANDS, 'starLand']],
    paint(ctx, time, w, h, seconds) {
      const s = spotIn(w, h);
      const age = calm ? 99 : seconds;
      const foot = s.y + s.r * (RUG + 0.1);
      const k = age - LANDS;

      // ---- the opening in the wall: as wide as the screen lets it be, its foot behind the table
      const high = Math.min(((w - 8) * PIC.h) / PIC.w, foot - 4 + s.r * 0.06, 460);
      const wide = (high * PIC.w) / PIC.h;
      const left = s.x - wide / 2;
      const top = Math.max(4, foot + s.r * 0.06 - high);
      const at = top + high * HEART;
      const open = smooth(clamp01((age - OPENS) / (OPEN - OPENS)));
      const edge = wide * 0.045;
      /** How far each wing has gone. */
      const go = open * (wide / 2 - edge * 0.4);

      if (open > 0) rays(ctx, s.x, at, wide * 0.78 * easeOut(open), 14, calm ? 0 : time * 0.05, '#FFE9A6', 0.34 * open);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(left + edge, top + edge, wide - edge * 2, high, edge);
      ctx.clip();
      if (open > 0) {
        // it comes a little nearer while the wall gives way
        const near = 1.14 - 0.14 * smooth(clamp01((age - OPENS) / 2.4));
        ctx.save();
        ctx.beginPath();
        ctx.rect(s.x - go, top, go * 2, high);
        if (open < 1) ctx.clip();
        ctx.drawImage(summit(sprite('land/peak')), s.x - (wide * near) / 2, at - high * HEART * near, wide * near, high * near);
        ctx.restore();
        const beat = calm ? 0.16 : 0.16 + 0.08 * Math.sin(time * 1.7);
        const blaze = clamp01((age - OPEN + 0.5) / 0.7);
        glow(ctx, s.x, at, high * 0.3, '#FFE28A', blaze * (beat + 0.5 * Math.exp(-5 * (age - BORN) ** 2)));
      }
      if (open < 1) {
        const half = wide / 2;
        const gap = clamp01((age - RISES - 0.2) / 0.5);
        ctx.drawImage(wing(), left - go, top, half, high);
        ctx.save();
        ctx.translate(left + wide + go, top);
        ctx.scale(-1, 1);
        ctx.drawImage(wing(), 0, 0, half, high);
        ctx.restore();
        // light in the crack, before it is an opening
        for (const side of open > 0 ? [-1, 1] : [0]) glow(ctx, s.x + side * go, at, high * (0.2 + 0.25 * gap), '#FFF0B4', 0.7 * gap * (1 - open));
      }
      ctx.restore();
      ctx.drawImage(frame(), left, top, wide, high);

      // ---- the hoard, going pale
      const spent = clamp01((age - RISES) / 1.5);
      if (spent < 1) {
        const size = s.r * 2.3;
        underneath(ctx, s.x, foot, s.r * 0.8, 1 - spent);
        ctx.save();
        ctx.globalAlpha = 1 - spent * spent;
        drawSprite(ctx, 'chest/hoard', s.x + size * 0.006, foot - size * 0.02 - size * 0.043, size);
        ctx.restore();
        glow(ctx, s.x, foot - s.r * 0.15, s.r * (0.5 + 0.5 * spent), '#FFF0B4', 0.75 * Math.sin(spent * Math.PI));
      }

      // ---- coin by coin it turns to light and goes to the wall
      if (!calm && age < OPEN) {
        for (let i = 0; i < COINS; i++) {
          const p = clamp01((age - RISES - i * 0.04) / 0.95);
          if (p <= 0 || p >= 1) continue;
          const side = ((i * 0.618) % 1) * 2 - 1;
          const up = smooth(p);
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

      // ---- one shard, born in the heart; it grows on its way down to you
      const way = clamp01((age - BORN) / (LANDS - BORN));
      if (way <= 0) return;
      const star = sprite('land/shard') ? 'land/shard' : 'icon/shard';
      if (k > 0 && !calm) {
        for (let i = 0; i < POUR; i++) {
          const p = clamp01((k - i * 0.07) / 0.95);
          if (p <= 0 || p >= 1) continue;
          const side = (((i * 0.618) % 1) * 2 - 1) * s.r * 1.05;
          ctx.save();
          ctx.globalAlpha = Math.min(1, (1 - p) * 4);
          ctx.translate(s.x + side * p, at - Math.sin(p * Math.PI) * s.r * 0.3 + (foot - at) * p * p);
          ctx.rotate(p * 5 + i);
          drawSprite(ctx, star, 0, 0, s.r * 0.24);
          ctx.restore();
        }
      }
      const full = Math.min(s.r, (foot - at) * 1.14);
      const size = full * (0.12 + 0.88 * smooth(way)) * (1 + 0.1 * settle(k));
      const rest = foot - full * 0.42;
      const y = at + (rest - at) * smooth(way) - Math.sin(way * Math.PI) * s.r * 0.12 + (k > 0.4 && !calm ? Math.sin(time * 1.6) * s.r * 0.015 : 0);
      underneath(ctx, s.x, foot, full * 0.42, way);
      if (k > 0) rays(ctx, s.x, rest, full * easeOut(k / 0.6), 12, calm ? 0 : -time * 0.12, '#D8F0FF', 0.42);
      glow(ctx, s.x, y, size * 0.72, '#FFF6DC', 0.5 + (k > 0 ? 0.4 * Math.exp(-2 * k) : 0.3 * way));
      ctx.save();
      ctx.globalAlpha = clamp01(way * 5);
      ctx.translate(s.x, y);
      ctx.rotate((1 - smooth(way)) * -1.5);
      drawSprite(ctx, star, 0, 0, size);
      ctx.restore();
      if (k > 0) {
        for (let i = 0; i < 8; i++) {
          const a = (calm ? 0.2 : time * 0.5) + (i / 8) * Math.PI * 2;
          sparkle(ctx, s.x + Math.cos(a) * full * 0.72, rest + Math.sin(a) * full * 0.5, (4 + (calm ? 0 : 3 * Math.sin(time * 3 + i))) * easeOut(k), '#FFF6DC');
        }
      }
    },
  };
}
