/**
 * The opening. A new player gets "tap to begin" (audio needs a gesture) over the mountain at dusk, then
 * a short film that stops with the hammer raised: their own three taps break the great geode, and the
 * logo rises out of it. A returning player opens straight on a title of their own (home.ts).
 */
import './intro.css';
import { preloadSprites } from '../render/sprites';
import { CRYSTALS, getTier } from '../data/catalog';
import { hammerVisual } from '../game/balance';
import { computeStage } from '../shared/layout';
import { HAND } from '../tutorial/hand';
import { chestIcon, giftIcon, goalsIcon, mapIcon, trophyIcon } from '../ui/icons';
import type { Engine, SoundSystem } from '../shared/types';
import { BEAT, drawPicture, HIT_STOP, RAW_END, rockOnScreen, storyTime, type Picture } from './cinematic';
import { bakeHome, drawHome, HOME_HANDOVER, HOME_HIT, homeActorAt, type Home, type HomeWho } from './home';
import { buildLogo } from './logo';
import { computeTitleLayout, easeInOut, easeOut, lerp, releaseVariants } from './scene';

export interface Intro {
  /**
   * Show the title and resolve when the player chooses Play. A new player gets the film first;
   * `film` asks for it again (the button in Settings).
   */
  show(options?: { film?: boolean }): Promise<void>;
}

export function createIntro(root: HTMLElement, engine: Engine, sound: SoundSystem): Intro {
  return { show: (options) => new Promise<void>((resolve) => run(root, engine, sound, options?.film ?? false, resolve)) };
}

/** The film's own small sounds, by story time; the blows and the logo are timed as they happen. */
const STORY_CUES: readonly (readonly [number, Parameters<SoundSystem['ui']>[0]])[] = [
  [0, 'introDusk'], // evening outdoors
  [BEAT.glint, 'reward'], // something shines
  [BEAT.cut - 0.35, 'introFlash'], // rushing into the flash
  [BEAT.land, 'step'], // the smith arrives
  [BEAT.lift, 'reward'], // and lifts it free
  [BEAT.wipe, 'introSweep'], // the workshop opens
  [BEAT.thud, 'press'], // onto the bench
  [BEAT.arm, 'step'], // the hammer comes out
];

const svg = (body: string): string =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const SPEAKER = '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>';
const ICONS = {
  soundOn: svg(`${SPEAKER}<path d="M16.5 8.5a5 5 0 0 1 0 7M19.5 6a9 9 0 0 1 0 12"/>`),
  soundOff: svg(`${SPEAKER}<path d="m16.5 9.5 5 5m0-5-5 5"/>`),
  musicOn: svg('<path d="M9 17V5l11-2v12"/><circle cx="6" cy="17" r="3" fill="currentColor"/><circle cx="17" cy="15" r="3" fill="currentColor"/>'),
  musicOff: svg('<path d="M9 17V5l11-2v12"/><circle cx="6" cy="17" r="3"/><circle cx="17" cy="15" r="3"/><path d="M3 3l18 18"/>'),
  headphones: svg('<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.6" fill="currentColor"/><rect x="17" y="14" width="4" height="6" rx="1.6" fill="currentColor"/>'),
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5 19.5 12 7 19.5z" fill="#FFF8E6" stroke="#0E3B2A" stroke-width="2.4" stroke-linejoin="round"/></svg>',
  // a cut gem, the mark on the gate button
  gem: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 9h20l10 12-20 21L4 21z" fill="#7cf5df"/><path d="M14 9 4 21h12zM34 9l10 12H32z" fill="#ffd469"/><path d="M14 9l2 12 8-12zm20 0-2 12-8-12z" fill="#f0fffa"/><path d="M16 21h16L24 42z" fill="#2cc4b0"/><path d="M4 21h12l8 21zm40 0H32l-8 21z" fill="#f5901f"/><path d="M14 9h20l10 12-20 21L4 21zM4 21h40M14 9l2 12 8 21 8-21 2-12M16 21l8-12 8 12" fill="none" stroke="#2e160b" stroke-width="1.8" stroke-linejoin="round"/></svg>',
};

