/**
 * The buddies as company: what they feel about your last blow, the raised hand after a great one with its
 * friendship heart, a nap when nobody taps, and the Spotter's flag on the meter. Chips and marks are in
 * bgChips.ts, the figures in buddyArt.ts, the rules in game/buddies.ts.
 */
import { FIVE_TIME, FIVE_WAIT, FRIEND_GEMS, FRIEND_STEPS } from '../game/buddies';
import { OLD_FORMS, type BuddyId } from '../buddy/roster';
import { BASE, type Stage } from '../shared/layout';
import type { RenderView } from '../shared/types';
import { drawBuddy, NEVER, YAWN_TIME, type BuddyMood } from './buddyArt';
import { drawProp, PROPS, prop } from './buddyProps';
import { bakeWords, calm, drawWords, IdleBaker, type Words } from './fxGold';
import { clamp, easeInOut, easeOutBack, easeOutCubic, type Ctx } from './fxMath';
import { glowSprite } from './fxSprites';
import { dprOf, SpriteCache } from './geodeUtil';
import { addLayer } from './layers';
import { rehearse } from './rehearse';
import { sprite } from './sprites';

/** Seconds without a tap before he yawns; he is asleep a yawn later. */
const QUIET = 20;
const CLAP_TIME = 0.42;
const METER_TIME = 1.7;
/** The Spotter comes with the second buddy: his flag stands for this long on every new rock. */
const FLAG_FROM = 0.35;
const FLAG_TIME = 1.7;
/** Where the hand is, in hundredths of his height from his feet. */
const HAND_X = 36;
const HAND_Y = -104;

const mood = (): BuddyMood => ({ hand: 0, wave: 0, doze: 0, yawn: NEVER, woke: NEVER, wince: NEVER, gasp: NEVER, joy: NEVER, look: 0 });
const moods = [mood(), mood(), mood()];

let quiet = 0;
let five = NEVER;
let clap = NEVER;
let clapDue = false;
let count = 0;
let paid = 0;
let clock = 0;
let ask: (() => boolean) | null = null;

const steps: Array<Words | null> = Array.from({ length: FRIEND_STEPS }, () => null);
let prize: Words | null = null;

const baker = new IdleBaker([
  ...PROPS.map((id) => () => prop(id) !== null),
  () => (glowSprite('#FFE27A'), glowSprite('#FFB54A'), true),
  () => (prize = bakeWords(`+${FRIEND_GEMS} gems`, 17, true)) !== null,
  ...steps.map((_, i) => () => (steps[i] = bakeWords(`${i + 1}/${FRIEND_STEPS}`, 15)) !== null),
]);

/** main.ts gives the way to meet the hand: true when it was still up. */
export function onHighFive(fn: () => boolean): void {
  ask = fn;
}

/** True once after each high five, for whoever throws the confetti. */
export function takeClap(): boolean {
  const due = clapDue;
  clapDue = false;
  return due;
}

export const buddyMood = (slot: number): BuddyMood => moods[slot] ?? moods[0]!;

export const handAt = (stage: Stage): { x: number; y: number } => {
  const b = stage.buddies[0]!;
  return { x: b.x + (HAND_X * b.size) / 100, y: b.y + (HAND_Y * b.size) / 100 };
};

/** Any tap: he is awake again, with a start if he had nodded off. */
function touch(): void {
  if (moods[0]!.doze > 0.3) for (const m of moods) m.woke = 0;
  quiet = 0;
  for (const m of moods) m.yawn = NEVER;
}

const isUp = (): boolean => five >= -0.02 && five < FIVE_TIME;

/** On him or on his hand: at least 44 px each way. */
function over(x: number, y: number, stage: Stage): boolean {
  const b = stage.buddies[0]!;
  const s = b.size / 100;
  const half = Math.max(24, 52 * s);
  return x > b.x - half && x < b.x + Math.max(half, 72 * s) && y > b.y - Math.max(56, 172 * s) && y < b.y + 6;
}

