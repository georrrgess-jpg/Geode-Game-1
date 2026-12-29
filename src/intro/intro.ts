/**
 * The opening. A new player gets "Tap to begin" (audio needs a gesture) before dark rock, then a short
 * film that stops until they have struck three times: they break the great geode, and its crystal becomes
 * the logo. It ends in their own workshop, which is the title from then on (title.ts).
 *
 * main.ts reads the classes of the root: `is-menu` and `is-gate` stand still, so the bench may be made
 * ready behind them; `is-smashing`, `is-through` and `is-leaving` are the way out.
 */
import './intro.css';
import { onBench } from '../render/benchArt';
import { keep, preloadSprites, release, sprite } from '../render/sprites';
import { CRYSTALS, getTier } from '../data/catalog';
import { hammerVisual } from '../game/balance';
import { computeStage } from '../shared/layout';
import type { Engine, Rarity, SoundSystem } from '../shared/types';
import { HAND } from '../tutorial/hand';
import { BEAT, BLOWS, BREATH, drawFilm, drawSparks, HEART_HOME, OPEN, SLAM, WIND, type FilmFrame } from './film';
import { buildLogo, type Logo } from './logo';
import { bakeView, fitRoom, HEART_CUP, type Room } from './room';
import { clamp, WARM_LIGHTS } from './scene';
import { drawGiving, drawTitle, logoFoot, PLAY_HIT, shelfOf, titleLayout, titlePictures, touchedAt, warmLead, type TitleLayout, type TitleWho } from './title';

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
  [BEAT.strike - 0.02, 'mineHit'],
  [BEAT.strike + 0.12, 'introDusk'], // the vein wakes
  [BEAT.loose - 0.06, 'mineBreak'], // it breaks loose
  [BEAT.slope + 0.12, 'step'],
  [1.96, 'step'],
  [2.32, 'step'],
  [BEAT.launch, 'introSweep'], // through the air to the roof
  [BEAT.land - 0.02, 'introImpact'], // onto the bench
  [BEAT.peek, 'press'], // somebody looks out
];

const svg = (body: string): string =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const SPEAKER = '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>';
const NOTES = '<path d="M9 17V5l11-2v12"/><circle cx="6" cy="17" r="3" fill="currentColor"/><circle cx="17" cy="15" r="3" fill="currentColor"/>';
const ICONS = {
  soundOn: svg(`${SPEAKER}<path d="M16.5 8.5a5 5 0 0 1 0 7M19.5 6a9 9 0 0 1 0 12"/>`),
  soundOff: svg(`${SPEAKER}<path d="m16.5 9.5 5 5m0-5-5 5"/>`),
  musicOn: svg(NOTES),
  musicOff: svg(`${NOTES}<path d="M3 3l18 18"/>`),
  headphones: svg('<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.6" fill="currentColor"/><rect x="17" y="14" width="4" height="6" rx="1.6" fill="currentColor"/>'),
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5 19.5 12 7 19.5z" fill="#FFF8E6" stroke="#073B22" stroke-width="2.4" stroke-linejoin="round"/></svg>',
};

