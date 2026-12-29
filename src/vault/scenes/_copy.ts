/**
 * A skin already owned: the new one comes down and melts into the old one on the plinth, and the bar to
 * the next star fills. The stone opens in the light of its rarity, so a rare copy still feels rare.
 * Epic and Legendary bring a short form of their own scene instead (see `shortSeconds`); Celestial and Primordial
 * have theirs in _copyGreat.ts.
 */
import { silhouette } from '../cosmos';
import { createFx } from '../fx';
import { SKIN_RARITIES, type SkinRarity } from '../types';
import { seg, smooth, starBar, type CopyStage } from './_props';
import { celestialCopy, primordialCopy } from './_copyGreat';
import { CUE, SEAM } from './roll';
import type { VaultScene } from './types';

/** The light of each rarity: its own colour, a pale one, and what the dark round it is made of. */
const LIGHT: Record<SkinRarity, readonly [string, string, string]> = {
  COMMON: ['#ffc46b', '#fff4dc', '#ffe9c4'],
  RARE: ['#3f9dff', '#dff2ff', '#7fd0ff'],
  EPIC: ['#b05cf5', '#f0dcff', '#d59bff'],
  LEGENDARY: ['#ffb62e', '#fff4dc', '#ffdf7a'],
  CELESTIAL: ['#4fb4ff', '#f2fbff', '#9ff0ff'],
  PRIMORDIAL: ['#ff4a1c', '#fff4c8', '#ffc53f'],
};
const out = (k: number): number => 1 - (1 - k) ** 3;

const make = (rarity: SkinRarity): VaultScene => {
  const tier = SKIN_RARITIES.indexOf(rarity);
  const great = tier >= 3;
  const seconds = great ? 2.5 : 1.6;
  // the greater one takes its time over the meeting
  const FALL = great ? 0.55 : 0.3;
  const MEET = great ? 1.35 : 0.85;
  const [color, pale, second] = LIGHT[rarity];
  return {
    rarity,
    seconds,
    skinAt: 0.2,
    assets: [],
    build(stage) {
      const s = stage as CopyStage;
      const { ctx, u, home } = s;
      const fx = createFx(ctx);
      fx.warm([color, pale, second, SEAM[tier]!, '#ffd23f', '#ffffff', '#140702'], [12]);
      const shape = silhouette(s.skin.id, color, pale);
      let met = false;
      let begun = false;
      let ended = false;
      return {
        frame(clock, dt) {
          const t = ended ? Math.max(clock, seconds) : clock;
          const since = t - MEET;
          const calm = seg(since, 0.1, 0.8);
          if (!begun) {
            begun = true;
            if (!ended) {
              s.sound(CUE[rarity]);
              s.buzz(10);
              fx.burst(s.x, s.y, 12 + tier * 5, [color, pale], (200 + tier * 40) * u, 'star');
            }
          }
          s.dim((great ? 0.72 : 0.5) * seg(t, 0, 0.3) - (great ? 0.5 : 0.32) * smooth(calm));
          s.camera(0, 1 + 0.05 * smooth(seg(t, FALL, MEET)) - 0.05 * smooth(calm));
          fx.glow(home.x, home.y, 250 * u, color, 0.5 * seg(t, 0, 0.25));
          if (great) fx.rays({ x: home.x, y: home.y, r: 260 * u, color: second, alpha: 0.34, speed: 0.2, n: 12 }, seg(t, 0.1, 0.6) * (1 + 0.8 * Math.max(0, 1 - Math.abs(since) * 3)));
          s.plinth(seg(t, 0.02, 0.26));
          // the stone falls away from the one that is owned already
          if (t < 0.55) {
            s.shell.pieces.forEach((p, i) => s.shell.piece(i, p.x * out(seg(t, 0, 0.5)) * 1.7 * u, (p.y * t * 2.6 + 620 * t * t) * u, (i % 2 ? 1 : -1) * t * 3, 1, seg(0.55 - t, 0, 0.22)));
          }
          const swell = since > 0 ? 0.1 * Math.sin(Math.PI * seg(since, 0, 0.32)) : 0;
          const size = home.size * (0.8 + 0.2 * out(seg(t, 0, 0.3)) + swell);
          ctx.globalAlpha = seg(t, 0, 0.12);
          s.skin.draw(home.x, home.y, size, t);
          // the old one takes on the light of the new
          const hot = since < 0 ? smooth(seg(t, FALL, MEET)) * 0.7 : 1 - seg(since, 0, 0.45);
          const side = size * 1.0;
          if (hot > 0.01) {
            ctx.globalAlpha = hot * 0.9;
            ctx.drawImage(shape.white, home.x - side / 2, home.y - side / 2, side, side);
          }
          if (since < 0 && t > FALL) {
            const k = smooth(seg(t, FALL, MEET));
            const y = home.y - (1 - k) * 330 * u;
            const wide = home.size * (1.12 - 0.12 * k);
            fx.glow(home.x, y, wide * 0.62, color, 0.7);
            ctx.globalAlpha = seg(t, FALL, FALL + 0.14);
            ctx.drawImage(shape.rim, home.x - wide / 2, y - wide / 2, wide, wide);
            ctx.globalAlpha *= 0.86;
            ctx.drawImage(shape.white, home.x - wide / 2, y - wide / 2, wide, wide);
            if (!s.lean) fx.emit({ kind: 'spark', x: home.x + (Math.random() - 0.5) * wide * 0.6, y: y - wide * 0.3, vy: -40 * u, color: second, size: (4 + Math.random() * 5) * u, life: 0.45 });
          }
          if (!met && since >= 0) {
            met = true;
            if (!ended) {
              s.sound('starLand');
              s.buzz(great ? [30, 30, 50] : 22);
              fx.ring(home.x, home.y, 60 * u, (great ? 240 : 190) * u, 0.55, pale, (great ? 10 : 7) * u);
              fx.burst(home.x, home.y, great ? 44 : 18, [color, pale, second], (great ? 460 : 300) * u, 'star');
              for (let i = 0; i < 10; i++) fx.emit({ kind: 'ember', x: home.x + (Math.random() - 0.5) * 60 * u, y: home.y + 80 * u, vx: (Math.random() - 0.5) * 120 * u, vy: -60 * u, g: 340 * u, color: '#ffd23f', size: 5 * u, life: 0.8 });
            }
          }
          ctx.globalAlpha = 1;
          // gone when the words come with their own row of stars
          starBar(s, smooth(seg(since, 0.06, great ? 0.6 : 0.42)), seg(t, 0.3, 0.5) * (1 - seg(t, seconds - 0.24, seconds)), color);
          fx.frame(dt);
        },
        finish() {
          ended = met = true;
          fx.clear();
        },
        dispose: () => fx.clear(),
      };
    },
  };
};

const made = new Map<SkinRarity, VaultScene>([['CELESTIAL', celestialCopy], ['PRIMORDIAL', primordialCopy]]);
export function copyScene(rarity: SkinRarity): VaultScene {
  let scene = made.get(rarity);
  if (!scene) made.set(rarity, (scene = make(rarity)));
  return scene;
}
