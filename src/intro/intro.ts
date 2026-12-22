/**
 * The opening: "tap to begin" (audio needs a gesture), a skippable cinematic of about
 * five seconds, and the living title menu it settles into. Owned by the OPENING agent.
 */
import './intro.css';
import { buddyForm, hammerVisual } from '../game/balance';
import { formatNum } from '../shared/theme';
import type { Engine, SoundSystem } from '../shared/types';
import { BEAT, drawPicture, HIT_STOP, RAW_END, storyTime, type Picture } from './cinematic';
import { buildLogo } from './logo';
import { buildLayers, computeTitleLayout } from './scene';

export interface Intro {
  /** Play the cinematic, show the title menu, resolve when the player chooses Play. */
  show(): Promise<void>;
}

export function createIntro(root: HTMLElement, engine: Engine, sound: SoundSystem): Intro {
  return { show: () => new Promise<void>((resolve) => run(root, engine, sound, resolve)) };
}

const svg = (body: string): string =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const SPEAKER = '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>';
const ICONS = {
  soundOn: svg(`${SPEAKER}<path d="M16.5 8.5a5 5 0 0 1 0 7M19.5 6a9 9 0 0 1 0 12"/>`),
  soundOff: svg(`${SPEAKER}<path d="m16.5 9.5 5 5m0-5-5 5"/>`),
  musicOn: svg('<path d="M9 17V5l11-2v12"/><circle cx="6" cy="17" r="3" fill="currentColor"/><circle cx="17" cy="15" r="3" fill="currentColor"/>'),
  musicOff: svg('<path d="M9 17V5l11-2v12"/><circle cx="6" cy="17" r="3"/><circle cx="17" cy="15" r="3"/><path d="M3 3l18 18"/>'),
  coin: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#FFC93C" stroke="#1E1B2E" stroke-width="2.4"/><circle cx="12" cy="12" r="5.6" fill="none" stroke="#E8930C" stroke-width="2.2"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5 19.5 12 7 19.5z" fill="#FFF4DC" stroke="#1E1B2E" stroke-width="2.6" stroke-linejoin="round"/></svg>',
};

/** Where a returning player's cinematic starts, and how fast it runs. */
const RETURN_FROM = 1.3;
const RETURN_RATE = 1.2;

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
    <p class="intro-tap"><b>Tap to begin</b><small>Best with sound on</small></p>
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
  let dpr = 1;
  let key = '';
  let picture: Picture | null = null;
  let fontReady = false;
  const look = {
    heroTier: Math.max(4, Math.min(8, save.unlockedTier)),
    buddyForm: buddyForm(save.chiselLevel),
    hammer: returning ? hammerVisual(save.hammerLevel, save.equippedHammer) : ('gold' as const),
  };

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
    const nextDpr = Math.min(2, window.devicePixelRatio || 1);
    const nextKey = `${w}x${h}@${nextDpr}:${fontReady}`;
    if (nextKey === key) return;
    key = nextKey;
    dpr = nextDpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const l = computeTitleLayout(w, h);
    picture = { layout: l, layers: buildLayers(l, dpr), logo: buildLogo(l.logo.w, dpr), ...look };
    place(play, l.play.x, l.play.y, l.play.w, l.play.h);
    play.style.fontSize = `${Math.round(l.play.h * 0.56)}px`;
    place(line, l.line.x, l.line.y);
    line.style.maxWidth = `${l.line.w}px`;
    place(toggles, l.toggles.x, l.toggles.y);
    place(tapPrompt, w / 2, h * 0.43 + l.stage.r * 1.95);
  };

  // ---------- words ----------
  const refreshText = (): void => {
    const s = engine.state();
    line.innerHTML = returning
      ? `<span>Continue: <b>Lv ${s.artisanLevel}</b></span><i></i>${ICONS.coin}<span><b>${formatNum(s.coins)}</b> coins</span>`
      : '<span>Swing the hammer. Find the crystals.</span>';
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
  let rate = 1;
  let menuAt = -1;
  let pokedAt = -99;
  let leaving = false;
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
      startedAt = time - 2; // no gate crystal hand-off in calm mode
      el.classList.add('is-fading');
      impactPlayed = logoPlayed = true;
      sound.ui('logo');
      showMenu();
      return;
    }
    el.classList.add('is-cine');
    raw = returning ? RETURN_FROM : 0;
    rate = returning ? RETURN_RATE : 1;
    sound.ui('introRise');
  };

  const skip = (): void => {
    if (menuAt >= 0 || !started || time - startedAt < 0.3) return;
    raw = RAW_END;
    startedAt = time - 2;
    impactPlayed = true;
    if (!logoPlayed) sound.ui('logo');
    logoPlayed = true;
    el.classList.add('is-skipped');
    showMenu();
  };

  const frame = (dt: number): void => {
    time += dt;
    layout();
    if (!picture) return;
    if (started) raw = Math.min(RAW_END, raw + dt * rate);
    const u = started ? storyTime(raw) : 0;
    if (started) {
      if (!impactPlayed && raw >= BEAT.impact) {
        impactPlayed = true;
        sound.ui('introImpact');
      }
      if (!logoPlayed && u >= BEAT.lock - 0.1) {
        logoPlayed = true;
        sound.ui('logo');
      }
      if (raw >= BEAT.ui + HIT_STOP) showMenu();
    }
    tilt.x += (aim.x - tilt.x) * Math.min(1, dt * 4);
    tilt.y += (aim.y - tilt.y) * Math.min(1, dt * 4);
    const poke = time - pokedAt;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPicture(ctx, picture, {
      time,
      u,
      menu: menuAt < 0 ? 0 : time - menuAt,
      started: started ? time - startedAt : -1,
      tilt,
      poke: poke < 1.2 ? poke : null,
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
    const rect = el.getBoundingClientRect();
    const b = picture.layout.buddy;
    if (Math.hypot(ev.clientX - rect.left - b.x, ev.clientY - rect.top - (b.y - b.size / 2)) < b.size * 0.75) {
      pokedAt = time;
      sound.ui('tap');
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

  refreshText();
  // Audio can only start from a gesture: ask for one unless it is already running or off.
  if (!save.muted && sound.status().state !== 'running') el.classList.add('is-gate');
  layout();
  if (!el.classList.contains('is-gate')) start();
  frame(0);
  raf = requestAnimationFrame(loop);
}
