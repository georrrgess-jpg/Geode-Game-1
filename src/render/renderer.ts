/**
 * CanvasRenderer facade. Layers: background, geode back, crystal core, geode front/split, chip marks,
 * buddies, hammer, right-hand buddy, bonus tag, sweep meter or re-cut dial, particles, coins, then
 * the one headline.
 */
import { getCrystal } from '../data/catalog';
import { hammerVisual } from '../game/balance';
import { drawRecutDial, drawTimingBar } from '../game/timingBar';
import { computeStage, type Stage } from '../shared/layout';
import type {
  ActiveGeode, BackgroundView, BuddyDrawOptions, GameEvent, GeodeDrawOptions, HammerVisual, HitGrade, Layout,
  Renderer, RenderView, SecretId,
} from '../shared/types';
import { createBackground } from './background';
import { BuddyChips, APPROACH } from './bgChips';
import { drawBuddy } from './buddyArt';
import {
  celebrate, flourish, headlineSpot, onImpact, onPayout, onSplit, pokeFx, type Scene,
} from './fxCelebrations';
import { clamp, lerp, rand } from './fxMath';
import { drawGeodeBack, drawGeodeCore, drawGeodeFront } from './geodeRenderer';
import { drawHammer, hammerDesign } from './hammerRenderer';
import {
  COMET_TIME, drawSmear, headPoint, poseLength, RECOIL_TIME, recoilPose, SMEAR_TIME, swingKeys, swingPose, twirl,
  type Grip, type Posed, type SwingKeys,
} from './hammerSwing';
import { Vfx } from './vfx';

const IDLE_AFTER = 10;
const IDLE_TWIRL = 1.15;
const RAIN_EVERY = 0.09;
const BLAZE_EVERY = 0.16;
const SHIMMER_EVERY = 0.4;
const SHAKE_TIME = 0.26;
const DEFER_MAX = 12;
/** With no tap for this long the buddies are working alone, and spawns stay quiet. */
const AWAY_AFTER = 6;
/** Extra room the resting hammer head leaves under the lamp, so the bulb stays in view. */
const LAMP_CLEARANCE = 30;

