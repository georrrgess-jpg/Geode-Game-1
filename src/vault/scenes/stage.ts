/**
 * The stage of an opening: the hall, one canvas, one clock. It keeps what every scene needs (hurry, skip,
 * light, camera, plinth) and says at the end what was found. The scenes themselves only draw.
 *
 * Only transforms, opacity and the canvas move. The result was decided and saved before any of it.
 */
import type { UiSound } from '../../shared/types';
import { vibrate } from '../../audio/haptics';
import { loadPack, preloadSprites, sprite } from '../../render/sprites';
import { animate, button, el, reducedMotion, type UiContext } from '../../ui/dom';
import { whenStills } from '../skinArt';
import { skinModule } from '../skins';
import { maxStars, STAR_LOOK, starLine, starsOf } from '../stars';
import { SKIN_RARITIES, SKIN_RARITY, type OpenResult, type SkinDef, type SkinRarity } from '../types';
import { art, dustImg, load, paintSkin, skinPic, starPip, starRow } from '../uiArt';
import { createShell } from './_shell';
import { safeLight } from './index';
import { primordialLine } from './primordial';
import { createRoll, hangDoor, OPEN_WIDE, ROLL_SECONDS, SEAM } from './roll';
import type { ScenePlayer, SceneStage, Shell, VaultScene } from './types';

export type Find = OpenResult & { skin: SkinDef; copies: number };

export const tierOf = (r: SkinRarity): number => SKIN_RARITIES.indexOf(r);

const SOUND: Record<SkinRarity, UiSound> = {
  COMMON: 'skinCommon', RARE: 'skinRare', EPIC: 'skinEpic', LEGENDARY: 'skinLegendary', CELESTIAL: 'skinCelestial', PRIMORDIAL: 'skinPrimordial',
};

/** While a finger rests on the screen. */
const HURRY = 4;
const SKIP_AFTER_MS = 1500;
/** A picture that has not come by then is drawn without. */
const WAIT_MS = 700;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
export const easeOut = (k: number): number => 1 - Math.pow(1 - k, 3);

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
  /** Fetch and decode what is about to be drawn, but never wait long for it. */
  ready(scene: VaultScene, find: Find): Promise<void>;
  /** The key, the door and the geode with the truth in its seam. */
  roll(rarity: SkinRarity): Promise<void>;
  /** The door already open, for a scene without the roll. */
  openDoor(): void;
  /** Play a scene to its end, or until it is skipped. Its last picture stays on. */
  play(scene: VaultScene, find: Find): Promise<void>;
  /** Another painter than a scene; null for none. */
  paint(player: ScenePlayer | null): void;
  words(find: Find): Promise<void>;
  offer(choices: Choice[]): void;
  sound(kind: UiSound): void;
  /** Jump to the end, if that is offered yet. */
  skip(): void;
  close(): void;
}

