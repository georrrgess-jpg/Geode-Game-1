/**
 * The buddies at work: who is on the bench, which of his poses he is in and how he comes out of one into the
 * next. The numbers a frame needs are kept here and only changed, so nothing is made while the game runs.
 */
import { clamp, easeInOut, easeOutBack, type Ctx } from '../render/fxMath';
import { hold, loadPack, preloadSprites, release } from '../render/sprites';
import { buddyModule } from './cast';
import { buddyReady, buddyStands, drawBuddyPoses, hasTool, leftNow, letGo, type BuddyShow } from './draw';
import { POSES, type BuddyModule, type Pose } from './types';

/** Mastery steps at which something is seen to change. */
export const TRICK_FROM = 2;
const OUTFIT_FROM = 3;
const AURA_FROM = 5;
export const TRICK_TIME = 0.8;

/** What somebody at this mastery step wears. Changes `show` and hands it back. */
export function masteryLook(step: number, show: BuddyShow): BuddyShow {
  show.outfit = step >= OUTFIT_FROM;
  show.aura = step >= AURA_FROM;
  return show;
}

// ---------------------------------------------------------------- their pictures

const TRIES = 4;
const kept = new Set<string>();
const group = (id: string): string => `buddy/${id}_`;

/** Groups a page or a hatching is drawing just now, and how many of them do. */
const lent = new Map<string, number>();

/** Pictures of somebody who is on the bench, or whom a page still shows, stay. */
function needed(name: string): boolean {
  for (const id of kept) if (name.startsWith(group(id))) return true;
  for (const g of lent.keys()) if (name.startsWith(g)) return true;
  return false;
}

function leave(g: string, seconds: number): void {
  release(g, seconds, needed);
  const id = /^buddy\/(.+)_$/.exec(g)?.[1];
  const m = id === undefined ? undefined : buddyModule(id);
  if (m) setTimeout(() => needed(g) || letGo(m), seconds * 1000 + 50);
}

/**
 * Keeps a group of pictures ('buddy/<id>_', 'buddyhatch/') for whoever is drawing it. Call what it returns when
 * that is over: once nobody needs them, they are let go `seconds` later.
 */
export function borrow(g: string, seconds: number): () => void {
  lent.set(g, (lent.get(g) ?? 0) + 1);
  hold(g);
  let back = false;
  return () => {
    if (back) return;
    back = true;
    const left = lent.get(g)! - 1;
    if (left > 0) return void lent.set(g, left);
    lent.delete(g);
    leave(g, seconds);
  };
}

/** Everything he can wear, ready to draw. */
const DRESSED: BuddyShow = { outfit: true, aura: true, trick: 0 };

async function fetchOne(id: string): Promise<void> {
  const m = buddyModule(id);
  if (!m) return;
  hold(group(id));
  for (let i = 0; i < TRIES && kept.has(id); i++) {
    await loadPack(m.pack);
    await preloadSprites(group(id));
    if (buddyReady(m, DRESSED)) return;
    await new Promise((ok) => setTimeout(ok, 4000 * (i + 1)));
  }
}

/** The lead and his helpers, off the frame and long before they are drawn. Call when the company changes. */
export function company(ids: readonly (string | null)[]): void {
  for (const id of kept) {
    if (ids.includes(id)) continue;
    kept.delete(id);
    leave(group(id), 45);
  }
  for (const id of ids) {
    if (!id || kept.has(id)) continue;
    kept.add(id);
    void fetchOne(id);
  }
}

// ---------------------------------------------------------------- one of them in motion

type Ease = (k: number) => number;
const slam: Ease = (k) => k * k;
/** Past the mark and back: for what springs. */
const spring: Ease = (k) => easeOutBack(k, 1.4);

/** Nothing of this has happened. */
export const NOT_YET = 99;
/** The hit is there when his tool meets the rock; it begins this long before. */
const HIT_IN = 0.09;
/** Two frames of stillness on the rock. */
const HIT_STILL = 0.034;

/** Between two blinks, and now and then two at once. */
const blinkGap = (): number => (Math.random() < 0.18 ? 0.16 : 2.3 + Math.random() * 2.6);

