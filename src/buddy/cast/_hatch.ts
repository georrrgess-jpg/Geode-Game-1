/**
 * What the hatching scenes share: a stage measured in the buddy's own units, the felt cushion, eighty
 * grains of dust and light made once, and cues that fire once. The host clears the canvas before every
 * frame and paints `light`. Nothing is made after build(): no canvas, no gradient, no array.
 */
import { clamp, easeInOut, easeOutBack, easeOutCubic, TAU, type Ctx } from '../../render/fxMath';
import { glowSprite, puffSprite } from '../../render/fxSprites';
import type { ScenePlayer } from '../../vault/scenes/types';
import { drawBuddyModule, type BuddyShow } from '../draw';
import type { BuddyModule, HatchStage, Pose } from '../types';
import { BOX } from './_boxes';
import type { Live } from './_kit';

export { clamp, easeInOut, easeOutBack, easeOutCubic, TAU };

export const CUSHION = 'buddyhatch/stage_cushion';
/** Where the top of the cushion is, above the floor of the stage. */
export const SEAT = 17;

/** 0..1 of the way from a to b, held at both ends. */
export const span = (t: number, a: number, b: number): number => clamp((t - a) / (b - a), 0, 1);
/** A knock that dies away: for jolts and landings. */
export const jolt = (t: number, at: number, long = 0.4, beats = 3): number =>
  t < at || t > at + long ? 0 : Math.sin(((t - at) / long) * Math.PI * beats) * (1 - (t - at) / long);

export type Cue = readonly [at: number, act: (h: Hatch) => void];

export interface Plan {
  seconds: number;
  /** Reduced motion: the three moments that tell the story, in seconds of the full scene. */
  moments: readonly [number, number, number];
  /** The light behind it all, and how strong at `t`. */
  glow: string;
  /** The scene paints a whole sky: the light behind would only cost paint under it. */
  sky?: boolean;
  colours: readonly string[];
  cues: readonly Cue[];
  /** Two layers: the scene behind the grains and, if wanted, what stands before them. */
  draw(h: Hatch, t: number): void;
}

const MOST = 80;
type Grain = 'dust' | 'spark' | 'chip' | 'ring';
const KINDS: readonly Grain[] = ['dust', 'spark', 'chip', 'ring'];

export class Hatch {
  readonly ctx: Ctx;
  /** CSS px of one unit. */
  readonly k: number;
  readonly reduced: boolean;
  readonly module: BuddyModule;
  private readonly glows: HTMLCanvasElement[];
  private readonly puff: HTMLCanvasElement;
  private readonly g = new Float32Array(MOST * 9);
  private next = 0;
  private readonly most: number;

  constructor(readonly stage: HatchStage, private readonly plan: Plan) {
    this.ctx = stage.ctx;
    // 184 units across and 178 up must fit whatever the screen
    this.k = Math.min(stage.w / 184, (stage.h * 0.94) / 178);
    this.reduced = stage.reduced;
    this.module = stage.buddy.module;
    this.most = stage.lean ? 40 : MOST;
    this.glows = plan.colours.map((c) => glowSprite(c));
    this.puff = puffSprite('#E8CFA6');
    glowSprite(plan.glow);
  }

