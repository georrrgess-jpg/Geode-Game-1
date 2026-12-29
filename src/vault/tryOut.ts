/**
 * The try-out on the stage of the hammer room: three blows on a small rock with the skin's own trail and burst, or
 * with the bare hammer, for what the player has as for what is still missing. It paints on the stage's own canvas.
 */
import { clamp, easeOutBack, easeOutCubic, lerp } from '../render/fxMath';
import { drawGeodePreview } from '../render/geodeRenderer';
import { hammerDesign, type HammerPose } from '../render/hammerRenderer';
import type { HammerVisual } from '../shared/types';
import { reducedMotion, type UiContext } from '../ui/dom';
import { drawSkinImpact, drawStageHammer, setWornSkin, wornSkin } from './skinArt';
import { additive, bolt, rays, ring, setSkinStars, soft } from './skinFx';
import { skinModule } from './skins';
import { ready, tellMood } from './skins/_kit';
import { starsOf } from './stars';
import { BLOWS, EDGE, fitSwing, gripX, gripY, LONG, QUICK, SHORT, STONE, STONE_X, STONE_Y, swingAt, type Fit, type Moment } from './tryFit';

const FADE = 0.14;

export interface TryOut {
  /** What is tried: a skin over this hammer, or the hammer itself. */
  show(id: string | null, visual: HammerVisual): void;
  /** One frame of it, while `playing`. */
  paint(c: CanvasRenderingContext2D, time: number, w: number, h: number): void;
  /** `quick`: one blow instead of three. Resolves when it is over, or was cut short. */
  play(quick: boolean): Promise<void>;
  readonly playing: boolean;
  stop(): void;
}

type Stand = (c: CanvasRenderingContext2D, time: number, w: number, h: number) => void;

