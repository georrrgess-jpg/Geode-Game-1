/** Crafting: dust spirals down onto the plate and three blows fill the shape of the skin with molten gold. */
import { silhouette } from '../cosmos';
import { createFx } from '../fx';
import { SKIN_RARITY, type SkinRarity } from '../types';
import type { SceneStage, VaultScene } from './types';

const DONE = 2.2;
const BLOWS = [0.66, 1.21, 1.76];

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOut = (k: number): number => 1 - Math.pow(1 - k, 3);

export const forgeScene = (rarity: SkinRarity): VaultScene => ({
  rarity,
  seconds: 2.7,
  skinAt: DONE,
  assets: [],
  build(s: SceneStage) {
    const { ctx, u, home } = s;
    const info = SKIN_RARITY[rarity];
    const fx = createFx(ctx);
    fx.warm(['#ffd23f', '#fff4dc', '#ffb01f', '#ff7a12', info.color, info.glow, '#140702'], [14]);
    const shape = silhouette(s.skin.id, info.glow, '#ffcf4a');
    let blows = 0;
    let out = false;
    let ended = false;
    return {
      frame(t, dt) {
        const k = clamp01(t / DONE);
        const size = home.size * 0.98;
        const { x, y } = home;
        // the hall lights up again round the finished piece
        s.dim(0.66 * clamp01(t * 2.4) - 0.5 * clamp01((t - DONE) / 0.6));
        s.camera(0, 1 + 0.05 * Math.sin(clamp01(k) * Math.PI));
        fx.glow(x, y, 200 * u, '#ff7a12', 0.32 * clamp01(t * 2) * (1 - 0.5 * clamp01((t - DONE) / 0.4)));
        s.plinth(clamp01((t - 0.1) / 0.35));
        if (t < DONE) {
          for (let i = 0; i < (s.lean ? 14 : 26); i++) {
            const fall = (t * 0.9 + i / 26) % 1;
            const a = i * 2.4 + fall * 5;
            const r = (1 - fall) * Math.max(s.w, s.h) * 0.42 + size * 0.12;
            fx.glow(x + Math.cos(a) * r, y + Math.sin(a) * r, (4 + 7 * fall) * u, i % 3 ? '#ffd23f' : '#fff4dc', clamp01(k * 4) * clamp01((1 - fall) * 3));
          }
          ctx.globalAlpha = clamp01(k * 5);
          ctx.drawImage(shape.rim, x - size / 2, y - size / 2, size, size);
          ctx.save();
          ctx.beginPath();
          ctx.rect(x - size / 2, y + size / 2 - size * k, size, size * k);
          ctx.clip();
          ctx.drawImage(shape.white, x - size / 2, y - size / 2, size, size);
          ctx.restore();
          ctx.globalAlpha = 1;
          fx.glow(x, y + size / 2 - size * k, size * 0.34, '#ffb01f', 0.8 * clamp01(k * 4), 0.2);
        } else {
          const q = clamp01((t - DONE) / 0.3);
          fx.rays({ x, y, r: 330 * u, color: info.color, alpha: 0.55, speed: 0.2, n: 14 }, 0.6 + 0.4 * (1 - q));
          s.skin.draw(x, y, home.size * (0.92 + 0.08 * easeOut(q) + 0.05 * Math.sin(q * Math.PI)), t);
          // the last of the heat leaves it
          ctx.globalAlpha = 1 - easeOut(q);
          if (q < 1) ctx.drawImage(shape.white, x - size / 2, y - size / 2, size, size);
          ctx.globalAlpha = 1;
        }
        if (blows < 3 && t > BLOWS[blows]!) {
          blows++;
          if (!ended) {
            s.sound('mineHit');
            s.sound('reelStop');
            s.buzz(18);
            fx.ring(x, y, 30 * u, (110 + blows * 34) * u, 0.45, '#ffd23f', 8 * u);
            fx.burst(x, y + 60 * u, 12 + blows * 7, ['#fff4dc', '#ffd23f', '#ff7a12'], 420 * u, 'spark', 620 * u);
          }
        }
        if (!out && t >= DONE) {
          out = true;
          if (!ended) fx.burst(x, y, 34, [info.color, info.glow, '#ffd23f'], 460 * u, 'star');
        }
        fx.frame(dt);
      },
      finish() {
        ended = true;
        fx.clear();
      },
      dispose: () => fx.clear(),
    };
  },
});