/** The player's three blows: seconds to draw back, to come down, and to swing up again. */
const BLOWS = 3;
const WIND = 0.07;
const SLAM = 0.1;
const REBOUND = 0.32;
/** The film waits this long for a tap before it shows how, and then this long before it goes on alone. */
const SHOW_HAND = 4;
const GO_ALONE = 12;
const CALLS = ['Tap!', 'Again!', 'Now!'];
/** How long the clock will wait for the renders to decode before going ahead without them. */
const ART_WAIT = 1.5;

/** The prize a returning player is closest to, in a few words. */
function nearestPrize(engine: Engine): { icon: string; html: string } {
  const s = engine.state();
  const chest = engine.chest();
  const cost = engine.costs().nextTier;
  const level = engine.levelRoad().claimable[0];
  const place = cost === null ? '' : getTier(s.unlockedTier + 1).place;
  if (engine.daily().claimable) return { icon: giftIcon(), html: '<b>Daily gift</b> ready' };
  if (chest.ready > 0) return { icon: chestIcon(), html: '<b>Your chest</b> is ready' };
  if (cost !== null && s.coins >= cost) return { icon: mapIcon(), html: `<b>${place}</b> can open` };
  if (engine.goals().some((g) => g.done)) return { icon: goalsIcon(), html: '<b>A goal prize</b> is waiting' };
  if (level !== undefined) return { icon: trophyIcon(), html: `<b>Level ${level} prize</b> ready` };
  const saved = cost === null ? 0 : s.coins / cost;
  if (saved > chest.charge / chest.need) {
    return { icon: mapIcon(), html: `${place} is <b>${Math.floor(saved * 100)}%</b> saved` };
  }
  const left = chest.need - chest.charge;
  return { icon: chestIcon(), html: `<b>${left}</b> ${left === 1 ? 'crack' : 'cracks'} to your chest` };
}

/** The rock on the bench belongs to the player who broke the film's: say so as it comes into view. */
function announceFirst(root: HTMLElement, calm: boolean): void {
  const box = (sel: string): number => root.querySelector<HTMLElement>(sel)?.offsetHeight ?? 0;
  const none = { x: 0, y: 0 };
  const stage = computeStage({
    width: root.clientWidth, height: root.clientHeight, dpr: 1, safeTop: box('.topbar'), safeBottom: box('.dock'), coinTarget: none, gemTarget: none,
  });
  const ribbon = document.createElement('div');
  ribbon.className = calm ? 'intro-first is-calm' : 'intro-first';
  ribbon.setAttribute('role', 'status');
  ribbon.innerHTML = '<b>This one is yours!</b>';
  ribbon.style.left = `${Math.round(stage.news.x + stage.news.w / 2)}px`;
  ribbon.style.top = `${Math.round(stage.news.y + stage.news.h / 2)}px`;
  root.appendChild(ribbon);
  setTimeout(() => ribbon.remove(), 3200);
}

