/**
 * The way in: the key turns, the rings run against each other, the bolts draw back one by one, the round door swings
 * out towards the player and the eye goes through it into the hall of the rarity, where the geode stands waiting.
 * The light behind the door climbs one rarity a step and stops at what the find truly is.
 * It never shows a step the find does not reach, and never another skin.
 */
import { sprite, spriteUrl } from '../../render/sprites';
import { el } from '../../ui/dom';
import type { UiSound } from '../../shared/types';
import { BOLTS, DOOR, type DoorPartName } from '../doorParts';
import { createFx } from '../fx';
import { art, img, keyUrl } from '../uiArt';
import { SKIN_RARITIES, type SkinRarity } from '../types';
import { canvas, EMBER, GOLD, REST, restPicture, tintSeam } from './_shell';
import type { ScenePlayer, SceneStage } from './types';

/** The score of each opening. */
export const CUE: Record<SkinRarity, UiSound> = {
  COMMON: 'skinCommon', RARE: 'skinRare', EPIC: 'skinEpic', LEGENDARY: 'skinLegendary', CELESTIAL: 'skinCelestial', PRIMORDIAL: 'skinPrimordial',
};

/** The light of each step. A Common is lit too: warm and pale. */
export const SEAM = ['#ffe9c4', '#3f9dff', '#b05cf5', '#ffb62e', '#7fe6ff', EMBER] as const;
/** What each seam throws on the things around it. */
export const GLOW = [...SEAM.slice(0, 5), GOLD];

// The door's own times. The sound vaultKey is called at KEY_CUE and clunks a quarter of a second later; vaultDoor at RINGS: its
// ratchet runs 0.6 s, three blows fall 0.95, 1.1 and 1.25 s in, the hinge groans at 1.4 and the leaf meets its stop at 2.2.
const KEY_CUE = 0.22;
const KEY_IN = 0.36;
const TURN = 0.44;
const RINGS = 0.5;
const BOLT = 0.98;
const BOLT_GAP = 0.1;
/** Everything holds its breath from the last bolt to here. */
export const SWING = 1.88;
const SWUNG = SWING + 0.8;
const GO = 2.3;
/** From the tap to the moment the scene takes over. The way in is the same for every find: only its light tells. */
const LENGTH = 3;
export const ROLL_SECONDS = [LENGTH, LENGTH, LENGTH, LENGTH, LENGTH, LENGTH] as const;
const FIRST_STEP = 0.66;
const LAST_STEP = BOLT + BOLT_GAP * 7 + 0.04;

/** How far the round door stands open in the end, in degrees. */
const WIDE = 112;
/** So far while the camera stays outside, for the ten: the leaf keeps clear of the edge of the screen. */
const AJAR = 78;
/** Width of the door, and its middle from the middle of the resting geode, in design px. */
export const D = 236;
export const DOOR_Y = -98;
const HOLE = (D * DOOR.jamb.hole) / 2 - 2;
/** The height of the eye: everything in the hall runs towards it. */
const HORIZON = -49;
/** How far away the hall is before one goes in, and how much the wall has grown when one is through. */
const DEEP = 0.6;
const THROUGH = 4.6;
/** The door is seen a little closer than the wall was painted. */
const NEAR = 1.1;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const seg = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));
const easeOut = (k: number): number => 1 - Math.pow(1 - k, 3);
const smooth = (k: number): number => k * k * (3 - 2 * k);
/** Out and back: a blow that rings out. */
const knock = (t: number, at: number, life: number): number => (t < at || t > at + life ? 0 : Math.cos((t - at) * 60) * (1 - (t - at) / life) ** 2);

/** When each step of light comes on. The last one falls with the last bolt, unless it is also the first. */
export function stepTimes(tier: number): number[] {
  return Array.from({ length: tier + 1 }, (_, i) => (tier ? FIRST_STEP + ((LAST_STEP - FIRST_STEP) * i) / tier : FIRST_STEP));
}

export interface Door {
  /** The door at `t` seconds after the tap: the key, the rings, the bolts and the leaf. */
  at(t: number): void;
  /** The light behind it. */
  tint(color: string): void;
  /** The eye goes in: 0 before the wall, 1 through it. */
  enter(k: number): void;
  /** The hall of a rarity behind the wall; null for none. */
  hall(rarity: SkinRarity | null): void;
  /** The wall and the door, wide open, or gone because one is inside. */
  wall(shown: boolean): void;
  /** The picture of a hall, for decoding ahead. */
  picture(rarity: SkinRarity): HTMLImageElement | null;
  /** The parts have come. */
  dress(): void;
  /** The camera stays before the door: it opens less far. */
  stay(): void;
  /** Where the door of the page stands, px from its place here, and how large against it: the show sets out from there. */
  from(dx: number, dy: number, size: number): void;
}

