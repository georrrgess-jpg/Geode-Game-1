/**
 * Prestige: the grandest moment of the game, and the slowest. The hoard turns to light, the light goes to the wall, the wall
 * opens on the Great Geode, and out of its golden heart comes a star shard, down to the bench.
 */
import { SHARD_BONUS, shardMult } from '../../game/balance';
import { drawSprite, preloadSprites, sprite } from '../../render/sprites';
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

/**
 * One wing of the wall: walnut boards under two riveted brass bars, and half of the star shard as its crest, whole while the
 * wall is shut. `side`: -1 the left wing, 1 the right.
 */
const wing = (side: -1 | 1): HTMLCanvasElement => {
  const wood = sprite('kit/wood');
  const star = sprite('land/shard');
  return baked(`prestige-wing${side}${wood ? 'w' : ''}${star ? 's' : ''}`, PIC.w / 2, PIC.h, (c) => {
    const w = PIC.w / 2;
    // painted as the left wing; the right one is its mirror, and only the light stays where it is
    c.save();
    if (side > 0) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    c.fillStyle = '#6B3A1C';
    c.fillRect(0, 0, w, PIC.h);
    if (wood) {
      c.save(); // the boards stand upright
      c.rotate(-Math.PI / 2);
      for (let y = 0; y < w; y += 192) for (let x = 0; x < PIC.h + 384; x += 384) c.drawImage(wood, x - PIC.h - (y ? 170 : 0), w - 192 - y, 384, 192);
      c.restore();
    }
    // the meeting edge is a thick stile, the light comes from the upper left
    const deep = c.createLinearGradient(0, 0, w, 0);
    deep.addColorStop(0, 'rgba(24,9,2,0.62)');
    deep.addColorStop(0.3, 'rgba(24,9,2,0.3)');
    deep.addColorStop(0.82, 'rgba(24,9,2,0.24)');
    deep.addColorStop(1, 'rgba(24,9,2,0.6)');
    c.fillStyle = deep;
    c.fillRect(0, 0, w, PIC.h);
    c.restore();
    const low = c.createLinearGradient(0, 0, 0, PIC.h);
    low.addColorStop(0, 'rgba(255,214,150,0.16)');
    low.addColorStop(0.4, 'rgba(255,214,150,0)');
    low.addColorStop(1, 'rgba(24,9,2,0.5)');
    c.fillStyle = low;
    c.fillRect(0, 0, w, PIC.h);

    /** A half-round brass bar: a dark lower lip, its shine a little above the middle, its shadow on the wood. */
    const bar = (x: number, y: number, wide: number, high: number, upright: boolean): void => {
      const g = upright ? c.createLinearGradient(x, 0, x + wide, 0) : c.createLinearGradient(0, y, 0, y + high);
      for (const [at, ink] of [[0, '#7A4308'], [0.12, '#D9962A'], [0.3, '#FFE9A0'], [0.42, '#F6BC46'], [0.74, '#A8620C'], [1, '#4A2506']] as const) g.addColorStop(at, ink);
      c.save();
      c.shadowColor = 'rgba(20,8,2,0.75)';
      c.shadowBlur = 14;
      c.shadowOffsetY = 7;
      c.fillStyle = g;
      c.fillRect(x, y, wide, high);
      c.restore();
    };
    const rivet = (x: number, y: number, r: number): void => {
      c.fillStyle = 'rgba(42,19,6,0.65)';
      c.beginPath();
      c.arc(x + 1, y + 2.5, r + 1.5, 0, Math.PI * 2);
      c.fill();
      const g = c.createRadialGradient(x - r * 0.35, y - r * 0.45, 0.5, x, y, r);
      g.addColorStop(0, '#FFFBE0');
      g.addColorStop(0.35, '#F9C552');
      g.addColorStop(1, '#7A4308');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };
    for (const y of [PIC.h * 0.14, PIC.h * 0.7]) {
      bar(-4, y, w + 8, 34, false);
      for (let i = 0; i < 5; i++) rivet(side < 0 ? 66 + i * 66 : w - 66 - i * 66, y + 17, 7.5);
    }
    const stile = side < 0 ? w - 18 : 0;
    bar(stile, -4, 18, PIC.h + 8, true);

    // the crest: a round brass boss, the shard over it
    const mid = side < 0 ? w : 0;
    const cy = PIC.h * 0.44;
    c.save();
    c.shadowColor = 'rgba(20,8,2,0.8)';
    c.shadowBlur = 22;
    c.shadowOffsetY = 10;
    const boss = c.createLinearGradient(0, cy - 122, 0, cy + 122);
    boss.addColorStop(0, '#FFE9A0');
    boss.addColorStop(0.4, '#D9962A');
    boss.addColorStop(1, '#6B3A08');
    c.fillStyle = boss;
    c.beginPath();
    c.arc(mid, cy, 122, 0, Math.PI * 2);
    c.fill();
    c.restore();
    const felt = c.createRadialGradient(mid - 30, cy - 40, 10, mid, cy, 104);
    felt.addColorStop(0, '#1C8E88');
    felt.addColorStop(1, '#062E33');
    c.fillStyle = felt;
    c.beginPath();
    c.arc(mid, cy, 104, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * Math.PI * 2;
      rivet(mid + Math.cos(a) * 113, cy + Math.sin(a) * 113, 4.5);
    }
    if (star) c.drawImage(star, mid - 170, cy - 172, 340, 340);
    // where the wings meet
    c.fillStyle = 'rgba(30,12,3,0.85)';
    c.fillRect(side < 0 ? w - 2 : 0, 0, 2, PIC.h);
    fadeFoot(c, w, PIC.h);
  });
};

const PICTURES = ['icon/coin', 'icon/shard', 'land/peak', 'land/shard', 'kit/wood'];

/** Everything heavy is made before the wall is seen: called while the player still reads the sheet, and again by the show. */
export function preparePrestige(): void {
  void preloadSprites(...PICTURES).then(() => {
    summit(sprite('land/peak'));
    frame();
    wing(-1);
    wing(1);
  });
}

const times = (v: number): string => (v < 1000 ? v.toFixed(1) : formatNum(v));
const card = (cls: string, head: string, icons: string[], words: string): string =>
  `<section class="${cls}"><h3>${head}</h3><div aria-hidden="true">${icons.map((i) => `<i>${i}</i>`).join('')}</div><p>${words}</p></section>`;

export function prestigeScene(shards: number, total: number, calm: boolean): BigScene {
  preparePrestige();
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
    warm: PICTURES,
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
        ctx.drawImage(wing(-1), left - go, top, half, high);
        ctx.drawImage(wing(1), left + half + go, top, half, high);
        // light in the crack, before it is an opening
        for (const side of open > 0 ? [-1, 1] : [0]) glow(ctx, s.x + side * go, at, high * (0.2 + 0.25 * gap), '#FFF0B4', 0.7 * gap * (1 - open));
      }
      ctx.restore();
      // of the frame only its three sides, for the middle is empty
      const rim = 0.09;
      const f = frame();
      ctx.drawImage(f, 0, 0, PIC.w, PIC.h * rim, left, top, wide, high * rim);
      for (const x of [0, 1 - rim]) {
        ctx.drawImage(f, PIC.w * x, PIC.h * rim, PIC.w * rim, PIC.h * (1 - rim), left + wide * x, top + high * rim, wide * rim, high * (1 - rim));
      }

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
