/**
 * The stage of an opening: the hall, one canvas, one clock. It keeps what every scene needs (hurry, skip,
 * light, camera, plinth) and says at the end what was found. The scenes themselves only draw.
 *
 * Only transforms, opacity and the canvas move. The result was decided and saved before any of it.
 */
import type { UiSound } from '../../shared/types';
import { vibrate } from '../../audio/haptics';
import { loadPack, preloadSprites, sprite, spriteArrived } from '../../render/sprites';
import { animate, button, el, reducedMotion, type UiContext } from '../../ui/dom';
import { warmSkin, whenStills } from '../skinArt';
import { skinModule } from '../skins';
import { skinById } from '../catalog';
import { maxStars, STAR_COPIES, STAR_LOOK, starLine, starsOf } from '../stars';
import { CRAFT_COST, SKIN_RARITIES, SKIN_RARITY, type OpenResult, type SkinDef, type SkinRarity } from '../types';
import { cardNode, dustImg, gemSvg, load, paintSkin, skinPic, starPip, starRow } from '../uiArt';
import { DOOR_PACK } from '../doorParts';
import { setPrimordialDay } from './_day';
import type { CopyStage } from './_props';
import { createFx } from '../fx';
import { createShell, EMBER, GOLD } from './_shell';
import { safeLight } from './index';
import { primordialLine } from './primordial';
import { createRoll, CUE, D, DOOR_Y, GLOW, hallArt, hangDoor, ROLL_SECONDS, SEAM } from './roll';
import type { ScenePlayer, SceneStage, Shell, VaultScene } from './types';

export type Find = OpenResult & { skin: SkinDef; copies: number };

export const tierOf = (r: SkinRarity): number => SKIN_RARITIES.indexOf(r);


const HOLD = 'Hold to hurry';
/** While a finger rests on the screen. */
const HURRY = 4;
const SKIP_AFTER_MS = 1500;
/** A picture that has not come by then is drawn without. */
const WAIT_MS = 700;
/** The rarest scene is worth a longer wait, on the last picture of the roll. */
const PATIENCE = 8;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
export const easeOut = (k: number): number => 1 - Math.pow(1 - k, 3);
/** A little too far, then home: with weight. */
const easeOutBack = (k: number): number => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);

// ---------------------------------------------------------------- the clock
interface Job {
  t: number;
  seconds: number;
  step(k: number): void;
  done(): void;
}

/** The show's own time: it can run fast, or be flushed to its end. */
function createClock() {
  let jobs: Job[] = [];
  const clock = {
    skipped: false,
    speed: 1,
    /** The pace of the show itself, under any hurry. */
    pace: 1,
    /** A tap goes to the next step instead of hurrying this one. */
    taps: false,
    dead: false,
    tween(seconds: number, step: (k: number) => void = () => undefined): Promise<void> {
      if (clock.dead) return new Promise(() => undefined);
      if (clock.skipped || seconds <= 0) {
        step(1);
        return Promise.resolve();
      }
      step(0);
      return new Promise((done) => jobs.push({ t: 0, seconds, step, done }));
    },
    advance(dt: number): void {
      for (const job of jobs.slice()) {
        job.t += dt;
        const k = clamp01(job.t / job.seconds);
        job.step(k);
        if (k >= 1) {
          jobs.splice(jobs.indexOf(job), 1);
          job.done();
        }
      }
    },
    skip(): void {
      clock.skipped = true;
      clock.next();
    },
    /** Finish what is running, and only that. */
    next(): void {
      const all = jobs;
      jobs = [];
      for (const job of all) {
        job.step(1);
        job.done();
      }
    },
    kill(): void {
      clock.dead = true;
      jobs = [];
    },
  };
  return clock;
}

export interface Choice {
  look: 'go' | 'wood' | 'corner';
  html: string;
  id: string;
  pick(): void;
}