/** The wall with the round door, and the halls behind it: elements, so the leaf can swing in depth. */
export function hangDoor(set: HTMLElement): Door {
  const halls = el('div', 'vo-halls');
  const front = el('div', 'vo-front');
  const wall = el('div', 'vo-hall');
  const gate = el('div', 'vo-gate');
  const well = el('i', 'vo-well');
  const swing = el('div', 'vo-swing');
  const leaf = el('div', 'vo-leaf');
  const parts = new Map<DoorPartName, HTMLImageElement[]>();
  const part = (name: DoorPartName, into: HTMLElement, cls = ''): HTMLImageElement => {
    const pic = img('', `vo-part ${cls}`);
    pic.decoding = 'sync'; // no frame without them: the light behind the leaf would stand there as a bare bright disc
    pic.style.width = `${DOOR[name].wide * 100}%`;
    parts.set(name, [...(parts.get(name) ?? []), pic]);
    into.append(pic);
    return pic;
  };
  // the leaf is as thick as a hand: rings of steel one behind the other, the foremost clearly behind the pictures:
  // at the same depth Safari draws it over them
  for (let i = 0; i < 7; i++) {
    const slice = el('i', 'vo-edge');
    slice.style.transform = `translateZ(calc(${-34 + i * 5} * var(--u)))`;
    leaf.append(slice);
  }
  part('leaf', leaf);
  const bolts = Array.from({ length: BOLTS.count }, () => part('bolt', leaf));
  part('rim', leaf).style.transform = 'translate(-50%, -50%) translateZ(calc(1.5 * var(--u)))';
  const ringA = part('ringa', leaf);
  const ringB = part('ringb', leaf);
  part('core', leaf);
  const wheel = part('wheel', leaf);
  const lock = el('div', 'vo-lock');
  part('keyhole', lock);
  const bow = img(art('keybow'), 'vo-bow');
  lock.append(bow);
  const shade = el('i', 'vo-shade');
  leaf.append(lock, shade);
  swing.append(leaf);
  const jamb = part('jamb', gate);
  jamb.remove();
  gate.append(well, jamb, swing);
  const light = el('i', 'vo-light');
  const key = img(keyUrl(), 'vo-key');
  // the same room as the page's: its wall, a floor that runs up to it, and the portal, which passes the eye first
  const floor = el('div', 'vo-floor');
  const arch = img('', 'vo-arch');
  arch.decoding = 'sync';
  front.append(wall, floor, light, gate, key);
  set.append(halls, front, arch);

  const rooms = new Map<SkinRarity, HTMLImageElement>();
  let shown: HTMLElement | null = null;
  const dress = (): void => {
    for (const [node, name] of [[wall, 'room9_back'], [floor, 'roll_floor']] as const) {
      const url = art(name);
      if (url && !node.style.backgroundImage) node.style.backgroundImage = `url(${url})`;
    }
    const portal = art('room9_front');
    if (portal && arch.src !== portal) arch.src = portal;
    for (const [name, pics] of parts) for (const pic of pics) {
      const src = art(DOOR[name].art);
      if (src && pic.src !== src) pic.src = src;
    }
  };
  dress();
  let outside = false;
  let start = { dx: 0, dy: 0, size: NEAR };
  const turn = (node: HTMLElement, deg: number, z = 0): void => void (node.style.transform = `translate(-50%, -50%) translateZ(calc(${z} * var(--u))) rotate(${deg}deg)`);
  const self: Door = {
    dress,
    stay: () => void (outside = true),
    from(dx, dy, size) {
      start = { dx, dy, size };
      self.at(0);
    },
    at(t) {
      // the key: up in an arc, a held moment before the lock, then in
      const fly = easeOut(seg(t, 0, KEY_IN - 0.1));
      const push = seg(t, KEY_IN - 0.08, KEY_IN);
      key.style.opacity = String(clamp01(t * 16) * (1 - seg(t, KEY_IN - 0.02, KEY_IN + 0.03)));
      key.style.transform = `translate(-50%, -50%) translate(calc(${Math.sin(fly * Math.PI) * 74} * var(--u)), calc(${(1 - fly) * 430 + 16 * hump(t, KEY_IN - 0.2, KEY_IN)} * var(--u))) rotate(${-300 * (1 - fly)}deg) scale(${1.75 - 0.75 * fly - 0.5 * push * push})`;
      bow.style.opacity = String(seg(t, KEY_IN - 0.03, KEY_IN + 0.02));
      // a breath back before it turns
      const wound = -10 * hump(t, KEY_IN + 0.02, TURN + 0.04) + 90 * easeBack(seg(t, TURN, TURN + 0.14));
      turn(bow, t < KEY_IN ? 0 : wound);
      const run = smooth(seg(t, RINGS, SWING - 0.16));
      turn(ringA, 270 * run + (t > RINGS ? 5 * knock(t, SWING - 0.16, 0.2) : 0), 2);
      turn(ringB, -405 * run, 3);
      turn(wheel, 60 * easeBack(seg(t, TURN, TURN + 0.2)) + 420 * run, 14);
      bolts.forEach((bolt, i) => {
        const from = BOLT + i * BOLT_GAP;
        // each strains a hair outwards before it goes
        const out = BOLTS.out + 0.006 * hump(t, from - 0.09, from) - (BOLTS.out - BOLTS.back) * easeOut(seg(t, from, from + 0.08));
        bolt.style.transform = `translate(-50%, -50%) translateZ(calc(1 * var(--u))) rotate(${BOLTS.first + i * BOLTS.step}deg) translateX(calc(${out * D} * var(--u)))`;
      });
      // so heavy that it starts slowly, runs on, meets its stop and gives a little
      const k = seg(t, SWING, SWUNG);
      const deg = (outside ? AJAR : WIDE) * (k < 0.18 ? 0.35 * k * k : smooth(k) - (smooth(0.18) - 0.35 * 0.18 * 0.18) * (1 - seg(k, 0.18, 0.6))) + 3 * knock(t, SWUNG, 0.4);
      swing.style.transform = `rotateY(${-deg}deg)`;
      shade.style.opacity = String(clamp01(deg / 130) * 0.62);
      const glow = 0.3 * seg(t, FIRST_STEP, LAST_STEP) * (1 - seg(t, LAST_STEP + 0.04, SWING) * 0.7) + 0.95 * seg(k, 0.05, 0.4) * (1 - 0.72 * seg(k, 0.4, 0.8));
      light.style.opacity = String(clamp01(glow));
      well.style.opacity = String(1 - (shown ? 0.92 : 0.2) * seg(k, 0.2, 0.62));
      const jolt = 1.6 * knock(t, KEY_IN, 0.16) + 2 * knock(t, TURN + 0.05, 0.18) + 1.2 * knock(t, BOLT + BOLT_GAP * 7, 0.12) + 5 * knock(t, SWUNG, 0.3);
      const lean = 0.15 * smooth(seg(t, KEY_IN, SWING - 0.1)) - 0.12 * smooth(seg(t, SWING, SWING + 0.42));
      const off = 1 - smooth(seg(t, 0, 0.5));
      const size = (own: number): number => own + (start.size - own) * off;
      front.style.transform = `translate(${start.dx * off}px, ${start.dy * off + jolt}px) scale(${size(NEAR + lean)})`;
      arch.style.transform = `translate(${start.dx * off}px, ${start.dy * off + jolt * 0.5}px) scale(${size(NEAR + lean * 1.7)})`;
      if (shown) shown.style.transform = `scale(${DEEP})`;
    },
    tint: (color) => set.style.setProperty('--c', color),
    enter(k) {
      const e = smooth(k);
      const grown = NEAR * Math.pow(THROUGH, k * k * (1.6 - 0.6 * k));
      front.style.transform = `scale(${grown + 0.03})`;
      front.style.opacity = String(1 - seg(k, 0.62, 0.96));
      arch.style.transform = `scale(${(NEAR + 0.08) * Math.pow(THROUGH * 1.9, k * k * (1.6 - 0.6 * k))})`;
      arch.style.opacity = String(1 - seg(k, 0.3, 0.6));
      well.style.opacity = String(0.08 * (1 - seg(k, 0, 0.5)));
      if (shown) shown.style.transform = `scale(${DEEP + (1 - DEEP) * e})`;
    },
    picture(rarity) {
      let room = rooms.get(rarity);
      const url = spriteUrl(hallArt(rarity));
      if (!room && url) {
        rooms.set(rarity, (room = img(url, 'vo-room')));
        room.style.opacity = '0';
        halls.append(room);
      }
      return room ?? null;
    },
    hall(rarity) {
      const room = rarity ? self.picture(rarity) : null;
      if (room === shown) return;
      if (shown) shown.style.opacity = '0';
      shown = room;
      if (room) {
        room.style.opacity = '1';
        room.style.transform = '';
      }
    },
    wall(on) {
      front.style.opacity = on ? '' : '0';
      front.style.visibility = on ? '' : 'hidden';
      arch.style.opacity = on ? '' : '0';
      arch.style.visibility = front.style.visibility;
      if (on) self.at(LENGTH + 1);
    },
  };
  self.at(0);
  return self;
}
/** The hall of a rarity (art/vault_show9.py). It travels with the pictures of its scene. */
export const hallArt = (rarity: SkinRarity): string => `scene/${rarity.toLowerCase()}_hall`;
const hump = (t: number, a: number, b: number): number => Math.sin(Math.PI * seg(t, a, b));
const easeBack = (k: number): number => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

