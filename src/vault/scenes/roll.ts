/**
 * The roll: the key turns, the round door opens, and a rough geode rolls down the brass track to the
 * player while the light in its seam climbs one rarity a step and stops at what the find truly is.
 * It never shows a step the find does not reach, and never another skin.
 */
import { sprite } from '../../render/sprites';
import { el } from '../../ui/dom';
import type { UiSound } from '../../shared/types';
import { createFx } from '../fx';
import { art, img, keyUrl } from '../uiArt';
import { SKIN_RARITIES, type SkinRarity } from '../types';
import { canvas, EMBER, GOLD, REST, restPicture, tintSeam } from './_shell';
import type { ScenePlayer, SceneStage } from './types';

/** The score of each opening. */
export const CUE: Record<SkinRarity, UiSound> = {
  COMMON: 'skinCommon', RARE: 'skinRare', EPIC: 'skinEpic', LEGENDARY: 'skinLegendary', CELESTIAL: 'skinCelestial', PRIMORDIAL: 'skinPrimordial',
};

/** From the tap to the moment the scene takes over, by rarity. */
export const ROLL_SECONDS = [1, 1.15, 1.3, 1.5, 1.7, 2] as const;
/** The light of each step. A Common is lit too: warm and pale. */
export const SEAM = ['#ffe9c4', '#3f9dff', '#b05cf5', '#ffb62e', '#7fe6ff', EMBER] as const;
/** What each seam throws on the things around it. */
export const GLOW = [...SEAM.slice(0, 5), GOLD];

/** How far the round door swings out, in degrees. */
export const OPEN_WIDE = 72;
const TURN_AT = 0.25;
const OPEN_AT = 0.45;
const ROLL_AT = 0.55;
const FIRST_STEP = 0.75;
/** It stands still this long before the scene begins. */
const STILL = 0.09;

// The camera of art/scene_front.py: at rest the geode is 6 units away, 100 design px in radius.
const NEAR = 6;
const FAR = 19;
const DOOR = 15.6;
const EYE = 1.44;
const HORIZON = -EYE * 100 - 5 + 100; // from the middle of the resting geode
/** Middle and radius of the doorway, from the middle of the resting geode. */
const HOLE = { y: -98, r: 109 };
const FRAMES = 24;
const CELL = 200;
const JOINTS = [15, 13.7, 12.4, 11.1, 9.8, 8.5, 7.2];

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOut = (k: number): number => 1 - Math.pow(1 - k, 3);
const easeInOut = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeBack = (k: number): number => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

/** When each step of light comes on. The last one falls on the stop, unless it is also the first. */
export function stepTimes(tier: number): number[] {
  const stop = ROLL_SECONDS[tier]! - STILL;
  return Array.from({ length: tier + 1 }, (_, i) => (tier ? FIRST_STEP + ((stop - FIRST_STEP) * i) / tier : FIRST_STEP));
}

/** The round door, its lock and the key: elements, so the door can swing in depth. `set` is the hall they stand in. */
export function hangDoor(set: HTMLElement): { turn(deg: number): void; swing(deg: number): void; key(k: number): void } {
  const gate = el('div', 'vo-gate');
  const leaf = el('div', 'vo-leaf');
  const wheel = img(art('wheel'), 'vo-wheel');
  const lock = el('div', 'vo-lock');
  const bow = img(art('keybow'), 'vo-bow');
  lock.append(img(art('keyhole'), 'vo-keyhole'), bow);
  leaf.append(img(art('roll_door') || art('dial'), 'vo-plate'), img(art('dial'), 'vo-dial'), wheel, lock, el('i', 'vo-shade'));
  const light = el('i', 'vo-light');
  gate.append(leaf);
  const key = img(keyUrl(), 'vo-key');
  set.append(light, gate, key);
  const shade = leaf.lastElementChild as HTMLElement;
  return {
    turn(deg) {
      lock.style.transform = `rotate(${deg}deg)`;
      wheel.style.transform = `translate(-50%, -50%) rotate(${deg * 2.2}deg)`;
    },
    swing(deg) {
      leaf.style.transform = `rotateY(${-deg}deg)`;
      shade.style.opacity = String(Math.min(0.5, deg / 150));
      light.style.opacity = String(clamp01(deg / 50));
    },
    key(k) {
      const e = easeInOut(k);
      key.style.opacity = String(clamp01(k * 6) * clamp01((1 - k) * 8));
      key.style.transform = `translate(-50%, -50%) translate(${Math.sin(e * Math.PI) * 22}px, ${(1 - e) * 420}%) rotate(${-130 + 130 * e}deg) scale(${1.7 - 1.15 * e})`;
      bow.style.opacity = String(clamp01((k - 0.8) * 5));
    },
  };
}

