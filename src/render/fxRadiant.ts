/**
 * The break of a Radiant crystal. Half a second of hush while the shell holds and the room goes dark,
 * then a white-gold flash and a slow fan of light behind the crystal. The crystal, its plate and its
 * word belong to fxReveal, which leaves the time for this.
 */
import { RADIANT_HUSH } from '../game/radiant';
import type { CrackResult } from '../shared/types';
import { addLayer } from './layers';
import { RADIANT_GOLD, RADIANT_LIGHT } from './crystalRadiant';
import { clamp, easeInOut, easeOutCubic, hash, sparkle, TAU } from './fxMath';
import { splitHold } from './fxReveal';
import { drawBurstRays, glowSprite } from './fxSprites';
import { reducedMotion } from './geodeUtil';

/** Seconds from the blow until the light breaks out. */
export const radiantOpensAt = (r: CrackResult, golden: boolean): number =>
  splitHold(r.rarity, golden, false, r.fever, !!r.jumpedFrom, true);

const MOTES = 9;
/** The dark takes this long to lift once the light breaks out. */
const LIFT = 0.45;

let on = false;
let age = 0;
/** When the shell gives, and when the find leaves. */
let opens = 0;
let life = 0;

addLayer({
  handle(e, view) {
    if (e.type === 'split') {
      on = e.result.radiant && !e.result.fever && e.result.grade !== 'MISS';
      if (!on) return;
      age = 0;
      opens = radiantOpensAt(e.result, view.geode.isGolden);
      life = e.result.showTime;
    } else if (e.type === 'spawn' || e.type === 'reset') on = false;
  },
  update(dt, view) {
    if (!on) return;
    age = view.split ? view.split.t : age + dt;
    if (age > life + 0.3 || !view.split) on = false;
  },
  drawBack(ctx, _view, stage, layout) {
    if (!on) return;
    const { x, y, r } = stage.geode;
    const dark = easeInOut(clamp(age / (RADIANT_HUSH * 0.6), 0, 1)) * (1 - 0.55 * clamp((age - opens) / LIFT, 0, 1));
    ctx.save();
    ctx.globalAlpha = 0.72 * dark;
    ctx.fillStyle = '#160B05';
    ctx.fillRect(-40, stage.y - 40, layout.width + 80, stage.h + 80);
    const u = age - opens;
    if (u < 0) {
      // the last light in the room gathers in the rock
      const k = clamp(age / opens, 0, 1);
      const s = r * (2.6 - 1.2 * k);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55 * k;
      ctx.drawImage(glowSprite(RADIANT_GOLD), x - s, y - s, s * 2, s * 2);
    } else {
      const open = easeOutCubic(clamp(u / 0.4, 0, 1)) * (1 - clamp((age - life + 0.25) / 0.25, 0, 1));
      const size = r * 2.5 * open;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5 * open;
      const s = r * 2.2;
      ctx.drawImage(glowSprite(RADIANT_LIGHT), x - s, y - s, s * 2, s * 2);
      if (size > 1) {
        ctx.translate(x, y);
        ctx.rotate(reducedMotion() ? 0.1 : age * 0.16);
        ctx.scale(size, size);
        ctx.globalAlpha = 0.42 * open;
        drawBurstRays(ctx, RADIANT_LIGHT);
      }
    }
    ctx.restore();
  },
  drawFront(ctx, _view, stage, layout) {
    if (!on) return;
    const u = age - opens;
    if (u < 0) return;
    const { x, y, r } = stage.geode;
    const calm = reducedMotion();
    ctx.save();
    if (u < 0.32) {
      const p = u / 0.32;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - p) * (calm ? 0.3 : 0.6);
      const s = r * (1.4 + 2.2 * easeOutCubic(p));
      ctx.drawImage(glowSprite(RADIANT_LIGHT), x - s, y - s, s * 2, s * 2);
      ctx.globalAlpha = (1 - p) * (1 - p) * (calm ? 0.1 : 0.22);
      ctx.fillStyle = '#FFF3CC';
      ctx.fillRect(-40, stage.y - 40, layout.width + 80, stage.h + 80);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (!calm) {
      // sparks of white gold drift outwards and up, clear of the crystal itself
      for (let i = 0; i < MOTES; i++) {
        const p = (u * (0.34 + hash(i) * 0.2) + hash(i * 3.3)) % 1;
        const a = (i / MOTES) * TAU + hash(i * 7.1);
        const d = r * (0.95 + p * 0.65);
        sparkle(ctx, x + Math.cos(a) * d, y - r * 0.1 + Math.sin(a) * d * 0.85 - p * r * 0.3, r * (0.05 + 0.05 * hash(i * 5.7)), '#FFF6D2', Math.sin(p * Math.PI) * clamp(u / 0.2, 0, 1));
      }
    }
    ctx.restore();
  },
});