function drawClap(ctx: Ctx, stage: Stage): void {
  const { x, y } = handAt(stage);
  const s = stage.buddies[0]!.size / 100;
  const p = clap / CLAP_TIME;
  const k = (0.35 + 0.75 * easeOutBack(clamp(p * 2.4, 0, 1))) * Math.max(0.62, s);
  ctx.save();
  ctx.globalAlpha *= clamp((1 - p) * 3, 0, 1);
  ctx.translate(x, y);
  ctx.rotate(p * 0.25);
  drawProp(ctx, 'burst', 0, 0, k * 0.8);
  ctx.rotate(-p * 0.6);
  drawProp(ctx, 'rays', 0, 0, k * (0.7 + 0.5 * easeOutCubic(p)));
  ctx.restore();
}

/** The friendship heart fills by a tenth with every high five; full, it pays. */
function drawMeter(ctx: Ctx, stage: Stage): void {
  const t = clap - 0.16;
  if (t < 0 || t > METER_TIME) return;
  const at = handAt(stage);
  const full = paid > 0;
  const n = full ? FRIEND_STEPS : count % FRIEND_STEPS;
  const come = easeOutBack(clamp(t / 0.22, 0, 1));
  const gone = easeInOut(clamp((t - METER_TIME + 0.25) / 0.25, 0, 1));
  const x = Math.max(74 + 40, at.x + 10);
  const y = at.y - 8 - 10 * gone;
  ctx.save();
  ctx.globalAlpha *= 1 - gone;
  ctx.translate(x, y);
  ctx.scale(0.6 + 0.4 * come, 0.6 + 0.4 * come);
  drawProp(ctx, 'plate', 0, 0);
  // the heart fills from the foot up
  const to = n / FRIEND_STEPS;
  const from = (n - 1) / FRIEND_STEPS;
  const fill = from + (to - from) * easeOutCubic(clamp((t - 0.15) / 0.35, 0, 1));
  const beat = 1 + 0.22 * Math.max(0, 1 - Math.abs(t - 0.42) / 0.16) + (full ? 0.12 * Math.abs(Math.sin(t * 7)) : 0);
  const size = 27 * beat;
  drawProp(ctx, 'heartOff', -23, 0, size / 40);
  const heart = prop('heart');
  if (heart) {
    const { width, height } = heart.img;
    const cut = clamp(1 - (0.08 + 0.84 * fill), 0, 1);
    ctx.drawImage(heart.img, 0, height * cut, width, height * (1 - cut), -23 - size / 2, -size / 2 + size * cut, size, size * (1 - cut));
  }
  drawWords(ctx, steps[n - 1] ?? null, 14, 1);
  if (full) {
    const up = easeOutBack(clamp((t - 0.45) / 0.25, 0, 1));
    if (up > 0) drawWords(ctx, prize, 4, -32, up);
  }
  ctx.restore();
}

function drawCall(ctx: Ctx, stage: Stage): void {
  const { x, y } = handAt(stage);
  const s = stage.buddies[0]!.size / 100;
  const up = moods[0]!.hand;
  if (up < 0.05) return;
  const beat = calm() ? 1 : 1 + Math.sin(five * 13) * 0.07;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= up * clamp((FIVE_TIME - five) * 5, 0, 1);
  const k = Math.max(0.42, 0.64 * s) * beat;
  ctx.save();
  ctx.rotate(calm() ? 0 : five * 0.5);
  drawProp(ctx, 'rays', 0, 0, k);
  ctx.restore();
  ctx.restore();
}

