/**
 * The mood of the workshop: a step of the streak flares warm gold round the room and leaves an ember glow at its foot;
 * Gold Fever sends shafts from the roof through a room that background.ts has turned gold.
 * All cached blits, no particles.
 */
import type { Stage } from '../shared/layout';
import type { Layout } from '../shared/types';
import { TAU, type Ctx } from './fxMath';
import { edgeSprites, glowSprite, shaftSprite } from './fxSprites';

const EMBER = '#FF9A2E';
/** Seconds the room is lit when a step of the streak is reached. */
export const FLARE_TIME = 1.5;
/** How bright it is, with `left` seconds to go: up at once, then dying down. */
export const flareAt = (left: number): number => {
  const k = Math.max(0, left / FLARE_TIME);
  return Math.min(1, (1 - k) * 12) * k * (2 - k);
};

/** Behind the rock. heat is 0..1 from the streak, fever 0..1 as Gold Fever fades in and out. */
export function drawMoodBack(
  ctx: Ctx, stage: Stage, layout: Layout, heat: number, fever: number, time: number, calm: boolean,
): void {
  if (heat < 0.02 && fever < 0.02) return;
  const { x, y, r } = stage.geode;
  const beat = calm ? 0.7 : 0.75 + 0.25 * Math.sin(time * (fever > 0.1 ? 5.2 : 3.6));
  ctx.save();
  if (fever > 0.02) {
    ctx.globalCompositeOperation = 'lighter';
    const img = shaftSprite('#FFB52E');
    const len = stage.h * 1.05;
    // two broad beams: tall rotated blends are the costly part, so no more than that
    for (let i = 0; i < 2; i++) {
      // hung from above the roof, swinging slowly like stage lights
      const sway = calm ? 0 : Math.sin(time * (0.5 + i * 0.19) + i * 2.1) * 0.18;
      ctx.save();
      ctx.translate(layout.width * (0.16 + i * 0.68), stage.y - 10);
      ctx.rotate((i ? 0.26 : -0.26) + sway);
      ctx.globalAlpha = fever * (0.2 + 0.12 * (calm ? 1 : Math.sin(time * 2.3 + i * 1.7)));
      ctx.scale(1, -1); // the sprite is narrow at its foot
      ctx.drawImage(img, -r * 0.42, -len, r * 0.84, len);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  const h = Math.max(heat * 0.6, fever);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = h * 0.55 * beat;
  const glow = glowSprite('#FF8A1A');
  ctx.drawImage(glow, x - r * 2.1, stage.benchY - r * 0.55, r * 4.2, r * 1.2);
  ctx.globalAlpha = h * 0.32 * beat;
  ctx.drawImage(glow, x - r * 1.3, y - r * 1.2, r * 2.6, r * 2.3);
  ctx.restore();
}

/**
 * Over the world, under the instruments. A streak lasts for most of a session, so all it leaves is a faint
 * glow along the foot; `flare` (0..1, as a step is reached) lights the sides as well. Gold Fever keeps its edges dark,
 * so that the gold in the middle is what shines: only sparks of light run round them.
 */
export function drawMoodEdges(
  ctx: Ctx, stage: Stage, layout: Layout, heat: number, flare: number, fever: number, time: number, calm: boolean,
): void {
  const h = Math.max(flare * (1 - fever), fever);
  if (h < 0.02) {
    if (heat < 0.02) return;
    const [, down] = edgeSprites(EMBER);
    ctx.save();
    ctx.globalAlpha = 0.14 * heat;
    ctx.translate(0, stage.y + stage.h);
    ctx.scale(1, -1);
    ctx.drawImage(down, 0, 0, layout.width, stage.h * 0.15);
    ctx.restore();
    return;
  }
  const bottom = stage.y + stage.h;
  if (fever <= 0.3) {
    const [across, down] = edgeSprites(EMBER);
    const beat = 0.75;
    const side = layout.width * (0.1 + 0.05 * h);
    const foot = stage.h * (0.14 + 0.08 * h);
    ctx.save();
    const lit = (0.35 + 0.45 * h) * beat * Math.min(1, h * 2);
    ctx.globalAlpha = lit;
    ctx.drawImage(across, 0, stage.y, side, stage.h);
    ctx.save();
    ctx.translate(layout.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(across, 0, stage.y, side, stage.h);
    ctx.restore();
    ctx.translate(0, bottom);
    ctx.scale(1, -1);
    ctx.globalAlpha = Math.max(0.14 * heat, lit); // the foot dies down to the ember, the sides to nothing
    ctx.drawImage(down, 0, 0, layout.width, foot);
    ctx.restore();
  }
  // a frame of running sparks of light in Gold Fever
  if (fever > 0.3 && !calm) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fever;
    const glow = glowSprite('#FFE070');
    const per = stage.h * 2 + layout.width;
    for (let i = 0; i < 14; i++) {
      let d = ((time * 190 + (i / 14) * per) % per + per) % per;
      let px = 3;
      let py = bottom - d;
      if (d > stage.h) {
        d -= stage.h;
        px = d;
        py = stage.y + 3;
        if (d > layout.width) {
          px = layout.width - 3;
          py = stage.y + (d - layout.width);
        }
      }
      const s = 9 + 4 * Math.sin(time * 9 + i * TAU * 0.31);
      ctx.drawImage(glow, px - s, py - s, s * 2, s * 2);
    }
    ctx.restore();
  }
}
