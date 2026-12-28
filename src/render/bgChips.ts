/**
 * What the buddies do to the waiting rock: which one strikes, the hop in and out, chips flying,
 * the gouges they leave and the "+X% bonus" tag. Buddies never swing the hammer.
 */
import { getTier } from '../data/catalog';
import type { Stage } from '../shared/layout';
import { displayFont, INK } from '../shared/theme';
import type { RenderView } from '../shared/types';
import { SECOND_TAP } from './buddyArt';
import { drawProp, type PropId } from './buddyProps';
import { handAt, takeClap } from './buddyStage';
import { clamp, easeInOut, easeOutBack, hash, shade, TAU, type Ctx } from './fxMath';
import { glowSprite } from './fxSprites';
import { dprOf } from './geodeUtil';
import { Label } from './label';
import type { Vfx } from './vfx';

/** How far down the stage the left-hand buttons (chest, then Deep Dig) reach. */
const SIDE_COLUMN = 136;

/** Seconds a buddy takes to hop in before its blow lands. */
export const APPROACH = 0.2;
/** Long enough at the rock for both taps of the pick. */
const HOLD = 0.27;
const BITES: readonly PropId[] = ['bite0', 'bite1', 'bite2'];
const RETURN = 0.28;
/** Where each buddy bites, as a canvas angle: left, right, lower left. */
const SIDE = [Math.PI * 1.08, -Math.PI * 0.08, Math.PI * 0.78];

/**
 * How much lighter than the shell each kind of chip is: the lump that tumbles out, the spray round it and
 * the crumbs of the second tap. Every shade is a strip of pictures, painted while the rock waits (rehearsal.ts).
 */
export const CHIP_SHADES = [0.12, 0.2, 0.25] as const;
const [LUMP, SPRAY, CRUMB] = CHIP_SHADES;
/** The dust a blow raises. */
export const CHIP_DUST = '#F3DFC0';

const PAPER = ['#5CE0FF', '#FF7BA9', '#8CF26B'];

export class BuddyChips {
  /** Clock time each slot's blow lands. */
  private readonly lands = [-99, -99, -99];
  private readonly pending = [false, false, false];
  /** The lighter second tap of each blow is still to come, and where it lands. */
  private readonly again = [false, false, false];
  private popAt = -99;
  /** The bonus tag steps aside for the headline, which shares its corner of the stage. */
  private vfx: Vfx | null = null;
  private headlineAt = -99;

  reset(): void {
    this.lands.fill(-99);
    this.pending.fill(false);
    this.again.fill(false);
    this.popAt = -99;
    this.headlineAt = -99;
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
      : Math.max(0, x - r * 0.86 - b.size * 0.36 - b.x);
  }

  /** Position of chip number i: rings the side its buddy works from. */
  private spot(view: RenderView, stage: Stage, i: number): { x: number; y: number; a: number } {
    const count = clamp(view.buddyCount, 1, 3);
    const seed = view.geode.seed % 9973;
    const turn = Math.floor(i / count);
    const a = SIDE[i % count]! + (hash(seed + i * 7.13) - 0.5) * 0.5 + (turn % 2 ? 0.34 : -0.12) * (i % 2 ? 1 : -1);
    const out = clamp(0.66 - turn * 0.13 + (hash(seed + i * 3.7) - 0.5) * 0.12, 0.28, 0.72);
    const { x, y, r } = stage.geode;
    return { x: x + Math.cos(a) * r * out, y: y + Math.sin(a) * r * out * 0.82, a };
  }

