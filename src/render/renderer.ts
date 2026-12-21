/**
 * CanvasRenderer facade. Layers: background, geode back, crystal core, geode front/split,
 * auto-chisel, hammer, timing bar or re-cut dial, particles, floating text and banners.
 */
import { getCrystal } from '../data/catalog';
import { hammerVisual } from '../game/balance';
import { drawRecutDial, drawTimingBar } from '../game/timingBar';
import { computeStage, RAIL_WIDTH, type Stage } from '../shared/layout';
import type {
  GameEvent, GeodeDrawOptions, HitGrade, Layout, Renderer, RenderView, SecretId,
} from '../shared/types';
import { createBackground } from './background';
import { celebrate, onImpact, onPayout, onSplit, pokeFx, textLanes, type Scene } from './fxCelebrations';
import { clamp, lerp, rand } from './fxMath';
import { drawGeodeBack, drawGeodeCore, drawGeodeFront } from './geodeRenderer';
import { CHISEL_JIG_TIME, drawChisel } from './hammerChisel';
import { drawHammer, hammerDesign } from './hammerRenderer';
import {
  COMET_TIME, drawSmear, headPoint, RECOIL_TIME, recoilPose, SMEAR_TIME, swingKeys, swingPose, twirl,
  type Grip, type Posed, type SwingKeys,
} from './hammerSwing';
import { Vfx } from './vfx';

const IDLE_AFTER = 10;
const IDLE_TWIRL = 1.15;
const RAIN_EVERY = 0.075;
const SHAKE_TIME = 0.26;
const DEFER_MAX = 8;
/** How far the HUD rail (Shelf, Shop, Prestige) reaches below the stage top. */
const RAIL_HEIGHT = 204;

/** Events that are usually raised from a drawer or modal; they play once it closes. */
const DEFERRABLE: ReadonlySet<GameEvent['type']> = new Set<GameEvent['type']>([
  'hammer-evolve', 'buy-hammer', 'equip-hammer', 'unlock-tier', 'select-tier', 'shelf-claim', 'prestige', 'payout',
]);

