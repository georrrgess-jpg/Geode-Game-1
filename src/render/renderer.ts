/**
 * CanvasRenderer facade. Layers: background, mood light, reveal dim, geode back, reveal rays, crystal
 * core, geode front/split, chip marks, reveal front, buddies, hammer and after-images, right-hand
 * buddy, bonus tag, mood edges, sweep meter or re-cut dial, particles, coins, milestone ribbon,
 * then the one headline.
 */
import { FLIGHT_TIME } from '../game/find';
import { getCrystal } from '../data/catalog';
import { hammerVisual } from '../game/balance';
import { drawTimingBar, GRADE_COLOR } from '../game/timingBar';
import { computeStage, type Stage } from '../shared/layout';
import { RARITY_COLOR } from '../shared/theme';
import type { Rarity } from '../shared/types';
import type {
  BreakStyle, CrackResult, FindQuality,
  ActiveGeode, BackgroundView, BuddyDrawOptions, GameEvent, GeodeDrawOptions, HammerVisual, HitGrade, Layout,
  Renderer, RenderView, SecretId,
} from '../shared/types';
import { createBackground, GILD_STEPS } from './background';
import { BuddyChips, APPROACH } from './bgChips';
import { seen } from './bgScene';
import { fire } from './lightSheet';
import { breakZoom, drawBlowRing, drawBreakBack, drawBreakFront, drawBreakNear, drawExit, type Exit } from './fxBreak';
import { drawBuddy } from './buddyArt';
import { buddyMood, oldLead } from './buddyStage';
import { drawMoodBack, drawMoodEdges, FLARE_TIME, flareAt } from './fxAtmosphere';
import {
  celebrate, flourish, headlineSpot, onBreak, onImpact, onPayout, pokeFx, type Scene,
} from './fxCelebrations';
import { clamp, lerp, rand, TAU } from './fxMath';
import {
  beatOf, dimStands, drawHero, paintFind, drawRevealDim, drawRevealFront, drawRevealPlate, drawRevealRays, drawRevealWords, flown, great, payAt,
  plateBox, rankOf, revealColor, shellLeft, soft, splitHold, stepAt, warpSplit, wordNow, wordsUp, drawFindShade, payFootOf,
  type Reveal,
} from './fxReveal';
import type { WordBox } from './fxGrade';
import { drawOutlines, heart, outlined } from './fxRarity';
import { payHeight } from './fxPay';
import { EDGE } from './meterArt';
import { wordBox } from './fxShowcase';
import { drawGeodeBack, drawGeodeCore, drawGeodeFront, setStrain, type Strain } from './geodeRenderer';
import { forgeStep } from '../game/forging';
import { setForged } from './hammerDesigns';
import { rehearse } from './rehearse';
import { drawAside, readyAside, stepAside } from './hammerAside';
import { drawSkinImpact, drawStageHammer, setSkinMood, setSkinTint, skinOwnsTrail, wornSkin } from '../vault/skinArt';
import { BENCH_SECONDS, commonShare, drawLadderBench, type Bench } from '../vault/skinLadder';
import { hammerDesign } from './hammerRenderer';
import {
  ANTICIPATION, COMET_TIME, drawSmear, headPoint, poseLength, RECOIL_TIME, recoilPose, SMEAR_TIME, swingKeys, swingPose, twirl,
  type Grip, type Posed, type SwingKeys,
} from './hammerSwing';
import { makeCanvas, pinDensity, rationed, setSpriteRoom } from './geodeUtil';
import { tally } from './sprites';
import { holdStones } from './fxImpact';
import { Rehearsal, silentContext } from './rehearsal';
import { Vfx } from './vfx';
import { layers, stageTaken } from './layers';
import { benchHeat, benchHop, benchGrow, benchLift, benchPush, benchSwing } from './upgradeAnswer';
import './fxFrenzy';
import { drawMegaHill, megaLift, megaScale } from './fxMega';
import './fxStreak';
import { cutTells, cutWords } from './fxRecut';
import { mountPrism, showPrism } from './fxRadiant';
import './fxMelt';
import './fxTrophy';
import './fxMole';
import { drawRuleShell } from './fxPlaceRule';
import './fxPerk';
import { dim, drawSeatFront } from './stageLight';

const IDLE_AFTER = 10;
const IDLE_TWIRL = 1.15;
const RAIN_EVERY = 0.09;
const BLAZE_EVERY = 0.16;
const SHIMMER_EVERY = 0.4;
const SHAKE_TIME = 0.3;
/** The swing is drawn out so the wind-up can be seen; the grade was fixed at the tap. */
const SWING_PACE = 0.85;
const FLAME_EVERY = 0.085;
const DEFER_MAX = 12;
/** With no tap for this long the buddies are working alone, and spawns stay quiet. */
const AWAY_AFTER = 6;
/** How long after a blow the worn skin's burst is still asked to draw. */
const SKIN_IMPACT = 1.5;
/** For its first moment that burst is on top of the stone's chips and sparks. */
const SKIN_ON_TOP = 0.18;
/** Seconds in which the gold of Gold Fever comes up, once it is painted, and goes. */
const GOLD_IN = 0.28;
const GOLD_OUT = 0.5;
/** No flash is ever whiter than this, nor shorter (s). */
const FLASH_MOST = 0.35;
const FLASH_LEAST = 0.2;
/** Pixels one step of painting ahead may cover. */
const AHEAD = 40_000;
/** How far painting reaches under the header and dock, past their trim and rounded corners. */
const HIDDEN_BLEED = 24;
const WHOLE = { top: 0, foot: Infinity };

/** Events usually raised from a sheet or modal; they play once it closes. */
const DEFERRABLE: ReadonlySet<GameEvent['type']> = new Set<GameEvent['type']>([
  'hammer-evolve', 'buy-hammer', 'equip-hammer', 'unlock-tier', 'select-tier', 'shelf-claim', 'prestige', 'payout',
  'upgrade', 'milestone', 'level-up', 'level-reward', 'goal-done', 'goal-claimed', 'chest-ready', 'chest-opened',
  'daily-claimed', 'boost-start', 'hammer-mastery', 'mastery-star', 'crystal-star', 'skill-learned',
]);