/** The film waits this long for a tap before it shows how, and then this long before it goes on alone. */
const SHOW_HAND = 1.5;
const GO_ALONE = 12;
/** The gate's picture stands at most this long after the tap; without the film's pictures the title follows. */
const PACK_WAIT = 3;
/** After a blow the next one waits this long. */
const RECOVER = 0.3;
/** Pixels of canvas for one of the screen's: until the last blow, and when the title stands. */
const FILM_DENSITY = 1.5;
const TITLE_DENSITY = 2;
const LOW_DENSITY = 1.25;
const RARITY_RANK: Record<Rarity, number> = { COMMON: 0, RARE: 1, EPIC: 2, MYTHIC: 3 } as Record<Rarity, number>;
const CHIPS = 12;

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
  ribbon.innerHTML = '<b>This one is yours</b>';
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
  const view = engine.view();
  const found = CRYSTALS.filter((c) => (save.discovered[c.id] ?? 0) > 0);
  const who: TitleWho = {
    tier: save.selectedTier, skin: save.vault.worn, hammer: hammerVisual(save.hammerLevel, save.equippedHammer),
    lead: view.lead ?? null, buddyForm: view.buddyForm, buddyCount: view.buddyCount, leadStep: view.wear?.[0] ?? 0,
    best: found.sort((a, b) => (RARITY_RANK[b.rarity] ?? 0) - (RARITY_RANK[a.rarity] ?? 0) || b.tier - a.tier).slice(0, 5).map((c) => c.id),
    chest: returning && engine.chest().ready > 0,
  };
  const shelf = shelfOf(who);
  /** Until the crystal has flown home its cup is still empty. */
  const filmShelf = [...shelf];
  filmShelf[HEART_CUP] = null;

  const next = view.nextPlace ?? null;
  const goal = next ? `${getTier(save.selectedTier).place}, ${Math.floor(clamp(next.share) * 100)}% to ${getTier(save.unlockedTier + 1).place}` : '';
  const progress = returning ? goal : 'Your turn. Start with this one.';

  const el = document.createElement('div');
  el.className = `intro${calm ? ' is-calm' : ''}${film ? '' : ' is-home'}`;
  el.dataset.testid = 'title-screen';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Geode Crack');
  el.innerHTML = `
    <i class="intro-seam" aria-hidden="true"></i>
    <canvas class="intro-view" aria-hidden="true"></canvas>
    <canvas class="intro-half" aria-hidden="true"></canvas>
    <div class="intro-chips" aria-hidden="true">${'<i></i>'.repeat(CHIPS)}</div>
    <div class="intro-tap"><b>Tap to begin</b><small>${ICONS.headphones}<span>Best with sound on</span></small></div>
    <button type="button" class="intro-skip" data-testid="title-skip">Skip</button>
    <div class="intro-strike" hidden>
      <b>Tap to strike</b><span>${'<em></em>'.repeat(BLOWS)}</span>
      <div class="intro-hand" aria-hidden="true">${HAND}</div>
    </div>
    <div class="intro-ui">
      <button type="button" class="intro-play" data-testid="title-play"><u></u><i></i>${ICONS.play}<span>Play</span></button>
      <p class="intro-line"${progress ? '' : ' hidden'}>${progress}</p>
      <button type="button" class="intro-toggle" data-opt="muted"></button>
      <button type="button" class="intro-toggle" data-opt="music"></button>
    </div>`;
  const pick = <T extends Element>(sel: string): T => el.querySelector<T>(sel)!;
  const canvas = pick<HTMLCanvasElement>('.intro-view');
  const half = pick<HTMLCanvasElement>('.intro-half');
  const ctx = canvas.getContext('2d')!;
  const play = pick<HTMLButtonElement>('.intro-play');
  const line = pick<HTMLElement>('.intro-line');
  const skip = pick<HTMLButtonElement>('.intro-skip');
  const strike = pick<HTMLElement>('.intro-strike');
  const call = strike.querySelector('b')!;
  const pips = strike.querySelectorAll('em');
  const toggles = el.querySelectorAll<HTMLButtonElement>('.intro-toggle');

  // Nothing underneath can be focused or pressed while the title is up.
  const covered = [...root.children].filter((n): n is HTMLElement => n instanceof HTMLElement && !n.inert);
  for (const n of covered) n.inert = true;
  root.appendChild(el);

  // ---------- pictures ----------
  const groups = titlePictures(who);
  let filmReady = !film;
  let titleReady = false;
  const settle = (): void => {
    dirty = true;
  };
  void Promise.all([
    ...groups.map((g) => keep(g)),
    preloadSprites(...(who.skin ? [`skins/stills_${who.skin}`] : []), `geode/${who.tier}-common`),
  ]).then(() => {
    titleReady = true;
    settle();
  });
  // only the gate's own picture is in the page; the film's are fetched while it waits for its tap
  if (film) void Promise.all([keep('intro/film_'), preloadSprites('intro/gate', 'hammer/brass', 'geode/1-common')]).then(() => (filmReady = !!sprite('intro/film_peak')));

  // ---------- size ----------
  let width = root.clientWidth;
  let height = root.clientHeight;
  let dirty = true; // something the layout is made of has changed
  let density = film ? FILM_DENSITY : TITLE_DENSITY;
  let worst = 0; // frames in a row that were too long
  let room: Room | null = null;
  let layout: TitleLayout | null = null;
  let logo: Logo | null = null;
  let logoKey = '';
  let fontReady = false;
  const sizes = typeof ResizeObserver === 'function'
    ? new ResizeObserver(([entry]) => {
      const box = entry?.contentRect;
      if (!box || (box.width === width && box.height === height)) return;
      width = box.width;
      height = box.height;
      dirty = true;
    })
    : null;
  sizes?.observe(el);

  const place = (node: HTMLElement, x: number, y: number, w?: number, h?: number): void => {
    node.style.left = `${Math.round(x)}px`;
    node.style.top = `${Math.round(y)}px`;
    if (w !== undefined) node.style.width = `${Math.round(w)}px`;
    if (h !== undefined) node.style.height = `${Math.round(h)}px`;
  };

  const measure = (): void => {
    dirty = false;
    if (!width || !height) return;
    const before = room;
    if (!room || room.w !== width || room.h !== height) room = fitRoom(width, height);
    if (before && before !== room) room.view = null;
    bakeView(room, who.tier);
    layout = titleLayout(room);
    f.under = logoFoot(layout);
    if (titleReady) warmLead(ctx, layout, who);
    const { play: p, logo: words } = layout;
    const key = `${Math.round(words.w)}:${!!sprite('intro/title_logo-a')}:${fontReady}`;
    if (key !== logoKey) {
      logoKey = key;
      logo = buildLogo(words.w, Math.min(TITLE_DENSITY, window.devicePixelRatio || 1));
    }
    place(play, p.x, p.y, p.w, p.h);
    place(line, p.x, p.y + p.h / 2 + 24);
    line.style.maxWidth = `${width - 16}px`;
    strike.style.top = `${Math.round(height * (layout.landscape ? 0.82 : 0.765))}px`;
    strike.style.left = `${Math.round(layout.rock.x)}px`;
    // where the picture parts when the stone gives
    el.style.setProperty('--cx', `${((layout.rock.x / width) * 100).toFixed(2)}%`);
    el.style.setProperty('--px', `${Math.round(layout.rock.x)}px`);
    el.style.setProperty('--py', `${Math.round(layout.rock.y - layout.rock.w * 0.36)}px`);
    el.classList.toggle('is-wide', layout.landscape);
    resize();
  };

  /** Gives both canvases their size: at the start, when the screen changes, and when the density does. */
  const resize = (): void => {
    const dpr = Math.min(density, window.devicePixelRatio || 1);
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = half.width = w;
    canvas.height = half.height = h;
  };

  // ---------- words ----------
  const refreshToggles = (): void => {
    const s = engine.state();
    for (const b of toggles) {
      const sfx = b.dataset.opt === 'muted';
      const on = sfx ? !s.muted : s.music;
      b.innerHTML = sfx ? (on ? ICONS.soundOn : ICONS.soundOff) : on ? ICONS.musicOn : ICONS.musicOff;
      b.setAttribute('aria-label', sfx ? 'Sound' : 'Music');
      b.setAttribute('aria-pressed', String(on));
    }
  };

  // ---------- clock ----------
  let time = 0;
  let menuAt = -1;
  let started = false; // false while the gate waits for its tap
  let waited = 0; // seconds the tapped gate has waited for its pictures
  let rolling = false; // the film is running
  let warm = 0; // lights painted so far
  let cue = 0; // story sounds already heard
  let queued = false;
  let goingAlone = false;
  let idleFrom = 0;
  let logoHeard = false;
  let burstHeard = false;
  let smashAt = -1;
  let leaving = false;
  let parted = false; // both canvases hold the last picture
  let handed = false; // the game has the screen
  const aim = { x: 0, y: 0 };
  /** Where fingers came down on nothing in particular: a few sparks each. */
  const taps = [0, 1, 2].map(() => ({ x: 0, y: 0, at: -9 }));
  let tapNo = 0;
  const f: FilmFrame = {
    time: 0, tilt: { x: 0, y: 0 }, calm, light: 1, lean: false, under: 0, rattle: 0, poke: { what: 'none', cup: -1, age: 99 }, smash: -1, arrive: 99, logo: 1,
    u: 0, started: -1, sign: 0, blows: 0, hit: 99, swing: -1, open: -1,
  };

  const showMenu = (): void => {
    if (menuAt >= 0) return;
    menuAt = time;
    refreshToggles();
    strike.hidden = true;
    el.classList.remove('is-cine', 'is-gate');
    el.classList.add('is-menu');
    if (density !== LOW_DENSITY && density !== TITLE_DENSITY) {
      density = TITLE_DENSITY;
      resize();
    }
  };

  /** Skipped, or never begun: the title as it stands from now on. */
  const settleDown = (): void => {
    rolling = false;
    f.open = OPEN.end;
    f.arrive = 99;
    if (film && !logoHeard) sound.ui('logo');
    logoHeard = true;
    showMenu();
  };

  const begin = (): void => {
    if (started) return;
    started = true;
    if (!film) {
      el.classList.add('is-instant');
      settleDown();
      return;
    }
    el.classList.remove('is-gate');
    sound.ui('step');
    if (calm) {
      // no camera, no crash: the stone is on the bench, and one tap opens it
      rolling = true;
      f.started = 0;
      f.u = BEAT.hold;
      cue = STORY_CUES.length;
      el.classList.add('is-fading');
      hold();
    }
  };

  const roll = (): void => {
    rolling = true;
    f.started = 0;
    el.classList.add('is-cine');
  };

  const holding = (): boolean => rolling && f.u >= BEAT.hold && f.blows < BLOWS;

  /** The stone is on the bench: the rest is the player's. */
  const hold = (): void => {
    f.u = BEAT.hold;
    f.hit = 99;
    idleFrom = time;
    strike.hidden = false;
  };

  /** A blow lands. */
  const land = (): void => {
    f.swing = -1;
    f.blows++;
    f.hit = 0;
    idleFrom = time;
    el.classList.remove('is-shown');
    pips[f.blows - 1]?.classList.add('on');
    if (f.blows < BLOWS) {
      sound.ui(f.blows === 1 ? 'mineHit' : 'mineBreak');
      sound.ui(f.blows === 1 ? 'introRise' : 'reward');
      call.textContent = f.blows === 1 ? 'Again' : 'Once more';
      call.animate?.([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
    } else {
      sound.ui('mineHit');
      strike.hidden = true;
    }
  };

  const strikeStone = (): void => {
    if (calm) {
      f.blows = BLOWS;
      sound.ui('introImpact');
      settleDown();
    } else if (f.swing < 0 && f.hit > RECOVER) f.swing = 0;
    else queued = true;
  };

  /** Moves the player's part of the film on. */
  const hammering = (dt: number): void => {
    const idle = time - idleFrom;
    el.classList.toggle('is-shown', idle >= SHOW_HAND && f.swing < 0);
    if (calm) return;
    if (idle >= GO_ALONE) goingAlone = true;
    if (f.swing < 0 && (goingAlone || queued) && f.hit > (goingAlone && !queued ? 0.7 : RECOVER)) {
      queued = false;
      f.swing = 0;
    }
    if (f.swing >= 0 && (f.swing += dt) >= WIND + SLAM) land();
  };

  /** The film's clock: it runs to the hold, waits there, and runs on once the shell has given. */
  const advance = (dt: number): void => {
    f.started += dt;
    f.hit += dt;
    if (f.blows >= BLOWS) {
      f.open = f.hit < BREATH ? -1 : f.hit - BREATH;
      f.light = f.open < 0 ? 1 - 0.65 * clamp(f.hit / 0.06) : 0.35 + 0.65 * clamp(f.open / 0.45);
      f.arrive = f.open < OPEN.title ? 0 : f.open - OPEN.title;
      if (f.open >= 0 && !burstHeard) {
        burstHeard = true;
        sound.ui('introImpact');
      }
      if (f.open >= OPEN.logo && !logoHeard) {
        logoHeard = true;
        sound.ui('logo');
        el.classList.remove('is-cine'); // the words take the corner Skip stood in
      }
      if (f.open >= OPEN.ui) showMenu();
      if (f.open >= OPEN.end) settleDown();
      return;
    }
    if (f.u < BEAT.hold) {
      f.u += dt;
      while (cue < STORY_CUES.length && f.u >= STORY_CUES[cue]![0]) sound.ui(STORY_CUES[cue++]![1]);
      if (f.u >= BEAT.hold) hold();
      const since = f.u - BEAT.land;
      f.rattle = since > 0 && since < 0.6 ? Math.sin(since * 60) * 5 * Math.exp(-since * 8) : 0;
      return;
    }
    hammering(dt);
    // the second blow makes the things on the bench jump
    f.rattle = f.blows === 2 && f.hit < 0.5 ? Math.sin(f.hit * 58) * 3 * Math.exp(-f.hit * 8) : 0;
  };

  /** A phone that cannot keep up gets fewer pixels and fewer flourishes. */
  const watch = (ms: number): void => {
    worst = ms > 24 ? worst + 1 : 0;
    if (worst < 10 || density === LOW_DENSITY || !started) return;
    density = LOW_DENSITY;
    f.lean = true;
    resize();
  };

  const frame = (dt: number): void => {
    if (parted) return handOver(); // the copy had a frame of its own, and so has the game's first
    time += dt;
    if (dirty) measure();
    if (!room || !layout) return;
    if (warm < WARM_LIGHTS.length) WARM_LIGHTS[warm++]!();
    if (started && film && !rolling && menuAt < 0) {
      if (filmReady && titleReady) roll();
      else if ((waited += dt) > PACK_WAIT) settleDown();
    }
    // the logo comes up over the rock as soon as its picture and its letters are there
    if (film && f.started < 0 && f.sign < 1 && sprite('intro/title_logo-a') && sprite('intro/title_logo-b') && logoKey.includes(':true:')) f.sign = calm ? 1 : Math.min(1, f.sign + dt / 0.35);
    if (rolling) advance(dt);
    f.time = calm ? 2 : time;
    f.poke.age += dt;
    f.smash = smashAt < 0 ? -1 : time - smashAt;
    f.tilt.x += (aim.x - f.tilt.x) * Math.min(1, dt * 4);
    f.tilt.y += (aim.y - f.tilt.y) * Math.min(1, dt * 4);
    const dpr = canvas.width / width;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (film && menuAt < 0 || rolling) drawFilm(ctx, room, layout, who, logo, f.open >= HEART_HOME ? shelf : filmShelf, f);
    else drawTitle(ctx, room, layout, who, logo, shelf, f);
    for (const t of taps) if (time - t.at < 0.5) drawSparks(ctx, t.x, t.y, 46, time - t.at, 9, 0.5);
    if (f.smash >= PLAY_HIT) part(layout);
  };

  let last = performance.now();
  let raf = 0;
  const loop = (now: number): void => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    watch(now - last);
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
  const spark = (x: number, y: number): void => {
    if (calm) return;
    const t = taps[tapNo++ % taps.length]!;
    t.x = x;
    t.y = y;
    t.at = time;
  };
  const onDown = (ev: PointerEvent): void => {
    ev.stopPropagation();
    if (leaving) return;
    if (!started) return begin();
    if ((ev.target as Element).closest('button') || !room || !layout) return;
    const rect = el.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    if (menuAt < 0) {
      if (holding()) strikeStone();
      else spark(x, y);
      return;
    }
    // everything on the title answers to a touch
    const { what, cup } = touchedAt(room, layout, who, x, y);
    f.poke.what = what;
    f.poke.cup = cup;
    f.poke.age = 0;
    if (what === 'none' || what === 'window' || (what === 'cup' && !shelf[cup])) spark(x, y);
    if (what === 'rock') spark(x, y);
    sound.ui(what === 'buddy' ? 'buddyPick' : what === 'chest' ? 'chestShake' : what === 'rock' || what === 'hammer' ? 'step' : what === 'cup' && shelf[cup] ? 'reward' : 'tap');
  };
  const onMove = (ev: PointerEvent): void => {
    if (calm || !width || !height) return;
    aim.x = clamp((ev.clientX / width - 0.5) * -2, -1, 1);
    aim.y = clamp((ev.clientY / height - 0.5) * -2, -1, 1);
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.repeat || leaving || !['Space', 'Enter', 'Escape'].includes(ev.code)) return;
    if (ev.target instanceof Element && ev.target.closest('.intro button') && ev.code !== 'Escape') return;
    ev.preventDefault();
    if (!started) begin();
    else if (menuAt < 0) {
      if (ev.code === 'Escape') settleDown();
      else if (holding()) strikeStone();
    } else if (ev.code !== 'Escape') choosePlay();
  };

  const choosePlay = (): void => {
    // After the film the menu settles for a beat, so a late tap can never fall through to Play.
    if (leaving || menuAt < 0 || (film && time - menuAt < 0.25)) return;
    leaving = true;
    window.removeEventListener('keydown', onKey);
    if (calm) {
      sound.ui('claim');
      handOver();
      return;
    }
    // the title stands now, whatever of the film was still under way
    rolling = false;
    f.arrive = 99;
    f.open = OPEN.end;
    // the hammer swings first: the game takes over as the stone gives
    smashAt = time;
    el.classList.add('is-smashing');
  };

  /** The stone gives. The last picture stands on two canvases, each showing one side of the seam, and they part like curtains. */
  const part = (l: TitleLayout): void => {
    parted = true;
    drawGiving(ctx, l, time);
    half.getContext('2d')!.drawImage(canvas, 0, 0);
    sound.ui('introImpact');
  };

  const handOver = (): void => {
    if (handed) return;
    handed = true;
    cancelAnimationFrame(raf);
    sizes?.disconnect();
    const through = smashAt >= 0;
    if (through) sound.ui('claim');
    el.classList.add(through ? 'is-through' : 'is-leaving');
    for (const n of covered) n.inert = false;
    resolve();
    if (!returning && engine.state().tutorial === 0) announceFirst(root, calm);
    setTimeout(() => {
      el.remove();
      canvas.width = canvas.height = half.width = half.height = 0; // the pixels go now, not when the page next tidies up
      const { selectedTier } = engine.state();
      const { worn } = engine.state().vault;
      // the bench goes on using its place, its crystals and the worn skin
      const inUse = (name: string): boolean => name.startsWith(`place/${selectedTier}-`) || onBench(name) || (!!worn && name.includes(worn));
      for (const g of groups) release(g, 2, inUse);
      if (film) release('intro/', 1);
    }, calm ? 250 : 420);
  };

  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  window.addEventListener('keydown', onKey);
  play.addEventListener('pointerdown', () => {
    if (menuAt >= 0 && !leaving) sound.ui('press');
  });
  play.addEventListener('click', choosePlay);
  el.addEventListener('click', (ev) => {
    // the stone on the bench is the other way in
    if (menuAt >= 0 && time - menuAt > 0.25 && f.poke.what === 'rock' && f.poke.age < 0.6 && !(ev.target as Element).closest('button')) choosePlay();
  });
  skip.addEventListener('click', () => {
    if (!rolling || menuAt >= 0) return;
    sound.ui('tap');
    settleDown();
  });
  for (const b of toggles) {
    b.addEventListener('click', () => {
      const s = engine.state();
      if (b.dataset.opt === 'muted') engine.setOption('muted', !s.muted);
      else engine.setOption('music', !s.music);
      sound.ui('tap');
      refreshToggles();
    });
  }

  document.fonts
    ?.load("64px 'Lilita One'")
    .then(() => {
      fontReady = true;
      dirty = true;
    })
    .catch(() => {});

  refreshToggles();
  // Audio can only start from a gesture: the film asks for one unless it is already running or off.
  // Without the film the tap on Play is that gesture.
  if (film && !save.muted && sound.status().state !== 'running') el.classList.add('is-gate');
  measure();
  if (!el.classList.contains('is-gate')) begin();
  frame(0);
  raf = requestAnimationFrame(loop);
}