export class Actor {
  id: string | null = null;
  module: BuddyModule | undefined;
  readonly share = new Float64Array(POSES.length);
  readonly show: BuddyShow = {};
  give = 0;
  /** Seconds since his tool met the rock; below zero while the blow is on its way. */
  blow = NOT_YET;
  /** Seconds since his trick began. */
  trick = NOT_YET;
  /** Seconds since the tool fell from his hand. */
  dropped = NOT_YET;
  /** Seconds since he threw it up. */
  tossed = NOT_YET;
  /** His own clock, for breath and habits: seconds since he came. */
  life = 0;
  private pose: Pose = 'idle';
  private much = 1;
  private readonly was = new Float64Array(POSES.length);
  private k = 1;
  private long = 0.1;
  private ease: Ease = easeInOut;
  private eyes = 1.5;

  constructor() {
    this.share[0] = 1;
  }

  /** True when it is somebody else now. */
  become(id: string | null): boolean {
    if (id === this.id) return false;
    this.id = id;
    this.module = id ? buddyModule(id) : undefined;
    this.life = 0; // (whoever draws him waits for his pictures from now on)
    this.rest();
    return true;
  }

  rest(): void {
    this.blow = this.trick = this.dropped = this.tossed = NOT_YET;
    this.pose = 'idle';
    this.k = this.much = 1;
    this.share.fill(0);
    this.share[0] = 1;
    this.give = 0;
  }

  /** Is he drawn from his parts, or does the old picture stand in for him? */
  get ready(): boolean {
    return this.module !== undefined && buddyStands(this.module);
  }

  /** Go to a pose in so many milliseconds, or only `much` of the way from standing. */
  to(pose: Pose, ms: number, ease: Ease = easeInOut, much = 1): void {
    if (pose === this.pose && much === this.much) return;
    this.was.set(this.share);
    this.pose = pose;
    this.much = much;
    this.k = 0;
    this.long = ms / 1000;
    this.ease = ease;
  }

  /** `mood`: what he would do if he had no blow, trick or fallen tool to see to. `soon`: seconds to his next chip. */
  step(dt: number, mood: 'awake' | 'glad' | 'shut' | 'still' | 'crouch', soon: number, calm: boolean): void {
    this.life += dt;
    this.blow = Math.min(NOT_YET, this.blow + dt);
    this.trick = Math.min(NOT_YET, this.trick + dt);
    this.dropped = Math.min(NOT_YET, this.dropped + dt);
    this.tossed = Math.min(NOT_YET, this.tossed + dt);
    this.eyes -= dt;
    const { blow, show } = this;
    // work comes first: a blow ends the trick
    if (blow < 0.3 && this.trick < TRICK_TIME) this.trick = NOT_YET;
    const playing = this.trick >= 0 && this.trick < TRICK_TIME;

    if (blow < -HIT_IN || (blow > 0.5 && soon < 0.06 && mood === 'awake' && !playing)) this.to('windup', 140);
    else if (blow < HIT_STILL) this.to('hit', HIT_IN * 1000, slam);
    // the light second tap: half way up and down again
    else if (blow < 0.11) this.to('windup', 90, easeInOut, 0.55);
    else if (blow < 0.21) this.to('hit', 60, slam, 0.97);
    else if (playing) this.to('idle', 110);
    else if (mood === 'crouch') this.to('windup', 130);
    else if (mood === 'glad') this.to('cheer', 130, spring);
    else if (mood === 'shut') this.to('blink', 160);
    else if (mood === 'still') this.to('idle', 90);
    else if (this.eyes < 0 && this.pose === 'idle' && this.k >= 1) {
      this.to('blink', 50);
      this.eyes = 0;
    } else if (this.pose === 'blink') {
      // shut for a moment, and open again
      if (this.eyes < -0.1) {
        this.to('idle', 80);
        this.eyes = blinkGap();
      }
    } else this.to('idle', 160, spring);

    if (this.k < 1) this.k = Math.min(1, this.k + dt / Math.max(0.001, this.long));
    const u = this.k < 1 ? this.ease(this.k) : 1;
    const to = POSES.indexOf(this.pose);
    for (let i = 0; i < this.share.length; i++) {
      const goal = (i === to ? this.much : 0) + (i === 0 ? 1 - this.much : 0);
      this.share[i] = this.was[i]! + (goal - this.was[i]!) * u;
    }
    // (before the first change there is nothing it came from)
    if (this.k >= 1) this.was.set(this.share);
    const limbs = this.pose !== 'blink' && this.was[1]! < 0.5;
    this.give = calm || this.k >= 1 || !limbs ? 0 : 0.07 * Math.sin(this.k * Math.PI);

    show.still = calm;
    show.trick = playing && !calm ? this.trick : -1;
    show.toss = !calm && this.tossed >= 0 && this.tossed < TOSS_TIME ? this.tossed / TOSS_TIME : 0;
    show.drop = this.fallen(calm);
    show.glow = calm ? 0.85 : 0.82 + 0.18 * Math.sin(this.life * 1.9);
  }