  /** Throw debris as each blow lands. */
  update(view: RenderView, stage: Stage, clock: number, vfx: Vfx, reduced: boolean): void {
    this.vfx = vfx;
    if (vfx.headline.text !== null) this.headlineAt = clock;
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

  /** A small glowing bite in the shell for each chip, brighter for a moment when it is new. */
  drawMarks(ctx: Ctx, view: RenderView, stage: Stage, clock: number, spawnAge: number): void {
    let chips = view.buddyChips ?? 0;
    for (const p of this.pending) if (p) chips--;
    if (chips <= 0 || spawnAge < 0.45) return;
    const { r } = stage.geode;
    const seed = view.geode.seed % 9973;
    const fresh = clock - this.popAt;
    const warm = glowSprite('#FFB54A');
    const was = ctx.globalAlpha;
    for (let i = 0; i < Math.min(chips, 24); i++) {
      const p = this.spot(view, stage, i);
      const isNew = i === chips - 1 && fresh >= 0 && fresh < 0.5 ? 1 - fresh / 0.5 : 0;
      const k = (r * (0.105 + hash(seed + i * 31) * 0.02) * (1 + 0.55 * isNew * isNew)) / 11.5;
      const halo = 11.5 * k * (2.1 + isNew * 1.8);
      ctx.globalAlpha = was * Math.min(1, 0.36 + 0.12 * Math.sin(clock * 2.6 + i * 1.9) + isNew * 0.6);
      ctx.drawImage(warm, p.x - halo, p.y - halo, halo * 2, halo * 2);
      ctx.globalAlpha = was;
      drawProp(ctx, BITES[(seed + i) % BITES.length]!, p.x, p.y, k);
    }
  }

  /** The bonus tag as last written, and what it was written for. */
  private readonly tag = new Label();
  private tagFor = { stage: null as Stage | null, percent: -1, chips: -1, max: -1, dpr: 0, x: 0, y: 0, room: false };

  /**
   * The running bonus, over the buddy at the left edge and clear of the rock, with one pip per
   * chip. Hidden while a headline is up, then faded back in.
   */
  drawTag(ctx: Ctx, view: RenderView, stage: Stage, clock: number): void {
    let chips = view.buddyChips ?? 0;
    const max = view.buddyChipMax ?? 0;
    const each = chips > 0 ? (view.buddyBonus ?? 0) / chips : 0;
    for (const p of this.pending) if (p) chips--;
    if (chips <= 0 || each <= 0 || view.split) return;
    const shown = this.vfx?.headline.text ? 0 : clamp((clock - this.headlineAt) / 0.2, 0, 1);
    if (shown <= 0) return;
    const percent = Math.round(each * chips * 100);
    const age = clock - this.popAt;
    const pop = age >= 0 && age < 0.3 ? 1 + 0.22 * (easeOutBack(age / 0.3) - age / 0.3) : 1;
    const dpr = dprOf(ctx);
    const was = this.tagFor;
    if (was.stage !== stage || was.percent !== percent || was.chips !== chips || was.max !== max || was.dpr !== dpr) {
      this.writeTag(ctx, stage, percent, chips, max, dpr);
    }
    if (!was.room) return;
    ctx.save();
    ctx.globalAlpha *= shown;
    if (pop !== 1) {
      ctx.translate(was.x, was.y);
      ctx.scale(pop, pop);
      this.tag.draw(ctx, 0, 0);
    } else this.tag.draw(ctx, was.x, was.y, true);
    ctx.restore();
  }

  /** Choose where the tag goes and write it, once for each time it changes. */
  private writeTag(ctx: Ctx, stage: Stage, percent: number, chips: number, max: number, dpr: number): void {
    const { x, r } = stage.geode;
    const home = stage.buddies[0]!;
    const to = this.tagFor;
    Object.assign(to, { stage, percent, chips, max, dpr, room: false });
    ctx.save();
    ctx.font = displayFont(13);
    // The tag never touches the rock: it takes the first spot that is wide enough beside it, under
    // the buddy (where the rock curves away) or over its head, and says less where room is short.
    const pips = max > 0 && max <= 8;
    const size = (words: string, gap: number): number => Math.max(ctx.measureText(words).width + 12, gap ? max * gap + 8 : 0);
    const full = `+${percent}% bonus`;
    const short = `+${percent}%`;
    const tall = pips ? 30 : 21;
    const overEdge = x - r * 1.22 - 6;
    const underEdge = x - r * 1.02 - 6;
    /** A spot under or over the buddy; `gap` is the pip spacing, 0 for none. */
    const at = (words: string, gap: number, below: boolean) => {
      const h = gap ? tall : 20;
      const cy = below ? home.y + h / 2 + 3 : home.y - home.size - h / 2 - 3;
      // above the buddy, a narrow short screen gives the space to the side buttons
      const free = below ? cy + h / 2 <= stage.bar.y - 5 : !(stage.w < 500 && cy - h / 2 < stage.y + SIDE_COLUMN);
      return { words, gap, h, cy, free, edge: below ? underEdge : overEdge };
    };
    const spot = [
      at(full, pips ? 8 : 0, false), at(full, pips ? 8 : 0, true), at(short, pips ? 6.5 : 0, true),
      at(short, 0, true), at(short, pips ? 6.5 : 0, false),
    ].find((s) => s.free && size(s.words, s.gap) + 8 <= s.edge);
    // no room at all: the Buddy card has the count
    const w = spot ? size(spot.words, spot.gap) : 0;
    ctx.restore();
    if (!spot) return;
    to.room = true;
    to.x = Math.max(w / 2 + 5, Math.min(home.x, spot.edge - w / 2));
    to.y = spot.cy;
    this.tag.paint(w + 9, spot.h + 9, dpr, (c) => paintTag(c, spot.words, w, spot.h, spot.gap, chips, max));
  }
}

function paintTag(ctx: Ctx, text: string, w: number, h: number, gap: number, chips: number, max: number): void {
  ctx.font = displayFont(13);
  const pill = (grow: number): void => {
    const rad = 11 + grow;
    ctx.beginPath();
    ctx.moveTo(-w / 2 - grow + rad, -h / 2 - grow);
    ctx.arcTo(w / 2 + grow, -h / 2 - grow, w / 2 + grow, h / 2 + grow, rad);
    ctx.arcTo(w / 2 + grow, h / 2 + grow, -w / 2 - grow, h / 2 + grow, rad);
    ctx.arcTo(-w / 2 - grow, h / 2 + grow, -w / 2 - grow, -h / 2 - grow, rad);
    ctx.arcTo(-w / 2 - grow, -h / 2 - grow, w / 2 + grow, -h / 2 - grow, rad);
    ctx.closePath();
  };
  pill(3.5);
  ctx.fillStyle = 'rgba(46,22,8,0.9)';
  ctx.fill();
  pill(2);
  ctx.fillStyle = '#FFCB45';
  ctx.fill();
  pill(0);
  const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  bg.addColorStop(0, '#1A9C90');
  bg.addColorStop(1, '#0A4F52');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const ty = gap ? -h / 2 + 11.5 : 1;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeText(text, 0, ty);
  ctx.fillStyle = '#FFF27A';
  ctx.fillText(text, 0, ty);
  if (gap) {
    for (let i = 0; i < max; i++) {
      const px = (i - (max - 1) / 2) * gap;
      const py = h / 2 - 7;
      ctx.beginPath();
      ctx.moveTo(px, py - 3.6);
      ctx.lineTo(px + 3.6, py);
      ctx.lineTo(px, py + 3.6);
      ctx.lineTo(px - 3.6, py);
      ctx.closePath();
      ctx.fillStyle = i < chips ? '#6BFFD0' : 'rgba(255,255,255,0.22)';
      ctx.fill();
    }
  }
}
