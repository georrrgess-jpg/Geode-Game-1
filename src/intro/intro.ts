/**
 * The opening: "tap to begin" (audio needs a gesture) over the mountain at dusk, a skippable
 * film of about ten seconds, and the living title screen it settles into.
 */
import './intro.css';
import { preloadSprites } from '../render/sprites';
import { formatNum } from '../shared/theme';
import { coinIcon } from '../ui/icons';
import type { Engine, SoundSystem } from '../shared/types';
import { BEAT, drawPicture, HIT_STOP, RAW_END, storyTime, type Picture } from './cinematic';
import { buildLogo } from './logo';
import { computeTitleLayout, releaseVariants } from './scene';

export interface Intro {
  /** Play the cinematic, show the title menu, resolve when the player chooses Play. */
  show(): Promise<void>;
}

export function createIntro(root: HTMLElement, engine: Engine, sound: SoundSystem): Intro {
  return { show: () => new Promise<void>((resolve) => run(root, engine, sound, resolve)) };
}

/** The film's own small sounds, by story time; the riser, the blow and the logo are timed in `score`. */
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

/** A returning player's film opens in the workshop, as the geode is set down: about five seconds. */
const RETURN_FROM = 5.38;
/** How long the clock will wait for the renders to decode before going ahead without them. */
const ART_WAIT = 1.5;

