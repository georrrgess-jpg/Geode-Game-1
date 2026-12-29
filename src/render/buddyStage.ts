/**
 * The buddies as company: what they feel about your last blow, the raised hand after a great one with its
 * friendship heart, a nap when nobody taps, and the Spotter's flag on the meter. Chips and marks are in
 * bgChips.ts, the figures in buddyArt.ts, the rules in game/buddies.ts.
 */
import { FIVE_TIME, FIVE_WAIT, FRIEND_GEMS, FRIEND_STEPS } from '../game/buddies';
import { buddyModule } from '../buddy/cast';
import { buddyReady, drawBuddyPoses, gild, type BuddyShow } from '../buddy/draw';
import { MASTERY_AT } from '../buddy/mastery';
import { OLD_FORMS } from '../buddy/roster';
import { lookOf, wearerOf, wornLook } from '../buddy/skins';
import { STRIKE_TIME } from '../buddy/skins/types';
import { Actor, company, DROP_TIME, masteryLook, TOSS_TIME, TRICK_FROM } from '../buddy/stage';
import { POSES } from '../buddy/types';
import { BASE, type Stage } from '../shared/layout';
import type { RenderView } from '../shared/types';
import { APPROACH, drawBuddy, NEVER, PATIENCE, YAWN_TIME, type BuddyMood } from './buddyArt';
import { drawProp, PROPS, prop } from './buddyProps';
import { bakeWords, calm, drawWords, IdleBaker, type Words } from './fxGold';
import { clamp, easeInOut, easeOutBack, easeOutCubic, sparkle, type Ctx } from './fxMath';
import { glowSprite } from './fxSprites';
import { dprOf, SpriteCache } from './geodeUtil';
import { addLayer } from './layers';
import { rehearse } from './rehearse';
import { sprite } from './sprites';

/** Seconds without a tap before he yawns; he is asleep a yawn later. */
const QUIET = 18.4;
/** What he does to pass the time until then: his trick, or the habit of the look he wears. */
const PASTIME = [6.5, 12.5] as const;
/** How long they are glad about a find, in seconds: an Epic, a Mythic. */
const FETE = [0, 1.5, 3.1] as const;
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
const lead = new Actor();
moods[0]!.actor = lead;
moods[0]!.palm = { x: 0, y: 0 };
const met = (moods[0]!.met = { x: 0, y: 0 });
/** How far to the right his tool strikes, in heights: he walks only as far as he has to. */
export const leadTip = (): number => (lead.ready ? ((lead.module!.tip[0] - 4) * lead.module!.size) / 100 : 0.36);

let quiet = 0;
let five = NEVER;
let clap = NEVER;
let clapDue = false;
let count = 0;
let paid = 0;
let clock = 0;
/** The feast for a find: its age (below zero until the shell has given) and how great it is, 1 Epic or 2 Mythic. */
let fete = NEVER;
let great: 0 | 1 | 2 = 0;
let ask: (() => boolean) | null = null;

/** What each mastery step brings, in one word: MASTERY_GIFTS in buddy/mastery.ts. */
const GIFTS = ['Perk!', 'Trick!', 'Outfit!', 'Stronger!', 'Mastered!'] as const;
const gifts: Array<Words | null> = GIFTS.map(() => null);
const steps: Array<Words | null> = Array.from({ length: FRIEND_STEPS }, () => null);
let prize: Words | null = null;

