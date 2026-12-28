/** Common, "Crate": the stone falls away in slabs, it was a crate of straw, the lid pops and the skin hops out. */
import { hash } from '../../render/fxMath';
import { createFx } from '../fx';
import { canvas } from './_shell';
import type { SceneStage, VaultScene } from './types';

const LID = 0.35;
const HOP = 0.5;
const LAND = 0.76;
const G = 1500;
/** The crate's pictures share one view of 2.6 geode radii. */
const VIEW = 260;
const BIT = 192;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOut = (k: number): number => 1 - Math.pow(1 - k, 3);

interface Bit { cell: number; x: number; vx: number; vy: number; spin: number; size: number }

/** Chips and straw as a drawn sheet, should the picture be missing. */
const drawnBits = (): HTMLCanvasElement => canvas(BIT * 2, BIT * 2, (c) => {
  for (let i = 0; i < 4; i++) {
    c.fillStyle = i < 2 ? '#b06f38' : '#f0cc66';
    c.save();
    c.translate((i % 2) * BIT + BIT / 2, ((i / 2) | 0) * BIT + BIT / 2);
    if (i < 2) c.fillRect(-60, -22, 120, 40);
    else for (let k = -2; k < 3; k++) c.fillRect(-64, k * 16, 128, 6);
    c.restore();
  }
});