function run(root: HTMLElement, engine: Engine, sound: SoundSystem, resolve: () => void): void {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const save = engine.state();
  const returning = save.totalCracks > 0;

  const el = document.createElement('div');
  el.className = calm ? 'intro is-calm' : 'intro';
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
    <div class="intro-ui">
      <button type="button" class="intro-play" data-testid="title-play"><i></i>${ICONS.play}<span>PLAY</span></button>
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
  const toggles = el.querySelector<HTMLElement>('.intro-toggles')!;
  const tapPrompt = el.querySelector<HTMLElement>('.intro-tap')!;

  // Nothing underneath can be focused or pressed while the title is up.
  const covered = [...root.children].filter((n): n is HTMLElement => n instanceof HTMLElement && !n.inert);
  for (const n of covered) n.inert = true;
  root.appendChild(el);

  // ---------- picture ----------
  let key = '';
  let picture: Picture | null = null;
  let fontReady = false;
  let artReady = false; // the logo is rebuilt once the rendered art has decoded

  const place = (node: HTMLElement, x: number, y: number, w?: number, h?: number): void => {
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    if (w !== undefined) node.style.width = `${w}px`;
    if (h !== undefined) node.style.height = `${h}px`;
  };

  const layout = (): void => {
    const w = root.clientWidth;
    const h = root.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const nextKey = `${w}x${h}@${dpr}:${fontReady}:${artReady}`;
    if (nextKey === key) return;
    key = nextKey;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const l = computeTitleLayout(w, h);
    picture = { layout: l, logo: buildLogo(l.logo.w, dpr), dpr };
    place(play, l.play.x, l.play.y, l.play.w, l.play.h);
    play.style.fontSize = `${Math.round(l.play.h * 0.56)}px`;
    place(line, l.line.x, l.line.y);
    line.style.maxWidth = `${l.line.w}px`;
    place(toggles, l.toggles.x, l.toggles.y);
    place(tapPrompt, w / 2, l.landscape ? h * 0.3 : h * 0.215);
    el.classList.toggle('is-wide', l.landscape);
  };

  // ---------- words ----------
  const refreshText = (): void => {
    const s = engine.state();
    line.innerHTML = returning
      ? `<span>Continue: <b>Lv ${s.artisanLevel}</b></span><i></i>${coinIcon()}<span><b>${formatNum(s.coins)}</b> coins</span>`
      : '<span>Crack geodes. Collect <b>48 crystals</b>.</span>';
    for (const b of toggles.querySelectorAll<HTMLButtonElement>('button')) {
      const sfx = b.dataset.opt === 'muted';
      const on = sfx ? !s.muted : s.music;
      b.innerHTML = `${sfx ? (on ? ICONS.soundOn : ICONS.soundOff) : on ? ICONS.musicOn : ICONS.musicOff}<span>${sfx ? 'Sound' : 'Music'} ${on ? 'on' : 'off'}</span>`;
      b.setAttribute('aria-pressed', String(on));
    }
  };

  // ---------- clock ----------
  let time = 0;
  let started = false; // false while the gate waits for its tap
  let startedAt = 0; // overlay time of that tap
  let raw = 0;
  let menuAt = -1;
  let flareAt = -99;
  let flareIndex = -1;
  let leaving = false;
  let cue = 0; // story sounds already heard
  let risePlayed = false;
  let impactPlayed = false;
  let logoPlayed = false;
  const tilt = { x: 0, y: 0 };
  const aim = { x: 0, y: 0 };

  const showMenu = (): void => {
    if (menuAt >= 0) return;
    menuAt = time;
    refreshText();
    el.classList.remove('is-cine');
    el.classList.add('is-menu');
  };

  const start = (): void => {
    if (started) return;
    started = true;
    startedAt = time;
    el.classList.remove('is-gate');
    if (calm) {
      raw = RAW_END;
      startedAt = time - 2;
      el.classList.add('is-fading');
      cue = STORY_CUES.length;
      risePlayed = impactPlayed = logoPlayed = true;
      sound.ui('logo');
      showMenu();
      return;
    }
    el.classList.add('is-cine');
    raw = returning ? RETURN_FROM : 0;
    // a returning player does not hear the sounds of the part that is not shown
    while (cue < STORY_CUES.length && STORY_CUES[cue]![0] < raw) cue++;
    sound.ui('step');
  };

  const skip = (): void => {
    if (menuAt >= 0 || !started || time - startedAt < 0.3) return;
    raw = RAW_END;
    startedAt = time - 2;
    cue = STORY_CUES.length;
    risePlayed = impactPlayed = true;
    if (!logoPlayed) sound.ui('logo');
    logoPlayed = true;
    el.classList.add('is-skipped');
    showMenu();
  };

  /** The soundtrack of the film: each cue fires once, as its moment arrives. */
  const score = (u: number): void => {
    if (cue < STORY_CUES.length && u >= STORY_CUES[cue]![0]) sound.ui(STORY_CUES[cue++]![1]);
    if (!risePlayed && u >= BEAT.riser) {
      risePlayed = true;
      sound.ui('introRise');
    }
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
    if (started && (artReady || time - startedAt > ART_WAIT)) raw = Math.min(RAW_END, raw + dt);
    const u = started ? storyTime(raw) : 0;
    if (started) {
      score(u);
      // the skip hint leaves with the letterbox, so it never sits across the logo
      if (u >= BEAT.open) el.classList.remove('is-cine');
      if (raw >= BEAT.ui + HIT_STOP) showMenu();
    }
    tilt.x += (aim.x - tilt.x) * Math.min(1, dt * 4);
    tilt.y += (aim.y - tilt.y) * Math.min(1, dt * 4);
    ctx.setTransform(picture.dpr, 0, 0, picture.dpr, 0, 0);
    drawPicture(ctx, picture, {
      // with reduced motion the idle life holds still
      time: calm ? 2 : time,
      u,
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
    }
    raf = requestAnimationFrame(loop);
  };

  // ---------- input ----------
  const onDown = (ev: PointerEvent): void => {
    ev.stopPropagation();
    if (leaving) return;
    if (!started) return start();
    if (menuAt < 0) return skip();
    if (!picture) return;
    // the title answers to touch: the great crystal flares, the smith hops
    const rect = el.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    if ((ev.target as Element).closest('button')) return;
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
      skip();
    } else if (ev.code !== 'Escape' && !(ev.target instanceof Element && ev.target.closest('.intro button'))) {
      ev.preventDefault();
      choosePlay();
    }
  };

  const choosePlay = (): void => {
    // The menu settles for a beat, so a skipping tap can never fall through to Play.
    if (leaving || menuAt < 0 || time - menuAt < 0.25) return;
    leaving = true;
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
    el.classList.add('is-leaving');
    for (const n of covered) n.inert = false;
    window.removeEventListener('keydown', onKey);
    resolve();
    setTimeout(() => {
      cancelAnimationFrame(raf);
      el.remove();
      releaseVariants();
    }, calm ? 250 : 560);
  };

  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  window.addEventListener('keydown', onKey);
  play.addEventListener('pointerdown', () => {
    if (menuAt >= 0 && !leaving) sound.ui('press');
  });
  play.addEventListener('click', choosePlay);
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

  refreshText();
  // Audio can only start from a gesture: ask for one unless it is already running or off.
  if (!save.muted && sound.status().state !== 'running') el.classList.add('is-gate');
  layout();
  if (!el.classList.contains('is-gate')) start();
  frame(0);
  raf = requestAnimationFrame(loop);
}
