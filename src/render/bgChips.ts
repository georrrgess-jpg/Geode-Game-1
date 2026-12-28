/**
 * What the buddies do to the waiting rock: which one strikes, the hop in and out, chips flying and
 * the hollows they leave. (The count is on the lead's own base: buddyStage.ts.) Buddies never swing the hammer.
 */
import { getTier } from '../data/catalog';
import type { Stage } from '../shared/layout';
import type { RenderView } from '../shared/types';
import { APPROACH, SECOND_TAP } from './buddyArt';
import { handAt, leadTip, takeClap } from './buddyStage';
import { CHIP_SPOTS } from './chipSpots';
import { clamp, easeInOut, shade, TAU, type Ctx } from './fxMath';
import { glowSprite } from './fxSprites';
import { sprite } from './sprites';
import type { Vfx } from './vfx';

export { APPROACH };
/** Long enough at the rock for both taps of the pick. */
const HOLD = 0.27;
const RETURN = 0.28;
/** Which way chips fly from the side each buddy strikes, as a canvas angle: lower left (as high as the lead can jump), right, upper left. */
const SIDE = [Math.PI * 0.86, -Math.PI * 0.08, Math.PI * 1.12];
/**
 * The hollows each buddy works through, for one, two and three on the bench: 0 to 3 on the left (one below
 * the gem belt, three above it), 4 to 7 the same on the right. No hollow comes round again while it can still be seen.
 */
const ROUNDS: ReadonlyArray<ReadonlyArray<readonly number[]>> = [[[0, 1, 2, 3]], [[0, 1, 2, 3], [5, 4]], [[0, 1], [5, 4], [2, 3]]];
/** Hollows that stay. One more is there for a moment: the oldest closes while the newest opens. */
export const HOLLOWS = 3;
/** Seconds the oldest takes to go. */
const CLOSES = 0.6;
/** One hollow's picture: a square of the strip, and how many radii it spans on the rock. */
const CELL = 128;
const SPAN = 0.38;

/** Which hollow chip number i is, on the side of the canvas its buddy strikes. */
export function hollowOf(i: number, count: number): number {
  const round = ROUNDS[count - 1]![i % count]!;
  return round[Math.floor(i / count) % round.length]!;
}

/**
 * How much lighter than the shell each kind of chip is: the lump that tumbles out, the spray round it and
 * the crumbs of the second tap. Every shade is a strip of pictures, painted while the rock waits (rehearsal.ts).
 */
export const CHIP_SHADES = [0.12, 0.2, 0.25] as const;
const [LUMP, SPRAY, CRUMB] = CHIP_SHADES;
/** The dust a blow raises. */
export const CHIP_DUST = '#F3DFC0';

/** One strip of hollows per place, in the colours of its rock (art/chips.py). */
const ART = CHIP_SPOTS.map((_, i) => `geode/${i + 1}-chips`);

const PAPER = ['#5CE0FF', '#FF7BA9', '#8CF26B'];

export class BuddyChips {
  /** Clock time each slot's blow lands. */
  private readonly lands = [-99, -99, -99];
  private readonly pending = [false, false, false];
  /** The lighter second tap of each blow is still to come, and where it lands. */
  private readonly again = [false, false, false];
  private popAt = -99;

  reset(): void {
    this.lands.fill(-99);
    this.pending.fill(false);
    this.again.fill(false);
    this.popAt = -99;
  }

  /** A chip arrived: send the next buddy in. Returns its slot. */
  strike(chips: number, count: number, clock: number): number {
    const slot = Math.max(0, chips - 1) % clamp(count, 1, 3);
    this.lands[slot] = clock + APPROACH;
    this.pending[slot] = true;
    return slot;
  }

  /** 0 at home, 1 against the rock. */
  dash(slot: number, clock: number): number {
    const t = clock - this.lands[slot]!;
    if (t < -APPROACH || t > HOLD + RETURN) return 0;
    if (t < 0) return easeInOut(1 + t / APPROACH);
    return t < HOLD ? 1 : 1 - easeInOut((t - HOLD) / RETURN);
  }