/** Everything is made here; the frames only draw. `still`: the door already stands open (a scene seen again). */
export function createRoll(s: Omit<SceneStage, 'skin' | 'shell'>, rarity: SkinRarity, door: ReturnType<typeof hangDoor>): ScenePlayer & { seconds: number } {
  const tier = SKIN_RARITIES.indexOf(rarity);
  const seconds = ROLL_SECONDS[tier]!;
  const stop = seconds - STILL;
  const steps = stepTimes(tier);
  const { ctx, u } = s;
  const fx = createFx(ctx);
  fx.warm([...SEAM.slice(0, tier + 1), GLOW[tier]!, '#ffffff', '#ffd27a', '#ffb347', '#140702', '#c9b79c']);
  const rest = restPicture();
  const frames = sprite('vault/roll_geode');
  const seams = sprite('vault/roll_seam');
  const still = sprite('vault/roll_restseam');
  // one small canvas is tinted again as the seam turns; none is made after this
  const SIDE = Math.min(480, Math.round(REST * u * Math.min(2, window.devicePixelRatio || 1)));
  const tinted = canvas(SIDE, SIDE, () => undefined);
  const tint = tinted.getContext('2d');
  // the rarest seam is many layers deep, and comes on only when the stone stands still: painted beforehand
  const charged = tier === 5 && still ? canvas(SIDE, SIDE, (c) => tintSeam(c, still, SIDE, EMBER)) : null;
  let shown = '';
  let step = -1;
  let since = 9;
  let last = 0;
  let joint = 0;
  let landed = false;

  function light(cell: number, color: string): void {
    const pic = cell < 0 ? still : seams;
    const key = `${cell}${color}`;
    if (!pic || !tint || key === shown) return;
    shown = key;
    if (cell < 0) tintSeam(tint, pic, SIDE, color);
    else tintSeam(tint, pic, SIDE, color, (cell % 6) * CELL, ((cell / 6) | 0) * CELL, CELL);
  }

  function draw(t: number, dt: number): void {
    const k = clamp01((t - ROLL_AT) / (stop - ROLL_AT));
    // quick out of the dark, slower as it comes, and still moving when the plate stops it dead
    const d = NEAR + (FAR - NEAR) * Math.pow(1 - k, 1.45);
    const zoom = NEAR / d;
    const ground = HORIZON + EYE * 100 * zoom;
    const hop = Math.abs(Math.sin(d * 2.4)) * 7 * (1 - k) * zoom;
    const wobble = Math.sin(d * 1.9) * 9 * (1 - k) * zoom;
    const x = s.x + wobble * u;
    const y = s.y + (ground - 100 * zoom + 5 * zoom - hop) * u;
    const size = REST * zoom * u;
    const color = SEAM[Math.max(0, step)]!;
    const glow = GLOW[Math.max(0, step)]!;
    // the colour of a step is there at once; only the first light has to wake
    const lit = step > 0 ? 1 : step === 0 ? clamp01(since / 0.07) : 0;
    const pulse = step >= 0 ? Math.pow(clamp01(1 - since / 0.22), 2) : 0;

    // warm light from the doorway along the floor
    const open = clamp01((t - OPEN_AT) / 0.2);
    ctx.globalCompositeOperation = 'lighter';
    fx.glow(s.x, s.y + 40 * u, 150 * u * open, '#ffb347', 0.4 * open, 0.42);
    ctx.globalCompositeOperation = 'source-over';
    if (t < ROLL_AT) return;

    ctx.save();
    if (d > DOOR) {
      // still behind the door: only what the opening shows
      const edge = HOLE.r * (1 - 2 * Math.cos((swingAt(t) * Math.PI) / 180));
      ctx.beginPath();
      ctx.rect(s.x - edge * u, s.y + (HOLE.y - HOLE.r) * u, (HOLE.r + edge) * u, HOLE.r * 2.2 * u);
      ctx.clip();
      ctx.globalAlpha = clamp01((FAR - d) / 1.6);
    }
    const alpha = ctx.globalAlpha;
    fx.glow(x, s.y + (ground - 2) * u, size * 0.5, '#140702', 0.8, 0.24);
    if (lit) {
      ctx.globalCompositeOperation = 'lighter';
      fx.glow(x, s.y + ground * u, size * (0.8 + 0.3 * pulse), glow, (0.34 + 0.3 * pulse) * lit, 0.28);
      if (step === 5) fx.glow(x, y, size * (1.05 + 0.3 * pulse), EMBER, 0.5 + 0.3 * pulse);
      fx.glow(x, y, size * (0.72 + 0.25 * pulse), glow, (0.32 + 0.4 * pulse) * lit);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = alpha;
    // the way still to go, turned by its own circumference
    const turn = (((d - NEAR) * 180) / Math.PI / (360 / FRAMES));
    const cell = Math.floor(turn) % FRAMES;
    const resting = k >= 1 || turn < 0.5 || !frames;
    const half = size / 2;
    if (resting) ctx.drawImage(rest, x - half, y - half, size, size);
    else {
      ctx.drawImage(frames!, (cell % 6) * CELL, ((cell / 6) | 0) * CELL, CELL, CELL, x - half, y - half, size, size);
      // slow enough to be seen as single pictures: the next one is laid over it
      const speed = (turn - last) / Math.max(1e-3, dt);
      if (Math.abs(speed) < 34) {
        const other = (cell + 1) % FRAMES;
        ctx.globalAlpha = alpha * (turn % 1);
        ctx.drawImage(frames!, (other % 6) * CELL, ((other / 6) | 0) * CELL, CELL, CELL, x - half, y - half, size, size);
      }
    }
    last = turn;
    if (lit && (resting ? still : seams)) {
      const own = step === 5 && resting ? charged : null;
      if (!own) light(resting ? -1 : cell, color);
      ctx.globalAlpha = lit;
      ctx.drawImage(own ?? tinted, x - half, y - half, size, size);
    }
    ctx.restore();

    if (t >= ROLL_AT && joint < JOINTS.length && d < JOINTS[joint]!) {
      joint++;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          fx.emit({ kind: 'streak', x: x + side * 66 * zoom * u, y: s.y + ground * u, vx: side * (60 + Math.random() * 120) * zoom * u, vy: -(60 + Math.random() * 130) * zoom * u, g: 620 * zoom * u, color: '#ffd27a', size: 5 * zoom * u, life: 0.3 });
        }
      }
    }
    if (k >= 1 && !landed) {
      landed = true;
      s.buzz(20);
      for (let i = 0; i < 14; i++) {
        const side = i % 2 ? 1 : -1;
        fx.emit({ kind: 'spark', x: x + side * (40 + Math.random() * 40) * u, y: s.y + 92 * u, vx: side * (40 + Math.random() * 130) * u, vy: -(10 + Math.random() * 50) * u, g: 60 * u, drag: 3, color: '#c9b79c', size: (6 + Math.random() * 9) * u, life: 0.5 });
      }
    }
    if (step >= 0 && since === 0) {
      fx.ring(x, y, size * 0.4, size * (0.62 + step * 0.05), 0.34, color, (4 + step) * u);
      for (let i = 0; i < 5 + step * 3; i++) {
        const a = Math.random() * 6.3;
        fx.emit({ kind: 'star', x: x + Math.cos(a) * size * 0.36, y: y + Math.sin(a) * size * 0.36, vx: Math.cos(a) * 190 * u, vy: Math.sin(a) * 190 * u, drag: 2.4, color, size: (5 + Math.random() * 6) * u, life: 0.45 });
      }
    }
    since += dt;
  }

  /** The door: a hand wide, then pushed right open by what comes through it. */
  function swingAt(t: number): number {
    return 34 * easeOut(clamp01((t - OPEN_AT) / 0.1)) + 38 * easeInOut(clamp01((t - OPEN_AT - 0.08) / 0.2));
  }

  let begun = false;
  let turned = false;
  let opened = false;
  return {
    seconds,
    frame(t, dt) {
      if (!begun) {
        begun = true;
        // the first call is the key and the rolling stone, every later one the next step of the seam
        s.sound('vaultRoll');
      }
      if (t < OPEN_AT + 0.4 || !opened) {
        door.key(clamp01(t / (TURN_AT - 0.03)));
        door.turn(90 * easeBack(clamp01((t - TURN_AT) / 0.16)) * (t > TURN_AT ? 1 : 0));
        door.swing(swingAt(t));
      }
      if (!turned && t >= TURN_AT) {
        turned = true;
        s.buzz(12);
      }
      if (!opened && t >= OPEN_AT) {
        opened = true;
      }
      // it follows the stone down the track and is home when the stone is
      s.camera(20 * u * (1 - easeInOut(clamp01((t - ROLL_AT) / (stop - ROLL_AT)))), 1);
      if (step < tier && t >= steps[step + 1]!) {
        step++;
        since = 0;
        s.sound('vaultRoll');
      }
      draw(t, dt);
      fx.frame(dt);
    },
    finish() {
      step = tier;
      since = 9;
      door.key(1);
      door.turn(90);
      door.swing(OPEN_WIDE);
      s.camera(0, 1);
      fx.clear();
    },
    dispose: () => fx.clear(),
  };
}