/** The Spotter marks the middle of the Jackpot core for the first pass over every rock. */
function drawFlag(ctx: Ctx, view: RenderView, stage: Stage): void {
  const t = view.time - view.geode.spawnedAt - FLAG_FROM;
  if (view.buddyCount < 2 || t < 0 || t > FLAG_TIME || view.split || view.swing || view.recut || view.recutOffer || view.frenzy) return;
  if (view.phase !== 'IDLE' || view.geode.hitsDone > 0 || view.megaSpots) return;
  const drop = calm() ? 1 : easeOutBack(clamp(t / 0.24, 0, 1));
  const away = clamp((t - FLAG_TIME + 0.22) / 0.22, 0, 1);
  const { bar } = stage;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, t * 10) * (1 - away);
  const y = bar.y + 5 - (1 - drop) * 22;
  const k = clamp(bar.h / 30, 0.75, 1) * 0.82;
  drawFlagAt(ctx, bar.x + bar.w * view.zones.center, y, k, t);
  if (view.zones.second) drawFlagAt(ctx, bar.x + bar.w * view.zones.second.center, y, k, t + 0.4);
  ctx.restore();
}

function drawFlagAt(ctx: Ctx, x: number, y: number, k: number, t: number): void {
  ctx.save();
  ctx.translate(x, y);
  if (!calm()) ctx.transform(1, 0, Math.sin(t * 9) * 0.05, 1, 0, 0);
  drawProp(ctx, 'flag', 0, 0, k);
  ctx.restore();
}

// ---------------------------------------------------------------- the base he stands on, and who came along

/** Until buddies have pictures of their own each is drawn by the old form it grew from. */
const formOf = (id: BuddyId): number => Math.max(0, OLD_FORMS.findIndex((f) => f.id === id));

/** The two at the back, as forms. */
const back: number[] = [];
function whoCame(view: RenderView): readonly number[] {
  const helpers = (view as { helpers?: readonly BuddyId[] }).helpers;
  back.length = helpers ? Math.min(2, helpers.length) : clamp(view.buddyCount - 1, 0, 2);
  for (let i = 0; i < back.length; i++) back[i] = helpers ? formOf(helpers[i]!) : view.buddyForm;
  return back;
}

const stills = new SpriteCache(6, 400_000);
/** When each of them last jumped: his chip went into the rock. */
const hops = [NEVER, NEVER];

/** One of the company, standing still in the shade of the room: painted once. */
function shaded(form: number, size: number, dpr: number): HTMLCanvasElement {
  const ready = sprite(`buddy/${form}-idle`) !== null;
  const w = Math.ceil(size * 1.5 * dpr);
  const h = Math.ceil(size * 1.45 * dpr);
  return stills.get(`h${form}|${w}|${ready ? 1 : 0}`, w, h, (c) => {
    c.setTransform(dpr, 0, 0, dpr, w / 2, size * 1.35 * dpr);
    drawBuddy(c, { x: 0, y: 0, size, form, slot: 1, time: 0.4, charge: 0, strikeAge: null, pokeAge: null, cheerAge: null });
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(38,20,12,0.42)';
    c.fillRect(0, 0, w, h);
  });
}

function drawHelpers(ctx: Ctx, view: RenderView, stage: Stage): void {
  const dpr = dprOf(ctx);
  const who = whoCame(view);
  for (let i = 0; i < who.length; i++) {
    const at = stage.helpers[i]!;
    const img = shaded(who[i]!, at.size, dpr);
    const hop = hops[i]! < 0.4 && !calm() ? Math.sin((hops[i]! / 0.4) * Math.PI) * at.size * 0.3 : 0;
    ctx.drawImage(img, at.x - at.size * 0.75, at.y - at.size * 1.35 - hop, at.size * 1.5, at.size * 1.45);
  }
}