export interface Stage {
  node: HTMLElement;
  /** Everything over the canvas: the table of ten, the words, the buttons. */
  content: HTMLElement;
  clock: ReturnType<typeof createClock>;
  calm: boolean;
  /** Wide and low: the words stand beside the skin. */
  side(): boolean;
  size(): { w: number; h: number; x: number; y: number; u: number; ground: number };
  /** What a painter outside the scenes (the table of ten) may use. */
  base: Omit<SceneStage, 'skin' | 'shell'>;
  /** The rolled stone in the colour of a rarity. Cut once and kept, as it is fourteen canvases: ask for it before things move. */
  shell(rarity: SkinRarity): Shell;
  /** Fetch and decode what is about to be drawn, but never wait long for it. In the order in which they will play. */
  ready(shows: ReadonlyArray<readonly [VaultScene, Find]>): Promise<void>;
  /** The key, the door and the geode with the truth in its seam. */
  roll(rarity: SkinRarity): Promise<void>;
  /** Inside the hall of a rarity, for a scene without the way in. */
  openDoor(rarity?: SkinRarity): void;
  /** Back before the wall, its door open: the table of ten stands there between two scenes. */
  outside(): void;
  /** Play a scene to its end, or until it is skipped. Its last picture stays on. */
  play(scene: VaultScene, find: Find): Promise<void>;
  /** Another painter than a scene, for as long as it takes. Made again when the screen is turned. */
  show(make: () => ScenePlayer, seconds: number): Promise<void>;
  door: ReturnType<typeof hangDoor>;
  /** `passing`: the show goes on after these words. */
  words(find: Find, passing?: boolean): Promise<void>;
  offer(choices: Choice[]): void;
  sound(kind: UiSound): void;
  /** Whether a tap goes on to the next step, or a finger held hurries the show. */
  taps(on: boolean): void;
  /** Jump to the end, if that is offered yet. */
  skip(): void;
  close(): void;
}

/** The collector's card from its leap to its place beside the name, ms. */
const CARD_MS = 1900;
/** How large the find of each rarity stands on its pedestal, design px. */
const SIZE = [340, 350, 318, 320, 370, 310] as const;
/** The pedestals, one below the other (art/vault_show9.py): design px of one, and where it begins under the middle of the geode. */
const STANDS = 'scene/stands';
const STAND = { w: 300, h: 130, top: 18, foot: 133, r: 134 } as const;
/** What a Primordial stands on (art/scene_primordial.py). */
const FOOT = 'scene/primordial_foot';