export function createRenderer(canvas: HTMLCanvasElement): Renderer {
  const ctx = canvas.getContext('2d')!;
  const bg = createBackground();
  const vfx = new Vfx();
  let layout: Layout = {
    width: 360, height: 640, dpr: 1, safeTop: 60, safeBottom: 190,
    coinTarget: { x: 60, y: 24 }, gemTarget: { x: 180, y: 24 },
  };
  let stage: Stage = computeStage(layout);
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
  let freeze = 0;
  let shakeAmp = 0;
  let shakeAge = SHAKE_TIME;
  let spinAge = 0;
  let spinDur = 0;
  let spinTurns = 0;
  let idleTwirl = false;
  let impactAge = 99;
  let chiselRecoil = 99;
  let chiselJig = 99;
  let deniedAge = 99;
  let electric = 0;
  let tuck = 0;
  let rainTimer = 0;
  let swingFrom: Grip | null = null;
  let autoSwing = false;
  let lastSplitAuto = false;
  let impactGrade: HitGrade | null = null;
  let lastViewTime = -1;
  let lastPhaseTime = -1;
  let lastPhase = '';
  let stalled = 0;
  let paused = false;
  let lastGrip: Posed | null = null;
  const deferred: GameEvent[] = [];
  let current: RenderView | null = null;

  const setStage = (l: Layout): void => {
    layout = l;
    stage = computeStage(l);
    lastGrip = null;
  };

  const visualOf = (view: RenderView) => hammerVisual(view.hammerLevel, view.equippedHammer);
  const keysFor = (view: RenderView): SwingKeys =>
    swingKeys(stage, hammerDesign(visualOf(view)).face / 100, layout.width);

  /** Where the hammer is right now. */
  function hammerPose(view: RenderView, keys: SwingKeys): Posed {
    let pose: Posed;
    const swinging = view.swing !== null && !view.swing.isAuto;
    if (swinging) {
      pose = swingPose(keys, swingFrom ?? keys.rest, view.swing!.t);
    } else if (impactAge < RECOIL_TIME) {
      pose = recoilPose(keys, impactAge);
    } else {
      const bob = reduced ? 0 : 1;
      pose = {
        x: keys.rest.x,
        y: keys.rest.y + Math.sin(clock * 2.1) * keys.length * 0.018 * bob,
        angle: keys.rest.angle + Math.sin(clock * 1.55) * 0.03 * bob,
        squash: 1,
      };
    }
    if (!swinging && spinDur > 0 && spinAge < spinDur) pose = twirl(keys, pose, spinAge / spinDur, spinTurns);
    if (tuck > 0.001) {
      // shrink and lift into the top corner so the re-cut dial has the stage
      pose = {
        ...pose,
        x: lerp(pose.x, keys.rest.x - keys.length * 0.04, tuck),
        y: lerp(pose.y, stage.geode.y - stage.geode.r * 0.12, tuck),
        angle: lerp(pose.angle, 0.05, tuck),
      };
    }
    if (deniedAge < 0.4) pose = { ...pose, angle: pose.angle + Math.sin(deniedAge * 42) * 0.13 * (1 - deniedAge / 0.4) };
    return pose;
  }

  const scene: Scene = {
    vfx,
    get stage() { return stage; },
    get layout() { return layout; },
    get reduced() { return reduced; },
    get tier() { return current?.geode.tier ?? 1; },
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
    jigChisel() {
      chiselJig = 0;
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
    const keys = keysFor(view);
    const n = reduced ? 4 : 12;
    for (let i = 0; i < n; i++) {
      const g = swingPose(keys, keys.rest, 0.36 + 0.64 * (i / n));
      const h = headPoint(g, keys.length, 0.8 + rand(-0.16, 0.2));
      vfx.emit(i % 3 === 0 ? 'twinkle' : 'mote', h.x, h.y, {
        vx: rand(-25, 25), vy: rand(-10, 45), size: i % 3 === 0 ? rand(7, 12) : rand(3, 5.5),
        life: 0.3 + 0.4 * (i / n), color: i % 2 ? '#FFD24A' : '#FFF2A8',
      });
    }
  }

  function apply(e: GameEvent): void {
    if (e.type === 'payout') onPayout(scene, e, lastSplitAuto);
    else celebrate(scene, e);
    if (e.type !== 'payout') lastActive = clock;
  }

  function track(view: RenderView, dt: number): void {
    // The engine freezes phaseTime while paused (drawer or modal open).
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
    return {
      x: stage.geode.x,
      y: stage.geode.y,
      r: stage.geode.r,
      tier: g.tier,
      stars: g.stars,
      seed: g.seed,
      crystal: getCrystal(g.crystalId),
      time: view.time,
      spawnAge: Math.max(0, view.time - g.spawnedAt),
      teaser: g.isTeaser ? g.rarity : null,
      hitsDone: g.hitsDone,
      hitsNeeded: g.hitsNeeded,
      hitAge: view.hitAge,
      splitAge: view.split?.t ?? null,
      grade: view.split?.result.grade ?? impactGrade ?? view.lastGrade,
      fever: view.feverActive,
    };
  }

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
      chiselRecoil += step;
      chiselJig += step;
      deniedAge += step;
      vfx.update(step);

      if (!paused && deferred.length > 0) {
        for (const e of deferred.splice(0, deferred.length)) apply(e);
      }

      const hot = view.streak >= 5 ? 1 : 0;
      electric += clamp(hot - electric, -dt * 3, dt * 4);
      tuck += clamp((view.recut || view.phase === 'RECUT' ? 1 : 0) - tuck, -dt * 4, dt * 4);

      if (view.feverActive && !paused && !reduced) {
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
      } else {
        rainTimer = 0;
      }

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

      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      worldTransform(ox, oy, mag);
      bg.draw(ctx, stage, { era: view.era, time: view.time, feverActive: view.feverActive }, layout);
      vfx.drawRays(ctx);

      // geode (wiggles along with the idle twirl)
      ctx.save();
      if (idleTwirl && spinAge < spinDur && !view.split) {
        const p = spinAge / spinDur;
        ctx.translate(stage.geode.x, stage.benchY);
        ctx.rotate(Math.sin(p * Math.PI * 6) * 0.055 * Math.sin(p * Math.PI));
        ctx.translate(-stage.geode.x, -stage.benchY);
      }
      const options = geodeOptions(view);
      drawGeodeBack(ctx, options);
      drawGeodeCore(ctx, options);
      drawGeodeFront(ctx, options);
      ctx.restore();

      if (view.chiselLevel >= 1) {
        ctx.save();
        drawChisel(ctx, {
          x: stage.chisel.x,
          y: stage.chisel.y,
          size: stage.chisel.size,
          time: clock,
          level: view.chiselLevel,
          progress: view.chiselProgress,
          strike: view.swing?.isAuto ? view.swing.t : null,
          recoil: chiselRecoil < 1 ? chiselRecoil : null,
          jig: chiselJig < CHISEL_JIG_TIME ? chiselJig : null,
        });
        ctx.restore();
      }

      // hammer and its smear
      const keys = keysFor(view);
      const pose = hammerPose(view, keys);
      lastGrip = pose;
      const visual = visualOf(view);
      const style = visual === 'cosmic' ? 'comet' : view.streak >= 5 ? 'gold' : 'white';
      ctx.save();
      if (view.swing && !view.swing.isAuto) {
        const t = view.swing.t;
        const k = clamp((t - 0.36) / 0.64, 0, 1) ** 3;
        drawSmear(ctx, keys, Math.max(0, k - 0.72), k, clamp(k * 3, 0, 1), style, clock);
      } else if (impactAge < (style === 'comet' ? COMET_TIME : SMEAR_TIME) && !autoSwing) {
        const p = impactAge / (style === 'comet' ? COMET_TIME : SMEAR_TIME);
        drawSmear(ctx, keys, (style === 'comet' ? 0 : 0.12) + p * 0.8, 1, 1 - p * p, style, clock);
      }
      ctx.restore();
      drawHammer(ctx, visual, { ...pose, length: keys.length * (1 - 0.32 * tuck), electric }, clock);

      // UI instruments stay steady
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.save();
      if (view.recut) drawRecutDial(ctx, stage.dial, view);
      else if (!view.recutOffer) drawTimingBar(ctx, stage.bar, view);
      ctx.restore();

      worldTransform(ox, oy, mag);
      vfx.drawParticles(ctx);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      const bounds = {
        width: layout.width,
        height: layout.height,
        // below the payout text where there is room, never over the timing bar
      bannerY: Math.min(Math.max(stage.geode.y + stage.geode.r * 0.5, textLanes(stage).bonus + 48), stage.bar.y - 36),
        railWidth: RAIL_WIDTH,
        railBottom: stage.y + RAIL_HEIGHT,
      };
      vfx.drawFlash(ctx, bounds);
      vfx.drawCoins(ctx);
      vfx.drawText(ctx, bounds);
    },

    handle(e, view) {
      current = view;
      switch (e.type) {
        case 'swing':
          autoSwing = e.isAuto;
          if (!e.isAuto) {
            lastActive = clock;
            swingFrom = lastGrip ? { x: lastGrip.x, y: lastGrip.y, angle: lastGrip.angle } : null;
            if (spinDur > 0) spinDur = 0;
            idleTwirl = false;
            impactAge = 99;
          }
          return;
        case 'impact':
          impactGrade = e.grade;
          if (e.isAuto) chiselRecoil = 0;
          else {
            impactAge = 0;
            autoSwing = false;
            cometTrail(view);
          }
          onImpact(scene, e);
          return;
        case 'split':
          lastSplitAuto = e.result.isAuto;
          onSplit(scene, e);
          return;
        case 'spawn':
          impactGrade = null;
          celebrate(scene, e);
          return;
        case 'denied':
          deniedAge = 0;
          return;
        case 'reset':
          vfx.clear();
          deferred.length = 0;
          impactAge = chiselRecoil = chiselJig = deniedAge = 99;
          spinDur = 0;
          shakeAge = SHAKE_TIME;
          freeze = 0;
          impactGrade = null;
          return;
        case 'recut-result':
          lastSplitAuto = false;
          break;
        default:
          break;
      }
      if (paused && DEFERRABLE.has(e.type)) {
        if (deferred.length < DEFER_MAX) deferred.push(e);
        return;
      }
      if (e.type === 'payout' && e.source !== 'crack') lastSplitAuto = false;
      apply(e);
    },

    pointer(x, y, view): SecretId | null {
      current = view;
      lastActive = clock;
      // While the re-cut dial spins, every tap belongs to the dial.
      if (view.phase === 'RECUT' || view.phase === 'OFFLINE_CLAIM') return null;
      let id: SecretId | null = null;
      const c = stage.chisel;
      if (view.chiselLevel >= 1 && Math.hypot(x - c.x, y - (c.y - c.size * 0.5)) <= Math.max(24, c.size * 0.58)) {
        id = 'chisel';
      } else {
        const bgView = { era: view.era, time: view.time, feverActive: view.feverActive };
        id = bg.hitTest(x, y, stage, bgView);
        if (id) bg.poke(id, view.time);
      }
      if (id) pokeFx(scene, id);
      return id;
    },

    onPickup(fn) {
      pickup = fn;
    },

    particleCount: () => vfx.count(),
  };
}