  /** Down with a bounce, there for as long as he stares, and back into his hand. */
  private fallen(calm: boolean): number {
    const t = this.dropped;
    if (t < 0 || t > DROP_TIME) return 0;
    if (calm) return 1;
    if (t < 0.26) return (t / 0.26) ** 2;
    if (t < 0.46) return 1 - 0.12 * Math.sin(((t - 0.26) / 0.2) * Math.PI);
    return t < DROP_TIME - 0.2 ? 1 : 1 - easeInOut((t - DROP_TIME + 0.2) / 0.2);
  }

  /** How much of him is out of his usual place just now, 0 to 1: arms up, or in the middle of his trick. */
  get wide(): number {
    const t = this.show.trick ?? -1;
    return Math.min(1, Math.max(0, this.share[4]!, t < 0 ? 0 : Math.min(t, TRICK_TIME - t) * 8));
  }

  /** How far left of his feet he is right now, below zero, in drawn units. */
  left(lean: number, squash: number): number {
    return this.module ? leftNow(this.module, this.share, this.give, this.life, this.show, lean, squash) : 0;
  }

  get canThrow(): boolean {
    return this.module !== undefined && hasTool(this.module);
  }

  /** At (0,0) with the canvas scaled to drawn units. False when his pictures are not here. */
  draw(ctx: Ctx): boolean {
    return this.module !== undefined && drawBuddyPoses(ctx, this.module, this.share, this.give, this.life, this.show);
  }
}
export const TOSS_TIME = 0.72;
export const DROP_TIME = 2.6;

// ---------------------------------------------------------------- shown off on a sheet

const shares = new Float64Array(POSES.length);
const parade: BuddyShow = {};
/** One round of what he can do. */
const ROUND = 6.4;

/** A figure that goes through its day: stands, strikes, does its trick or cheers. `t` in seconds. Feet at (x, y). */
export function drawShowcase(ctx: Ctx, id: string, step: number, x: number, y: number, size: number, t: number, calm = false): boolean {
  const m = buddyModule(id);
  if (!m) return false;
  const p = calm ? 0 : ((t % ROUND) + ROUND) % ROUND;
  masteryLook(step, parade);
  parade.still = calm;
  parade.glow = 0.9;
  shares.fill(0);
  let to = 0;
  let k = 0;
  const go = (pose: Pose, at: number, up: number, stay: number, down: number): void => {
    const q = p - at;
    if (q < 0 || q > up + stay + down) return;
    to = POSES.indexOf(pose);
    k = q < up ? easeInOut(q / up) : q < up + stay ? 1 : 1 - easeInOut((q - up - stay) / down);
  };
  go('blink', 0.9, 0.05, 0.06, 0.08);
  go('windup', 1.8, 0.14, 0.16, 0.001);
  go('blink', 5.7, 0.05, 0.06, 0.08);
  go('cheer', step >= TRICK_FROM ? 4.2 : 3.4, 0.14, 0.7, 0.18);
  const blow = p - 2.1;
  if (blow >= 0 && blow < 0.42) {
    shares[2] = 1 - clamp(blow / 0.09, 0, 1) ** 2;
    shares[3] = blow < 0.16 ? 1 - shares[2]! : 1 - easeInOut((blow - 0.16) / 0.26);
    shares[0] = 1 - shares[2]! - shares[3]!;
  } else {
    shares[0] = 1 - k;
    shares[to] = shares[to]! + k;
  }
  const trick = p - 3.1;
  const playing = step >= TRICK_FROM && trick >= 0 && trick < TRICK_TIME;
  parade.trick = playing ? trick : -1;
  if (!buddyStands(m)) return false;
  const s = (size * m.size) / 100;
  ctx.save();
  ctx.translate(x, y - (to === 4 ? Math.abs(Math.sin(k * Math.PI * 2)) * size * 0.05 : 0));
  ctx.scale(s, s);
  drawBuddyPoses(ctx, m, shares, 0, t, parade);
  ctx.restore();
  return true;
}