  /** How far (px) that buddy must travel sideways to reach the rock. */
  reach(slot: number, stage: Stage): number {
    const b = stage.buddies[slot];
    if (!b) return 0;
    const { x, r } = stage.geode;
    return slot === 1
      ? Math.min(0, x + r * 0.86 + b.size * 0.36 - b.x)
      : Math.max(0, x - r * 0.86 - b.size * leadTip() - b.x);
  }

  /** Where chip number i sits: on the stone as it stands, turned, mirrored and sized like it. `cell` is its picture. */
  private spot(view: RenderView, stage: Stage, i: number): { x: number; y: number; a: number; cell: number } {
    const count = clamp(view.buddyCount, 1, 3);
    const { look } = view.geode;
    const wanted = hollowOf(i, count);
    // what is on the right of a mirrored rock was made on its left
    const cell = look.mirror ? (wanted + 4) % 8 : wanted;
    const at = CHIP_SPOTS[view.geode.tier - 1]![cell]!;
    const sx = look.mirror ? -at[0] : at[0];
    const cos = Math.cos(look.tilt);
    const sin = Math.sin(look.tilt);
    const { x, y } = stage.geode;
    const r = stage.geode.r * look.scale;
    return { x: x + (sx * cos - at[1] * sin) * r, y: y + (sx * sin + at[1] * cos) * r, a: SIDE[i % count]!, cell };
  }

  /** Throw debris as each blow lands. */
  update(view: RenderView, stage: Stage, clock: number, vfx: Vfx, reduced: boolean): void {
    if (takeClap()) this.celebrate(stage, vfx, reduced);
    for (let slot = 0; slot < 3; slot++) {
      if (this.again[slot] && clock >= this.lands[slot]! + SECOND_TAP) {
        this.again[slot] = false;
        this.secondTap(view, stage, slot, vfx, reduced);
      }
      if (!this.pending[slot] || clock < this.lands[slot]!) continue;
      this.pending[slot] = false;
      this.again[slot] = true;
      this.popAt = clock;
      const chips = view.buddyChips ?? 0;
      if (chips <= 0 || view.split) continue;
      const p = this.newest(view, stage, slot);
      const r = stage.geode.r;
      const shell = getTier(view.geode.tier).shell;
      vfx.emit('twinkle', p.x, p.y, { size: r * 0.24, life: 0.3, color: '#FFE9A0' });
      vfx.ring(p.x, p.y, r * 0.28, '#FFE9A0', 0.25);
      if (reduced) continue;
      vfx.spray('chip', p.x, p.y, 6, {
        angle: p.a - (Math.cos(p.a) < 0 ? -0.45 : 0.45), spread: 1.9, speed: [90, 230], g: 700,
        size: r * 0.062, life: 0.7, color: shade(shell, SPRAY),
      });
      vfx.spray('spark', p.x, p.y, 5, {
        angle: p.a, spread: 2.2, speed: [140, 280], g: 200, size: 3, life: 0.28, color: '#FFF2A8',
      });
      vfx.emit('dust', p.x, p.y, { size: r * 0.2, life: 0.45, color: CHIP_DUST });
      // the chip itself: one good lump of this rock, tumbling out over his head
      const side = Math.cos(p.a) < 0 ? -1 : 1;
      vfx.emit('chip', p.x, p.y, {
        vx: side * r * 0.95, vy: -r * 2.5, g: r * 6.2, rot: 0.4, vr: side * 9, size: r * 0.135, life: 1, color: shade(shell, LUMP),
        floor: stage.benchY + r * 0.1,
      });
    }
  }

  /** For tests: every kind of chip at once, in each of the shapes a stone can have. */
  throwAll(view: RenderView, stage: Stage, vfx: Vfx): void {
    const shell = getTier(view.geode.tier).shell;
    const { x, y } = stage.geode;
    for (const k of CHIP_SHADES) {
      // the shape follows from size and life: nine sizes meet all three
      for (let i = 0; i < 9; i++) vfx.emit('chip', x, y, { size: 5 + i / 7, life: 1, color: shade(shell, k), floor: stage.benchY });
    }
    vfx.emit('dust', x, y, { size: 12, life: 0.45, color: CHIP_DUST });
    vfx.spray('spark', x, y, 3, { speed: [80, 90], size: 3, life: 0.28, color: '#FFF2A8' });
    vfx.emit('twinkle', x, y, { size: 12, life: 0.3, color: '#FFE9A0' });
  }