/** A turned brass foot, one shade for each part of its edge. */
function basePlate(wide: number, dpr: number): HTMLCanvasElement {
  const w = Math.ceil(wide * dpr);
  const h = Math.ceil(18 * dpr);
  return stills.get(`base${w}`, w, h, (c) => {
    c.setTransform(dpr, 0, 0, dpr, w / 2, 0);
    const rx = wide / 2 - 1.5;
    const metal = c.createLinearGradient(-rx, 0, rx, 0);
    for (const [at, col] of [[0, '#5a2e06'], [0.18, '#ffc53f'], [0.32, '#fff0b4'], [0.5, '#d1911f'], [0.86, '#a8620c'], [1, '#5a2e06']] as const) metal.addColorStop(at, col);
    const side = (grow: number): void => {
      c.beginPath();
      c.ellipse(0, 6, rx + grow, 4.6 + grow, 0, Math.PI, 0);
      c.lineTo(rx + grow, 11);
      c.ellipse(0, 11, rx + grow, 5 + grow, 0, 0, Math.PI);
      c.closePath();
    };
    side(1.4);
    c.fillStyle = '#2a130c';
    c.fill();
    side(0);
    c.fillStyle = metal;
    c.fill();
    c.beginPath();
    c.ellipse(0, 6, rx - 1, 4, 0, 0, Math.PI * 2);
    c.fillStyle = '#6b3a12';
    c.fill();
    c.beginPath();
    c.ellipse(0, 5.4, rx - 2.4, 3.2, 0, 0, Math.PI * 2);
    c.fillStyle = '#9c5a2a';
    c.fill();
  });
}

function pipPicture(lit: boolean, dpr: number): HTMLCanvasElement {
  const side = Math.ceil(12 * dpr);
  return stills.get(`pip${side}${lit ? 1 : 0}`, side, side, (c) => {
    c.setTransform(dpr, 0, 0, dpr, 6 * dpr, 6 * dpr);
    if (lit) c.drawImage(glowSprite('#4FF0C0'), -6, -6, 12, 12);
    const gem = (k: number): void => {
      c.beginPath();
      c.moveTo(0, -k);
      c.lineTo(k * 0.84, 0);
      c.lineTo(0, k);
      c.lineTo(-k * 0.84, 0);
      c.closePath();
      c.fill();
    };
    c.fillStyle = '#2a130c';
    gem(4.7);
    c.fillStyle = lit ? '#59f3c4' : '#7a4a1c';
    gem(3.2);
    if (lit) {
      c.fillStyle = '#ffffff';
      gem(1.3);
    }
  });
}
rehearse('gems of the lead', ({ ctx }) => {
  pipPicture(false, dprOf(ctx));
  pipPicture(true, dprOf(ctx));
});

/** The lead's foot plate with a gem for every chip he can put into this rock. */
function drawBase(ctx: Ctx, stage: Stage): void {
  const b = stage.buddies[0]!;
  const dpr = dprOf(ctx);
  const wide = b.size * 1.02;
  ctx.drawImage(basePlate(wide, dpr), b.x - wide / 2, b.y - 8, wide, 18);
}

function drawChipPips(ctx: Ctx, view: RenderView, stage: Stage): void {
  const max = view.buddyChipMax ?? 0;
  if (max <= 0 || view.split) return;
  const b = stage.buddies[0]!;
  const dpr = dprOf(ctx);
  const chips = view.buddyChips ?? 0;
  const n = Math.min(max, 12);
  const gap = Math.min(9.5, (b.size * 0.92) / n);
  const side = Math.min(12, gap * 1.5);
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
    // they follow the round front of the plate
    const y = b.y + BASE - 2.6 - 2.2 * u * u;
    ctx.drawImage(pipPicture(i < (chips / max) * n, dpr), b.x + (i - (n - 1) / 2) * gap - side / 2, y - side / 2, side, side);
  }
}

