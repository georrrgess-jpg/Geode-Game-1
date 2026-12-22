/**
 * What the buddies do to the waiting rock: which one strikes, the hop in and out, chips flying,
 * the gouges they leave and the "+X% bonus" tag. Buddies never swing the hammer.
 */
import { getCrystal, getTier } from '../data/catalog';
import { BANNER_HEIGHT, BANNER_TOP, type Stage } from '../shared/layout';
import { displayFont, INK } from '../shared/theme';
import type { RenderView } from '../shared/types';
import { clamp, easeInOut, easeOutBack, hash, shade, TAU, type Ctx } from './fxMath';
import type { Vfx } from './vfx';

/** Seconds a buddy takes to hop in before its blow lands. */
export const APPROACH = 0.2;
const HOLD = 0.16;
const RETURN = 0.28;
/** Where each buddy bites, as a canvas angle: left, right, lower left. */
const SIDE = [Math.PI * 1.08, -Math.PI * 0.08, Math.PI * 0.78];

export class BuddyChips {
  /** Clock time each slot's blow lands. */
  private readonly lands = [-99, -99, -99];
  private readonly pending = [false, false, false];
  private popAt = -99;
  /** The bonus tag steps aside for the headline, which shares its corner of the stage. */
  private vfx: Vfx | null = null;
  private headlineAt = -99;

  reset(): void {
    this.lands.fill(-99);
    this.pending.fill(false);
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
    for (let slot = 0; slot < 3; slot++) {
      if (!this.pending[slot] || clock < this.lands[slot]!) continue;
      this.pending[slot] = false;
      this.popAt = clock;
      const chips = view.buddyChips ?? 0;
      if (chips <= 0 || view.split) continue;
      // the newest chip this buddy made
      let i = chips - 1;
      const count = clamp(view.buddyCount, 1, 3);
      while (i > 0 && i % count !== slot) i--;
      const p = this.spot(view, stage, i);
      const r = stage.geode.r;
      const shell = getTier(view.geode.tier).shell;
      vfx.emit('twinkle', p.x, p.y, { size: r * 0.2, life: 0.3, color: '#FFE9A0' });
      vfx.ring(p.x, p.y, r * 0.28, '#FFE9A0', 0.25);
      if (reduced) continue;
      vfx.spray('chip', p.x, p.y, 6, {
        angle: p.a - (Math.cos(p.a) < 0 ? -0.45 : 0.45), spread: 1.9, speed: [90, 230], g: 700,
        size: r * 0.062, life: 0.7, color: shade(shell, 0.2),
      });
      vfx.spray('spark', p.x, p.y, 5, {
        angle: p.a, spread: 2.2, speed: [140, 280], g: 200, size: 3, life: 0.28, color: '#FFF2A8',
      });
      vfx.emit('dust', p.x, p.y, { size: r * 0.2, life: 0.45, color: '#F3DFC0' });
    }
  }

  /** Gouges on the shell, one per chip, each with a glint of what is inside. */
  drawMarks(ctx: Ctx, view: RenderView, stage: Stage, clock: number, spawnAge: number): void {
    let chips = view.buddyChips ?? 0;
    for (const p of this.pending) if (p) chips--;
    if (chips <= 0 || spawnAge < 0.45) return;
    const r = stage.geode.r;
    const inside = getCrystal(view.geode.crystalId).color;
    const fresh = clock - this.popAt;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < Math.min(chips, 24); i++) {
      const p = this.spot(view, stage, i);
      const seed = view.geode.seed % 9973 + i * 31;
      const newest = i === chips - 1 && fresh >= 0 && fresh < 0.3;
      const k = r * (0.075 + hash(seed + 1) * 0.025) * (newest ? 1 + 0.5 * (1 - fresh / 0.3) : 1);
      // hairline cracks running out of the bite
      for (let c = 0; c < 3; c++) {
        const a = hash(seed + c * 5) * 0.9 + c * (TAU / 3);
        const len = k * (1.7 + hash(seed + c * 11) * 1.1);
        const bend = (hash(seed + c * 17) - 0.5) * 0.9;
        const trace = (dx: number, dy: number): void => {
          ctx.beginPath();
          ctx.moveTo(p.x + Math.cos(a) * k * 0.6 + dx, p.y + Math.sin(a) * k * 0.6 + dy);
          ctx.lineTo(p.x + Math.cos(a + bend * 0.4) * len * 0.66 + dx, p.y + Math.sin(a + bend * 0.4) * len * 0.66 + dy);
          ctx.lineTo(p.x + Math.cos(a - bend * 0.3) * len + dx, p.y + Math.sin(a - bend * 0.3) * len + dy);
          ctx.stroke();
        };
        ctx.strokeStyle = 'rgba(255,248,230,0.55)';
        ctx.lineWidth = 1.2;
        trace(0.9, 1.1);
        ctx.strokeStyle = 'rgba(30,8,44,0.8)';
        ctx.lineWidth = 1.5;
        trace(0, 0);
      }
      const bite = (scale: number, dx: number, dy: number): void => {
        ctx.beginPath();
        for (let v = 0; v < 6; v++) {
          const a = (v / 6) * TAU + hash(seed) * 2;
          const rr = k * scale * (0.7 + hash(seed + v * 13) * 0.55);
          const x = p.x + dx + Math.cos(a) * rr;
          const y = p.y + dy + Math.sin(a) * rr * 0.85;
          if (v) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.closePath();
      };
      bite(1.14, 0.8, 1.2);
      ctx.fillStyle = 'rgba(255,250,235,0.75)';
      ctx.fill();
      bite(1.05, 0, 0);
      ctx.fillStyle = '#2A0E3C';
      ctx.fill();
      bite(0.58, k * 0.1, k * 0.16);
      ctx.fillStyle = inside;
      ctx.fill();
      bite(0.24, -k * 0.06, k * 0.04);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * The running bonus, pinned to the rock's left shoulder, with one pip per chip. Hidden while
   * a headline is up, then faded back in.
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
    const text = `+${percent}% bonus`;
    const age = clock - this.popAt;
    const pop = age >= 0 && age < 0.3 ? 1 + 0.22 * (easeOutBack(age / 0.3) - age / 0.3) : 1;
    const { x, y, r } = stage.geode;
    ctx.save();
    ctx.font = displayFont(14);
    const pips = max > 0 && max <= 10;
    const w = Math.max(ctx.measureText(text).width + 18, pips ? max * 9 + 14 : 0);
    const h = pips ? 31 : 22;
    // beside the shoulder of the rock, and below the banner row on short screens
    const cx = Math.max(w / 2 + 72, Math.min(x - r * 0.98, x - r * 0.55 - w / 2));
    const cy = Math.max(y - r * 0.86, stage.y + BANNER_TOP + BANNER_HEIGHT + h / 2 + 5);
    ctx.globalAlpha *= shown;
    ctx.translate(cx, cy);
    ctx.scale(pop, pop);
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
    ctx.fillStyle = 'rgba(28,6,48,0.85)';
    ctx.fill();
    pill(2);
    ctx.fillStyle = '#FFCB45';
    ctx.fill();
    pill(0);
    const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    bg.addColorStop(0, '#8A3FE0');
    bg.addColorStop(1, '#3B147A');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const ty = pips ? -h / 2 + 11.5 : 1;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeText(text, 0, ty);
    ctx.fillStyle = '#FFF27A';
    ctx.fillText(text, 0, ty);
    if (pips) {
      for (let i = 0; i < max; i++) {
        const px = (i - (max - 1) / 2) * 9;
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
    ctx.restore();
  }
}