  /** Where the newest chip this buddy made is. */
  private newest(view: RenderView, stage: Stage, slot: number): { x: number; y: number; a: number } {
    const count = clamp(view.buddyCount, 1, 3);
    let i = Math.max(0, (view.buddyChips ?? 0) - 1);
    while (i > 0 && i % count !== slot) i--;
    return this.spot(view, stage, i);
  }

  private secondTap(view: RenderView, stage: Stage, slot: number, vfx: Vfx, reduced: boolean): void {
    if (view.split || (view.buddyChips ?? 0) <= 0) return;
    const p = this.newest(view, stage, slot);
    const r = stage.geode.r;
    vfx.emit('twinkle', p.x, p.y, { size: r * 0.13, life: 0.24, color: '#FFFFFF' });
    if (reduced) return;
    vfx.spray('chip', p.x, p.y, 3, {
      angle: p.a - (Math.cos(p.a) < 0 ? -0.5 : 0.5), spread: 1.5, speed: [70, 170], g: 700,
      size: r * 0.05, life: 0.55, color: shade(getTier(view.geode.tier).shell, CRUMB),
    });
    vfx.spray('spark', p.x, p.y, 3, { angle: p.a, spread: 2, speed: [120, 220], g: 200, size: 2.6, life: 0.22, color: '#FFF2A8' });
  }

  /** The hand was met: hearts, stars and paper from between the two palms. */
  private celebrate(stage: Stage, vfx: Vfx, reduced: boolean): void {
    const { x, y } = handAt(stage);
    const r = stage.geode.r;
    vfx.ring(x, y - r * 0.08, r * 0.62, '#FFE27A', 0.42);
    vfx.spray('heart', x, y, reduced ? 2 : 5, {
      angle: -Math.PI / 2, spread: 2, speed: [60, 130], g: -20, size: r * 0.075, life: 1, color: '#FF6F91',
    });
    if (reduced) return;
    vfx.spray('star5', x, y, 6, { spread: TAU, speed: [130, 250], g: 320, size: r * 0.07, life: 0.75, color: '#FFD23F' });
    for (let i = 0; i < 3; i++) {
      vfx.spray('confetti', x, y, 6, {
        angle: -Math.PI / 2, spread: 2.6, speed: [120, 290], g: 420, size: r * 0.055, life: 1.15, color: PAPER[i]!,
      });
    }
  }

  /** The hollows of the newest chips. A new one is large and warm for a moment. */
  drawMarks(ctx: Ctx, view: RenderView, stage: Stage, clock: number, spawnAge: number): void {
    let chips = view.buddyChips ?? 0;
    for (const p of this.pending) if (p) chips--;
    if (chips <= 0 || spawnAge < 0.45) return;
    const img = sprite(ART[view.geode.tier - 1]!);
    if (!img) return;
    const size = stage.geode.r * view.geode.look.scale * SPAN;
    const age = clock - this.popAt;
    const isNew = age >= 0 && age < 0.5 ? 1 - age / 0.5 : 0;
    const was = ctx.globalAlpha;
    for (let i = Math.max(0, chips - 1 - HOLLOWS); i < chips; i++) {
      const left = i < chips - HOLLOWS ? 1 - age / CLOSES : 1;
      if (left <= 0) continue;
      const p = this.spot(view, stage, i);
      const pop = i === chips - 1 ? isNew : 0;
      const w = size * (1 + 0.4 * pop * pop);
      ctx.globalAlpha = was * clamp(left, 0, 1);
      ctx.drawImage(img, p.cell * CELL, 0, CELL, CELL, p.x - w / 2, p.y - w / 2, w, w);
      if (pop > 0) {
        ctx.globalAlpha = was * pop * 0.7;
        ctx.drawImage(glowSprite('#FFB54A'), p.x - w * 0.7, p.y - w * 0.7, w * 1.4, w * 1.4);
      }
    }
    ctx.globalAlpha = was;
  }
}