const scene: VaultScene = {
  rarity: 'COMMON',
  seconds: 0.9,
  skinAt: HOP,
  assets: ['scene/common_crate', 'scene/common_lid', 'scene/common_bits'],
  build(s: SceneStage) {
    const { ctx, u, home } = s;
    const fx = createFx(ctx);
    const warm = '#ffe0a0';
    fx.warm(['#140702', '#c9a26a', warm]);
    const crate = s.sprite('scene/common_crate');
    const lid = s.sprite('scene/common_lid');
    const bits = s.sprite('scene/common_bits') ?? drawnBits();
    const thrown: Bit[] = Array.from({ length: s.lean ? 14 : 26 }, (_, i) => {
      const chip = i < 10;
      const side = i % 2 ? 1 : -1;
      return {
        cell: chip ? i % 2 : i % 5 === 0 ? 2 : 3, x: side * (6 + hash(i * 7.31 + 3) * 46),
        vx: side * (50 + hash(i * 7.31 + 5) * 210), vy: -(260 + hash(i * 7.31 + 7) * 330) * (chip ? 1.1 : 0.85),
        spin: (hash(i * 7.31 + 9) - 0.5) * (chip ? 17 : 9), size: chip ? 40 + hash(i * 7.31 + 11) * 26 : 46 + hash(i * 7.31 + 13) * 26,
      };
    });
    const top = s.y - 40 * u; // the rim of the crate
    let popped = false;
    let landed = false;
    let begun = false;
    let ended = false;

    function box(t: number): void {
      // it was in there all along: it shows as soon as the first slab has moved
      const inn = clamp01(t / 0.1);
      const out = clamp01((t - HOP - 0.02) / 0.2);
      if (inn <= 0 || out >= 1) return;
      // a crouch before the lid goes, a kick as it does
      const crouch = Math.sin(clamp01((t - 0.23) / 0.12) * Math.PI) * 0.07 - Math.sin(clamp01((t - LID) / 0.14) * Math.PI) * 0.08;
      const sy = 1 - crouch;
      ctx.save();
      // the plate takes it down again
      ctx.beginPath();
      ctx.rect(s.x - 200 * u, s.y - 260 * u, 400 * u, s.ground + 8 * u - (s.y - 260 * u));
      ctx.ellipse(s.x, s.ground + 8 * u, 118 * u, 24 * u, 0, 0, Math.PI);
      ctx.clip();
      ctx.globalAlpha = Math.min(1, inn * 3);
      ctx.translate(s.x, s.ground + 6 * u + 150 * u * out * out);
      ctx.scale((0.9 + 0.1 * easeOut(inn)) * (1 + crouch * 0.6) * u, (0.9 + 0.1 * easeOut(inn)) * sy * u);
      if (crate) ctx.drawImage(crate, -VIEW / 2, -VIEW / 2 - 100, VIEW, VIEW);
      else {
        ctx.fillStyle = '#7a451f';
        ctx.fillRect(-78, -120, 156, 122);
        ctx.fillStyle = '#c0803f';
        for (let i = 0; i < 3; i++) ctx.fillRect(-74, -116 + i * 39, 148, 34);
      }
      if (lid && t < LID) ctx.drawImage(lid, -VIEW / 2, -VIEW / 2 - 100, VIEW, VIEW);
      ctx.restore();
    }

    function flyingLid(t: number): void {
      const q = t - LID;
      if (!lid || q < 0 || q > 0.75) return;
      ctx.save();
      ctx.globalAlpha = clamp01((0.75 - q) * 5);
      ctx.translate(s.x + 230 * q * u, s.y + (-46 - 560 * q + 0.5 * G * q * q) * u);
      ctx.rotate(q * 3.6);
      const pop = 1.08;
      ctx.scale(u * pop, u * pop);
      // turned about its own middle, which stands above the middle of the crate's picture
      ctx.drawImage(lid, -VIEW / 2, -VIEW / 2 + 46, VIEW, VIEW);
      ctx.restore();
    }

    function chips(t: number): void {
      const q = t - LID;
      if (q < 0 || q > 1.1) return;
      for (const b of thrown) {
        const y = top + (b.vy * q + 0.5 * G * 0.8 * q * q) * u;
        const k = b.size * u;
        ctx.save();
        ctx.globalAlpha = clamp01((1.1 - q) * 4);
        ctx.translate(s.x + (b.x + b.vx * q) * u, Math.min(y, s.ground + 60 * u));
        ctx.rotate(b.spin * Math.min(q, 0.8));
        ctx.drawImage(bits, (b.cell % 2) * BIT, ((b.cell / 2) | 0) * BIT, BIT, BIT, -k / 2, -k / 2, k, k);
        ctx.restore();
      }
    }

    function slabs(t: number): void {
      if (t > 0.6) return;
      s.shell.pieces.forEach((p, i) => {
        // the lower ones go first, the upper ones slide off after them
        const q = Math.max(0, t - 0.02 - hash(i * 7.31 + 21) * 0.05 - (p.y < -40 ? 0.03 : 0));
        const way = p.x === 0 ? 1 : Math.sign(p.x);
        const dx = way * (90 + Math.abs(p.x) * 1.7) * q;
        const dy = -60 * q + 0.5 * G * 1.5 * q * q;
        s.shell.piece(i, dx * u, dy * u, way * q * (2.4 + hash(i * 7.31 + 5) * 3), 1, clamp01((0.6 - t) * 5));
      });
    }

    function skin(t: number): void {
      if (t < HOP) return;
      const q = clamp01((t - HOP) / (LAND - HOP));
      // out of the straw, over the rim, and down onto the plinth with one small bounce
      const from = s.y + 30 * u;
      const arc = Math.sin(q * Math.PI) * 58 * u;
      const after = t - LAND;
      const bounce = after > 0 && after < 0.14 ? Math.sin((after / 0.14) * Math.PI) * 4 * u : 0;
      const squash = after > 0 && after < 0.12 ? Math.sin((after / 0.12) * Math.PI) * 0.05 : 0;
      const size = home.size * (0.42 + 0.58 * easeOut(q));
      const y = from + (home.y - from) * easeOut(q) - arc - bounce;
      ctx.save();
      ctx.translate(home.x, y + size * 0.42);
      ctx.scale(1 + squash, 1 - squash);
      ctx.rotate(Math.sin(q * Math.PI) * 0.12);
      ctx.translate(-home.x, -(y + size * 0.42));
      s.skin.draw(home.x, y, size, t);
      ctx.restore();
    }

    return {
      frame(t, dt) {
        if (!begun) {
          begun = true;
          if (!ended) s.sound('mineHit');
        }
        s.dim(0.18 * clamp01(t / 0.5));
        fx.glow(s.x, s.ground + 4 * u, 120 * u, '#140702', 0.7, 0.24);
        // lamp light on the plate, no rays: this one is honest wood
        fx.glow(s.x, s.y - 20 * u, 210 * u, warm, 0.2 * clamp01((t - LID) / 0.2));
        s.plinth(clamp01((t - HOP) / 0.2));
        const inside = t < HOP + 0.1;
        if (inside) skin(t);
        box(t);
        if (t < 0.03) s.shell.whole(1 - t / 0.03);
        else slabs(t);
        if (!inside) skin(t);
        flyingLid(t);
        chips(t);
        if (!popped && t >= LID) {
          popped = true;
          if (!ended) {
            s.sound('mineBreak');
            s.buzz(16);
            fx.burst(s.x, top, 12, ['#c9a26a'], 190 * u, 'spark');
          }
        }
        if (!landed && t >= LAND) {
          landed = true;
          if (!ended) {
            s.sound('skinCommon');
            for (const side of [-1, 1]) for (let i = 0; i < 5; i++) fx.emit({ kind: 'spark', x: s.x + side * 50 * u, y: s.ground - 48 * u, vx: side * (30 + Math.random() * 90) * u, vy: -Math.random() * 40 * u, drag: 3, color: '#c9a26a', size: (5 + Math.random() * 7) * u, life: 0.45 });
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