export function createStage(host: HTMLElement, ui: UiContext, o: { label: string; rarity: SkinRarity; replay?: boolean }): Stage {
  const { sound, engine } = ui;
  const calm = reducedMotion();
  const clock = createClock();

  const node = el('div', 'vo', '', 'vault-opening');
  node.setAttribute('role', 'dialog');
  node.setAttribute('aria-modal', 'true');
  node.setAttribute('aria-label', o.label);
  const set = el('div', 'vo-set');
  const hall = el('div', 'vo-hall');
  const hallAt = art('roll_hall');
  if (hallAt) hall.style.backgroundImage = `url(${hallAt})`;
  set.append(hall);
  const door = hangDoor(set);
  const dimmer = el('i', 'vo-dim');
  const canvas = el('canvas', 'vo-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const pieces = el('div', 'vo-dom');
  const white = el('i', 'vo-white');
  const content = el('div', 'vo-content');
  const skip = button('vo-skip', 'Skip', 'vault-skip', () => skipAll());
  const hint = el('p', 'vo-hint', 'Hold to hurry');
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
    node.style.setProperty('--u', `${at.u}px`);
    node.style.setProperty('--x', `${at.x}px`);
    node.style.setProperty('--y', `${at.y}px`);
    // sharp enough for the skin; more would only cost frames
    dpr = Math.min(Math.min(w, h) > 700 ? 1.5 : 2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  measure();
  const onResize = (): void => {
    measure();
    if (player && playing) player.dispose();
    Object.assign(base, geometry());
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
    if (kind === SOUND[o.rarity]) spoke = true;
    sound.ui(kind);
  };
  const geometry = (): Pick<SceneStage, 'w' | 'h' | 'x' | 'y' | 'u' | 'ground' | 'home'> => ({
    ...at, home: { x: at.x, y: at.y - 40 * at.u, size: 210 * at.u },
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
      const pic = k > 0 ? sprite('vault/plinth') : null;
      if (k <= 0) return;
      const w = 168 * at.u;
      const h = (w * 240) / 360;
      const foot = at.ground + 33 * at.u;
      ctx.save();
      // it comes up through the round plate, so the edge that hides it is round as well
      ctx.beginPath();
      ctx.rect(at.x - w, foot - h * 1.2, w * 2, h * 1.2 - 22 * at.u);
      ctx.ellipse(at.x, foot - 22 * at.u, w * 0.56, 24 * at.u, 0, 0, Math.PI);
      ctx.clip();
      const y = foot - h * easeOut(clamp01(k));
      if (pic) ctx.drawImage(pic, at.x - w / 2, y, w, h);
      else {
        ctx.fillStyle = '#9c5a2a';
        ctx.fillRect(at.x - w * 0.45, y + h * 0.15, w * 0.9, h);
        ctx.fillStyle = '#ffc53f';
        ctx.fillRect(at.x - w * 0.5, y + h * 0.1, w, h * 0.12);
      }
      ctx.restore();
    },
  };

  // ---------------------------------------------------------------- the loop
  let player: ScenePlayer | null = null;
  /** Makes the running player again, after a change of size. */
  let playing: (() => ScenePlayer) | null = null;
  /** The scene to come, built before the roll. */
  let early: { scene: VaultScene; w: number; h: number; player: ScenePlayer } | null = null;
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
    const dt = real * clock.speed;
    clock.advance(dt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // the hall and the canvas share one camera, held at the middle of the geode
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * at.x * (1 - zoom), dpr * (at.y * (1 - zoom) + rise));
    if (player) {
      player.frame(sceneTime, dt);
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
  }

  // hold anywhere to hurry; letting go gives the show its own pace back
  const press = (ev: PointerEvent): void => {
    ev.stopPropagation();
    if (!(ev.target as HTMLElement).closest('button:not(.vo-slot)')) clock.speed = HURRY;
  };
  const lift = (): void => void (clock.speed = 1);
  node.addEventListener('pointerdown', press);
  window.addEventListener('pointerup', lift);
  window.addEventListener('pointercancel', lift);
  window.addEventListener('blur', lift);

  let cut: { color: string; from: Array<CanvasImageSource | null>; shell: Shell } | null = null;
  function shellOf(rarity: SkinRarity): Shell {
    const color = SEAM[tierOf(rarity)]!;
    // cut again only when its pictures have come since
    const from = [sprite('vault/roll_rest'), sprite('vault/roll_restseam')];
    if (cut?.color !== color || cut.from.some((pic, i) => pic !== from[i])) cut = { color, from, shell: createShell(ctx, at, color) };
    return cut.shell;
  }

  const stageFor = (find: Find): SceneStage => {
    const stars = starsOf(find.skin.id, find.copies);
    return Object.defineProperties({
      skin: { id: find.skin.id, module: skinModule(find.skin.id)!, draw: (x: number, y: number, size: number, t: number) => paintSkin(ctx, find.skin.id, x, y, size, t, stars) },
      shell: shellOf(find.rarity),
    }, Object.getOwnPropertyDescriptors(base)) as SceneStage;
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
    text.classList.toggle('is-gilded', now >= maxStars(find.skin.id));
    sound.ui('starLand');
    animate(pip, [{ transform: 'scale(1.8)' }, { transform: 'scale(0.86)', offset: 0.55 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
    animate(line, [{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240 });
  }

  async function words(find: Find): Promise<void> {
    over = true;
    skip.hidden = hint.hidden = true;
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
      ? `<span class="vo-tag">Copy ${find.copies}, ${dustImg()}+${find.dust} dust</span>`
      : '<span class="vo-tag is-new">New</span>'));
    if (find.duplicate) {
      text.append(
        el('span', 'vo-stars', starRow(had, maxStars(find.skin.id)), 'vault-result-stars'),
        el('p', 'vo-next', starLine(find.skin.id, find.copies - 1)),
      );
    }
    // the rarest name was burnt in by its scene, with its odds: both stand there already
    const burnt = find.rarity === 'PRIMORDIAL';
    if (burnt && !find.duplicate && !o.replay) text.append(el('p', 'vo-next is-told', primordialLine()));
    if (o.replay) text.querySelector('.vo-line')?.remove();
    content.replaceChildren(text);
    if (!spoke) sound.ui(SOUND[find.rarity]);
    banner.querySelectorAll('span').forEach((letter, i) => {
      animate(letter, [{ transform: 'scale(1.3)', opacity: 0 }, { transform: 'scale(0.96)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }],
        { duration: 220, delay: i * 60, fill: 'backwards', easing: 'ease-out' });
    });
    [...text.children].slice(1).forEach((line, i) => {
      if (burnt && (line === name || line.classList.contains('is-told'))) return;
      animate(line, [{ transform: 'translateY(14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, delay: 90 + i * 70, fill: 'backwards', easing: 'ease-out' });
    });
    if (find.duplicate) await landStar(text, find);
  }

  return {
    node, content, clock, calm, base,
    side: () => beside,
    size: () => at,
    shell: shellOf,
    async ready(scene, find) {
      const names = new Set(['vault/roll_', 'vault/plinth', 'vault/dial', 'vault/wheel', 'vault/key', ...scene.assets]);
      // painted once out of sight, and again when its still has come: that fetches the model and makes its glows
      const primer = document.createElement('canvas').getContext('2d');
      const prime = (): void => {
        if (primer) for (const t of [0, 0.7, 1.6]) paintSkin(primer, find.skin.id, 0, 0, 64, t, starsOf(find.skin.id, find.copies));
      };
      prime();
      let all = false;
      await Promise.race([
        Promise.all([
          loadPack('vault-roll').then(() => {
            const url = art('roll_hall');
            if (url && !hall.style.backgroundImage) hall.style.backgroundImage = `url(${url})`;
            const plate = node.querySelector<HTMLImageElement>('.vo-plate');
            const face = art('roll_door');
            if (plate && face && plate.src !== face) plate.src = face;
          }),
          preloadSprites(...names),
          // some scenes cut a shape from the still of the skin
          whenStills().then(() => load(skinPic(find.skin.id)).decode()).catch(() => undefined),
        ]).then(() => (all = true)),
        new Promise((r) => window.setTimeout(r, WAIT_MS)),
      ]);
      if (clock.dead) return;
      prime();
      // every surface a scene paints on is made now, behind the shut door, and none once things move
      if (all) {
        const { w, h } = at;
        early = { scene, w, h, player: scene.build(stageFor(find)) };
      }
      last = performance.now();
      if (calm) {
        // no travelling, no fast light: the last picture, faded in
        clock.skipped = true;
        node.classList.add('is-calm');
      }
    },
    roll(rarity) {
      if (calm) {
        door.swing(OPEN_WIDE);
        return Promise.resolve();
      }
      return run(() => createRoll(base, rarity, door), ROLL_SECONDS[tierOf(rarity)]!);
    },
    openDoor() {
      door.key(1);
      door.turn(90);
      door.swing(OPEN_WIDE);
    },
    play: (scene, find) => run(() => {
      const made = early;
      early = null;
      if (made?.scene === scene && made.w === at.w && made.h === at.h) return made.player;
      made?.player.dispose();
      return scene.build(stageFor(find));
    }, scene.seconds),
    paint(next) {
      player?.dispose();
      player = next;
      playing = null;
      sceneTime = 0;
    },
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
      animate(row, [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, fill: 'backwards', easing: 'cubic-bezier(.2,.9,.3,1.1)' });
      row.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    },
    sound: say,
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
      early?.player.dispose();
      node.remove();
    },
  };
}