/** `stand` draws what it fades out of, and back into. */
export function createTryOut(ui: UiContext, stand: Stand): TryOut {
  const { engine, sound } = ui;
  const mood = tellMood();
  let id: string | null = null;
  let visual: HammerVisual = 'wood';
  let stars = 0;
  /** Where the swing fits on the stage; worked out once for a skin, a stage and a kind of swing. */
  let room: Fit | null = null;
  let roomW = 0;
  let roomH = 0;
  const now: Moment = { angle: 0, squash: 1, stretch: 1, flash: 0, lift: 0, n: 0 };
  /** -1: it stands. Otherwise the seconds since the try began. */
  let at = -1;
  let last = 0;
  let quick = false;
  let landed = 0;
  let over: (() => void) | null = null;
  const pose: HammerPose = { x: 0, y: 0, angle: 0, length: 100, squash: 1, electric: 0, alpha: 1, flash: 0, stretch: 1 };

  function finish(): void {
    at = -1;
    const done = over;
    over = null;
    done?.();
  }

  function cracks(c: CanvasRenderingContext2D, x: number, y: number, r: number, n: number): void {
    for (let i = 0; i < n * 2; i++) {
      const a = 0.5 + i * 0.9;
      bolt(c, x + r * 0.45, y - r * 0.4, x - Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.62, 11 + i * 7, r * 0.05, '#ffb62e', 0.85);
    }
  }

  /** Light and sparks may fly over the edge of the stage: they fade out there and are never cut. */
  let sides: CanvasGradient[] = [];
  let sidesFor = '';
  function softEdges(c: CanvasRenderingContext2D, w: number, h: number): void {
    const key = `${w} ${h}`;
    if (sidesFor !== key) {
      sidesFor = key;
      sides = ([[0, 0, EDGE, 0], [w, 0, w - EDGE, 0], [0, 0, 0, EDGE], [0, h, 0, h - EDGE]] as const).map(([x0, y0, x1, y1]) => {
        const g = c.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, '#000');
        g.addColorStop(1, 'transparent');
        return g;
      });
    }
    c.save();
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 4; i++) {
      c.fillStyle = sides[i]!;
      if (i < 2) c.fillRect(i ? w - EDGE : 0, 0, EDGE, h);
      else c.fillRect(0, i === 3 ? h - EDGE : 0, w, EDGE);
    }
    c.restore();
  }

  function swing(c: CanvasRenderingContext2D, time: number, w: number, h: number): void {
    const blows = quick ? QUICK : BLOWS;
    const end = quick ? SHORT : LONG;
    const calm = reducedMotion();
    const face = hammerDesign(visual).face / 100;
    if (!room || roomW !== w || roomH !== h) {
      room = fitSwing(id, face, !!engine.state().equippedHammer, quick, w, h);
      [roomW, roomH] = [w, h];
    }
    const { length, x: tx, y: ty } = room;
    const r = length * STONE;
    const x = tx + STONE_X * length;
    const y = ty + STONE_Y * length;

    const { angle, squash, stretch, flash, lift, n } = swingAt(at, blows, calm, now);
    if (n > landed) {
      landed = n;
      const perfect = !quick && n === blows.length;
      sound.ui(perfect ? 'mineBreak' : 'mineHit');
      if (perfect) sound.ui('starLand');
    }
    const age = n ? at - blows[n - 1]! : 99;
    const broken = !quick && n === blows.length;
    const fade = clamp(Math.min(at, end - at) / FADE, 0, 1);
    c.globalAlpha = fade;

    // the pebble, then what was in it
    const knock = calm ? 0 : Math.max(0, 1 - age / 0.16);
    soft(c, x, y + r * 0.92, r * 1.3, '#1a0a04', 0.8);
    c.save();
    c.translate(x - knock * r * 0.08, y + r * 0.9);
    c.scale(1 + knock * 0.08, 1 - knock * 0.12);
    if (broken) {
      const k = calm ? 1 : easeOutBack(clamp(age / 0.3, 0, 1), 1.7);
      soft(c, 0, -r * 0.8, r * 2, '#ffd86a', 0.55);
      drawGeodePreview(c, 1, 0, -r * 0.95, r * lerp(1.1, 1.65, k), 3, time, { open: true });
    } else {
      drawGeodePreview(c, 1, 0, -r * 0.9, r * 1.12, 3, time);
      if (n) cracks(c, 0, -r * 0.9, r, n);
    }
    c.restore();

    pose.x = tx + gripX(face, lift) * length;
    pose.y = ty + gripY(face, lift) * length;
    pose.angle = angle;
    pose.length = length;
    pose.squash = squash;
    pose.stretch = stretch;
    pose.flash = flash;

    // the stage hammer and its burst read "the skin that is worn": lend them this one for a moment
    const [mine, blow, fine, perfects, before] = [wornSkin(), mood.blows, mood.fine, mood.perfects, mood.since];
    const worn = engine.state().vault;
    setWornSkin(id);
    setSkinStars(stars);
    mood.blows = n;
    mood.perfects = broken ? 1 : 0;
    mood.fine = broken;
    mood.since = age;
    if (broken && !calm && age < 0.7) {
      const k = age / 0.7;
      additive(c, () => rays(c, tx, ty, r * 0.4, r * (1.4 + easeOutCubic(k) * 1.6), 14, '#ffe9a6', (1 - k) * 0.7, k * 0.5));
    }
    try {
      drawStageHammer(c, visual, pose, time);
      if (n && id !== null) drawSkinImpact(c, tx, ty, age, r * (broken ? 1.75 : 1.25));
    } finally {
      setWornSkin(mine);
      setSkinStars(mine ? starsOf(mine, worn.owned[mine] ?? 0) : 0);
      mood.blows = blow;
      mood.fine = fine;
      mood.perfects = perfects;
      mood.since = before;
    }
    if (n && age < 0.4) {
      const k = age / 0.4;
      ring(c, tx, ty, r * (0.4 + easeOutCubic(k) * (broken ? 2 : 1.1)), r * 0.09, broken ? '#ffd23f' : '#fff4dc', (1 - k) * 0.95, 0.72);
    }
    c.globalAlpha = 1;
    softEdges(c, w, h);
    // the stand comes back as the bench goes
    if (at > end - FADE) {
      c.globalAlpha = clamp((at - end + FADE) / FADE, 0, 1);
      stand(c, time, w, h);
      c.globalAlpha = 1;
    }
  }

  function paint(c: CanvasRenderingContext2D, time: number, w: number, h: number): void {
    const dt = Math.min(0.05, Math.max(0, time - last));
    last = time;
    at += dt;
    if (at < FADE) {
      c.globalAlpha = 1 - at / FADE;
      stand(c, time, w, h);
    }
    swing(c, time, w, h);
    if (at >= (quick ? SHORT : LONG)) finish();
  }

  return {
    paint,
    show(next, look0) {
      const s = engine.state();
      if ((next !== id || look0 !== visual) && at >= 0) finish();
      id = next;
      visual = look0;
      stars = next ? starsOf(next, s.vault.owned[next] ?? 0) : 0;
      // asking also starts the loading of its parts
      const look = next ? skinModule(next) : undefined;
      if (look) ready(look.def.id, look.meta);
      room = null;
    },
    play(short) {
      if (at >= 0) finish();
      quick = short;
      room = null;
      landed = 0;
      at = 0;
      last = Infinity;
      return new Promise((resolve) => (over = resolve));
    },
    get playing() {
      return at >= 0;
    },
    stop: () => {
      if (at >= 0) finish();
    },
  };
}