function run(root: HTMLElement, engine: Engine, sound: SoundSystem, replay: boolean, resolve: () => void): void {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const save = engine.state();
  const returning = save.totalCracks > 0;
  const film = replay || !returning;
  const home = !film; // the title with the player's own place, hammer and buddies on it
  const view = engine.view();
  const who: HomeWho = {
    tier: save.selectedTier, skin: save.vault.worn, hammer: hammerVisual(save.hammerLevel, save.equippedHammer),
    buddyForm: view.buddyForm, buddyCount: view.buddyCount,
  };
  const found = CRYSTALS.filter((c) => (save.discovered[c.id] ?? 0) > 0).length;

  const el = document.createElement('div');
  el.className = `intro${calm ? ' is-calm' : ''}${home ? ' is-home' : ''}`;
  el.dataset.testid = 'title-screen';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Geode Crack');
  el.innerHTML = `
    <canvas aria-hidden="true"></canvas>
    <i class="intro-vignette" aria-hidden="true"></i>
    <div class="intro-tap">
      <span class="intro-orb">${ICONS.gem}</span>
      <b><i></i>TAP TO BEGIN<i></i></b>
      <small>${ICONS.headphones}<span>Best with sound on</span></small>
    </div>
    <p class="intro-skip">Tap to skip</p>
    <div class="intro-strike" hidden>
      <i></i><i></i><b></b><span>${'<em></em>'.repeat(BLOWS)}</span>
      <div class="intro-hand" aria-hidden="true">${HAND}</div>
    </div>
    <i class="intro-flood" aria-hidden="true"></i>
    <div class="intro-ui">
      ${home ? `<p class="intro-status"><b>Level ${save.artisanLevel}</b><i></i><span>${found} of ${CRYSTALS.length} crystals</span></p>` : ''}
      <button type="button" class="intro-play" data-testid="title-play"><i></i>${home ? '<b></b>' : ''}${ICONS.play}<span>${home ? 'Tap to play' : 'PLAY'}</span></button>
      <p class="intro-line"></p>
      <div class="intro-toggles">
        <button type="button" class="intro-toggle" data-opt="muted"></button>
        <button type="button" class="intro-toggle" data-opt="music"></button>
      </div>
    </div>`;
  const canvas = el.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const play = el.querySelector<HTMLButtonElement>('.intro-play')!;
  const line = el.querySelector<HTMLElement>('.intro-line')!;
  const status = el.querySelector<HTMLElement>('.intro-status');
  const flood = el.querySelector<HTMLElement>('.intro-flood')!;
  const toggles = el.querySelector<HTMLElement>('.intro-toggles')!;
  const tapPrompt = el.querySelector<HTMLElement>('.intro-tap')!;
  const strike = el.querySelector<HTMLElement>('.intro-strike')!;
  const call = strike.querySelector('b')!;

  // Nothing underneath can be focused or pressed while the title is up.
  const covered = [...root.children].filter((n): n is HTMLElement => n instanceof HTMLElement && !n.inert);
  for (const n of covered) n.inert = true;
  root.appendChild(el);

  // ---------- picture ----------
  let key = '';
  let picture: Picture | null = null;
  let fontReady = false;
  let artReady = false; // the logo is rebuilt once the rendered art has decoded
  let placeReady = false; // so is the scenery of a returning player's title
  let scene: Home | null = null;
  let sceneKey = '';

  // what the lettering was last built from: new scenery alone does not rebuild it
  let wordsArt = false;
  let wordsFont = false;

  const place = (node: HTMLElement, x: number, y: number, w?: number, h?: number): void => {
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    if (w !== undefined) node.style.width = `${w}px`;
    if (h !== undefined) node.style.height = `${h}px`;
  };

  /** Leave the present picture on top, fading, so that what replaces it never pops. */
  const crossfade = (): void => {
    const ghost = document.createElement('canvas');
    ghost.className = 'intro-ghost';
    ghost.width = canvas.width;
    ghost.height = canvas.height;
    ghost.getContext('2d')?.drawImage(canvas, 0, 0);
    canvas.after(ghost);
    setTimeout(() => ghost.remove(), 520);
  };

  const layout = (): void => {
    const w = root.clientWidth;
    const h = root.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const nextKey = `${w}x${h}@${dpr}:${fontReady}:${artReady}:${placeReady}`;
    if (nextKey === key) return;
    key = nextKey;
    const [cw, ch] = [Math.round(w * dpr), Math.round(h * dpr)];
    // the title is up before its pictures have decoded: they arrive over the drawn ones
    if (picture && menuAt >= 0 && canvas.width === cw && canvas.height === ch) crossfade();
    const words = artReady === wordsArt && picture?.layout.w === w && picture.layout.h === h ? picture.logo : null;
    wordsArt = artReady;
    canvas.width = cw;
    canvas.height = ch;
    const l = computeTitleLayout(w, h);
    picture = { layout: l, logo: (fontReady === wordsFont && words) || buildLogo(l.logo.w, dpr), dpr };
    wordsFont = fontReady;
    if (home) {
      const now = `${w}x${h}@${dpr}:${placeReady}`;
      scene = bakeHome(picture, who, now === sceneKey ? scene : null);
      sceneKey = now;
    }
    place(play, l.play.x, l.play.y, l.play.w, l.play.h);
    play.style.fontSize = `${Math.round(home ? Math.min(l.play.h * 0.46, l.play.w * 0.125) : l.play.h * 0.56)}px`;
    if (status) place(status, l.status.x, l.status.y);
    place(flood, l.hero.x, l.hero.y);
    el.style.transformOrigin = home ? `${l.hero.x}px ${l.hero.y}px` : '';
    place(line, l.line.x, l.line.y);
    line.style.maxWidth = `${l.line.w}px`;
    place(toggles, l.toggles.x, l.toggles.y);
    place(tapPrompt, w / 2, l.landscape ? h * 0.3 : h * 0.215);
    el.classList.toggle('is-wide', l.landscape);
  };

  // ---------- words ----------
  const refreshText = (): void => {
    const s = engine.state();
    if (returning) {
      const prize = nearestPrize(engine);
      line.innerHTML = `${prize.icon}<span>${prize.html}</span>`;
    } else line.innerHTML = `<span>Now crack your own. Find all <b>${CRYSTALS.length} crystals</b>.</span>`;
    for (const b of toggles.querySelectorAll<HTMLButtonElement>('button')) {
      const sfx = b.dataset.opt === 'muted';
      const on = sfx ? !s.muted : s.music;
      b.innerHTML = `${sfx ? (on ? ICONS.soundOn : ICONS.soundOff) : on ? ICONS.musicOn : ICONS.musicOff}<span>${sfx ? 'Sound' : 'Music'} ${on ? 'on' : 'off'}</span>`;
      b.setAttribute('aria-pressed', String(on));
    }
  };

  // ---------- clock ----------
  let time = 0;
  let menuAt = -1;
  let started = false; // false while the gate waits for its tap
  let startedAt = 0; // overlay time of that tap
  let raw = 0;
  let smashAt = -1; // when the tap that starts the game came, on the returning player's title
  let smashHeard = false;
  let flareAt = -99;
  let flareIndex = -1;
  let leaving = false;
  let handed = false; // the game has the screen
  let cue = 0; // story sounds already heard
  let impactPlayed = false;
  let logoPlayed = false;
  // the player's part of the film
  let holding = false; // the hammer is up and waits for a tap
  let touchedAt = 0; // when the hold began, or its last blow landed
  let swing = -1; // seconds into a blow, or -1
  let queued = false;
  let blows = 0;
  let hitAt = -99;
  let camU = 0;
  let goingAlone = false;
  let promptAt = '';
  const tilt = { x: 0, y: 0 };
  const aim = { x: 0, y: 0 };

  const showMenu = (): void => {
    if (menuAt >= 0) return;
    menuAt = time;
    refreshText();
    el.classList.remove('is-cine');
    el.classList.add('is-menu');
  };

  /** The end of the film: the title it settles into. */
  const settleDown = (): void => {
    raw = RAW_END;
    startedAt = time - 2;
    cue = STORY_CUES.length;
    impactPlayed = true;
    if (!logoPlayed && film) sound.ui('logo');
    logoPlayed = true;
    showMenu();
  };

  /** The hammer is up: the rest is the player's. */
  const hold = (): void => {
    holding = true;
    raw = camU = BEAT.hold;
    touchedAt = time;
    while (cue < STORY_CUES.length && STORY_CUES[cue]![0] <= raw) cue++;
    el.classList.remove('is-cine');
    call.textContent = CALLS[0]!;
    strike.hidden = false;
  };

  const start = (): void => {
    if (started) return;
    started = true;
    startedAt = time;
    el.classList.remove('is-gate');
    if (!film) {
      // straight to the title, everything already in its place
      el.classList.add('is-instant');
      settleDown();
      return;
    }
    sound.ui('step');
    if (calm) {
      startedAt = time - 2;
      el.classList.add('is-fading');
      hold();
      return;
    }
    el.classList.add('is-cine');
  };

  /** A blow lands: more light each time, and the last one hands back to the film. */
  const land = (): void => {
    swing = -1;
    blows++;
    hitAt = touchedAt = time;
    el.classList.remove('is-shown');
    strike.querySelectorAll('em')[blows - 1]?.classList.add('on');
    if (blows < BLOWS) {
      sound.ui(blows === 1 ? 'mineHit' : 'mineBreak');
      // tension builds from the first blow; the last one cuts it short
      sound.ui(blows === 1 ? 'introRise' : 'reward');
      call.textContent = CALLS[blows]!;
      strike.classList.remove('is-hit');
      void strike.offsetWidth;
      strike.classList.add('is-hit');
      return;
    }
    holding = false;
    strike.hidden = true;
    raw = BEAT.impact;
  };

  /** Any tap during the film: on to the player's part, a blow, or the title. */
  const tapFilm = (): void => {
    if (!started || menuAt >= 0 || time - startedAt < 0.3) return;
    if (holding) {
      if (calm) {
        crossfade();
        holding = false;
        strike.hidden = true;
        sound.ui('introImpact');
        settleDown();
      } else if (swing >= 0) queued = true;
      else if (time - hitAt < 0.16) queued = true;
      else swing = 0;
    } else if (blows < BLOWS) {
      crossfade();
      hold();
    } else if (time - hitAt > 0.9) {
      // later than the last of a flurry of taps, so nobody skips the burst they made
      el.classList.add('is-skipped');
      settleDown();
    }
  };

  /** Moves the player's part on and says where the hammer is, in story time. */
  const hammering = (dt: number): number => {
    const idle = time - touchedAt;
    el.classList.toggle('is-shown', idle >= SHOW_HAND && swing < 0);
    if (!calm) {
      const alone = idle >= GO_ALONE || (goingAlone && time - hitAt > 0.6);
      if (idle >= GO_ALONE) goingAlone = true;
      if (swing < 0 && (alone || (queued && time - hitAt >= 0.16))) {
        queued = false;
        swing = 0;
      }
      if (swing >= 0 && (swing += dt) >= WIND + SLAM) land();
    }
    if (!holding) return storyTime(raw);
    const target = swing >= 0 && blows === BLOWS - 1 ? BEAT.slam : BEAT.hold + blows * 0.28;
    camU += (target - camU) * Math.min(1, dt * (swing >= 0 ? 16 : 7));
    const strikeEnd = BEAT.impact - 0.001; // at the impact itself the geode is open
    if (swing >= 0) {
      return swing < WIND ? lerp(BEAT.hold, BEAT.slam, easeOut(swing / WIND)) : lerp(BEAT.slam, strikeEnd, (swing - WIND) / SLAM);
    }
    const back = (time - hitAt) / REBOUND;
    if (blows > 0 && back < 1) return lerp(strikeEnd, BEAT.hold, easeInOut(back));
    return calm ? BEAT.hold : BEAT.hold + Math.sin(idle * 3) * 0.1;
  };

  /** The call to tap stays on the stone as the camera moves in. */
  const placeCall = (): void => {
    if (!picture) return;
    const at = rockOnScreen(picture.layout, camU);
    const next = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
    if (next === promptAt) return;
    promptAt = next;
    strike.style.transform = next;
    strike.style.setProperty('--r', `${Math.round(at.r)}px`);
  };

  /** The soundtrack of the film: each cue fires once, as its moment arrives. */
  const score = (u: number): void => {
    if (cue < STORY_CUES.length && u >= STORY_CUES[cue]![0]) sound.ui(STORY_CUES[cue++]![1]);
    if (!impactPlayed && raw >= BEAT.impact) {
      impactPlayed = true;
      sound.ui('introImpact');
    }
    if (!logoPlayed && u >= BEAT.logoIn + 0.35) {
      logoPlayed = true;
      sound.ui('logo');
    }
  };

  const frame = (dt: number): void => {
    time += dt;
    layout();
    if (!picture) return;
    if (started && !holding && (artReady || time - startedAt > ART_WAIT)) {
      raw = Math.min(RAW_END, raw + dt);
      if (film && blows < BLOWS && menuAt < 0 && raw >= BEAT.hold) hold();
    }
    let u = started ? storyTime(raw) : 0;
    if (holding) {
      u = hammering(dt);
      placeCall();
    } else camU = u;
    if (started) {
      if (!holding) score(u);
      if (raw >= BEAT.ui + HIT_STOP) showMenu();
    }
    tilt.x += (aim.x - tilt.x) * Math.min(1, dt * 4);
    tilt.y += (aim.y - tilt.y) * Math.min(1, dt * 4);
    ctx.setTransform(picture.dpr, 0, 0, picture.dpr, 0, 0);
    if (scene) {
      const smash = smashAt < 0 ? -1 : time - smashAt;
      if (smash >= HOME_HIT && !smashHeard) {
        smashHeard = true;
        sound.ui('introImpact');
        el.classList.add('is-struck');
      }
      drawHome(ctx, picture, scene, { time: calm ? 2 : time, tilt, smash, poke: { index: flareIndex, age: time - flareAt }, calm });
      if (smash >= HOME_HANDOVER) handOver();
      return;
    }
    drawPicture(ctx, picture, {
      // with reduced motion the idle life holds still
      time: calm ? 2 : time,
      u,
      camU: holding ? camU : u,
      blows: holding ? blows : 0,
      hit: time - hitAt,
      menu: menuAt < 0 ? 0 : time - menuAt,
      started: started ? time - startedAt : -1,
      tilt,
      flare: { index: flareIndex, age: time - flareAt },
      calm,
    });
  };

  let last = performance.now();
  let raf = 0;
  const loop = (now: number): void => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    try {
      frame(dt);
    } catch (err) {
      // A drawing fault must never leave the player stuck on the title.
      console.warn('title frame failed', err);
      showMenu();
      if (smashAt >= 0) handOver();
    }
    if (!handed) raf = requestAnimationFrame(loop);
  };

  // ---------- input ----------
  const onDown = (ev: PointerEvent): void => {
    ev.stopPropagation();
    if (leaving) return;
    if (!started) return start();
    if (menuAt < 0) return tapFilm();
    if (!picture) return;
    // the title answers to touch: the great crystal flares, the smith hops
    const rect = el.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    if ((ev.target as Element).closest('button')) return;
    if (scene) {
      // a touched buddy hops; anywhere else is a tap to play, and that waits for the finger to lift
      flareIndex = homeActorAt(scene, x, y);
      flareAt = time;
      if (flareIndex >= 0) sound.ui('buddyPick');
      return;
    }
    const { hero, ledgeY } = picture.layout;
    const near = (cx: number, cy: number, r: number): boolean => Math.hypot(x - cx, y - cy) < Math.max(28, r);
    const hit = near(hero.x, hero.y - hero.r * 1.2, hero.r * 0.9) ? 0 : near(hero.x + hero.r * 1.85, ledgeY - hero.r * 0.25, hero.r * 0.8) ? 1 : -1;
    if (hit >= 0) {
      flareIndex = hit;
      flareAt = time;
      sound.ui('reward');
    }
  };
  const onMove = (ev: PointerEvent): void => {
    if (calm) return;
    const rect = el.getBoundingClientRect();
    aim.x = ((ev.clientX - rect.left) / rect.width - 0.5) * -2;
    aim.y = ((ev.clientY - rect.top) / rect.height - 0.5) * -2;
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.repeat || leaving || !['Space', 'Enter', 'Escape'].includes(ev.code)) return;
    if (!started) {
      ev.preventDefault();
      start();
    } else if (menuAt < 0) {
      ev.preventDefault();
      tapFilm();
    } else if (ev.code !== 'Escape' && !(ev.target instanceof Element && ev.target.closest('.intro button'))) {
      ev.preventDefault();
      choosePlay();
    }
  };

  const choosePlay = (): void => {
    // After the film the menu settles for a beat, so a skipping tap can never fall through to Play.
    if (leaving || menuAt < 0 || (film && time - menuAt < 0.25)) return;
    leaving = true;
    window.removeEventListener('keydown', onKey);
    if (scene && !calm) {
      // the hammer swings first: the game takes over once the stone has burst
      smashAt = time;
      el.classList.add('is-smashing');
      return;
    }
    sound.ui('claim');
    for (let i = 0; i < 18; i++) {
      const bit = document.createElement('i');
      bit.className = 'intro-bit';
      const a = (i / 18) * Math.PI * 2;
      bit.style.left = play.style.left;
      bit.style.top = play.style.top;
      bit.style.setProperty('--dx', `${Math.cos(a) * (90 + (i % 3) * 40)}px`);
      bit.style.setProperty('--dy', `${Math.sin(a) * (60 + (i % 4) * 24)}px`);
      el.appendChild(bit);
    }
    handOver();
  };

  /** The title leaves as a still picture: every frame from here belongs to the bench coming up. */
  const handOver = (): void => {
    if (handed) return;
    handed = true;
    cancelAnimationFrame(raf);
    const through = smashAt >= 0;
    if (through) sound.ui('claim');
    el.classList.add(through ? 'is-through' : 'is-leaving');
    for (const n of covered) n.inert = false;
    resolve();
    if (!returning && engine.state().tutorial === 0) announceFirst(root, calm);
    setTimeout(() => {
      el.remove();
      releaseVariants();
    }, calm ? 250 : through ? 240 : 560);
  };

  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  window.addEventListener('keydown', onKey);
  play.addEventListener('pointerdown', () => {
    if (menuAt >= 0 && !leaving) sound.ui('press');
  });
  play.addEventListener('click', choosePlay);
  el.addEventListener('click', (ev) => {
    if (scene && flareIndex < 0 && !(ev.target as Element).closest('button')) choosePlay();
  });
  toggles.addEventListener('click', (ev) => {
    const b = (ev.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    const s = engine.state();
    if (b.dataset.opt === 'muted') engine.setOption('muted', !s.muted);
    else engine.setOption('music', !s.music);
    sound.ui('tap');
    refreshText();
  });

  document.fonts
    ?.load("64px 'Lilita One'")
    .then(() => {
      fontReady = true;
    })
    .catch(() => {});

  void preloadSprites('intro/', 'icon/coin', 'icon/gem').then(() => {
    artReady = true;
  });

  if (home) {
    void preloadSprites(`place/${who.tier}-`, ...(who.skin ? [`skins/${who.skin}`] : [])).then(() => {
      placeReady = true;
    });
  }

  refreshText();
  // Audio can only start from a gesture: the film asks for one unless it is already running or off.
  // Without the film the tap on Play is that gesture.
  if (film && !save.muted && sound.status().state !== 'running') el.classList.add('is-gate');
  layout();
  if (!el.classList.contains('is-gate')) start();
  frame(0);
  raf = requestAnimationFrame(loop);
}
