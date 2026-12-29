/**
 * Celestial, "Observatory": the stone comes apart without a sound and drifts off, a galaxy opens behind it,
 * three jewelled rings close in and the skin gathers out of the light at the heart of them.
 */
import { hash } from '../../render/fxMath';
import { cosmosAssets, createCosmos } from '../cosmos';
import { createFx, PRISM } from '../fx';
import type { SceneStage, VaultScene } from './types';

// the times of the sound skinCelestial: four bells, a breath of silence, then the choir
const SKY = 0.6;
const BEATS = [1.8, 2.1, 2.4, 2.7];
const HUSH = 4.8;
const ARRIVE = 5.2;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOut = (k: number): number => 1 - Math.pow(1 - k, 3);

const scene: VaultScene = {
  rarity: 'CELESTIAL',
  seconds: 7,
  skinAt: ARRIVE,
  assets: ['vault/orrery', ...cosmosAssets()],
  build(s: SceneStage) {
    const { ctx, u, home } = s;
    const fx = createFx(ctx);
    fx.warm([...PRISM, '#7fe6ff', '#ffffff', 'prism'], [18], true);
    const cosmos = createCosmos(s.skin.id);
    const spark = (x: number, y: number, color: string): void => fx.emit({ kind: 'spark', x, y, color, size: (4 + Math.random() * 4) * u, life: 0.45 });
    let beat = 0;
    let begun = false;
    let arrived = false;
    let ended = false;
    return {
      frame(t, dt) {
        if (!begun) {
          begun = true;
          if (!ended) s.sound('skinCelestial');
        }
        const k = clamp01((t - SKY) / (HUSH - SKY));
        // everything stands still before the skin is there
        const time = t < HUSH ? t : Math.max(HUSH, t - (ARRIVE - HUSH));
        // the sky draws back behind the pillars of the observatory once the skin is there
        const back = clamp01((t - ARRIVE - 0.15) / 0.65);
        s.dim(0.7 * clamp01(t / 0.5) - 0.62 * back);
        const sky = { w: s.w, h: s.h, x: home.x, y: home.y, base: Math.min(s.w * 0.36, 150 * u), time };
        if (k > 0) cosmos.paint(ctx, { ...sky, k, after: t >= ARRIVE ? 1 : 0, sky: 1 - back }, dt, spark);
        if (t < 1.5) {
          // no blast: the pieces let go of each other and rise
          const whole = clamp01(1 - t / 0.16);
          s.shell.pieces.forEach((p, i) => {
            const q = Math.max(0, t - 0.12 - hash(i * 7.31 + 3) * 0.25);
            const go = q * q * 260 + q * 26;
            const l = Math.hypot(p.x, p.y) || 1;
            s.shell.piece(i, (p.x / l) * go * u, ((p.y / l) * go * 0.6 - q * q * 240) * u, (hash(i * 7.31 + 7) - 0.5) * q * 2.4, 1, clamp01((1.5 - t) * 1.8));
          });
          if (whole > 0) s.shell.whole(1);
        }
        if (t < ARRIVE) {
          fx.glow(home.x, home.y, 170 * u * clamp01(k * 1.4), '#ffffff', 0.22 * k);
          fx.rays({ x: home.x, y: home.y, r: Math.max(s.w, s.h) * 0.55, color: 'prism', alpha: 0.4, speed: 0.22, n: 18 }, clamp01(k * 1.6 - 0.6));
          if (beat < 4 && t >= BEATS[beat]!) {
            fx.ring(home.x, home.y, Math.max(s.w, s.h) * 0.6, 22 * u, 0.45, PRISM[beat]!, 7 * u);
            beat++;
          }
        } else {
          const q = t - ARRIVE;
          s.light(q < 0.2 ? 0.35 : 0);
          // the sky, the wide rays and the glow would be too much paint at once: these two come as the sky is gone
          const clear = easeOut(clamp01((q - 0.8) / 0.5));
          if (clear > 0) fx.rays({ x: home.x, y: home.y, r: Math.max(s.w, s.h) * (0.36 + 0.16 * clear), color: 'prism', alpha: 0.55, speed: 0.16, n: 18 }, 0.55 * clear);
          if (clear > 0) fx.glow(home.x, home.y, 165 * u, '#7fe6ff', 0.4 * clear);
          s.plinth(clamp01(q / 0.3));
          const grow = clamp01(q / 0.36);
          s.skin.draw(home.x, home.y, home.size * (0.7 + 0.3 * easeOut(grow) + 0.06 * Math.sin(grow * Math.PI)), t);
          if (!arrived) {
            arrived = true;
            if (!ended) {
              s.buzz([40, 30, 80]);
              fx.burst(home.x, home.y, 60, PRISM, 620 * u, 'star');
              fx.burst(home.x, home.y, 40, PRISM, 480 * u, 'confetti', 420 * u);
              for (let i = 0; i < 3; i++) fx.ring(home.x, home.y, 30 * u, (260 + i * 90) * u, 0.7 + i * 0.16, PRISM[i * 2]!, 9 * u);
            }
          }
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
};
export default scene;