export function createStage(host: HTMLElement, ui: UiContext, o: { label: string; rarity: SkinRarity; replay?: boolean }): Stage {
  const { sound, engine } = ui;
  const calm = reducedMotion();
  const clock = createClock();

  const node = el('div', 'vo', '', 'vault-opening');
  node.setAttribute('role', 'dialog');
  node.setAttribute('aria-modal', 'true');
  node.setAttribute('aria-label', o.label);
  const set = el('div', 'vo-set');
  const door = hangDoor(set);
  const dimmer = el('i', 'vo-dim');
  const canvas = el('canvas', 'vo-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const pieces = el('div', 'vo-dom');
  const white = el('i', 'vo-white');
  const content = el('div', 'vo-content');
  const skip = button('vo-skip', 'Skip', 'vault-skip', () => skipAll());
  const hint = el('p', 'vo-hint', HOLD);
  hint.hidden = calm;
  node.append(set, dimmer, canvas, pieces, white, content, skip, hint);

  // the first time a rarity is seen it may have its moment; after that Skip is there at once
  const tip = `v8-scene-${o.rarity.toLowerCase()}`;
  const known = engine.state().tips.includes(tip);
  skip.hidden = calm || !known;
  let over = false;
  const skipTimer = known || calm ? 0 : window.setTimeout(() => (skip.hidden = over), SKIP_AFTER_MS);
  host.appendChild(node);

  // ---------------------------------------------------------------- where everything stands
  const ctx = canvas.getContext('2d')!;
  let dpr = 1;
  let slow = false;
  let late = 0;
  const at = { w: 390, h: 745, x: 195, y: 330, u: 1, ground: 425 };
  let beside = false;
  function measure(): void {
    const w = node.clientWidth || 390;
    const h = node.clientHeight || 745;
    beside = w > h * 1.15 && h < 560;
    at.w = w;
    at.h = h;
    if (beside) {
      at.u = Math.min(1, h / 480);
      at.x = w * 0.3;
      at.y = h - 142 * at.u;
    } else {
      at.u = Math.min(1.5, w / 390, h / 745);
      at.x = w / 2;
      at.y = 330 * at.u + (h - 745 * at.u) * 0.4;
    }
    at.ground = at.y + 95 * at.u;
    node.classList.toggle('is-wide', w > h * 1.15);
    node.classList.toggle('is-side', beside);
    // a hall is painted 900 by 960 round the place of the geode: a little larger where that would leave an edge free
    node.style.setProperty('--k', String(Math.max(1, at.y / (438 * at.u), (h - at.y) / (518 * at.u), beside || w > h ? 1 : w / (896 * at.u))));
    node.style.setProperty('--u', `${at.u}px`);
    node.style.setProperty('--x', `${at.x}px`);
    node.style.setProperty('--y', `${at.y}px`);
    // sharp enough for the skin; more would only cost frames
    dpr = Math.min(Math.min(w, h) > 700 ? 1.5 : 2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  measure();
  // the door on the page is the door that opens: the show begins where it stands
  const page = host.classList.contains('is-opening') ? null : host.querySelector('.vd')?.getBoundingClientRect();
  if (page?.width) {
    const here = node.getBoundingClientRect();
    door.from(page.left + page.width / 2 - here.left - at.x, page.top + page.height / 2 - here.top - at.y - DOOR_Y * at.u, page.width / (D * at.u));
  }
  const onResize = (): void => {
    measure();
    if (player && playing) player.dispose();
    Object.assign(base, geometry());
    clearButtons();
    if (player && playing) {
      // the scene was built for the old size: build it again and go on from the same moment
      player = playing();
      if (sceneTime >= endsAt) player.finish();
    }
  };
  window.addEventListener('resize', onResize);

  // ---------------------------------------------------------------- what a scene is given
  let rise = 0;
  let zoom = 1;
  let moved = true;
  let dark = 0;
  const glare = safeLight();
  let glareNow = 0;
  let spoke = false;
  const say = (kind: UiSound): void => {
    if (clock.skipped || clock.dead) return;
    if (kind === CUE[o.rarity]) spoke = true;
    sound.ui(kind);
  };
  /** The two rarest are won larger. A Primordial has a lower foot of its own, so it grows down to it and stays in the middle of its frame. */
  const wide = SIZE[tierOf(o.rarity)]!;
  const rank = o.rarity === 'PRIMORDIAL' ? { size: wide, lift: 48 } : { size: wide, lift: wide * 0.43 - 52 };
  const geometry = (): Pick<SceneStage, 'w' | 'h' | 'x' | 'y' | 'u' | 'ground' | 'home'> => ({
    ...at, home: { x: at.x, y: at.y - rank.lift * at.u, size: rank.size * at.u },
  });
  const base: Omit<SceneStage, 'skin' | 'shell'> = {
    ctx, dom: pieces, reduced: calm,
    get lean() {
      return slow;
    },
    ...geometry(),
    sprite,
    light: glare.set,
    sound: say,
    buzz: (ms) => {
      if (!clock.skipped && !clock.dead && engine.state().haptics) vibrate(ms);
    },
    camera(r, z = 1) {
      if (r === rise && z === zoom) return;
      rise = r;
      zoom = z;
      moved = true;
    },
    dim(k) {
      if (k === dark) return;
      dark = k;
      dimmer.style.opacity = String(k);
    },
    plinth(k) {
      if (k <= 0) return;
      const stone = o.rarity === 'PRIMORDIAL' ? sprite(FOOT) : null;
      if (stone) {
        // 240 by 180 design px of stone, and under it on the sheet the light in its veins; its level top lies 104 down.
        // Only the part with something in it is painted: from 68 down, 102 high
        const [w, h] = [240 * at.u, 102 * at.u];
        const low = at.y + 104 * at.u;
        ctx.save();
        ctx.beginPath();
        ctx.rect(at.x - w, low - h * 2, w * 2, h * 2);
        ctx.ellipse(at.x, low, w * 0.5, 34 * at.u, 0, 0, Math.PI);
        ctx.clip();
        const y = at.y + 34 * at.u + (1 - easeOut(clamp01(k))) * 120 * at.u;
        ctx.drawImage(stone, 0, 136, 480, 204, at.x - w / 2, y, w, h);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.45 + 0.35 * Math.sin(sceneTime * 2.1);
        ctx.drawImage(stone, 0, 496, 480, 204, at.x - w / 2, y, w, h);
        ctx.restore();
        return;
      }
      const pic = sprite(STANDS);
      const { u, x, y } = at;
      ctx.save();
      // it comes up through the round plate, so the edge that hides it is round as well
      ctx.beginPath();
      ctx.rect(x - STAND.w * u, y - 60 * u, STAND.w * 2 * u, (STAND.foot + 60) * u);
      ctx.ellipse(x, y + STAND.foot * u, STAND.r * u, 33 * u, 0, 0, Math.PI);
      ctx.clip();
      const up = y + (STAND.top + (1 - easeOutBack(clamp01(k))) * 84) * u;
      if (pic) ctx.drawImage(pic, 0, tierOf(o.rarity) * STAND.h * 2, STAND.w * 2, STAND.h * 2, x - (STAND.w / 2) * u, up, STAND.w * u, STAND.h * u);
      else {
        ctx.fillStyle = '#9c5a2a';
        ctx.fillRect(x - 92 * u, up + 36 * u, 184 * u, 60 * u);
        ctx.fillStyle = '#ffc53f';
        ctx.fillRect(x - 100 * u, up + 30 * u, 200 * u, 10 * u);
      }
      ctx.restore();
    },
  };

  // ---------------------------------------------------------------- the loop
  let player: ScenePlayer | null = null;
  /** Makes the running player again, after a change of size. */
  let playing: (() => ScenePlayer) | null = null;
  /** The scenes to come, built before the roll. */
  let early: Array<{ scene: VaultScene; find: Find; w: number; h: number; player: ScenePlayer }> = [];
  /** The rarest stone while its pictures come: 0 at rest, 1 all aglow. */
  let charge = 0;
  let glowing = 0;
  const embers = o.rarity === 'PRIMORDIAL' ? createFx(ctx) : null;
  embers?.warm([EMBER, GOLD, '#fff4c8'], [12]);
  let sceneTime = 0;
  let endsAt = 0;
  let last = performance.now();
  let raf = 0;
  const loop = (now: number): void => {
    raf = requestAnimationFrame(loop);
    // a slow phone keeps time with fewer frames, rather than playing the show in slow motion
    const real = Math.min(0.1, Math.max(0, (now - last) / 1000));
    if (real > 0.024) late += 1;
    else if (late > 0) late -= 0.25;
    if (late > 8) slow = true;
    last = now;
    const dt = real * clock.speed * clock.pace;
    clock.advance(dt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // the hall and the canvas share one camera, held at the middle of the geode
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * at.x * (1 - zoom), dpr * (at.y * (1 - zoom) + rise));
    if (player) {
      if (embers && charge > 0) {
        glowing += real;
        const beat = 0.5 + 0.5 * Math.sin(glowing * 4.2);
        ctx.globalCompositeOperation = 'lighter';
        embers.rays({ x: at.x, y: at.y, r: 300 * at.u, color: EMBER, alpha: 0.5, speed: -0.14, n: 12 }, charge);
        embers.rays({ x: at.x, y: at.y, r: (225 + 20 * beat) * at.u, color: GOLD, alpha: 0.6, speed: 0.24, n: 12 }, charge);
        embers.glow(at.x, at.y, (190 + 25 * beat) * at.u, GOLD, charge * (0.4 + 0.4 * beat));
        ctx.globalCompositeOperation = 'source-over';
      }
      player.frame(sceneTime, dt);
      if (embers && charge > 0) {
        // the heat of the seam, and what flies up from it
        const beat = 0.5 + 0.5 * Math.sin(glowing * 4.2);
        ctx.globalCompositeOperation = 'lighter';
        embers.glow(at.x, at.y, (30 + 14 * beat) * at.u, GOLD, charge * (0.25 + 0.5 * beat), 2.7);
        ctx.globalCompositeOperation = 'source-over';
        if (Math.random() < real * 26 * charge) {
          embers.emit({ kind: 'ember', x: at.x + (Math.random() - 0.5) * 150 * at.u, y: at.y + (Math.random() - 0.3) * 150 * at.u, vx: (Math.random() - 0.5) * 50 * at.u, vy: -(70 + Math.random() * 130) * at.u, g: -40 * at.u, color: Math.random() < 0.5 ? GOLD : EMBER, size: (3 + Math.random() * 4) * at.u, life: 1.1 + Math.random() * 0.7 });
        }
        embers.frame(dt);
      }
      sceneTime += dt;
    }
    ctx.globalAlpha = 1;
    if (moved) {
      moved = false;
      set.style.transform = `translate(0, ${rise}px) scale(${zoom})`;
    }
    const g = glare.step(real);
    if (g !== glareNow) white.style.opacity = String((glareNow = g));
  };
  raf = requestAnimationFrame(loop);

  /** Run a painter to its end. A skip lands on its last picture. */
  function run(make: () => ScenePlayer, seconds: number): Promise<void> {
    player?.dispose();
    playing = make;
    player = make();
    // whatever was just built took its time before the first frame, not out of the show
    last = performance.now();
    sceneTime = 0;
    endsAt = seconds;
    if (clock.skipped) {
      sceneTime = seconds;
      player.finish();
      return Promise.resolve();
    }
    return clock.tween(seconds).then(() => {
      if (!clock.skipped) return;
      sceneTime = Math.max(sceneTime, seconds);
      player?.finish();
    });
  }

  function skipAll(): void {
    skip.hidden = true;
    hint.hidden = true;
    clock.skip();
    // lands at once: ends the great cue and gives the music back
    spoke = true;
    sound.ui('reelStop');
  }

  // hold anywhere to hurry; letting go gives the show its own pace back
  const press = (ev: PointerEvent): void => {
    ev.stopPropagation();
    if ((ev.target as HTMLElement).closest('button:not(.vo-slot)')) return;
    if (clock.taps) clock.next();
    clock.speed = HURRY;
  };
  const lift = (): void => void (clock.speed = 1);
  node.addEventListener('pointerdown', press);
  window.addEventListener('pointerup', lift);
  window.addEventListener('pointercancel', lift);
  window.addEventListener('blur', lift);

  type Cut = { from: Array<CanvasImageSource | null>; shell: Shell };
  const cuts = new Map<SkinRarity, Cut>();
  function shellOf(rarity: SkinRarity): Shell {
    // cut again only when its pictures have come since
    const from = [sprite('vault/roll_rest'), sprite('vault/roll_restseam')];
    let cut = cuts.get(rarity);
    if (!cut || cut.from.some((pic, i) => pic !== from[i])) cuts.set(rarity, (cut = { from, shell: createShell(ctx, at, SEAM[tierOf(rarity)]!) }));
    return cut.shell;
  }

  /** A copy plays the short form, where its scene has one. */
  const isCopy = (find: Find): boolean => find.duplicate && !o.replay;
  /** How full the bar to the next star is with this many copies, 0 to 1. */
  function barOf(find: Find, copies: number): number {
    const steps = STAR_COPIES[find.skin.rarity];
    const next = steps.findIndex((n) => n > find.copies - 1);
    if (next < 0) return 1;
    const from = next ? steps[next - 1]! : 1;
    return clamp01((copies - from) / (steps[next]! - from));
  }

  const stageFor = (find: Find): CopyStage => {
    const stars = starsOf(find.skin.id, find.copies);
    return Object.defineProperties({
      skin: { id: find.skin.id, module: skinModule(find.skin.id)!, draw: (x: number, y: number, size: number, t: number) => paintSkin(ctx, find.skin.id, x, y, size, t, stars) },
      shell: shellOf(find.rarity),
      ...(isCopy(find) ? { short: true, stars: { from: barOf(find, find.copies - 1), to: barOf(find, find.copies) } } : {}),
    }, Object.getOwnPropertyDescriptors(base)) as CopyStage;
  };

  // ---------------------------------------------------------------- the words
  /** A copy that reaches a star: it falls out of the light and lands in its place on the row. */
  async function landStar(text: HTMLElement, find: Find): Promise<void> {
    const line = text.querySelector<HTMLElement>('.vo-next');
    const row = text.querySelector<HTMLElement>('.vo-stars');
    if (!line || !row) return;
    const now = starsOf(find.skin.id, find.copies);
    if (now === starsOf(find.skin.id, find.copies - 1)) {
      line.textContent = starLine(find.skin.id, find.copies);
      return;
    }
    const pip = row.children[now - 1]!;
    if (!calm && !clock.skipped) {
      await clock.tween(0.35);
      const star = el('span', 'vo-star-fly', starPip(true));
      pip.after(star);
      star.style.left = `${(pip as HTMLElement).offsetLeft || (now - 1) * 30}px`;
      await clock.tween(0.45, (k) => {
        const far = 1 - k * k * k;
        star.style.opacity = String(clamp01(k * 5));
        star.style.transform = `translate(${-70 * far}px, ${-210 * far}px) rotate(${-210 * far}deg) scale(${1 + 2.4 * far})`;
      });
      star.remove();
    }
    pip.classList.add('is-on');
    line.textContent = `Star ${now}: ${STAR_LOOK[now - 1]}`;
    line.classList.add('is-up');
    clearButtons();
    text.classList.toggle('is-gilded', now >= maxStars(find.skin.id));
    sound.ui('starLand');
    animate(pip, [{ transform: 'scale(1.8)' }, { transform: 'scale(0.86)', offset: 0.55 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
    animate(line, [{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240 });
  }

  /** Where the dust of a copy goes: to the skin the player saves for, or onto the heap. */
  function dustLine(find: Find): HTMLElement {
    const { dust, pinned } = engine.vault.view();
    const goal = pinned ? skinById(pinned) : undefined;
    const line = el('p', 'vo-goal');
    if (!goal) {
      line.innerHTML = `${dustImg()}<span>${dust.toLocaleString('en-US')} dust saved</span>`;
      return line;
    }
    const need = CRAFT_COST[goal.rarity];
    const [was, is] = [clamp01((dust - find.dust) / need), clamp01(dust / need)];
    line.innerHTML = `${dustImg()}<span><b></b>, ${Math.min(dust, need).toLocaleString('en-US')} of ${need.toLocaleString('en-US')}</span><i class="vo-goal-bar"><i></i></i>`;
    line.querySelector('b')!.textContent = goal.name;
    const fill = line.querySelector<HTMLElement>('.vo-goal-bar i')!;
    fill.style.transform = `scaleX(${is})`;
    animate(fill, [{ transform: `scaleX(${was})` }, { transform: `scaleX(${is})` }], { duration: 500, delay: 500, fill: 'backwards', easing: 'ease-out' });
    return line;
  }

  /** The words of a copy are the longest: they are lifted until they end clear of the buttons, which may still be on their way. */
  function clearButtons(): void {
    const text = content.querySelector<HTMLElement>('.vo-text');
    if (!text?.querySelector('.vo-told')) return;
    let row = content.querySelector<HTMLElement>('.vo-actions');
    const stand = row ? null : el('div', 'vo-actions', '<i class="vo-btn"></i>');
    if (stand) content.append((row = stand));
    text.style.marginTop = '';
    const over = text.offsetTop + text.offsetHeight + (beside ? new DOMMatrix(getComputedStyle(text).transform).f : 0) + 12 - row!.offsetTop;
    if (over > 0) text.style.marginTop = `${-Math.ceil(over)}px`;
    stand?.remove();
  }

  /** The card comes up large in the middle, turns over there, is held a moment, and settles in its place beside the name. */
  function turn(card: HTMLElement): void {
    const flip = card.firstElementChild as HTMLElement;
    const [own, all] = [card.getBoundingClientRect(), node.getBoundingClientRect()];
    if (!own.width) return;
    const big = Math.min(at.w * 0.42, at.h * 0.32) / own.width;
    const dx = all.left + at.x - own.left - own.width / 2;
    const dy = all.top + (beside ? at.h * 0.46 : at.y - 50 * at.u) - own.top - own.height / 2;
    const there = (k: number, tilt: number, up = 0): string => `translate(${dx}px, ${dy + up}px) scale(${big * k}) rotate(${tilt}deg)`;
    animate(card, [
      { transform: there(0.3, -16, 60), opacity: 0 }, { transform: there(1.08, 3), opacity: 1, offset: 0.16 }, { transform: there(1, 0), offset: 0.24 },
      { transform: there(1, 0), offset: 0.7, easing: 'cubic-bezier(.5,0,.2,1)' }, { transform: 'none', opacity: 1 },
    ], { duration: CARD_MS, fill: 'backwards', easing: 'ease-out' });
    animate(flip, [
      { transform: 'rotateY(180deg)' }, { transform: 'rotateY(190deg)', offset: 0.16 }, { transform: 'rotateY(-12deg)', offset: 0.42 }, { transform: 'rotateY(0deg)', offset: 0.5 }, { transform: 'rotateY(0deg)' },
    ], { duration: CARD_MS, fill: 'backwards', easing: 'ease-in-out' });
  }

  /** The collector's card of the find, its back behind it. */
  function turningCard(find: Find): HTMLElement {
    const card = el('span', 'vo-card');
    const flip = el('span', 'vo-flip');
    const front = el('span', 'vo-face');
    front.append(cardNode(el('span'), find.skin, false, true));
    const back = el('span', 'vo-face vo-back', gemSvg(find.rarity));
    flip.append(front, back);
    card.append(flip);
    return card;
  }

  async function words(find: Find, passing = false): Promise<void> {
    over = !passing;
    hint.hidden = true;
    if (!passing) skip.hidden = true;
    if (!known && !o.replay) engine.markTip(tip);
    const label = SKIN_RARITY[find.rarity].label;
    const had = starsOf(find.skin.id, find.copies - 1);
    const text = el('div', `vo-text r-${find.rarity.toLowerCase()}${had >= maxStars(find.skin.id) ? ' is-gilded' : ''}`);
    const banner = el('p', 'vo-rarity');
    banner.setAttribute('aria-label', label);
    banner.append(...[...label].map((c) => el('span', '', c)));
    const name = el('h2', '', '', 'vault-result-name');
    name.textContent = find.skin.name;
    text.append(banner, name, el('p', 'vo-line', find.duplicate
      ? `<span class="vo-tag">Copy ${find.copies}, ${dustImg()}+${find.dust.toLocaleString('en-US')} dust</span>`
      : '<span class="vo-tag is-new">New</span>'));
    if (find.duplicate) {
      // the stars and the dust share a line wherever both fit on it
      const told = el('div', 'vo-told');
      text.append(
        el('span', 'vo-stars', starRow(had, maxStars(find.skin.id)), 'vault-result-stars'),
        told,
      );
      told.append(el('p', 'vo-next', starLine(find.skin.id, find.copies - 1)), dustLine(find));
    }
    // the rarest name was burnt in by its scene, with its odds: both stand there already
    const burnt = find.rarity === 'PRIMORDIAL' && !isCopy(find);
    // a look back at an old one is no first light
    if (find.rarity === 'PRIMORDIAL' && !o.replay) setPrimordialDay();
    if (burnt && !find.duplicate && !o.replay) text.append(el('p', 'vo-next is-told', primordialLine()));
    if (o.replay) text.querySelector('.vo-line')?.remove();
    const card = turningCard(find);
    text.prepend(card);
    content.replaceChildren(text);
    clearButtons();
    if (!calm && !clock.skipped) sound.ui('cardFlip');
    if (!spoke) sound.ui(CUE[find.rarity]);
    // the dust of a copy runs into its meter
    if (isCopy(find) && find.dust > 0 && !passing) sound.ui('dustPour');
    turn(card);
    animate(banner, [{ transform: 'scale(1.35)', opacity: 0 }, { transform: 'scale(0.96)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 280, fill: 'backwards', easing: 'ease-out' });
    [...text.children].slice(2).forEach((line, i) => {
      if (burnt && (line === name || line.classList.contains('is-told'))) return;
      animate(line, [{ transform: 'translateY(14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, delay: 90 + i * 70, fill: 'backwards', easing: 'ease-out' });
    });
    if (find.duplicate) await landStar(text, find);
  }

  /** Through the door, in the hall of a rarity. */
  function inside(rarity: SkinRarity): void {
    door.tint(GLOW[tierOf(rarity)]!);
    door.hall(rarity);
    door.wall(false);
    base.dim(0);
    base.camera(0);
  }

  return {
    node, content, clock, calm, base, door,
    side: () => beside,
    size: () => at,
    shell: shellOf,
    async ready(shows) {
      const names = new Set(['vault/roll_', 'vault/door9_', STANDS, ...(o.rarity === 'PRIMORDIAL' ? [FOOT] : []), ...shows.flatMap(([scene]) => scene.assets)]);
      // painted once out of sight, and again when its still has come: that fetches the model and makes its glows
      const primer = document.createElement('canvas').getContext('2d');
      const prime = (): void => {
        if (primer) for (const [, find] of shows) for (const t of [0, 0.7, 1.6]) paintSkin(primer, find.skin.id, 0, 0, 64, t, starsOf(find.skin.id, find.copies));
      };
      prime();
      let all = false;
      await Promise.race([
        Promise.all([
          Promise.all([loadPack('vault-roll'), loadPack('vault-room9'), loadPack(DOOR_PACK)]).then(() => door.dress()),
          ...[...new Set(shows.map(([, find]) => find.rarity))].map((rarity) => spriteArrived(hallArt(rarity)).then(() => door.picture(rarity)?.decode()).catch(() => undefined)),
          preloadSprites(...names),
          // some scenes cut a shape from the still of the skin
          whenStills().then(() => Promise.all(shows.map(([, find]) => load(skinPic(find.skin.id)).decode()))).catch(() => undefined),
        ]).then(() => {
          all = true;
          // the parts of the skins too, if they come in time: the lights they mix are then made here as well (warmSkin)
          return preloadSprites(...shows.map(([, find]) => `skins/${find.skin.id}_`));
        }),
        new Promise((r) => window.setTimeout(r, WAIT_MS)),
      ]);
      if (clock.dead) return;
      prime();
      if (!calm) for (const id of new Set(shows.map(([, find]) => find.skin.id))) warmSkin(id);
      // every surface a scene paints on is made now, behind the shut door, and none once things move
      if (all) {
        const { w, h } = at;
        early = shows.map(([scene, find]) => ({ scene, find, w, h, player: scene.build(stageFor(find)) }));
      }
      last = performance.now();
      if (calm) {
        // no travelling, no fast light: the last picture, faded in
        clock.skipped = true;
        node.classList.add('is-calm');
      }
    },
    async roll(rarity) {
      if (!calm) {
        // a tap goes straight to the find; a finger held hurries what follows
        clock.taps = true;
        hint.textContent = 'Tap to go in';
        await run(() => createRoll(base, rarity, door), ROLL_SECONDS[tierOf(rarity)]!);
        clock.taps = false;
        hint.textContent = HOLD;
      }
      inside(rarity);
    },
    openDoor: (rarity = o.rarity) => inside(rarity),
    outside() {
      base.dim(0);
      door.wall(true);
      door.hall(null);
    },
    async play(scene, find) {
      // the pictures of the rarest are many: the stone waits for them with its light on, and Skip ends the wait
      if (scene.rarity === 'PRIMORDIAL' && !clock.skipped) {
        let waiting = true;
        await Promise.race([preloadSprites(...scene.assets), clock.tween(PATIENCE, (k) => waiting && (charge = clamp01(k * PATIENCE * 2)))]);
        waiting = false;
        // the light goes back into the stone, for the scene begins in the dark
        const lit = charge;
        await clock.tween(lit > 0.1 ? 0.3 : 0, (k) => (charge = Math.min(charge, lit * (1 - k))));
        embers?.clear();
      }
      if (clock.dead) return new Promise(() => undefined);
      inside(find.rarity);
      const short = isCopy(find) && 'shortSeconds' in scene ? (scene as { shortSeconds: number }).shortSeconds : 0;
      return run(() => {
        const at0 = early.findIndex((e) => e.scene === scene && e.find === find);
        const made = at0 < 0 ? undefined : early.splice(at0, 1)[0];
        if (made && made.w === at.w && made.h === at.h) return made.player;
        made?.player.dispose();
        return scene.build(stageFor(find));
      }, short || scene.seconds);
    },
    show: run,
    words,
    offer(choices) {
      over = true;
      skip.hidden = hint.hidden = true;
      content.querySelector('.vo-actions')?.remove();
      node.querySelector('.vo-corner')?.remove();
      const row = el('div', 'vo-actions');
      for (const c of choices) {
        if (c.look === 'corner') {
          node.appendChild(button('vo-skip vo-corner', c.html, c.id, () => c.pick()));
          continue;
        }
        row.appendChild(button(`vo-btn is-${c.look}`, c.html, c.id, () => c.pick()));
      }
      content.appendChild(row);
      clearButtons();
      animate(row, [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, fill: 'backwards', easing: 'cubic-bezier(.2,.9,.3,1.1)' });
      row.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    },
    sound: say,
    taps(on) {
      clock.taps = on;
      hint.textContent = on ? 'Tap for the next' : HOLD;
    },
    skip() {
      if (!skip.hidden) skipAll();
    },
    close() {
      clock.kill();
      cancelAnimationFrame(raf);
      window.clearTimeout(skipTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerup', lift);
      window.removeEventListener('pointercancel', lift);
      window.removeEventListener('blur', lift);
      player?.dispose();
      player = null;
      for (const e of early) e.player.dispose();
      node.remove();
    },
  };
}