/** What the door says while it opens, each sound with its picture. Shared with the ten (scenes/_ten.ts). */
export function doorCues(s: Pick<SceneStage, 'sound' | 'buzz'>): (t: number) => void {
  const cues: Array<[number, () => void]> = [
    [KEY_CUE, () => s.sound('vaultKey')],
    [TURN + 0.04, () => s.buzz(14)],
    [RINGS, () => s.sound('vaultDoor')],
    ...Array.from({ length: BOLTS.count }, (_, i): [number, () => void] => [BOLT + i * BOLT_GAP, () => s.buzz(i === BOLTS.count - 1 ? 18 : 6)]),
    [SWUNG, () => s.buzz(24)],
  ];
  let next = 0;
  return (t) => {
    while (next < cues.length && t >= cues[next]![0]) cues[next++]![1]();
  };
}

/** Everything is made here; the frames only draw. */
export function createRoll(s: Omit<SceneStage, 'skin' | 'shell'>, rarity: SkinRarity, door: Door): ScenePlayer & { seconds: number } {
  const tier = SKIN_RARITIES.indexOf(rarity);
  const steps = stepTimes(tier);
  const { ctx, u } = s;
  const fx = createFx(ctx);
  const own = GLOW[tier]!;
  fx.warm([...SEAM.slice(0, tier + 1), own, '#ffffff', '#ffe27a', '#ffb347', '#140702', '#c9b79c'], [14]);
  let rest = restPicture();
  const side = Math.min(480, Math.round(REST * u * Math.min(2, window.devicePixelRatio || 1)));
  const light = (): HTMLCanvasElement | null => {
    const seam = sprite('vault/roll_restseam');
    return seam && canvas(side, side, (c) => tintSeam(c, seam, side, SEAM[tier]!));
  };
  let lit = light();
  const cue = doorCues(s);
  const [x, y] = [s.x, s.y + DOOR_Y * u];
  let step = -1;
  let since = 9;
  let bolt = 0;
  door.hall(rarity);

  /** The geode on its plate at the end of the hall, seen through the doorway first. */
  function stone(k: number): void {
    const z = DEEP + (1 - DEEP) * smooth(k);
    const seen = seg(k, 0.02, 0.3);
    if (seen <= 0) return;
    ctx.save();
    if (k < 0.75) {
      ctx.beginPath();
      ctx.arc(x, y, HOLE * NEAR * Math.pow(THROUGH, k * k * (1.6 - 0.6 * k)) * u, 0, Math.PI * 2);
      ctx.clip();
    }
    ctx.translate(s.x, s.y + HORIZON * u);
    ctx.scale(z, z);
    ctx.translate(-s.x, -(s.y + HORIZON * u));
    const beat = 0.5 + 0.5 * Math.sin(since * 7);
    fx.glow(s.x, s.y + 96 * u, 118 * u, '#140702', 0.75 * seen, 0.24);
    ctx.globalCompositeOperation = 'lighter';
    fx.glow(s.x, s.y, (165 + 12 * tier) * u, own, (0.3 + 0.05 * tier) * seen);
    ctx.globalCompositeOperation = 'source-over';
    const half = (REST * u) / 2;
    ctx.globalAlpha = seen;
    ctx.drawImage(rest, s.x - half, s.y - half, half * 2, half * 2);
    if (lit) {
      ctx.globalAlpha = seen * (0.86 + 0.14 * beat);
      ctx.drawImage(lit, s.x - half, s.y - half, half * 2, half * 2);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  return {
    seconds: LENGTH,
    frame(t, dt) {
      cue(t);
      // a slow line: the painted stone comes as soon as it is here
      if (rest instanceof HTMLCanvasElement) rest = sprite('vault/roll_rest') ?? rest;
      if (t < GO) lit ??= light();
      const k = seg(t, GO, LENGTH);
      if (k <= 0) door.at(t);
      else {
        door.at(t);
        door.enter(k);
      }
      if (step < tier && t >= steps[step + 1]!) {
        step++;
        since = 0;
        door.tint(GLOW[step]!);
        s.sound('sealStep');
        // the new light runs round the seam of the door
        fx.ring(x, y, (D / 2 - 8) * u, (D / 2 + 34 + 5 * step) * u, 0.4, SEAM[step]!, (4 + step) * u);
      }
      since += dt;
      const dark = seg(t, LAST_STEP + 0.02, SWING - 0.02) * (1 - seg(t, SWING + 0.05, SWING + 0.35));
      s.dim(0.4 * dark);
      s.camera(0, 1);
      // the light pours out round the leaf, further the finer the find
      const flood = seg(t, SWING + 0.26, SWING + 0.52) * (1 - 0.6 * seg(k, 0, 0.3)) * (1 - seg(k, 0.25, 0.7));
      if (flood > 0) {
        ctx.globalCompositeOperation = 'lighter';
        fx.rays({ x, y, r: (280 + 30 * tier) * u * (1 + 0.4 * k), color: own, alpha: 0.36 + 0.05 * tier, speed: 0.25, n: 14 }, flood);
        fx.glow(x, y, (180 + 10 * tier) * u * (1 + 0.4 * k), own, 0.34 * flood);
        fx.glow(s.x, s.y + 70 * u, 230 * u, own, 0.5 * flood, 0.32);
        ctx.globalCompositeOperation = 'source-over';
      }
      // one is dazzled for a moment on the threshold, in the colour of the find and never in white
      const veil = hump(t, GO + 0.18, LENGTH);
      stone(k);
      if (veil > 0) {
        ctx.globalCompositeOperation = 'lighter';
        fx.glow(s.x, s.y + HORIZON * u, Math.max(s.w, s.h) * 0.46, own, 0.24 * veil);
        ctx.globalCompositeOperation = 'source-over';
      }
      if (t > 0.03 && t < KEY_IN && !s.lean) {
        const e = easeOut(seg(t, 0, KEY_IN - 0.1));
        fx.emit({ kind: 'star', x: x + Math.sin(e * Math.PI) * 74 * u + (Math.random() - 0.5) * 40 * u, y: y + (1 - e) * 430 * u + (Math.random() - 0.5) * 30 * u, vy: 30 * u, color: '#ffe27a', size: (4 + Math.random() * 5) * u, life: 0.4 });
      }
      // each bolt flares in its clamp as it goes, and the wheel in the middle while the rings run
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < BOLTS.count; i++) {
        const age = t - BOLT - i * BOLT_GAP;
        if (age < 0 || age > 0.34) continue;
        const a = ((BOLTS.first + i * BOLTS.step) * Math.PI) / 180;
        fx.glow(x + Math.cos(a) * 128 * u, y + Math.sin(a) * 128 * u, (30 + 26 * seg(age, 0, 0.1)) * u, SEAM[Math.max(0, step)]!, 1.2 * (1 - age / 0.34));
      }
      fx.glow(x, y, 62 * u, '#ffe27a', 0.75 * hump(t, KEY_IN, RINGS + 0.5));
      ctx.globalCompositeOperation = 'source-over';
      while (bolt < BOLTS.count && t >= BOLT + bolt * BOLT_GAP + 0.05) {
        // it lands in its case with a few sparks
        const a = ((BOLTS.first + bolt * BOLTS.step) * Math.PI) / 180;
        for (let i = 0; i < 4; i++) fx.emit({ kind: 'streak', x: x + Math.cos(a) * 128 * u, y: y + Math.sin(a) * 128 * u, vx: Math.cos(a) * (60 + Math.random() * 120) * u, vy: (Math.sin(a) * 90 - 50 * Math.random()) * u, g: 500 * u, color: '#ffe27a', size: 5 * u, life: 0.3 });
        bolt++;
      }
      fx.frame(dt);
    },
    finish() {
      door.tint(own);
      door.wall(false);
      door.hall(rarity);
      s.dim(0);
      s.camera(0, 1);
      fx.clear();
    },
    dispose: () => fx.clear(),
  };
}