export function createRenderer(canvas: HTMLCanvasElement): Renderer {
  // the background paints every pixel, so the canvas never needs to blend with the page
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const bg = createBackground();
  const vfx = new Vfx();
  let layout: Layout = {
    width: 360, height: 640, dpr: 1, safeTop: 60, safeBottom: 190,
    coinTarget: { x: 60, y: 24 }, gemTarget: { x: 180, y: 24 },
  };
  let stage: Stage = computeStage(layout);
  let spot = headlineSpot(stage);
  let pickup: (kind: 'coin' | 'gem', left: number) => void = () => {};
  vfx.onArrive = (kind, left) => pickup(kind, left);

  const motion = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  let reduced = motion?.matches ?? false;
  motion?.addEventListener?.('change', (ev) => {
    reduced = ev.matches;
  });

  // ---------- effect clocks ----------
  let clock = 0;
  let lastActive = 0;
  let lastPlayed = 0;
  let freeze = 0;
  /** The next frame covers the whole canvas; the rest only the part the HUD leaves in view. */
  let repaintAll = true;
  const shell = canvas.parentElement;
  let newsShown = false;
  canvas.addEventListener?.('contextrestored', () => {
    repaintAll = true;
  });
  let shakeAmp = 0;
  let shakeAge = SHAKE_TIME;
  let spinAge = 0;
  let spinDur = 0;
  let spinTurns = 0;
  let idleTwirl = false;
  let impactAge = 99;
  let deniedAge = 99;
  /** When the last blow fell, on the wall's clock: its ring runs on while the hammer still stands. */
  let blowAt = -99;
  let blowTint = '#FFFFFF';
  let electric = 0;
  let tuck = 0;
  let rainTimer = 0;
  let blazeTimer = 0;
  let shimmerTimer = 0;
  let swingFrom: Grip | null = null;
  const chips = new BuddyChips();
  // camera shove towards the last blow
  let punchAmp = 0;
  let punchAge = 9;
  let punchX = 0;
  let punchY = 0;
  // the staged split
  let reveal: Reveal | null = null;
  let revealT = 0;
  let revealMix = 0;
  let breaking: Extract<GameEvent, { type: 'split' }> | null = null;
  /** How far the camera has pushed in on the rock. */
  let cam = 0;
  /** The last opened rock, on its way out. */
  let exit: Exit | null = null;
  /** Whether the previous frame showed an opened rock (geodeOpts still holds it). */
  let wasOpen = false;
  // mood
  let heat = 0;
  /** Seconds left of the light a step of the streak throws round the room. */
  let stepLight = 0;
  let feverMix = 0;
  let flameTimer = 0;
  let traitTimer = 0;
  let glimmerTimer = 0;
  let impactGrade: HitGrade | null = null;
  /** The grade of the blow still ringing through the rock (kept past the next spawn). */
  let lastHitGrade: HitGrade | null = null;
  let lastViewTime = -1;
  let lastPhaseTime = -1;
  let lastPhase = '';
  let stalled = 0;
  let paused = false;
  let boostLive = false;
  let lastGrip: Posed | null = null;
  let pendingSpawn: ActiveGeode | null = null;
  const deferred: GameEvent[] = [];
  let current: RenderView | null = null;

  // Buddy moments, as clock times per slot.
  const struck = [-99, -99, -99];
  const poked = [-99, -99, -99];
  const cheered = [-99, -99, -99];
  const buddy: BuddyDrawOptions = {
    x: 0, y: 0, size: 1, form: 0, slot: 0, time: 0, charge: 0, strikeAge: null, pokeAge: null, cheerAge: null,
  };
  const since = (at: number): number | null => (clock >= at && clock - at < 3 ? clock - at : null);

  // Reused every frame so the loop does not allocate.
  const geodeOpts = {} as GeodeDrawOptions;
  const strain: Strain = { t: 0, hold: 0, cracks: 1, color: '#FFFFFF', glow: 0 };
  const bgView: BackgroundView = { era: 0, place: 0, time: 0, feverActive: false };
  let keys: SwingKeys | null = null;
  let keysVisual: HammerVisual | null = null;

  const setStage = (l: Layout): void => {
    layout = l;
    stage = computeStage(l);
    spot = headlineSpot(stage);
    vfx.ceiling = stage.y;
    vfx.wide = stage.geode.r * 0.9;
    keys = null;
    lastGrip = null;
  };

  const visualOf = (view: RenderView) => hammerVisual(view.hammerLevel, view.equippedHammer);
  const keysFor = (view: RenderView): SwingKeys => {
    const visual = visualOf(view);
    if (!keys || visual !== keysVisual) {
      keysVisual = visual;
      keys = swingKeys(stage, hammerDesign(visual).face / 100, layout.width);
    }
    return keys;
  };

  const rehearsal = new Rehearsal(vfx.headline);
  /** For pictures and tests: the next break opens this way, whatever was rolled. The pay is not touched. */
  const staged: { style?: BreakStyle; quality?: FindQuality; shell?: Rarity } = {};
  const stagedFor = (res: CrackResult): void => {
    // a Mega falls apart in two whole halves
    const style = staged.style ?? (res.isMega ? 'halves' : null);
    if (style) res.look = { ...res.look, breakStyle: style };
    if (staged.quality !== undefined) res.quality = staged.quality;
  };
  /** What the room throws about at a break. Glass that opens and gold that melts throw nothing; a Mega brings its own coins (fxMega.ts). */
  const tamed = (e: Extract<GameEvent, { type: 'split' }>): Extract<GameEvent, { type: 'split' }> => {
    if (!reveal || reveal.miss || (!soft(reveal) && !e.result.isMega)) return e;
    scene.last.golden = false;
    return { type: 'split', result: { ...e.result, isMega: false, ...(soft(reveal) ? { rarity: 'COMMON' as const } : null) } };
  };
  /** The hammer of the hand, upright and still, for the frame of outlines. */
  rehearse('hammer aside', () => {
    if (wornSkin()) readyAside(stage, layout);
  });
  const paintTool = (c: CanvasRenderingContext2D, x: number, y: number): void =>
    drawStageHammer(c, keysVisual!, { x, y, angle: 0, length: stage.hammer.length, squash: 1, stretch: 1, flash: 0, electric: 0 }, 0);
  const toolKey = (visual: HammerVisual): string => `${visual}|${wornSkin()}`;
  mountPrism(canvas.parentElement);
  const debug = typeof window === 'undefined' ? undefined : window.__GEODE_DEBUG__;
  // for tests: whether everything the waiting rock's break needs is painted
  if (debug) Object.defineProperty(debug, 'rehearsed', { get: () => rehearsal.done, enumerable: true, configurable: true });
  // for tests: every chip a buddy can knock off, thrown at once
  if (debug) Object.defineProperty(debug, 'throwChips', { value: () => current && chips.throwAll(current, stage, vfx), configurable: true });
  if (debug) Object.defineProperty(debug, 'staged', { value: staged, enumerable: true, configurable: true });

  let heldRoom: HTMLCanvasElement | null = null;
  /** What it shows: the room behind a blow, or the gold room of a fever, which takes a few frames to paint. */
  let held: 'none' | 'room' | 'stale' | 'gold' = 'none';
  let heldPlace = '';
  let gilded = 0;
  /** How much of the gold room is seen. */
  let gold = 0;
  /** The room's own clock: it stands still while its picture is held, and goes on from there without a jump. */
  let roomLag = 0;
  /** Frames left in which the bench has only just been handed over: nothing is painted ahead in them. */
  let fresh = 0;
  /** Steps still to take before the first Play; empty once the bench stands painted. */
  let ahead: Array<() => boolean> | null = null;
  let silent: CanvasRenderingContext2D | null = null;

  // One layer of the page flashes, not a whole screen of canvas: its opacity costs nothing to move.
  let flashed: Animation | null = null;
  const flash = shell && typeof document !== 'undefined' ? document.createElement('i') : null;
  if (flash) {
    flash.style.cssText = 'position:absolute;inset:0;opacity:0;pointer-events:none';
    flash.setAttribute('aria-hidden', 'true');
    canvas.after(flash);
  }
  vfx.flash = (color, peak, life) => {
    if (!flash || typeof flash.animate !== 'function') return;
    flash.style.backgroundColor = color;
    flashed?.cancel();
    flashed = flash.animate(
      [{ opacity: Math.min(FLASH_MOST, reduced ? peak * 0.4 : peak) }, { opacity: 0 }],
      { duration: Math.max(FLASH_LEAST, life) * 1000, easing: 'cubic-bezier(0.3, 0.6, 0.5, 1)' },
    );
  };

  /** Made with the layout, so the first break does not have to find room for a whole stage. */
  function sizeHeldRoom(): HTMLCanvasElement {
    if (!heldRoom) heldRoom = tally(makeCanvas(canvas.width, canvas.height));
    else if (heldRoom.width !== canvas.width || heldRoom.height !== canvas.height) {
      heldRoom.width = canvas.width;
      heldRoom.height = canvas.height;
    }
    held = 'none';
    return heldRoom;
  }

  /** The room's own glow as it was when its picture was taken. */
  let warmth = 0;
  /** Is the colour of a find on the kept room? */
  let tinted = false;
  /** How much of that colour is left: it goes as the find's time runs out. */
  const roomShare = (r: Reveal): number => 1 - 0.35 * clamp(revealT - Math.max(1.2, r.life - 0.3), 0, 1);
  const tintStands = (): boolean => !!reveal && revealMix >= 1 && roomShare(reveal) === 1 && dimStands(reveal, revealT);

  function drawRoom(to: CanvasRenderingContext2D, glow = heat * (1 - fire.light)): void {
    bg.draw(to, stage, bgView, layout);
    drawMoodBack(to, stage, layout, glow, 0, clock, reduced);
  }

  /** The canvas a still room is painted on, ready to be drawn to. */
  function heldContext(): CanvasRenderingContext2D | null {
    const to = (heldRoom ?? sizeHeldRoom()).getContext('2d', { alpha: false });
    to?.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
    return to;
  }

  /** A room that is kept is painted to its edges, whatever shows of it now. */
  function wholly(paint: () => void): void {
    const { top, foot } = seen;
    Object.assign(seen, WHOLE);
    paint();
    Object.assign(seen, { top, foot });
  }

  const showHeld = (): void => {
    const { width, height } = heldRoom!;
    const top = Math.max(0, Math.floor(seen.top * layout.dpr));
    const foot = Math.min(height, Math.ceil(seen.foot * layout.dpr));
    ctx.drawImage(heldRoom!, 0, top, width, foot - top, 0, top / layout.dpr, layout.width, (foot - top) / layout.dpr);
  };

  /**
   * What stands behind the rock. While it is struck and flies apart the room barely changes and nobody is
   * looking at it: it is painted once as the hammer comes down, and copied from there under the camera.
   * Gold Fever does the same with a room turned gold, so its many layers are paid for only once.
   */
  function drawBackdrop(view: RenderView): void {
    // the colour is about to go: the room is painted afresh without it
    if (tinted && !(held === 'room' && tintStands())) {
      if (held === 'room') held = 'stale';
      tinted = false;
    }
    const where = `${bgView.place}|${bgView.era}`;
    if (held !== 'none' && where !== heldPlace) held = 'none';
    if (view.feverActive) {
      if (held !== 'gold') {
        held = 'gold';
        heldPlace = where;
        gilded = 0;
        gold = 0;
      }
      if (gilded <= GILD_STEPS) {
        const to = heldContext();
        if (to && gilded === 0) wholly(() => bg.draw(to, stage, bgView, layout));
        else if (to) bg.gild(to, gilded - 1);
        gilded++;
      }
    } else if (held === 'gold' && gold <= 0) held = 'none';

    const busy = (view.split !== null && !view.recut) || (view.swing !== null && !view.swing.isAuto);
    if (held === 'gold' && gold >= 1) showHeld();
    else if (held !== 'gold' && busy) {
      if (held !== 'room') {
        const to = heldContext();
        if (held !== 'stale') warmth = heat * (1 - fire.light);
        if (to) wholly(() => drawRoom(to, warmth));
        held = 'room';
        tinted = false;
        heldPlace = where;
      }
      showHeld();
    } else {
      if (held !== 'gold') held = 'none';
      drawRoom(ctx);
      if (gold > 0) {
        ctx.save();
        ctx.globalAlpha = gold;
        showHeld();
        ctx.restore();
      }
    }
    if (gold > 0) {
      drawMoodBack(ctx, stage, layout, 0, gold, clock, reduced);
      bg.glitter(ctx, clock, gold);
    }
  }

  /** Does the picture of the room stand still this frame? Then so does its clock. */
  const roomHeld = (): boolean => held === 'room' || (held === 'gold' && gold >= 1);

  /** While the clouds of a trip keep the rock aloft its pictures are made, a few a frame: it then drops without a hitch. */
  function rockAhead(view: RenderView): void {
    const to = (silent ??= silentContext());
    if (!to) return;
    to.canvas.width = 1; // a round cut short leaves states behind
    to.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
    const o: GeodeDrawOptions = { ...geodeOptions(view), spawnAge: 5, hitAge: null };
    rationed(AHEAD, () => {
      drawGeodeBack(to, o);
      drawGeodeCore(to, o);
      drawGeodeFront(to, o);
    });
  }

  /** The first frame after the title, made in parts while the title still covers the bench. */
  function planAhead(): Array<() => boolean> {
    silent ??= silentContext();
    const to = silent;
    const once = (paint: (c: CanvasRenderingContext2D, v: RenderView) => void) => (): boolean => {
      if (to && current) {
        to.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
        pinDensity(layout.dpr);
        try {
          paint(to, current);
        } finally {
          pinDensity(0);
        }
      }
      return true;
    };
    /** As many calls as its pictures need. */
    const rationedly = (paint: (c: CanvasRenderingContext2D, v: RenderView) => void) => (): boolean => {
      let through = true;
      once((c, v) => {
        through = rationed(AHEAD, () => paint(c, v));
      })();
      return through;
    };
    const rock = (v: RenderView): GeodeDrawOptions => ({ ...geodeOptions(v), spawnAge: 5, hitAge: null });
    return [
      () => {
        sightBackdrop(current!);
        return bg.prepare(stage, bgView, layout);
      },
      once((c, v) => drawTimingBar(c, stage.bar, v, layout.dpr)),
      // the plates and arrows of the harder patterns, which it paints on a quiet bench
      once((c, v) => drawTimingBar(c, stage.bar, { ...v, phase: 'IDLE', time: v.geode.spawnedAt + 2 }, layout.dpr)),
      rationedly((c, v) => drawGeodeBack(c, rock(v))),
      rationedly((c, v) => {
        const o = rock(v);
        drawGeodeCore(c, o);
        drawGeodeFront(c, o);
      }),
      rationedly((c, v) => {
        const pose = hammerPose(v, keysFor(v));
        drawStageHammer(c, keysVisual!, { ...pose, length: stage.hammer.length, electric: 0 }, 0);
      }),
      rationedly((c, v) => {
        for (let i = 0; i < Math.min(v.buddyCount, stage.buddies.length); i++) {
          drawBuddy(c, { ...buddy, ...stage.buddies[i]!, form: v.buddyForm, slot: i, time: 1 }, buddyMood(i));
        }
      }),
      once((c, v) => {
        for (const l of layers) {
          l.drawBack?.(c, v, stage, layout);
          l.drawFront?.(c, v, stage, layout);
        }
      }),
      // and the whole of it, so that every picture is where the screen needs it
      () => {
        const view = current!;
        // without the rock: it drops in once the title has gone
        render({ ...view, geode: { ...view.geode, spawnedAt: view.time } });
        current = view;
        return true;
      },
    ];
  }

  function sightBackdrop(view: RenderView): void {
    bgView.era = view.era;
    if (!paused || bgView.place === 0) bgView.place = view.selectedTier; // a trip ordered from a sheet starts once the sheet is gone
    bgView.bound = view.selectedTier;
    if (roomHeld()) roomLag = Math.max(0, view.time - bgView.time);
    else if (view.time < roomLag) roomLag = 0; // the game began again
    bgView.time = view.time - roomLag;
    bgView.breaking = view.split !== null;
    bgView.feverActive = view.feverActive;
  }

  /** Where the hammer is right now. */
  function hammerPose(view: RenderView, k: SwingKeys): Posed {
    let pose: Posed;
    const swinging = view.swing !== null && !view.swing.isAuto;
    if (swinging) {
      pose = swingPose(k, swingFrom ?? k.rest, view.swing!.t);
    } else if (impactAge < RECOIL_TIME) {
      pose = recoilPose(k, impactAge);
    } else {
      const bob = reduced ? 0 : 1;
      pose = {
        x: k.rest.x,
        y: k.rest.y + Math.sin(clock * 2.1) * k.length * 0.018 * bob,
        angle: k.rest.angle + Math.sin(clock * 1.55) * 0.03 * bob,
        squash: 1,
        stretch: 1,
        flash: 0,
      };
    }
    if (!swinging && spinDur > 0 && spinAge < spinDur) pose = twirl(k, pose, spinAge / spinDur, spinTurns);
    if (tuck > 0.001) {
      // shrink and lift into the top corner so the re-cut dial has the stage
      pose.x = lerp(pose.x, k.rest.x - k.length * 0.04, tuck);
      pose.y = lerp(pose.y, stage.geode.y - stage.geode.r * 0.12, tuck);
      pose.angle = lerp(pose.angle, 0.05, tuck);
    }
    if (deniedAge < 0.4) pose.angle += Math.sin(deniedAge * 42) * 0.13 * (1 - deniedAge / 0.4);
    if (!swinging) {
      // Power was bought
      pose.x -= benchPush();
      pose.y -= benchLift();
    }
    return pose;
  }

  /** The skin's own burst where the head landed. */
  function skinImpact(): void {
    ctx.save();
    drawSkinImpact(ctx, stage.hammer.impact.x, stage.hammer.impact.y, impactAge, stage.geode.r * 0.6, reveal ? 1 : 0.5); // a rock that takes more blows must show its cracks
    ctx.restore();
  }
  const bench: Bench = { x: 0, y: 0, r: 0, hitX: 0, hitY: 0, benchY: 0, footX: 0, footY: 0 };
  /** What the blows of a finer skin leave under the hammer. */
  function skinBench(k: SwingKeys, shut: boolean): void {
    const { geode, hammer } = stage;
    const length = k.rest.length ?? k.restLength;
    Object.assign(bench, geode);
    bench.hitX = hammer.impact.x;
    bench.hitY = hammer.impact.y;
    bench.benchY = stage.benchY;
    bench.footX = k.rest.x - Math.sin(k.rest.angle) * length * 0.27;
    bench.footY = k.rest.y + length * 0.25;
    drawLadderBench(ctx, wornSkin(), bench, lastHitGrade === 'MISS' ? BENCH_SECONDS : impactAge, clock, shut, reduced);
  }
  /** The white star of a contact makes way for that burst: set while onImpact runs. */
  let starShare = 1;
  const contactStar = vfx.burst.bind(vfx);
  vfx.burst = (x, y, size, color) => {
    const share = color === '#FFFFFF' ? starShare : 1;
    if (share > 0) contactStar(x, y, size * share, color);
  };

  const scene: Scene = {
    vfx,
    get stage() { return stage; },
    get layout() { return layout; },
    get reduced() { return reduced; },
    get lean() { return !!layout.lean; },
    get inFever() { return current?.feverActive ?? false; },
    get tier() { return current?.geode.tier ?? 1; },
    get rarity() { return current?.geode.rarity ?? 'COMMON'; },
    get trait() { return current?.geode.trait ?? null; },
    get boost() { return boostLive; },
    last: { auto: false, fever: false, golden: false, wait: 0, twin: null },
    note: '',
    get needleX() { return stage.bar.x + EDGE + (stage.bar.w - EDGE * 2) * (current?.lockedNeedle ?? current?.needle ?? 0.5); },
    get opening() { return !!current?.split; },
    hammerHead() {
      const L = stage.hammer.length;
      const rest = current ? keysFor(current).rest : { x: stage.hammer.pivot.x, y: stage.geode.y, angle: 0 };
      return headPoint(rest, L);
    },
    spinHammer(turns, seconds) {
      // a small flourish never cuts a bigger one short (upgrade + evolve arrive together)
      if (!idleTwirl && spinAge < spinDur * 0.6 && turns < spinTurns) return;
      spinTurns = reduced ? 0 : turns;
      spinDur = seconds;
      spinAge = 0;
      idleTwirl = false;
    },
    cheer() {
      for (let i = 0; i < 3; i++) cheered[i] = clock + i * 0.08;
    },
    pokeBuddy(slot) {
      poked[slot] = clock;
    },
    shake(px) {
      if (reduced) return;
      const left = shakeAge < SHAKE_TIME ? shakeAmp * (1 - shakeAge / SHAKE_TIME) : 0;
      shakeAmp = Math.max(left, px);
      shakeAge = 0;
    },
    hitStop(seconds) {
      freeze = Math.max(freeze, reduced ? seconds * 0.5 : seconds);
    },
    punch(x, y, amount) {
      if (reduced || amount <= 0) return;
      const left = punchAmp * Math.exp(-punchAge * 9);
      punchAmp = Math.max(left, amount);
      punchAge = 0;
      punchX = x;
      punchY = y;
    },
  };

  /** Golden stardust left hanging along the Cosmic Breaker's arc. */
  function cometTrail(view: RenderView): void {
    if (visualOf(view) !== 'cosmic') return;
    const k = keysFor(view);
    const n = reduced ? 4 : 12;
    for (let i = 0; i < n; i++) {
      const g = swingPose(k, k.rest, ANTICIPATION + (1 - ANTICIPATION) * (i / n));
      const h = headPoint(g, k.length, 0.8 + rand(-0.16, 0.2));
      vfx.emit(i % 3 === 0 ? 'twinkle' : 'mote', h.x, h.y, {
        vx: rand(-25, 25), vy: rand(-10, 45), size: i % 3 === 0 ? rand(7, 12) : rand(3, 5.5),
        life: 0.3 + 0.4 * (i / n), color: i % 2 ? '#FFD24A' : '#FFF2A8',
      });
    }
  }

  function showSpawn(g: ActiveGeode): void {
    flourish(scene, g, scene.last.auto && clock - lastPlayed > AWAY_AFTER);
  }

  function apply(e: GameEvent): void {
    if (e.type === 'streak-step') stepLight = FLARE_TIME;
    if (e.type === 'payout' && e.source === 'perk') return; // its show carries them home (fxPerk.ts)
    if (e.type === 'payout') onPayout(scene, e);
    else if (e.type === 'recut-result') lastActive = clock; // the wheel has a show of its own (fxRecut.ts)
    else {
      celebrate(scene, e);
      lastActive = clock;
    }
  }

  function track(view: RenderView, dt: number): void {
    // The engine freezes phaseTime while paused (sheet or modal open).
    if (lastViewTime >= 0 && view.time > lastViewTime && view.phase === lastPhase && view.phaseTime === lastPhaseTime) {
      stalled += dt;
    } else if (view.time !== lastViewTime) {
      stalled = 0;
    }
    paused = stalled > 0.04;
    lastViewTime = view.time;
    lastPhaseTime = view.phaseTime;
    lastPhase = view.phase;
  }

  /** Zoom about the rock, on top of whatever the shake set up. Words and coins stay put. */
  function pushIn(): void {
    if (cam < 0.001) return;
    const { x, y, r } = stage.geode;
    ctx.translate(x, y - r * 0.2);
    ctx.scale(1 + cam, 1 + cam);
    ctx.translate(-x, r * 0.2 - y);
  }

  function geodeOptions(view: RenderView): GeodeDrawOptions {
    const g = view.geode;
    if (staged.shell && !g.hidden && g.rarity !== staged.shell && !view.split) {
      g.hidden = g.rarity;
      g.rarity = staged.shell;
    }
    const o = geodeOpts;
    o.x = stage.geode.x;
    o.y = stage.geode.y - stage.geode.r * megaLift(g);
    o.r = stage.geode.r * megaScale(g);
    o.tier = g.tier;
    o.stars = g.stars;
    o.seed = g.seed;
    o.crystal = getCrystal(g.crystalId);
    o.time = view.time;
    o.spawnAge = Math.max(0, view.time - g.spawnedAt);
    o.teaser = g.isTeaser ? g.rarity : null;
    o.hitsDone = g.hitsDone;
    o.hitsNeeded = g.hitsNeeded;
    o.hitAge = view.hitAge;
    o.splitAge = view.split ? warpSplit(view.split.t, reveal) : null;
    o.trait = g.trait;
    o.grade = view.split?.result.grade ?? impactGrade ?? view.lastGrade;
    o.fever = view.feverActive;
    // a disguised rock shows its true colour before it gives
    const told = !!reveal?.from && !!view.split && view.split.t >= stepAt(reveal);
    o.rarity = told ? reveal!.rarity : g.rarity;
    o.look = view.split ? view.split.result.look : g.look;
    o.golden = g.isGolden;
    return o;
  }

  function drawBuddyAt(view: RenderView, i: number): void {
    if (i >= view.buddyCount || i >= stage.buddies.length) return;
    const b = stage.buddies[i]!;
    // it hops in to reach the rock, strikes, and hops home
    const dash = reducedPose(chips.dash(i, clock));
    buddy.x = b.x + chips.reach(i, stage) * dash;
    buddy.y = b.y;
    buddy.size = b.size;
    buddy.form = view.buddyForm;
    buddy.slot = i;
    buddy.time = clock + i * 0.9;
    // the engine resets its timer as it chips: hold the windup until the blow lands, and rest
    // once the rock holds every chip it can
    const full = (view.buddyChipMax ?? 0) > 0 && (view.buddyChips ?? 0) >= view.buddyChipMax;
    buddy.charge = clock < struck[i]! ? 1 : full ? 0 : view.chiselProgress;
    buddy.strikeAge = (i === 0 ? benchSwing() : null) ?? since(struck[i]!);
    buddy.pokeAge = since(poked[i]!);
    buddy.cheerAge = since(cheered[i]!);
    ctx.save();
    if (oldLead()) ctx.translate(0, -Math.sin(Math.PI * dash) * b.size * 0.22); // (in his own parts he leaps by himself)
    if (i === 0) ctx.translate(0, -benchHop());
    drawBuddy(ctx, buddy, buddyMood(i));
    ctx.restore();
  }

  /** Reduced motion keeps buddies on their spot; the chips and marks still tell the story. */
  const reducedPose = (dash: number): number => (reduced ? 0 : dash);

  function worldTransform(ox: number, oy: number, mag: number): void {
    const d = layout.dpr;
    const zoom = punchAge < 0.6 ? punchAmp * Math.exp(-punchAge * 9) : 0;
    if (mag <= 0.05 && zoom <= 0.001) {
      ctx.setTransform(d, 0, 0, d, 0, 0);
      return;
    }
    // zoom slightly so a shaken frame never shows its edges, and shove towards a heavy blow
    const s = 1 + (2.2 * mag) / layout.width;
    const z = 1 + zoom;
    const cx = layout.width / 2;
    const cy = layout.height / 2;
    ctx.setTransform(
      d * s * z, 0, 0, d * s * z,
      d * (cx - cx * s + ox + s * punchX * (1 - z)), d * (cy - cy * s + oy + s * punchY * (1 - z)),
    );
  }

  /** Sparks off a volatile rock, glints off studs and plates, and light leaking from great ones. */
  function rockLife(view: RenderView, step: number): void {
    if (view.phase !== 'IDLE' || view.split || view.recut || view.time - view.geode.spawnedAt < 0.7) return;
    const { x, y, r } = stage.geode;
    const g = view.geode;
    if (g.trait) {
      traitTimer -= step;
      if (traitTimer <= 0) {
        const a = rand(0, TAU);
        const px = x + Math.cos(a) * r * rand(0.45, 0.9);
        const py = y + Math.sin(a) * r * rand(0.35, 0.8);
        if (g.trait === 'volatile') {
          traitTimer = rand(0.14, 0.34);
          vfx.spray('spark', px, py, 4, {
            angle: Math.atan2(py - y, px - x), spread: 1.6, speed: [80, 210], g: 260, size: 3.5, life: 0.35, color: '#FFB03A',
          });
          vfx.emit('flame', px, py, { vy: -55, size: r * 0.07, life: 0.5, color: '#FF6A1F' });
        } else if (g.trait === 'studded') {
          traitTimer = rand(0.35, 0.7);
          vfx.emit('twinkle', px, py, { size: r * rand(0.1, 0.17), life: 0.55, color: '#7CFFE6' });
        } else if (g.trait === 'armored') {
          traitTimer = rand(0.8, 1.5);
          vfx.flare(px, py, r * 0.5, '#AFC4FF', 0.35);
        } else {
          traitTimer = 0.22;
          const t = clock * 2.6;
          for (const side of [0, Math.PI]) {
            vfx.emit('mote', x + Math.cos(t + side) * r * 1.08, y + Math.sin(t + side) * r * 0.34, {
              size: r * 0.045, life: 0.55, color: side ? '#FF8AD0' : '#6FD6FF',
            });
          }
        }
      }
    }
    if (g.rarity === 'EPIC' || g.rarity === 'MYTHIC' || g.isGolden) {
      glimmerTimer -= step;
      if (glimmerTimer <= 0) {
        glimmerTimer = rand(0.7, 1.3);
        vfx.shafts(x, y, 2, r * 1.6, g.isGolden ? '#FFC82E' : RARITY_COLOR[g.rarity], -Math.PI / 2, Math.PI * 1.5, 0.8);
      }
    }
  }

  /** Ongoing states: golden rain in fever, a blazing hammer on a long streak, boost shimmer. */
  function ambience(view: RenderView, step: number): void {
    if (paused || reduced) return;
    if (view.feverActive) {
      rainTimer += step;
      while (rainTimer >= RAIN_EVERY) {
        rainTimer -= RAIN_EVERY;
        const y = stage.y + rand(-6, 24);
        const speed = rand(190, 290);
        vfx.emit('rain', rand(10, layout.width - 10), y, {
          vy: speed, vx: rand(-14, 14), g: 120, size: rand(4.5, 8),
          life: clamp((stage.bar.y - 36 - y) / (speed + 60), 0.5, 1.8),
        });
      }
    } else rainTimer = 0;
    rockLife(view, step);
    // (a streak burns on the hammer and round the rock; the corners only catch as a step is reached)
    const blaze = view.feverActive ? 1 : stepLight > 0 ? 0.9 : 0;
    if (blaze > 0 && !view.recut && !view.split) {
      flameTimer += step * blaze;
      while (flameTimer >= FLAME_EVERY) {
        flameTimer -= FLAME_EVERY;
        // fire licking up from both corners of the bench, and the odd ember drifting high
        const left = Math.random() < 0.5;
        const reach = layout.width * 0.17;
        const x = left ? rand(0, reach) : layout.width - rand(0, reach);
        vfx.emit('flame', x, stage.bar.y - rand(10, 30), {
          vy: rand(-110, -50), size: rand(6, 13), life: rand(0.45, 0.8),
          color: '#FFA21F',
        });
        if (Math.random() < 0.4) {
          vfx.emit('mote', rand(10, layout.width - 10), stage.bar.y - 30, {
            vy: rand(-150, -70), vx: rand(-22, 22), size: rand(2, 4), life: rand(0.9, 1.5),
            color: '#FFD24A',
          });
        }
      }
    }
    if (view.streak >= 8 && !view.recut) {
      blazeTimer += step;
      if (blazeTimer >= BLAZE_EVERY) {
        blazeTimer = 0;
        const h = scene.hammerHead();
        const r = stage.geode.r;
        vfx.emit('mote', h.x + rand(-r * 0.4, r * 0.4), h.y + rand(-r * 0.2, r * 0.25), {
          vy: rand(-90, -45), vx: rand(-20, 20), size: rand(2.5, 4), life: 0.6, color: Math.random() < 0.5 ? '#FF7A2F' : '#FFD24A',
        });
      }
    }
    if (boostLive && !view.split) {
      shimmerTimer += step;
      if (shimmerTimer >= SHIMMER_EVERY) {
        shimmerTimer = 0;
        const { x, y, r } = stage.geode;
        vfx.emit('twinkle', x + rand(-r * 1.2, r * 1.2), y + rand(-r, r * 0.6), {
          size: rand(4, 8), life: 0.55, color: '#FFD75E',
        });
      }
    }
  }

  /** The lower edge of the sum. */
  const payFoot = (): number => payFootOf(stage);
  /** The line under a verdict shares that row with the sum, and gives way to it. */
  const subRow = (): number | null => (vfx.pay.up ? null : payFoot() - payHeight(stage.geode.r) / 2);

  function render(view: RenderView): void {
    current = view;
    const d = layout.dpr;
    const mag = shakeAge < SHAKE_TIME ? shakeAmp * (1 - shakeAge / SHAKE_TIME) : 0;
    const ox = Math.sin(clock * 91) * mag * 0.85;
    const oy = Math.cos(clock * 77) * mag * 0.85;

    pinDensity(d);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // the header and dock are solid, so nothing painted behind them is ever seen
    ctx.save();
    Object.assign(seen, WHOLE);
    if (!repaintAll) {
      const top = layout.safeTop - HIDDEN_BLEED;
      // (as much more as the camera shakes it now; its zoom only pushes outwards)
      const shaken = Math.ceil(mag) + 2;
      seen.top = top - shaken;
      seen.foot = layout.height - layout.safeBottom + HIDDEN_BLEED + shaken;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.beginPath();
      ctx.rect(0, top, layout.width, layout.height - layout.safeBottom + HIDDEN_BLEED - top);
      ctx.clip();
    }
    repaintAll = false;
    worldTransform(ox, oy, mag);
    pushIn();
    sightBackdrop(view);
    drawBackdrop(view);
    holdStones(view.split !== null);
    const lit = reveal && revealMix > 0.01 && !view.recut ? reveal : null;
    // (Gold Fever has already dimmed the room)
    if (lit && !view.feverActive) {
      if (!tinted) {
        ctx.save();
        ctx.globalAlpha = revealMix * roomShare(lit);
        drawRevealDim(ctx, stage, layout, lit, revealT);
        ctx.restore();
        // once it stands it goes onto the kept room: one picture a frame instead of two
        const to = held === 'room' && tintStands() ? heldContext() : null;
        if (to) {
          drawRevealDim(to, stage, layout, lit, revealT);
          tinted = true;
        }
      }
    }
    for (const l of layers) l.drawBack?.(ctx, view, stage, layout);
    vfx.drawRays(ctx);
    if (lit && view.split) drawBreakBack(ctx, stage, lit, view.split.t, reduced);
    // (the common ring steps back behind the burst of a worn skin)
    ctx.globalAlpha = commonShare(wornSkin());
    drawBlowRing(ctx, stage, clock - blowAt - 0.11, blowTint, reduced);
    ctx.globalAlpha = 1;
    if (exit) {
      setStrain(null);
      drawExit(ctx, stage, exit, reduced);
    }

    const taken = stageTaken(view);
    if (taken && !view.split && !view.frenzy) rockAhead(view);
    if (!taken) {
      // geode: wiggles with the idle twirl, and crouches under a falling hammer
      ctx.save();
      if (idleTwirl && spinAge < spinDur && !view.split) {
        const p = spinAge / spinDur;
        ctx.translate(stage.geode.x, stage.benchY);
        ctx.rotate(Math.sin(p * Math.PI * 6) * 0.055 * Math.sin(p * Math.PI));
        ctx.translate(-stage.geode.x, -stage.benchY);
      } else if (view.swing && !view.swing.isAuto && !view.split && !reduced) {
        const t = view.swing.t * view.swing.t;
        ctx.translate(stage.geode.x, stage.benchY);
        ctx.scale(1 + 0.03 * t, 1 - 0.045 * t);
        ctx.translate(-stage.geode.x, -stage.benchY);
      } else if (!reduced && impactAge < 0.3) {
        // squashed under the hammer for as long as it stands there, then a jelly bounce back
        const q = (lastHitGrade === 'MISS' ? 0.05 : 0.12) * Math.exp(-impactAge * 13) * Math.cos(impactAge * 32);
        ctx.translate(stage.geode.x, stage.benchY);
        ctx.scale(1 + q, 1 - q);
        ctx.translate(-stage.geode.x, -stage.benchY);
      }
      // how far along the shell is: 1 for the last moment, in which everything holds its breath
      const beat = reveal && view.split && !reveal.miss ? beatOf(reveal) : null;
      const strained = beat ? clamp(view.split!.t / Math.max(0.01, reveal!.hold - beat.still / 1000), 0, 1) : 0;
      if (beat && rankOf(reveal!) >= 2 && view.split!.t < reveal!.hold && !reduced) {
        // gold sags as it softens; a Mythic's heart lifts the stone; glass does not stir
        const beats = reveal!.rarity === 'MYTHIC' && !soft(reveal!) ? heart(beat.contact + view.split!.t * 1000) : 0;
        const swell = reveal!.radiant ? 1 : 1 + strained * strained * 0.05 + beats * 0.045;
        const tremble = strained < 1 && !reveal!.radiant && !beats ? Math.sin(clock * 140) * stage.geode.r * 0.02 * strained : 0;
        ctx.translate(stage.geode.x + tremble, stage.benchY);
        ctx.scale(swell, swell);
        ctx.translate(-stage.geode.x, -stage.benchY);
      }
      const options = geodeOptions(view);
      wasOpen = view.split !== null;
      // (what opens softly stands on its own light: see fxRadiant.ts and fxMelt.ts)
      if (!reveal || !view.split || view.split.t < reveal.hold || !soft(reveal)) drawGeodeBack(ctx, options);
      // the greater the find, the higher the stone lifts off the bench before it bursts
      if (beat && beat.lift && !reduced) {
        const late = view.split!.t - reveal!.hold;
        const k = late < 0 ? strained * strained * (3 - 2 * strained) : clamp(1 - late / 0.14, 0, 1);
        ctx.translate(0, -beat.lift * (stage.geode.r / 96) * k);
      }
      if (reveal && view.split) {
        strain.t = view.split.t;
        strain.hold = reveal.hold;
        strain.cracks = reveal.miss ? 1 : beatOf(reveal).cracks;
        strain.color = reveal.miss || (reveal.rarity === 'COMMON' && !reveal.golden && !reveal.radiant) ? '#FFFFFF' : revealColor(reveal);
        strain.glow = reveal.miss ? 0 : clamp(rankOf(reveal) * 0.4, 0, 1);
        if (reveal.rarity === 'MYTHIC' && !soft(reveal)) strain.glow = 0.35 + 1.3 * heart(beatOf(reveal).contact + strain.t * 1000);
        // glass and gold do not crack
        setStrain(soft(reveal) && reveal.hold > 0.1 ? null : strain);
      } else setStrain(null);
      if (lit) {
        ctx.save();
        ctx.globalAlpha *= revealMix;
        drawRevealRays(ctx, stage, lit, revealT, reduced);
        ctx.restore();
      }
      const left = reveal && view.split ? shellLeft(reveal, view.split.t) : 1;
      if (left > 0.01) {
        ctx.save();
        ctx.globalAlpha *= left;
        drawGeodeCore(ctx, options);
        drawGeodeFront(ctx, options);
        ctx.restore();
      }
      if (reveal && view.split && view.split.t < reveal.hold) paintFind('skin', ctx, stage, reveal, view.split.t, layout.width, reduced);
      if (!view.split) drawRuleShell(ctx, view, stage, options.spawnAge);
      if (!view.split) chips.drawMarks(ctx, view, stage, clock, options.spawnAge);
      ctx.restore();
      drawSeatFront(ctx, view, stage);
      if (reveal && view.split) {
        drawRevealFront(ctx, stage, reveal, view.split.t, clock, reduced);
        drawBreakFront(ctx, stage, reveal, view.split.t, geodeOpts.tier, !!layout.lean || view.feverActive, reduced, layout.width);
        drawFindShade(ctx, stage, reveal, view.split.t);
      }

      // everybody steps out of the way of the re-cut wheel
      const near = 1 - tuck;
      if (near > 0) {
        ctx.save();
        ctx.globalAlpha *= near;
        ctx.translate(-tuck * 30, 0);
        drawBuddyAt(view, 0); // (the helpers stand behind the rock: buddyStage.ts)
        ctx.restore();
      }

      // hammer and its smear
      const k = keysFor(view);
      const pose = hammerPose(view, k);
      lastGrip = pose;
      const visual = keysVisual!;
      const style = visual === 'cosmic' ? 'comet' : view.streak >= 5 ? 'gold' : 'white';
      const smearTime = style === 'comet' ? COMET_TIME : SMEAR_TIME;
      // a skin with a trail of its own replaces the smear and the after-images
      setSkinMood(view.streak, lastHitGrade, impactAge); // some skins answer to how you play
      const ownTrail = skinOwnsTrail();
      if (!ownTrail && view.swing && !view.swing.isAuto) {
        const t = view.swing.t;
        const sk = clamp((t - ANTICIPATION) / (1 - ANTICIPATION), 0, 1) ** 3;
        ctx.save();
        drawSmear(ctx, k, Math.max(0, sk - 0.72), sk, clamp(sk * 3, 0, 1), style, clock);
        ctx.restore();
      } else if (!ownTrail && impactAge < smearTime) {
        const p = impactAge / smearTime;
        ctx.save();
        drawSmear(ctx, k, (style === 'comet' ? 0 : 0.12) + p * 0.8, 1, 1 - p * p, style, clock);
        ctx.restore();
      }
      // after-images of the metal along the arc, while it is moving fast
      if (!ownTrail && !reduced && !view.recut) {
        let lead = -1;
        let fade = 0;
        if (view.swing && !view.swing.isAuto && view.swing.t > ANTICIPATION + 0.12) {
          lead = view.swing.t;
          fade = 1;
        } else if (!view.swing && impactAge < 0.08) {
          lead = 1;
          fade = 1 - impactAge / 0.08;
        }
        for (let j = 3; j >= 1 && lead > 0; j--) {
          const t = lead - j * 0.075;
          if (t <= ANTICIPATION) continue;
          const ghost = swingPose(k, swingFrom ?? k.rest, t);
          drawStageHammer(ctx, visual, {
            ...ghost, length: poseLength(k, ghost), electric: 0, ghost: true, alpha: (0.46 - j * 0.11) * fade,
          }, clock);
        }
      }
      setForged(forgeStep(view, view.equippedHammer));
      skinBench(k, !view.split);
      const long = poseLength(k, pose) * (1 - 0.32 * tuck) * (view.swing && !view.swing.isAuto ? 1 : benchGrow());
      const inHand = { ...pose, length: long, electric, alpha: near };
      const found = !!reveal && !!view.split && !reveal.miss && !view.recut && (rankOf(reveal) >= 1 || !!reveal.twin)
        && view.split.t > reveal.hold + beatOf(reveal).alone / 1000 - 0.06;
      const aside = stepAside(found && !!wornSkin(), !!view.swing, clock, reduced);
      if (near > 0) {
        if (aside) drawAside(ctx, visual, inHand, clock, stage, layout);
        else drawStageHammer(ctx, visual, inHand, clock);
      }
      if (near > 0) benchHeat(ctx, pose, long);
      // the worn skin's own burst where the head landed
      if (impactAge >= SKIN_ON_TOP && impactAge < SKIN_IMPACT && lastHitGrade !== 'MISS') skinImpact();
      // a breath before a Mythic there is only the outline of rock and hammer
      if (reveal && view.split && outlined(reveal, view.split.t, reduced)) {
        drawOutlines(
          ctx, stage, layout.width, geodeOpts, beatOf(reveal).lift * (stage.geode.r / 96), pose, stage.hammer.length, toolKey(visual),
          view.split.t - reveal.hold, paintTool,
        );
      }
      // nothing stands in front of the find
      if (reveal && view.split) {
        // the coins pass behind the find, and stay where they are while the camera moves
        ctx.save();
        ctx.setTransform(d, 0, 0, d, 0, 0);
        drawMegaHill(ctx, stage, layout);
        vfx.drawCoins(ctx);
        ctx.restore();
        drawHero(ctx, stage, reveal, view.split.t, clock, reduced);
        if (!layout.lean) drawBreakNear(ctx, stage, reveal, view.split.t, geodeOpts.tier, reduced);
      }
    }
    vfx.drawParticles(ctx);
    if (!taken && impactAge < SKIN_ON_TOP && lastHitGrade !== 'MISS') skinImpact();

    // instruments stay steady
    ctx.setTransform(d, 0, 0, d, 0, 0);
    drawMoodEdges(ctx, stage, layout, heat, flareAt(stepLight), feverMix, clock, reduced);
    if (!view.recut && !view.recutOffer && !taken) {
      drawTimingBar(ctx, stage.bar, view, d);
      // the find's name takes the resting meter's place, so it never hides the rock
      if (reveal && view.split) drawRevealPlate(ctx, stage, reveal, view.split.t, reduced);
    }

    // what stands on the stage beside the rock, words and pills: none of it is moved by the camera
    for (const l of layers) l.drawFront?.(ctx, view, stage, layout);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (reveal && view.split) drawRevealWords(ctx, reveal, view.split.t, spot, d, reduced);
    vfx.verdict.draw(ctx, stage, spot, subRow(), d, reduced);
    // the coins come out from behind the sum, so it can always be read
    if (taken || !reveal || !view.split) vfx.drawCoins(ctx);
    // and it has a row of its own, clear of the name on the plate below it
    if (!cutTells()) vfx.pay.draw(ctx, stage.geode.x, payFoot(), stage.geode.r, layout.width - 24, d, reduced);
    // one thing at a time in the news band: the grade, then the news
    if (!view.recut && !view.frenzy && !vfx.words && !vfx.verdict.up && !vfx.hushed && !vfx.headline.busy) {
      vfx.banner.draw(ctx, spot.x, spot.y, spot.maxWidth, spot.maxHeight, d, reduced);
    }
    vfx.drawText(ctx, spot.x, spot.y, spot.maxWidth, spot.maxHeight, layout.width, d);
    // the place plate steps out of the band while something is being said there
    const news = vfx.newsUp && !view.recut;
    if (news !== newsShown) {
      newsShown = news;
      shell?.toggleAttribute('data-news', news);
    }
    ctx.restore();
    // a quick player's swing is on its way already: better a little work now than all of it at the blow
    if (fresh > 0) fresh--;
    else if (!view.split && !view.recut && !taken) rehearsal.tick(view, geodeOpts, stage, layout, keysVisual!, reduced);
    pinDensity(0);
  }

  return {
    setLayout(l) {
      setStage(l);
      canvas.width = Math.round(l.width * l.dpr);
      canvas.height = Math.round(l.height * l.dpr);
      setSpriteRoom(canvas.width * canvas.height);
      sizeHeldRoom();
      repaintAll = true;
      ahead = null;
    },

    prepare(view) {
      current = view;
      fresh = 20;
      if (canvas.width < 2) return false;
      // a tip or a sheet may have been open when the title came up: its place is what counts now
      if (bgView.place === 0) bgView.place = view.selectedTier;
      ahead ??= planAhead();
      if (ahead.length > 0) {
        if (ahead[0]!()) ahead.shift();
        return false;
      }
      // the bench is ready; what the first break needs is painted for as long as the title stays
      pinDensity(layout.dpr);
      keysFor(view);
      rehearsal.tick(view, geodeOptions(view), stage, layout, keysVisual!, reduced, true);
      pinDensity(0);
      return rehearsal.done;
    },

    update(dt, view) {
      current = view;
      track(view, dt);
      const step = freeze > 0 ? dt * 0.22 : dt;
      clock += dt;
      shakeAge += step;
      punchAge += step;
      spinAge += step;
      impactAge += step;
      deniedAge += step;
      vfx.headline.calm = vfx.calm = reduced;
      vfx.hushed = paused;
      vfx.holdBanner = !!view.split || !!view.frenzy;
      if (reveal && view.split) {
        const life = (reveal.life = view.split.duration);
        // it comes back from the lens just before it leaves, or at once when a tap says so
        const home = life - 0.3 - (flown(reveal, life) ? FLIGHT_TIME : 0);
        reveal.settle = !great(reveal) ? 1 : clamp(reveal.settle + (view.split.t >= home ? dt / 0.28 : 0), 0, 1);
      }
      vfx.words = !!reveal && !!view.split && wordsUp(reveal, view.split.t);
      vfx.update(step, dt);
      for (const l of layers) l.update?.(step, view, stage);
      if (breaking && (!view.split || view.split.t >= (reveal?.hold ?? 0))) {
        const e = breaking;
        breaking = null;
        onBreak(scene, tamed(e));
      }
      if (view.split) revealT = view.split.t;
      const zoom = reduced ? 0 : breakZoom(view, reveal) * (layout.lean ? 0.6 : 1);
      // quick on the way in, gentle on the way out
      cam += (zoom - cam) * Math.min(1, dt * (zoom > cam ? 30 : 11));
      if (exit) {
        exit.t += dt;
        if (exit.t >= exit.life) exit = null;
      }
      revealMix = clamp(revealMix + (view.split ? dt * 30 : -dt * 6), 0, 1);
      // no fire burns in the room while a great find is on show
      const grand = !!view.split && !!reveal && !reveal.miss && rankOf(reveal) >= 2;
      const target = grand ? 0 : view.streak >= 8 ? 1 : view.streak >= 5 ? 0.65 : view.streak >= 3 ? 0.32 : 0;
      heat += clamp(target - heat, -dt * (grand ? 6 : 2), dt * 2.5);
      stepLight = grand ? 0 : Math.max(0, stepLight - dt);
      feverMix += clamp((view.feverActive ? 1 : 0) - feverMix, -dt * 2.5, dt * 3);
      if (view.feverActive ? gilded > GILD_STEPS : gold > 0) gold = clamp(gold + (view.feverActive ? dt / GOLD_IN : -dt / GOLD_OUT), 0, 1);
      boostLive = view.boostCracks > 0;
      chips.update(view, stage, clock, vfx, reduced);

      if (!paused) {
        if (deferred.length > 0) for (const e of deferred.splice(0, deferred.length)) apply(e);
        if (pendingSpawn) {
          if (pendingSpawn.id === view.geode.id) showSpawn(pendingSpawn);
          pendingSpawn = null;
        }
      }

      electric += clamp((view.streak >= 5 ? 1 : 0) - electric, -dt * 3, dt * 4);
      tuck += clamp((view.recut || view.phase === 'RECUT' ? 1 : 0) - tuck, -dt * 5, dt * 6.7);
      ambience(view, step);

      const restful = view.phase === 'IDLE' && !paused && !view.recutOffer && !view.swing && !view.split;
      if (!restful) {
        if (view.phase !== 'IDLE') lastActive = clock;
      } else if (clock - lastActive > IDLE_AFTER) {
        lastActive = clock;
        if (!reduced) {
          spinTurns = 1;
          spinDur = IDLE_TWIRL;
          spinAge = 0;
          idleTwirl = true;
          const h = headPoint(keysFor(view).rest, stage.hammer.length);
          vfx.emit('twinkle', h.x, h.y, { size: 14, life: 0.6, delay: 0.5, color: '#FFF3B0' });
        }
      }

      const pace = view.swing && !view.swing.isAuto && !reduced ? SWING_PACE : 1;
      if (freeze > 0) {
        const used = Math.min(dt, freeze);
        freeze -= used;
        return (dt - used) * pace;
      }
      return dt * pace;
    },

    render,

    handle(e, view) {
      current = view;
      for (const l of layers) l.handle?.(e, view, stage);
      switch (e.type) {
        case 'swing':
          if (!e.isAuto) {
            lastActive = lastPlayed = clock;
            swingFrom = lastGrip && { ...lastGrip }; // with its size, should a twirl or a bounce be cut short
            if (spinDur > 0) spinDur = 0;
            idleTwirl = false;
            impactAge = 99;
            vfx.banner.struck();
          }
          return;
        case 'impact':
          impactGrade = e.grade;
          if (!e.isAuto) lastHitGrade = e.grade;
          if (!e.isAuto) {
            impactAge = 0;
            blowAt = e.grade === 'MISS' ? -99 : clock;
            blowTint = e.grade === 'GOOD' ? '#FFFFFF' : GRADE_COLOR[e.grade];
            cometTrail(view);
          }
          starShare = e.isAuto ? 1 : commonShare(wornSkin());
          onImpact(scene, e);
          starShare = 1;
          return;
        case 'split':
          scene.last.auto = e.result.isAuto;
          scene.last.fever = e.result.fever;
          scene.last.golden = view.geode.isGolden;
          if (!e.result.isAuto) setSkinTint(getCrystal(e.result.crystalId).color);
          stagedFor(e.result);
          reveal = {
            rarity: e.result.rarity,
            golden: view.geode.isGolden,
            miss: e.result.grade === 'MISS' || e.result.isAuto,
            hold: splitHold(e.result.rarity, view.geode.isGolden, e.result.isAuto, e.result.fever, !!e.result.jumpedFrom, e.result.radiant, e.result.isMega),
            seed: view.geode.seed,
            crystal: getCrystal(e.result.crystalId),
            twin: e.result.twinCrystalId ? getCrystal(e.result.twinCrystalId) : null,
            style: e.result.look.breakStyle,
            from: e.result.fever || e.result.isAuto ? null : e.result.jumpedFrom,
            quality: e.result.quality,
            grams: e.result.size,
            best: e.result.isBest,
            isNew: e.result.isNewCrystal,
            newTwin: e.result.isNewTwin,
            collected: e.result.collected ?? 0,
            mirror: e.result.look.mirror,
            tilt: e.result.look.tilt,
            radiant: e.result.radiant,
            newRadiant: e.result.isNewRadiant,
            life: e.result.showTime,
            settle: 0,
            rock: geodeOpts,
            mega: e.result.isMega && !e.result.isAuto && !e.result.fever,
          };
          scene.last.wait = payAt(reveal, e.result.fever);
          scene.last.twin = reveal.twin && !reveal.miss ? [reveal.crystal.rarity, reveal.twin.rarity] : null;
          scene.last.mega = reveal.mega;
          revealT = 0;
          breaking = e;
          // the lamp goes down while the shell of a great one strains; the next rock brings it back
          if (!reveal.miss && !e.result.fever && rankOf(reveal) >= 2) dim(reveal.rarity === 'MYTHIC' ? 0.3 : 0.45, reveal.rarity === 'MYTHIC' ? 250 : 340);
          if (reveal.radiant && !reveal.miss && !e.result.fever) showPrism(reveal.hold + beatOf(reveal).contact / 1000, reveal.life, layout.safeBottom, reduced);
          return;
        case 'spawn':
          // geodeOpts still describes the rock that is leaving
          if (wasOpen && reveal && !paused) {
            exit = { o: { ...geodeOpts }, crystal: reveal.miss || flown(reveal, view.split?.t ?? reveal.life) ? null : reveal.crystal, t: 0, life: 0.3 };
          }
          wasOpen = false;
          vfx.verdict.clear();
          vfx.pay.hurry();
          impactGrade = null;
          traitTimer = 0.6;
          scene.note = '';
          celebrate(scene, e);
          if (paused) pendingSpawn = e.geode;
          else showSpawn(e.geode);
          return;
        case 'denied':
          deniedAge = 0;
          return;
        case 'buddy-chip': {
          // handled here rather than as a celebration: it is quiet and leaves idle time alone
          const slot = chips.strike(e.chips, view.buddyCount, clock);
          struck[slot] = clock + APPROACH;
          return;
        }
        case 'reset':
          vfx.clear();
          deferred.length = 0;
          pendingSpawn = null;
          scene.note = '';
          impactAge = deniedAge = 99;
          blowAt = -99;
          struck.fill(-99);
          chips.reset();
          poked.fill(-99);
          cheered.fill(-99);
          spinDur = 0;
          shakeAge = SHAKE_TIME;
          freeze = 0;
          roomLag = 0;
          held = 'none';
          gold = 0;
          impactGrade = null;
          reveal = null;
          breaking = null;
          exit = null;
          cam = 0;
          wasOpen = false;
          revealMix = heat = stepLight = feverMix = 0;
          punchAge = 9;
          return;
        default:
          break;
      }
      if (e.type === 'skills-reset') {
        // nothing left to announce about skills that were just handed back
        for (let i = deferred.length - 1; i >= 0; i--) if (deferred[i]!.type === 'skill-learned') deferred.splice(i, 1);
        vfx.banner.drop('skill');
        return;
      }
      if (paused && DEFERRABLE.has(e.type)) {
        if (deferred.length >= DEFER_MAX) deferred.shift();
        deferred.push(e);
        return;
      }
      apply(e);
    },

    pointer(x, y, view): SecretId | 'critter' | 'block' | null {
      current = view;
      lastActive = clock;
      // While the re-cut dial spins, every tap belongs to the dial.
      if (view.phase === 'RECUT' || view.phase === 'OFFLINE_CLAIM') return null;
      for (const l of layers) {
        const taken = l.pointer?.(x, y, view, stage);
        if (taken) return taken;
      }
      // front-most buddy first
      for (let i = Math.min(view.buddyCount, stage.buddies.length) - 1; i >= 0; i--) {
        const b = stage.buddies[i]!;
        if (Math.hypot(x - b.x, y - (b.y - b.size * 0.5)) <= Math.max(24, b.size * 0.58)) {
          pokeFx(scene, 'chisel', i);
          return 'chisel';
        }
      }
      bgView.era = view.era;
      bgView.place = view.selectedTier;
      bgView.feverActive = view.feverActive;
      const id = bg.hitTest(x, y, stage, bgView);
      if (id) {
        if (!bg.poke(id, bgView.time)) pokeFx(scene, id);
      }
      return id;
    },

    toRock: (x, y) => ({ u: (x - stage.geode.x) / stage.geode.r, v: (y - stage.geode.y) / stage.geode.r }),

    onPickup(fn) {
      pickup = fn;
    },

    particleCount: () => vfx.count(),

    words() {
      const out: WordBox[] = [];
      const view = current;
      if (!view) return out;
      vfx.verdict.list(out, stage, spot, subRow());
      const t = view.split?.t ?? 0;
      const word = reveal && view.split ? wordNow(reveal, t) : null;
      if (word) {
        const b = wordBox(word, layout.dpr, spot.maxWidth);
        out.push({ text: b.text, x: spot.x - b.w / 2, y: spot.y - b.h / 2, w: b.w, h: b.h });
      }
      const plate = reveal && view.split ? plateBox(stage, reveal, t) : null;
      if (plate) out.push(plate);
      cutWords(out, stage);
      const sum = cutTells() ? null : vfx.pay.box(stage.geode.x, payFoot(), stage.geode.r);
      if (sum) out.push(sum);
      // passing news and ribbons keep to the band
      const news = vfx.words || vfx.verdict.up || vfx.hushed ? null : vfx.headline.text ?? vfx.banner.text;
      if (news) out.push({ text: news, ...stage.news });
      return out;
    },
  };
}