  /** A picture where the renderer had it, moved by x, y (y down) and turned about px, py in its own units. */
  pic(name: string, x: number, y: number, turn = 0, sx = 1, sy = sx, alpha = 1, px = 0, py = 0): boolean {
    if (alpha <= 0.004 || sx === 0 || sy === 0) return true;
    const box = BOX[name.slice(name.indexOf('/') + 1)];
    const img = this.stage.sprite(name);
    if (!img || !box) return false;
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, alpha);
    ctx.translate(x + px, y + py);
    if (turn) ctx.rotate(turn);
    ctx.scale(sx, sy);
    ctx.drawImage(img, box[0] - px, box[1] - py, box[2], box[3]);
    ctx.restore();
    return true;
  }

  /** The egg when its picture never came: a plain one in its own colours, turned about its foot. */
  egg(x: number, y: number, turn: number, main: string, edge: string, alpha = 1): void {
    if (alpha <= 0) return;
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.beginPath();
    ctx.ellipse(0, -46, 35, 46, 0, 0, TAU);
    ctx.fillStyle = main;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = edge;
    ctx.stroke();
    ctx.restore();
  }

  cushion(sink = 0): void {
    const { ctx } = this;
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * 0.45;
    ctx.fillStyle = '#26120A';
    ctx.beginPath();
    ctx.ellipse(0, 1, 74, 13, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = was;
    if (!this.pic(CUSHION, 0, 0, 0, 1 + sink * 0.02, 1 - sink * 0.06)) {
      ctx.fillStyle = '#12857D';
      ctx.beginPath();
      ctx.ellipse(0, -10, 68, 15, 0, 0, TAU);
      ctx.fill();
    }
  }

  /** Soft shade under something at height `up` above y. */
  shade(x: number, y: number, r: number, up = 0): void {
    const { ctx } = this;
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * 0.36 * clamp(1 - up / 60, 0.15, 1);
    ctx.fillStyle = '#26120A';
    ctx.beginPath();
    ctx.ellipse(x, y, r * clamp(1 - up / 130, 0.4, 1), r * 0.2, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = was;
  }

  shine(x: number, y: number, r: number, alpha: number, colour = 0): void {
    if (alpha <= 0.01 || r <= 0) return;
    const { ctx } = this;
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * Math.min(1, alpha);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(this.glows[colour] ?? this.glows[0]!, x - r, y - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = was;
  }

  /** The buddy or one of its stand-ins (see `acting`), feet at x, y in units. */
  buddy(m: BuddyModule, x: number, y: number, pose: Pose, from: Pose, k: number, t: number, size = 1, turn = 0, flip = false, show?: BuddyShow): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    if (turn) ctx.rotate(turn);
    const s = size * m.size;
    ctx.scale(flip ? -s : s, s);
    if (!drawBuddyModule(ctx, m, pose, from, k, t, show)) {
      // its pictures never came: a warm light stands for it, so the scene still ends on somebody
      ctx.drawImage(this.glows[0]!, -45, -95, 90, 90);
    }
    ctx.restore();
  }

  /** Dust, sparks, chips and rings, n at a time. `up` and `out` are units a second. */
  burst(kind: Grain, n: number, x: number, y: number, out: number, up: number, size: number, life: number, colour = 0, wide = 6): void {
    if (this.reduced) return;
    const count = kind === 'ring' ? n : Math.ceil(n * (this.most / MOST));
    for (let i = 0; i < count; i++) {
      const o = this.next * 9;
      this.next = (this.next + 1) % this.most;
      const a = Math.random() * 2 - 1;
      this.g[o] = x + a * wide;
      this.g[o + 1] = y + (Math.random() - 0.5) * wide;
      this.g[o + 2] = kind === 'ring' ? 0 : a * out * (0.5 + Math.random() * 0.7);
      this.g[o + 3] = kind === 'ring' ? 0 : -up * (0.35 + Math.random() * 0.8);
      this.g[o + 4] = life * (kind === 'ring' ? 1 : 0.6 + Math.random() * 0.5);
      this.g[o + 5] = this.g[o + 4]!;
      this.g[o + 6] = size * (kind === 'ring' ? 1 : 0.6 + Math.random() * 0.6);
      this.g[o + 7] = colour;
      this.g[o + 8] = KINDS.indexOf(kind);
    }
  }

  grains(dt: number): void {
    const { ctx, g } = this;
    for (let i = 0; i < this.most; i++) {
      const o = i * 9;
      const left = g[o + 4]!;
      if (left <= 0) continue;
      g[o + 4] = left - dt;
      const p = clamp(left / g[o + 5]!, 0, 1);
      const kind = KINDS[g[o + 8]!]!;
      const size = g[o + 6]!;
      const x = (g[o] = g[o]! + g[o + 2]! * dt);
      let y = (g[o + 1] = g[o + 1]! + g[o + 3]! * dt);
      if (kind === 'chip') {
        g[o + 3] = g[o + 3]! + 330 * dt;
        if (y > -3 && g[o + 3]! > 0) {
          y = g[o + 1] = -3;
          g[o + 3] = -g[o + 3]! * 0.35;
          g[o + 2] = g[o + 2]! * 0.6;
        }
      } else if (kind !== 'ring') {
        g[o + 2] = g[o + 2]! * (1 - 2.2 * dt);
        g[o + 3] = g[o + 3]! * (1 - 2.2 * dt);
      }
      const colour = g[o + 7]!;
      if (kind === 'dust') {
        const r = size * (1.7 - p * 0.9);
        ctx.globalAlpha = p * 0.7;
        ctx.drawImage(this.puff, x - r, y - r, r * 2, r * 2);
      } else if (kind === 'ring') {
        ctx.globalAlpha = p * 0.75;
        ctx.strokeStyle = this.plan.colours[colour] ?? '#FFF0B4';
        ctx.lineWidth = 0.6 + 2.2 * p;
        ctx.beginPath();
        ctx.arc(x, y, size * (1.25 - p), 0, TAU);
        ctx.stroke();
      } else if (kind === 'chip') {
        ctx.globalAlpha = Math.min(1, p * 4);
        ctx.fillStyle = '#2A130C';
        this.facet(x, y, size + 0.9, x * 0.13 + i);
        ctx.fillStyle = this.plan.colours[colour] ?? '#B9AFA3';
        this.facet(x, y, size, x * 0.13 + i);
      } else {
        const r = size * (0.4 + p * 0.6);
        ctx.globalAlpha = Math.min(1, p * 2);
        ctx.drawImage(this.glows[colour] ?? this.glows[0]!, x - r * 1.5, y - r * 1.5, r * 3, r * 3);
        ctx.fillStyle = '#FFFDF2';
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r * 0.24, y);
        ctx.lineTo(x, y + r);
        ctx.lineTo(x - r * 0.24, y);
        ctx.moveTo(x - r, y);
        ctx.lineTo(x, y - r * 0.24);
        ctx.lineTo(x + r, y);
        ctx.lineTo(x, y + r * 0.24);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private facet(x: number, y: number, r: number, a: number): void {
    const { ctx } = this;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const b = a + (i / 5) * TAU;
      const q = r * (i % 2 ? 0.75 : 1);
      if (i) ctx.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q);
      else ctx.moveTo(x + Math.cos(b) * q, y + Math.sin(b) * q);
    }
    ctx.closePath();
    ctx.fill();
  }

  get glowSprite(): HTMLCanvasElement {
    return glowSprite(this.plan.glow);
  }
}

/** The same figure with movements of the scene's own. Make it in build(), not in a frame. */
export const acting = (m: BuddyModule, live: Live, poses: Partial<BuddyModule['poses']> = {}): BuddyModule => ({
  ...m, live, poses: { ...m.poses, ...poses },
});

/** Plays a plan: the stage, the light behind, the grains, the cues, and three still moments when asked for calm. */
export function play(s: HatchStage, plan: Plan): ScenePlayer {
  const h = new Hatch(s, plan);
  let cue = 0;
  let done = false;
  return {
    frame(t, dt) {
      const at = done ? plan.seconds : Math.min(t, plan.seconds);
      if (!done) {
        while (cue < plan.cues.length && plan.cues[cue]![0] <= at) plan.cues[cue++]![1](h);
      }
      const { ctx } = h;
      let show = at;
      let alpha = 1;
      if (h.reduced && !done) {
        const third = plan.seconds / 3;
        const i = Math.min(2, Math.floor(at / third));
        const into = at - i * third;
        show = plan.moments[i]!;
        // from one picture to the next in 200 ms, by way of none
        alpha = Math.min(1, into / 0.2, i < 2 ? (third - into) / 0.2 : 1);
      } else if (done && h.reduced) {
        show = plan.moments[2];
      }
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(s.w / 2, s.h * 0.5 + 72 * h.k);
      ctx.scale(h.k, h.k);
      const r = 96;
      ctx.globalAlpha = 0.5;
      if (!plan.sky) ctx.drawImage(h.glowSprite, -r, -58 - r, r * 2, r * 2);
      ctx.globalAlpha = alpha;
      plan.draw(h, show);
      ctx.globalAlpha = 1;
      if (!h.reduced) h.grains(dt);
      ctx.restore();
    },
    finish() {
      done = true;
    },
    dispose() {
      done = true;
    },
  };
}