addLayer({
  handle(e) {
    switch (e.type) {
      case 'buddy-chip': {
        const slot = (Math.max(1, e.chips) - 1) % (1 + back.length);
        if (slot > 0) hops[slot - 1] = 0;
        break;
      }
      case 'swing':
        if (!e.isAuto) touch();
        break;
      case 'impact':
        if (e.grade === 'MISS' && !e.isAuto) moods.forEach((m, i) => (m.wince = -0.08 - i * 0.05));
        break;
      case 'split':
        if (e.result.rarity === 'MYTHIC' && e.result.grade !== 'MISS') moods.forEach((m, i) => (m.gasp = -0.62 - i * 0.07));
        break;
      case 'spawn':
        if (e.geode.rarity === 'MYTHIC') moods.forEach((m, i) => (m.gasp = -0.4 - i * 0.07));
        break;
      case 'five-up':
        five = -FIVE_WAIT;
        clap = NEVER;
        break;
      case 'high-five':
        five = NEVER;
        clap = 0;
        clapDue = true;
        moods[0]!.joy = 0;
        count = e.count;
        paid = e.gems;
        break;
      case 'reset':
        five = clap = NEVER;
        clapDue = false;
        quiet = 0;
        for (const m of moods) Object.assign(m, { hand: 0, doze: 0, yawn: NEVER, woke: NEVER, wince: NEVER, gasp: NEVER, joy: NEVER });
        break;
      default:
        break;
    }
  },

  update(dt, view) {
    clock += dt;
    five = Math.min(NEVER, five + dt);
    clap = Math.min(NEVER, clap + dt);
    for (let i = 0; i < hops.length; i++) hops[i] = Math.min(NEVER, hops[i]! + dt);
    const resting = view.phase === 'IDLE' && !view.frenzy && !view.recutOffer && !view.swing && !view.split;
    const was = quiet;
    quiet = resting ? quiet + dt : 0;
    // it stays for the clap itself, then comes down
    const up = clap < 0.36 ? 1 - easeInOut(clamp((clap - 0.2) / 0.16, 0, 1)) : five < 0 || five > FIVE_TIME ? 0
      : Math.min(easeOutBack(clamp(five / 0.18, 0, 1)), 1 - easeInOut(clamp((five - FIVE_TIME + 0.16) / 0.16, 0, 1)));
    for (let i = 0; i < moods.length; i++) {
      const m = moods[i]!;
      m.yawn = Math.min(NEVER, m.yawn + dt);
      m.woke = Math.min(NEVER, m.woke + dt);
      m.wince = Math.min(NEVER, m.wince + dt);
      m.gasp = Math.min(NEVER, m.gasp + dt);
      m.joy = Math.min(NEVER, m.joy + dt);
      // they nod off one after another
      const late = QUIET + i * 1.1;
      if (was < late && quiet >= late) m.yawn = 0;
      const sleepy = quiet > late + YAWN_TIME * 0.8 ? 1 : 0;
      m.doze = clamp(m.doze + (sleepy ? dt * 1.4 : -dt * 7), 0, 1);
      m.look = resting ? view.needle * 2 - 1 : m.look * 0.9;
    }
    moods[0]!.hand = up;
    moods[0]!.wave = calm() ? 0 : Math.sin(clock * 17) * 0.13;
    baker.tick(resting && view.time - view.geode.spawnedAt > 0.7);
  },

  drawBack(ctx, view, stage) {
    if (view.frenzy || view.recut || view.buddyCount < 1) return;
    drawHelpers(ctx, view, stage);
    drawBase(ctx, stage);
  },

  drawFront(ctx, view, stage) {
    if (view.frenzy || view.recut || view.buddyCount < 1) return;
    drawFlag(ctx, view, stage);
    drawChipPips(ctx, view, stage);
    if (isUp()) drawCall(ctx, stage);
    if (clap < CLAP_TIME) drawClap(ctx, stage);
    drawMeter(ctx, stage);
  },

  pointer(x, y, view, stage) {
    touch();
    if (view.frenzy || view.recut || view.buddyCount < 1 || !over(x, y, stage)) return null;
    if (five >= -FIVE_WAIT && five < FIVE_TIME + 0.15 && ask?.()) return 'block';
    // a second tap of the same thumb must not become a swing
    return clap < 0.35 ? 'block' : null;
  },
});