const baker = new IdleBaker([
  ...PROPS.map((id) => () => prop(id) !== null),
  () => (glowSprite('#FFE27A'), glowSprite('#FFB54A'), glowSprite('#FFD24A'), true),
  () => (prize = bakeWords(`+${FRIEND_GEMS} gems`, 17, true)) !== null,
  ...GIFTS.map((word, i) => () => (gifts[i] = bakeWords(word, 13, true)) !== null),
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

const feasting = (): boolean => fete >= 0 && fete < FETE[great]!;

export const buddyMood = (slot: number): BuddyMood => moods[slot] ?? moods[0]!;

export const handAt = (stage: Stage): { x: number; y: number } => {
  const b = stage.buddies[0]!;
  if (lead.ready && moods[0]!.hand > 0.05) return moods[0]!.palm!;
  return { x: b.x + (HAND_X * b.size) / 100, y: b.y + (HAND_Y * b.size) / 100 };
};

const clapAt = { x: 0, y: 0 };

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
  const { x, y } = clapAt;
  const s = stage.buddies[0]!.size / 100;
  const p = clap / CLAP_TIME;
  const k = (0.35 + 0.75 * easeOutBack(clamp(p * 2.4, 0, 1))) * Math.max(0.62, s);
  ctx.save();
  ctx.globalAlpha *= clamp((1 - p) * 3, 0, 1);
  ctx.translate(x, y);
  ctx.rotate(p * 0.25);
  drawProp(ctx, 'burst', 0, 0, k * (lead.ready ? 0.46 : 0.8)); // (his face stays to be seen)
  ctx.rotate(-p * 0.6);
  drawProp(ctx, 'rays', 0, 0, k * (0.7 + 0.5 * easeOutCubic(p)));
  ctx.restore();
}

/** The friendship heart fills by a tenth with every high five; full, it pays. */
function drawMeter(ctx: Ctx): void {
  const t = clap - 0.16;
  if (t < 0 || t > METER_TIME) return;
  const at = clapAt;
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

/** Which old picture is his, for as long as his own are missing: -1 for the new ones, who never had any. */
const formOf = (id: string): number => OLD_FORMS.findIndex((f) => f.id === wearerOf(id));

const stills = new SpriteCache(12, 600_000);
/** When each of them last jumped: his chip went into the rock. */
const hops = [NEVER, NEVER];

/** The two at the back: small, in the shade, each painted twice (eyes open, eyes shut) and only copied after. */
interface Behind {
  id: string | null;
  step: number;
  size: number;
  dpr: number;
  /** 0 nothing yet, 1 the old picture, 2 his own parts. */
  drawn: 0 | 1 | 2;
  /** When he came, by the stage's clock. */
  since: number;
  open: HTMLCanvasElement | null;
  shut: HTMLCanvasElement | null;
}
const nobody = (): Behind => ({ id: null, step: -1, size: 0, dpr: 0, drawn: 0, since: 0, open: null, shut: null });
const behind = [nobody(), nobody()];
const STILL = new Float64Array(POSES.length);
const wearing: BuddyShow = { still: true };
/** Room round him in his picture, in heights: wings, a hat, the light of a master. */
const SHADE = { w: 1.5, h: 1.45, foot: 1.27 };

function shaded(b: Behind, own: boolean, shut: boolean): HTMLCanvasElement {
  const { size, dpr } = b;
  const w = Math.ceil(size * SHADE.w * dpr);
  const h = Math.ceil(size * SHADE.h * dpr);
  return stills.get(`h${b.id}|${b.step}|${w}|${own ? 1 : 0}${shut ? 1 : 0}`, w, h, (c) => {
    c.imageSmoothingQuality = 'high';
    c.setTransform(dpr, 0, 0, dpr, w / 2, size * SHADE.foot * dpr);
    if (own) {
      const m = buddyModule(b.id!)!;
      STILL.fill(0);
      STILL[shut ? 1 : 0] = 1;
      c.scale((size * m.size) / 100, (size * m.size) / 100);
      drawBuddyPoses(c, m, STILL, 0, 0, masteryLook(b.step, wearing));
    } else {
      const old = { x: 0, y: 0, size, form: Math.max(0, formOf(b.id!)), slot: 0, time: shut ? 0.05 : 0.4, charge: 0, strikeAge: null, pokeAge: null, cheerAge: null };
      drawBuddy(c, old);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(38,20,12,0.16)';
    c.fillRect(0, 0, w, h);
  });
}

/** Paints a helper anew when somebody else came along or he wears something new, never while a rock breaks. */
function dress(b: Behind, view: RenderView, i: number, size: number, dpr: number): void {
  const id = here[i + 1] ?? null;
  const step = view.wear?.[i + 1] ?? 0;
  const same = b.id === id && b.step === step && b.size === size && b.dpr === dpr;
  if (same && (b.drawn === 2 || !id)) return;
  if (!same) {
    if (view.split && b.open && b.id === id) return;
    Object.assign(b, { id, step, size, dpr, drawn: 0, since: clock, open: null, shut: null });
    if (!id) return;
  }
  const m = buddyModule(id!);
  const own = m !== undefined && buddyReady(m, masteryLook(step, wearing));
  // somebody new has no old picture of his own: after a while he borrows one
  const old = Math.max(formOf(id!), !m || clock - b.since > PATIENCE ? 0 : -1);
  if (!own && (b.drawn === 1 || old < 0 || !sprite(`buddy/${old}-idle`))) return;
  b.open = shaded(b, own, false);
  b.shut = shaded(b, own, true);
  b.drawn = own ? 2 : 1;
}

function drawHelpers(ctx: Ctx, view: RenderView, stage: Stage): void {
  const dpr = dprOf(ctx);
  const n = Math.min(stage.helpers.length, view.buddyCount - 1);
  for (let i = 0; i < n; i++) {
    const at = stage.helpers[i]!;
    const b = behind[i]!;
    dress(b, view, i, at.size, dpr);
    if (!b.open) continue;
    // his perch: the lead's foot plate, half as big
    const plate = at.size * 0.9;
    ctx.drawImage(basePlate(plate * 2, dpr), at.x - plate / 2, at.y - 4, plate, 9);
    const still = calm();
    const m = moods[i + 1]!;
    const hop = hops[i]! < 0.4 && !still ? Math.sin((hops[i]! / 0.4) * Math.PI) * at.size * 0.3 : 0;
    // breath: he grows a little and shrinks a little, his feet where they are
    const breath = still ? 1 : 1 + 0.022 * Math.sin(clock * 2.3 + i * 2);
    const shut = m.doze > 0.3 || (m.wince >= 0 && m.wince < 0.4) || (!still && (clock + i * 1.7) % (3.9 + i) < 0.11);
    const h = at.size * SHADE.h * breath;
    ctx.drawImage(shut && b.shut ? b.shut : b.open, at.x - (at.size * SHADE.w) / 2, at.y - at.size * SHADE.foot * breath - hop, at.size * SHADE.w, h);
    // (small, one at a time, for the lead has his own)
    if (m.doze > 0.4) {
      const p = still ? 0.5 : (clock * 0.3 + i * 0.5) % 1;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, p * 5, (1 - p) * 3) * clamp((m.doze - 0.4) * 2.5, 0, 1);
      drawProp(ctx, 'snore', at.x + at.size * (0.2 + p * 0.22), at.y - at.size * (0.9 + p * 0.4), ((0.55 + p * 0.5) * at.size) / 60);
      ctx.restore();
    }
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

// ---------------------------------------------------------------- the lead's own day

/** Who stands here, in the order of view.wear. */
const here: (string | null)[] = [null, null, null];
/** Seconds until he shows what he thinks of that blow. */
let praise = 0;
/** For somebody without a trick yet: how long he goes on cheering. */
let cheering = 0;
/** The mastery step he has reached and not yet shown, 0 for none; and the show itself, in seconds. */
let grown = 0;
let party = NEVER;
let partyStep = 0;
/** The step he is dressed for: the new coat goes on when he catches his tool, not before. */
let worn = 0;
let gilded = false;
const PARTY_TIME = 1.2;
const LEAP_TIME = 0.6;
const CATCH = 0.12 + TOSS_TIME;
/** Whoever has nothing to throw crouches and jumps instead, and shows his trick when it is what he has learned. */
const CROUCH = 0.15;
const JUMP_TIME = 0.5;
/** When the new coat and the light come: as he catches his tool, or at the top of his jump. */
const shine = (): number => (lead.canThrow ? CATCH : CROUCH + JUMP_TIME / 2);

/** Does the old picture still stand in for him? */
export const oldLead = (): boolean => here[0] !== null && !lead.ready && formOf(here[0]) >= 0;

function meet(view: RenderView): void {
  let changed = false;
  for (let i = 0; i < 3; i++) {
    const who = (i ? view.helpers?.[i - 1] : view.lead) ?? null;
    const id = who && lookOf(who); // (another look is somebody new to the bench)
    if (id === here[i]) continue;
    here[i] = id;
    changed = true;
  }
  if (!changed) return;
  company(here);
  if (!lead.become(here[0]!)) return;
  worn = view.wear?.[0] ?? 0;
  gilded = false;
  grown = 0;
  party = NEVER;
  praise = cheering = 0;
}

/** Has he something to show? What a look can do needs no mastery. */
const able = (): boolean => !!lead.module?.trick && (worn >= TRICK_FROM || (here[0] !== null && wearerOf(here[0]) !== here[0]));

function perform(dt: number, view: RenderView, resting: boolean): void {
  const m = moods[0]!;
  // (while his hand is up he keeps still for it, and does his trick after)
  const offering = five < FIVE_TIME || clap < 0.6;
  if (praise > 0 && !offering && (praise -= dt) <= 0 && !view.frenzy) {
    if (worn >= TRICK_FROM) lead.trick = 0;
    else cheering = 0.75;
  }
  cheering = Math.max(0, cheering - dt);
  // a Mythic: he jumps for joy, and ends with what he does best
  const bow = FETE[2] - 0.9;
  if (great === 2 && fete < bow + dt && fete >= bow && able()) lead.trick = 0;
  if (resting && !offering && grown === 0 && party > PARTY_TIME) {
    for (const at of PASTIME) {
      if (quiet < at || quiet - dt >= at) continue;
      if (able()) lead.trick = 0;
      else cheering = 0.7;
    }
  }
  party = Math.min(NEVER, party + dt);
  // he waits with his good news until the find is gone and the next rock lies there
  if (grown > 0 && resting && view.time - view.geode.spawnedAt > 0.5 && lead.blow > 0.5) {
    partyStep = grown;
    grown = 0;
    party = 0;
    m.yawn = NEVER;
  }
  const throws = lead.canThrow;
  const top = shine();
  if (throws && party < 0.12 + dt && party >= 0.12) lead.tossed = 0;
  const landed = CROUCH + JUMP_TIME;
  if (!throws && !calm() && partyStep === TRICK_FROM && party < landed + dt && party >= landed) lead.trick = 0;
  if (party >= top && party < NEVER) worn = partyStep;
  else if (party >= NEVER && grown === 0) worn = view.wear?.[0] ?? 0;
  masteryLook(worn, lead.show);
  // the gold edge of a master is painted ahead, a part a frame, while a rock lies waiting
  if (!gilded && Math.max(worn, partyStep, view.wear?.[0] ?? 0) >= MASTERY_AT.length && lead.ready && resting && view.time - view.geode.spawnedAt > 0.8) {
    gilded = gild(lead.module!);
  }

  const glad = m.glad === true || m.hand > 0.05 || (m.joy >= 0 && m.joy < 1) || (feasting() && !(great === 2 && fete > FETE[2] - 0.9)) || cheering > 0 || (party >= (throws ? CATCH : CROUCH) && party < PARTY_TIME);
  const tired = m.doze > 0.3 || (m.yawn < YAWN_TIME * 0.8 && m.yawn > YAWN_TIME * 0.12) || (m.wince >= 0 && m.wince < 0.4);
  const staring = !feasting() && ((m.gasp >= 0 && m.gasp < 1.2) || (lead.dropped >= 0 && lead.dropped < 2.6) || (throws && party < CATCH));
  // the engine holds its count at zero once the rock is full
  const soon = resting && view.chiselProgress > 0 && view.time - view.geode.spawnedAt > 0.5 ? (1 - view.chiselProgress) * view.chiselInterval : NEVER;
  lead.step(dt, staring ? 'still' : !throws && party < CROUCH ? 'crouch' : glad ? 'glad' : tired ? 'shut' : 'awake', soon, calm());
}

/** A new mastery step: a word on his base while the tool flies or he jumps, and light with the new coat. */
function drawParty(ctx: Ctx, stage: Stage): void {
  if (party > PARTY_TIME + 0.2) return;
  const b = stage.buddies[0]!;
  const word = gifts[partyStep - 1];
  const come = easeOutBack(clamp(party / 0.2, 0, 1));
  const gone = clamp((party - PARTY_TIME) / 0.2, 0, 1);
  ctx.save();
  const top = shine();
  if (party > top && party < top + 0.45) {
    const p = (party - top) / 0.45;
    const r = b.size * (0.5 + 0.35 * p);
    ctx.globalAlpha = 0.55 * (1 - p);
    ctx.drawImage(glowSprite('#FFD24A'), b.x - r, b.y - (moods[0]!.lift ?? 0) - b.size * 0.5 - r, r * 2, r * 2);
  }
  ctx.globalAlpha = Math.min(1, party * 8) * (1 - gone);
  if (word) drawWords(ctx, word, Math.max(word.w / 2 + 4, b.x), b.y + 2, calm() ? 1 : 0.6 + 0.4 * come);
  ctx.restore();
}

/** How high he is in his jumps for joy, 0 to 1; they get lower, and he stands for his trick. */
function feastHop(): number {
  if (!feasting() || lead.blow < 0.5) return 0;
  const long = great === 2 ? 2.2 : 1.2;
  if (fete > long) return 0;
  const n = great === 2 ? 4 : 2;
  const u = (fete / long) * n;
  return 4 * (u % 1) * (1 - (u % 1)) * (1 - 0.16 * Math.floor(u));
}

const CONFETTI = ['#FFD24A', '#FF7AB8', '#7CF0C8', '#8FD0FF', '#FFFFFF'] as const;
/** Stars that burst from him, and for a Mythic paper that rains on all three. Drawn from the clock alone, nothing is kept. */
function drawFeast(ctx: Ctx, stage: Stage): void {
  if (!feasting() || calm()) return;
  const b = stage.buddies[0]!;
  const top = b.y - b.size * 0.62;
  ctx.save();
  // a ring of stars with every landing of the first two jumps
  for (let k = 0; k < great; k++) {
    const p = (fete - k * 0.55) / 0.75;
    if (p <= 0 || p >= 1) continue;
    const far = b.size * (0.35 + 0.75 * easeOutCubic(p));
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * (0.04 + (i + (k % 2) * 0.5) * 0.15);
      sparkle(ctx, b.x + Math.cos(a) * far, top + Math.sin(a) * far * 0.8 + p * p * 14, b.size * 0.13 * Math.sin(Math.min(1, p * 1.15) * Math.PI), CONFETTI[(i + k) % 3]!, p * 3 + i);
    }
  }
  if (great === 2) {
    const n = 3;
    for (let who = 0; who < n; who++) {
      const at = who === 0 ? b : stage.helpers[who - 1];
      if (!at || (who > 0 && !behind[who - 1]!.open)) continue;
      const pieces = who === 0 ? 14 : 7;
      for (let i = 0; i < pieces; i++) {
        const t = fete - 0.05 - (i % 7) * 0.09 - who * 0.2 - (i >= 7 ? 0.75 : 0);
        if (t <= 0 || t > 1.3) continue;
        const side = Math.sin(i * 12.9 + who * 4.1);
        const up = 1.7 + 0.7 * Math.sin(i * 7.3 + who);
        const x = at.x + side * at.size * (0.34 + 0.95 * easeOutCubic(Math.min(1, t / 0.9))) + Math.sin(t * 6 + i) * 2;
        const y = at.y - at.size * (0.95 + up * t - 1.75 * t * t);
        ctx.globalAlpha = clamp((1.3 - t) * 4, 0, 1);
        ctx.fillStyle = CONFETTI[i % 5]!;
        const wide = 7.2 * Math.abs(Math.cos(t * 9 + i * 1.7)) + 0.8;
        ctx.fillRect(x - wide / 2, y - 2.8, wide, 5.6);
      }
    }
  }
  ctx.restore();
}

/** What the look he wears leaves on the rock, held where his first tap met it. */
const mark = { on: false, x: 0, y: 0 };
function drawStrike(ctx: Ctx, view: RenderView, stage: Stage): void {
  const age = lead.blow;
  if (age < 0 || age >= STRIKE_TIME) return void (mark.on = false);
  const strike = view.lead ? wornLook(view.lead)?.strike : undefined;
  if (!strike || calm() || !lead.ready || met.x === 0) return;
  if (!mark.on) Object.assign(mark, met, { on: true });
  // the timing bar stays in sight, whatever flies: the lower he strikes the smaller it is, and nothing passes the bar's edge
  const edge = stage.bar.y - 5;
  const r = stage.geode.r * clamp(((edge - mark.y) * 1.2) / stage.geode.r, 0.56, 0.82);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, stage.w, edge);
  ctx.clip();
  strike(ctx, mark.x, mark.y, age, r);
  ctx.restore();
}
rehearse('strike of the look', ({ ctx, view, r }) => {
  const strike = view.lead ? wornLook(view.lead)?.strike : undefined;
  if (strike) for (const age of [0.02, 0.15, 0.35, 0.55]) strike(ctx, 0, 0, age, r * 0.82);
});

addLayer({
  handle(e, view, stage) {
    switch (e.type) {
      case 'buddy-chip': {
        const slot = (Math.max(1, e.chips) - 1) % clamp(view.buddyCount, 1, 3);
        if (slot > 0) hops[slot - 1] = 0;
        else lead.blow = -APPROACH;
        break;
      }
      case 'swing':
        if (!e.isAuto) touch();
        break;
      case 'impact':
        if (e.grade === 'MISS' && !e.isAuto) moods.forEach((m, i) => (m.wince = -0.08 - i * 0.05));
        break;
      case 'split':
        if (e.result.grade !== 'MISS' && (e.result.rarity === 'EPIC' || e.result.rarity === 'MYTHIC')) {
          great = e.result.rarity === 'MYTHIC' ? 2 : 1;
          fete = great === 2 ? -1.9 : -0.75; // (first the find has its moment)
        }
        if (e.result.rarity === 'MYTHIC' && e.result.grade !== 'MISS') {
          moods.forEach((m, i) => (m.gasp = -0.62 - i * 0.07));
          if (lead.canThrow) lead.dropped = -0.68;
        } else if (e.result.grade === 'PERFECT' || e.result.grade === 'JACKPOT') praise = 0.4;
        break;
      case 'spawn':
        if (e.geode.rarity === 'MYTHIC') moods.forEach((m, i) => (m.gasp = -0.4 - i * 0.07));
        break;
      case 'buddy-mastery':
        if (e.id === view.lead) grown = e.step;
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
        if (worn < TRICK_FROM) praise = 0; // (he has cheered enough)
        count = e.count;
        Object.assign(clapAt, handAt(stage)); // where the two palms met
        paid = e.gems;
        break;
      case 'reset':
        five = clap = NEVER;
        clapDue = false;
        quiet = 0;
        lead.rest();
        praise = grown = 0;
        party = fete = NEVER;
        for (const m of moods) Object.assign(m, { hand: 0, doze: 0, yawn: NEVER, woke: NEVER, wince: NEVER, gasp: NEVER, joy: NEVER });
        break;
      default:
        break;
    }
  },

  update(dt, view, stage) {
    clock += dt;
    meet(view);
    five = Math.min(NEVER, five + dt);
    clap = Math.min(NEVER, clap + dt);
    const before = fete;
    fete = Math.min(NEVER, fete + dt);
    if (before < -0.2 && fete >= -0.2 && fete < 1 && lead.dropped < DROP_TIME - 0.2) lead.dropped = DROP_TIME - 0.2; // (he takes up his tool first)
    // the two at the back jump in turn: once for an Epic, all through the feast of a Mythic
    for (let i = 0; i < hops.length; i++) {
      const every = great === 2 ? 0.52 : NEVER;
      const from = 0.12 + i * 0.26;
      if (fete >= from && fete < FETE[great]! - 0.4 && (before < from || Math.floor((fete - from) / every) > Math.floor((before - from) / every))) hops[i] = 0;
    }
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
    perform(dt, view, resting);
    // one leap for both taps: up as he runs in, the blow at the top of it, the second tap on the way down
    const leap = (lead.blow + APPROACH) / LEAP_TIME;
    const jump = lead.canThrow ? 0 : (party - CROUCH) / JUMP_TIME;
    moods[0]!.lift = calm() ? 0 : leap > 0 && leap < 1 ? Math.sin(leap * Math.PI) * stage.geode.r * 0.4
      : jump > 0 && jump < 1 ? 4 * jump * (1 - jump) * stage.buddies[0]!.size * (stage.side.tight ? 0.2 : 0.5) : feastHop() * stage.buddies[0]!.size * (stage.side.tight ? 0.14 : 0.3); // (on a low stage a dish hangs just over him)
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
    drawStrike(ctx, view, stage);
    drawFlag(ctx, view, stage);
    drawChipPips(ctx, view, stage);
    drawParty(ctx, stage);
    drawFeast(ctx, stage);
    if (isUp()) drawCall(ctx, stage);
    if (clap < CLAP_TIME) drawClap(ctx, stage);
    drawMeter(ctx);
  },

  pointer(x, y, view, stage) {
    touch();
    if (view.frenzy || view.recut || view.buddyCount < 1 || !over(x, y, stage)) return null;
    if (five >= -FIVE_WAIT && five < FIVE_TIME + 0.15 && ask?.()) return 'block';
    // a second tap of the same thumb must not become a swing
    return clap < 0.35 ? 'block' : null;
  },
});