/** Events usually raised from a sheet or modal; they play once it closes. */
const DEFERRABLE: ReadonlySet<GameEvent['type']> = new Set<GameEvent['type']>([
  'hammer-evolve', 'buy-hammer', 'equip-hammer', 'unlock-tier', 'select-tier', 'shelf-claim', 'prestige', 'payout',
  'upgrade', 'milestone', 'level-up', 'level-reward', 'goal-done', 'goal-claimed', 'chest-ready', 'chest-opened',
  'daily-claimed', 'boost-start',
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
  let spot = headlineSpot(stage, layout.width);
  let pickup: (kind: 'coin' | 'gem') => void = () => {};
  vfx.onArrive = (kind) => pickup(kind);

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
  let shakeAmp = 0;
  let shakeAge = SHAKE_TIME;
  let spinAge = 0;
  let spinDur = 0;
  let spinTurns = 0;
  let idleTwirl = false;
  let impactAge = 99;
  let deniedAge = 99;
  let electric = 0;
  let tuck = 0;
  let rainTimer = 0;
  let blazeTimer = 0;
  let shimmerTimer = 0;
  let swingFrom: Grip | null = null;
  const chips = new BuddyChips();
  let impactGrade: HitGrade | null = null;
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
  const bgView: BackgroundView = { era: 0, time: 0, feverActive: false };
  let keys: SwingKeys | null = null;
  let keysVisual: HammerVisual | null = null;

  const setStage = (l: Layout): void => {
    layout = l;
    stage = computeStage(l);
    spot = headlineSpot(stage, l.width);
    keys = null;
    lastGrip = null;
  };

  const visualOf = (view: RenderView) => hammerVisual(view.hammerLevel, view.equippedHammer);
  const keysFor = (view: RenderView): SwingKeys => {
    const visual = visualOf(view);
    if (!keys || visual !== keysVisual) {
      keysVisual = visual;
      const lamp = { ...stage.lamp, y: stage.lamp.y + LAMP_CLEARANCE };
      keys = swingKeys({ ...stage, lamp }, hammerDesign(visual).face / 100, layout.width);
    }
    return keys;
  };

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
    return pose;
  }

  const scene: Scene = {
    vfx,
    get stage() { return stage; },
    get layout() { return layout; },
    get reduced() { return reduced; },
    get tier() { return current?.geode.tier ?? 1; },
    get boost() { return boostLive; },
    last: { auto: false, fever: false, golden: false },
    note: '',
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
  };

  /** Golden stardust left hanging along the Cosmic Breaker's arc. */
  function cometTrail(view: RenderView): void {
    if (visualOf(view) !== 'cosmic') return;
    const k = keysFor(view);
    const n = reduced ? 4 : 12;
    for (let i = 0; i < n; i++) {
      const g = swingPose(k, k.rest, 0.36 + 0.64 * (i / n));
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
    if (e.type === 'payout') onPayout(scene, e);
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

  function geodeOptions(view: RenderView): GeodeDrawOptions {
    const g = view.geode;
    const o = geodeOpts;
    o.x = stage.geode.x;
    o.y = stage.geode.y;
    o.r = stage.geode.r;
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
    o.splitAge = view.split?.t ?? null;
    o.grade = view.split?.result.grade ?? impactGrade ?? view.lastGrade;
    o.fever = view.feverActive;
    o.rarity = g.rarity;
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
    buddy.strikeAge = since(struck[i]!);
    buddy.pokeAge = since(poked[i]!);
    buddy.cheerAge = since(cheered[i]!);
    ctx.save();
    ctx.translate(0, -Math.sin(Math.PI * dash) * b.size * 0.22);
    drawBuddy(ctx, buddy);
    ctx.restore();
  }

  /** Reduced motion keeps buddies on their spot; the chips and marks still tell the story. */
  const reducedPose = (dash: number): number => (reduced ? 0 : dash);

  function worldTransform(ox: number, oy: number, mag: number): void {
    const d = layout.dpr;
    if (mag <= 0.05) {
      ctx.setTransform(d, 0, 0, d, 0, 0);
      return;
    }
    // zoom slightly so a shaken frame never shows its edges
    const s = 1 + (2.2 * mag) / layout.width;
    const cx = layout.width / 2;
    const cy = layout.height / 2;
    ctx.setTransform(d * s, 0, 0, d * s, d * (cx - cx * s + ox), d * (cy - cy * s + oy));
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

  return {
    setLayout(l) {
      setStage(l);
      canvas.width = Math.round(l.width * l.dpr);
      canvas.height = Math.round(l.height * l.dpr);
    },

    update(dt, view) {
      current = view;
      track(view, dt);
      const step = freeze > 0 ? dt * 0.12 : dt;
      clock += dt;
      shakeAge += step;
      spinAge += step;
      impactAge += step;
      deniedAge += step;
      vfx.update(step);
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
      tuck += clamp((view.recut || view.phase === 'RECUT' ? 1 : 0) - tuck, -dt * 4, dt * 4);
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

      if (freeze > 0) {
        const used = Math.min(dt, freeze);
        freeze -= used;
        return dt - used;
      }
      return dt;
    },

    render(view) {
      current = view;
      const d = layout.dpr;
      const mag = shakeAge < SHAKE_TIME ? shakeAmp * (1 - shakeAge / SHAKE_TIME) : 0;
      const ox = Math.sin(clock * 91) * mag * 0.85;
      const oy = Math.cos(clock * 77) * mag * 0.85;

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      worldTransform(ox, oy, mag);
      bgView.era = view.era;
      bgView.time = view.time;
      bgView.feverActive = view.feverActive;
      bg.draw(ctx, stage, bgView, layout);
      vfx.drawRays(ctx);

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
        ctx.scale(1 + 0.025 * t, 1 - 0.035 * t);
        ctx.translate(-stage.geode.x, -stage.benchY);
      }
      const options = geodeOptions(view);
      drawGeodeBack(ctx, options);
      drawGeodeCore(ctx, options);
      drawGeodeFront(ctx, options);
      if (!view.split) chips.drawMarks(ctx, view, stage, clock, options.spawnAge);
      ctx.restore();

      drawBuddyAt(view, 0);
      drawBuddyAt(view, 2);

      // hammer and its smear
      const k = keysFor(view);
      const pose = hammerPose(view, k);
      lastGrip = pose;
      const visual = keysVisual!;
      const style = visual === 'cosmic' ? 'comet' : view.streak >= 5 ? 'gold' : 'white';
      const smearTime = style === 'comet' ? COMET_TIME : SMEAR_TIME;
      if (view.swing && !view.swing.isAuto) {
        const t = view.swing.t;
        const sk = clamp((t - 0.36) / 0.64, 0, 1) ** 3;
        ctx.save();
        drawSmear(ctx, k, Math.max(0, sk - 0.72), sk, clamp(sk * 3, 0, 1), style, clock);
        ctx.restore();
      } else if (impactAge < smearTime) {
        const p = impactAge / smearTime;
        ctx.save();
        drawSmear(ctx, k, (style === 'comet' ? 0 : 0.12) + p * 0.8, 1, 1 - p * p, style, clock);
        ctx.restore();
      }
      drawHammer(ctx, visual, { ...pose, length: poseLength(k, pose) * (1 - 0.32 * tuck), electric }, clock);
      // the right-hand helper stands in front of the resting handle
      drawBuddyAt(view, 1);
      if (!view.recut && !view.recutOffer) chips.drawTag(ctx, view, stage, clock);

      // instruments stay steady
      ctx.setTransform(d, 0, 0, d, 0, 0);
      if (view.recut) drawRecutDial(ctx, stage.dial, view, d, stage.y + stage.h);
      else if (!view.recutOffer) drawTimingBar(ctx, stage.bar, view, d);

      worldTransform(ox, oy, mag);
      vfx.drawParticles(ctx);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      vfx.drawFlash(ctx, layout.width, layout.height);
      vfx.drawCoins(ctx);
      vfx.drawText(ctx, spot.x, spot.y, spot.maxWidth, layout.width, d);
    },

    handle(e, view) {
      current = view;
      switch (e.type) {
        case 'swing':
          if (!e.isAuto) {
            lastActive = lastPlayed = clock;
            swingFrom = lastGrip ? { x: lastGrip.x, y: lastGrip.y, angle: lastGrip.angle } : null;
            if (spinDur > 0) spinDur = 0;
            idleTwirl = false;
            impactAge = 99;
          }
          return;
        case 'impact':
          impactGrade = e.grade;
          if (!e.isAuto) {
            impactAge = 0;
            cometTrail(view);
          }
          onImpact(scene, e);
          return;
        case 'split':
          scene.last.auto = e.result.isAuto;
          scene.last.fever = e.result.fever;
          scene.last.golden = view.geode.isGolden;
          onSplit(scene, e);
          return;
        case 'spawn':
          impactGrade = null;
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
          struck.fill(-99);
          chips.reset();
          poked.fill(-99);
          cheered.fill(-99);
          spinDur = 0;
          shakeAge = SHAKE_TIME;
          freeze = 0;
          impactGrade = null;
          return;
        default:
          break;
      }
      if (paused && DEFERRABLE.has(e.type)) {
        if (deferred.length >= DEFER_MAX) deferred.shift();
        deferred.push(e);
        return;
      }
      apply(e);
    },

    pointer(x, y, view): SecretId | null {
      current = view;
      lastActive = clock;
      // While the re-cut dial spins, every tap belongs to the dial.
      if (view.phase === 'RECUT' || view.phase === 'OFFLINE_CLAIM') return null;
      // front-most buddy first
      for (let i = Math.min(view.buddyCount, stage.buddies.length) - 1; i >= 0; i--) {
        const b = stage.buddies[i]!;
        if (Math.hypot(x - b.x, y - (b.y - b.size * 0.5)) <= Math.max(24, b.size * 0.58)) {
          pokeFx(scene, 'chisel', i);
          return 'chisel';
        }
      }
      bgView.era = view.era;
      bgView.time = view.time;
      bgView.feverActive = view.feverActive;
      const id = bg.hitTest(x, y, stage, bgView);
      if (id) {
        bg.poke(id, view.time);
        pokeFx(scene, id);
      }
      return id;
    },

    onPickup(fn) {
      pickup = fn;
    },

    particleCount: () => vfx.count(),
  };
}
