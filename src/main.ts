/** Integration and wiring. Owned by the lead orchestrator. */
import { tooEarly } from './game/dialState';
import './fonts.css';
import { onBench, rockArt, stockHammers, stockPlace } from './render/benchArt';
import { requestPlaceArt } from './render/bgPlace';
import { dropSprites, heaviest, hold, keep, preloadSprites, release, warmSprites, weight } from './render/sprites';
import './styles.css';
import { createSound, soundBusy } from './audio/sound';
import { createEngine } from './game/engine';
import { createRenderer } from './render/renderer';
import { onHighFive } from './render/buddyStage';
import './render/standin'; // drawings for pictures that never come
import { radiantOpensAt } from './render/fxRadiant'; // after the renderer, which sets the order of the layers
import { createQuality } from './render/quality';
import { createStorage } from './save/storage';
import { openCloudBackend, type ClaudeHost } from './save/cloud';
import { hammerVisual, HAMMER_LOOK_EVERY, MAX_DT } from './game/balance';
import { ofWornSkin, setSkinTint, setSkinTitans } from './vault/skinArt';
import { getCrystal } from './data/catalog';
import { toldByScene } from './ui/celebrate';
import { createHud } from './ui/hud';
import { createIntro } from './intro/intro';
import { createTutorial } from './tutorial/tutorial';
import type { EquippedHammer, GeodeDebug, SaveState } from './shared/types';

interface HotHost {
  hot?: {
    snapshot?: (fn: () => unknown) => void;
    ready?: (fn: (data: unknown) => void) => void;
    data?: unknown;
  };
}

function boot(hotData: unknown, backend?: Parameters<typeof createStorage>[0]): void {
  const shell = document.getElementById('shell') as HTMLDivElement;
  const canvas = document.getElementById('stage-canvas') as HTMLCanvasElement;
  const hudRoot = document.getElementById('hud') as HTMLDivElement;

  const storage = createStorage(backend);
  // A republished artifact hands the previous page's save across the reload.
  const carried = (hotData as { save?: SaveState } | undefined)?.save;
  if (carried) storage.save(carried);

  const engine = createEngine({ storage, perks: true });
  let titleUp = false;
  const { selectedTier: here } = engine.state();
  const inHand = (level = engine.state().hammerLevel) => hammerVisual(level, engine.state().equippedHammer);
  /** A dig goes on with the hammer it was begun with. */
  const inMine = () => {
    const { dig, hammerLevel, equippedHammer } = engine.state();
    return dig.run ? [hammerVisual(hammerLevel, (dig.run.hammer ?? equippedHammer) as EquippedHammer)] : [];
  };
  /** The rock on the bench and the hammer in hand are decoded at once, everything else once the title is over. */
  const benchArt = Promise.all([preloadSprites(...rockArt(engine.view().geode)), stockHammers(inHand(), ...inMine())]);
  requestPlaceArt(here); // the place itself is the first thing seen after Play
  const stock = (): Promise<unknown> => {
    const { hammerLevel, selectedTier } = engine.state();
    return Promise.all([stockPlace(selectedTier), stockHammers(inHand(), inHand(hammerLevel + HAMMER_LOOK_EVERY), ...inMine())]);
  };
  let restAsked = false;
  const fetchRest = (): void => {
    if (restAsked) return;
    restAsked = true;
    void benchArt.then(stock).then(() => warmSprites(['chest/', 'gift/', 'vault/', 'skins/stills_', 'map/', `geode/${here + 1}-`, 'place/', 'workshop/', 'skins/', 'dig/']));
  };
  const sound = createSound();
  sound.install(window);
  sound.setOptions(engine.state().muted, engine.state().music);

  const save = engine.state();
  sound.setVolumes(save.musicVol ?? 0.8, save.sfxVol ?? 1);
  sound.setHaptics(save.haptics ?? true);
  sound.handle({ type: 'select-tier', tier: save.selectedTier }); // the music of the saved place
  sound.handle({ type: 'equip-hammer', id: save.equippedHammer });
  if (save.buddies.lead) sound.handle({ type: 'buddy-brought', id: save.buddies.lead, slot: 0 });

  const renderer = createRenderer(canvas);
  onHighFive(() => engine.highFive());
  const hud = createHud(hudRoot, engine, sound);
  const tutorial = createTutorial(shell, engine, sound);

  // two skins show how the player is doing: the colour of the last find, and a stone for every Titan beaten
  const countTitans = (): void => setSkinTitans(engine.state().titan.medals.filter((m) => m >= 3).length);
  countTitans();
  let found = '';
  engine.on((e) => {
    if (e.type === 'titan-result') countTitans();
    const find = engine.view().split?.result.crystalId ?? found;
    if (find !== found) setSkinTint(getCrystal((found = find)).color);
    // what a scene or a moment is about to tell, the bench does not say as well
    if (!toldByScene(e)) renderer.handle(e, engine.view());
    sound.handle(e);
    hud.handle(e);
    tutorial.handle(e);
    if (!titleUp && (e.type === 'select-tier' || e.type === 'equip-hammer' || e.type === 'hammer-evolve')) setTimeout(() => void stock(), 60); // (not in the frame of the tap)
    if (e.type === 'high-five') sound.ui('highFive');
    else if (e.type === 'buddy-chip') setTimeout(() => sound.ui('buddyPick'), 200); // as the pick lands
    if (e.type === 'critter-out') sound.ui('moleRoll');
    if (e.type === 'egg-laid') sound.ui('eggLand');
    if (e.type === 'egg-crack') sound.ui('eggCrack');
    if (e.type === 'egg-ready') sound.ui('buddyCall');
    if (e.type === 'buddy-brought') sound.ui('buddyEquip');
    if (e.type === 'chapter-prize') sound.ui('placeSeal');
    if (e.type === 'buddy-mastery') sound.ui('buddyCall');
    if (e.type === 'perk-charge' && e.full) sound.ui('perkFull');
    if (e.type === 'perk-fire') sound.ui('perkSpend');
    else if (e.type === 'radiant') {
      // the hush, then the chime as the shell gives and the light breaks out
      sound.ui('radiantHush');
      const { split } = engine.view();
      if (split) setTimeout(() => sound.ui('radiantChime'), radiantOpensAt(split.result, engine.view().geode.isGolden) * 1000);
    }
    if (e.type === 'options') {
      sound.setOptions(e.muted, e.music);
      sound.setVolumes(e.musicVol, e.sfxVol);
      sound.setHaptics(e.haptics);
    }
  });
  renderer.onPickup((kind, left) => {
    sound.pickup(kind);
    hud.bump(kind, left);
  });

  let layoutKey = '';
  const quality = createQuality();
  // The shell's size is read when it changes, not every frame: reading it can force a relayout.
  let width = 0;
  let height = 0;
  const measureShell = (): void => {
    width = shell.clientWidth;
    height = shell.clientHeight;
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(measureShell).observe(shell);
  window.addEventListener('resize', measureShell);
  measureShell();
  /** The bench stands painted under the title. A new layout starts it afresh. */
  let prepared = false;
  const syncLayout = (): void => {
    if (width === 0 || height === 0) {
      measureShell();
      if (width === 0 || height === 0) return;
    }
    const dpr = Math.min(quality.maxDpr, window.devicePixelRatio || 1);
    const insets = hud.insets();
    const key = [width, height, dpr, insets.safeTop, insets.safeBottom, insets.coinTarget.x, insets.coinTarget.y, insets.gemTarget.x].join();
    if (key === layoutKey) return;
    layoutKey = key;
    prepared = false;
    renderer.setLayout({ width, height, dpr, lean: quality.lean, ...insets });
  };

  /** Where the stage is in the window: asked for with a tap, so it is measured again only once it may have moved. */
  let box: DOMRect | null = null;
  const stageBox = (): DOMRect => (box ??= canvas.getBoundingClientRect());
  const moved = (): void => {
    box = null;
  };
  window.addEventListener('resize', moved);
  window.addEventListener('scroll', moved, { passive: true, capture: true });

  // Tapping the workbench strikes, unless it lands on a hidden spot.
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    ev.preventDefault();
    const rect = stageBox();
    const secret = renderer.pointer(ev.clientX - rect.left, ev.clientY - rect.top, engine.view());
    if (secret === 'critter') engine.claimCritter();
    else if (secret && secret !== 'block') {
      engine.claimSecret(secret);
      // the lead leads to his page (a raised hand is met before this: buddyStage.ts answers 'block')
      if (secret === 'chisel' && engine.view().phase === 'IDLE' && !engine.view().recutOffer) hud.openBuddies();
    }
    else if (!secret) {
      const at = renderer.toRock(ev.clientX - rect.left, ev.clientY - rect.top);
      if (!tooEarly(engine.view())) engine.tapAt(at.u, at.v);
    }
  });
  window.addEventListener('keydown', (ev) => {
    if (ev.repeat || (ev.code !== 'Space' && ev.code !== 'Enter')) return;
    const target = ev.target as HTMLElement | null;
    if (target && target.closest('button, input, [role="dialog"]')) return;
    ev.preventDefault();
    if (!tooEarly(engine.view())) engine.tap();
  });
  shell.addEventListener('contextmenu', (ev) => ev.preventDefault());

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') engine.onHidden();
    else engine.onVisible();
  });
  window.addEventListener('pagehide', () => engine.onHidden());
  // a page taken out of the browser's back-and-forward store
  window.addEventListener('pageshow', (ev) => {
    if (ev.persisted && document.visibilityState !== 'hidden') engine.onVisible();
  });

  // Debug / QA hook: the engine publishes game fields, main adds renderer and audio probes.
  const debug = window.__GEODE_DEBUG__;
  if (debug) {
    Object.defineProperties(debug, {
      particles: { get: () => renderer.particleCount(), enumerable: true, configurable: true },
      audioState: { get: () => sound.status().state, enumerable: true, configurable: true },
      words: { get: () => renderer.words?.() ?? [], enumerable: true, configurable: true },
    } satisfies Partial<Record<keyof GeodeDebug, PropertyDescriptor>>);
    Object.defineProperty(debug, 'weight', { get: weight, configurable: true }); // megabytes of pictures, for tests
    Object.defineProperty(debug, 'pictures', { value: heaviest, configurable: true });
  }

  (window as unknown as { claude?: HotHost }).claude?.hot?.snapshot?.(() => {
    engine.flush(); // bank coins held on a re-cut offer before handing the save over
    return { save: engine.state() };
  });

  // The title screen covers the workbench; the game holds still until Play.
  let playedFrom = 0;
  const titles = shell.getElementsByClassName('intro');
  /** The title's menu, or its first question, stands still enough to work behind. */
  const titleRests = (): boolean => /\bis-(menu|gate)\b/.test(titles[0]?.className ?? '');
  const titleLeaves = (): boolean => /\bis-(smashing|through|leaving)\b/.test(titles[0]?.className ?? 'is-leaving');

  // While nothing is asked of it the page makes the bench ready, one small step at a time.
  let slicing = false;
  const slice = (): void => {
    slicing = false;
    if (titleUp && !prepared) prepared = renderer.prepare?.(engine.view()) ?? true;
  };
  const sliceWhenIdle = (): void => {
    if (slicing || prepared) return;
    slicing = true;
    if (typeof requestIdleCallback === 'function') requestIdleCallback(slice, { timeout: 60 });
    else setTimeout(slice, 0);
  };

  /** The HUD under the title is neither painted nor kept up to date. It returns as the title starts to go. */
  let hudAway = false;
  const showHud = (on: boolean): void => {
    if (hudAway === !on) return;
    hudAway = !on;
    hudRoot.style.visibility = on ? '' : 'hidden';
  };

  const raiseTitle = (): void => {
    titleUp = true;
    engine.setPaused(true, 'title');
    sound.setScene('title');
  };
  /** Play: the bench is handed over once it is ready, and at the latest when the title has faded. */
  const HAND_OVER = 220;
  const dropTitle = (): void => {
    const until = performance.now() + HAND_OVER;
    showHud(true);
    const go = (): void => {
      const start = performance.now();
      while (!prepared && performance.now() - start < 6) prepared = renderer.prepare?.(engine.view()) ?? true;
      if (!prepared && performance.now() < until) {
        requestAnimationFrame(go);
        return;
      }
      titleUp = false;
      playedFrom = performance.now();
      engine.setPaused(false, 'title');
      sound.setScene('game');
      // the first frames of the bench are full enough: the rest of the change waits its turn
      setTimeout(() => {
        if (!titleUp) dropSprites('intro/');
      }, 1500);
      fetchRest();
    };
    go();
  };
  const intro = createIntro(shell, engine, sound);
  // Settings can show the opening again.
  shell.addEventListener('watch-film', () => {
    if (titleUp) return;
    raiseTitle();
    void intro.show({ film: true }).finally(() => dropTitle());
  });
  if (!window.__SKIP_INTRO__) {
    raiseTitle();
    void intro.show().finally(() => dropTitle());
  } else {
    sound.setScene('game');
    fetchRest();
  }

  // A finger on a door is the moment to decode what is behind it: the screen then opens without a hitch.
  // Only what is drawn on a canvas there: pages show their pictures by address, and all the skins would unpack 125 MB.
  const BEHIND: Record<string, string[]> = {
    'nav-map': ['map/'], 'tier-chip': ['map/'], 'dig-btn': ['dig/'], 'shop-btn': ['hammer/'],
    'vault-btn': ['vault/roll_geode', 'vault/roll_seam', 'vault/roll_rest', 'vault/plinth', 'vault/dial', 'vault/wheel'],
    'chest-btn': ['chest/stage', 'chest/lock'], // (all of its three grades would unpack 30 MB)
  };
  /** When a finger last touched anything but the rock: a menu may be built in the frames after it. */
  let menuTouched = -1e9;
  shell.addEventListener('pointerdown', (ev) => {
    const id = (ev.target as Element | null)?.closest?.<HTMLElement>('[data-testid]')?.dataset.testid ?? '';
    if (id !== 'crack-btn' && id !== 'stage-canvas') menuTouched = performance.now();
    if (BEHIND[id]) for (const group of BEHIND[id]) void keep(group);
  }, { capture: true, passive: true });

  // Find and prize screens and the Deep Dig are solid and fill the shell: nothing drawn behind them is seen.
  const covers = shell.getElementsByClassName('reveal');
  const digs = shell.getElementsByClassName('dg-screen');
  const titans = shell.getElementsByClassName('tt-screen');
  const vaults = shell.getElementsByClassName('vault-screen');
  const solid = (found: HTMLCollectionOf<Element>): boolean => found.length > 0 && !found[0]!.classList.contains('leaving');
  // The Hammer Shop covers all but a dim strip of the bench, so the bench holds its last picture.
  const forges = shell.getElementsByClassName('sheet-shop');
  const shopUp = (): boolean => forges.length > 0 && !forges[0]!.closest('.closing');
  const hidden = (): boolean => solid(covers) || solid(digs) || solid(titans) || solid(vaults) || shopUp();

  // What a closed screen drew is let go a while after it has gone.
  const sheets = shell.getElementsByClassName('sheet');
  const GROUPS: Array<{ of: HTMLCollectionOf<Element>; groups: string[]; open: boolean }> = [
    { of: digs, groups: ['dig/'], open: false },
    { of: titans, groups: ['titan/'], open: false },
    { of: vaults, groups: ['vault/', 'skins/'], open: false },
    { of: forges, groups: ['hammer/', 'skins/'], open: false },
    { of: sheets, groups: ['map/', 'chest/', 'gift/'], open: false },
    { of: covers, groups: ['chest/', 'gift/', 'map/'], open: false },
  ];
  const stays = (name: string): boolean => ofWornSkin(name) || onBench(name);
  let screens = 0;
  /** Called once a frame: reads live lists, never the layout. */
  const watchScreens = (now: number): void => {
    let n = 0;
    for (const g of GROUPS) {
      n += g.of.length;
      const open = g.of.length > 0;
      if (open === g.open) continue;
      g.open = open;
      // opened again before its time was up, by any way in: what it draws stays
      for (const group of g.groups) {
        if (open) hold(group);
        else if (!GROUPS.some((other) => other.open && other.groups.includes(group))) {
          release(group, 30, stays);
          // and what the touch of its button had begun to unpack
          for (const part of Object.values(BEHIND).flat()) if (part !== group && part.startsWith(group)) release(part, 30, stays);
        }
      }
    }
    if (n !== screens) menuTouched = now; // a pop-up nobody touched is a menu being built, too
    screens = n;
  };
  const MENU_BUILT = 400;
  const JUST_PLAYED = 600;

  let covered = false;
  let last = performance.now();
  let artReady = false;
  let started = false;
  const artDone = (): boolean => (artReady = true);
  benchArt.then(artDone, artDone);
  const frame = (now: number): void => {
    const dt = Math.min(MAX_DT, Math.max(0, (now - last) / 1000));
    // slow frames while pictures decode or sound is being mixed say nothing about the phone
    if (!titleUp && artReady && !soundBusy() && now - menuTouched > MENU_BUILT && now - playedFrom > JUST_PLAYED
      && document.visibilityState !== 'hidden') quality.sample(now - last);
    last = now;
    syncLayout();
    const simDt = renderer.update(dt, engine.view());
    if (simDt > 0) engine.update(simDt);
    const view = engine.view();
    // Resolution only changes between rocks, where the repaint it costs goes unnoticed.
    if (view.phase === 'IDLE') quality.settle();
    if (titleUp) {
      if (!started) hud.update(dt, view); // once, so that the bars have their size
      showHud(titleLeaves());
      if (!hudAway) hud.update(dt, view);
      if (artReady && (titleRests() || titleLeaves())) sliceWhenIdle();
    } else {
      hud.update(dt, view);
      watchScreens(now);
      sound.setScene(solid(digs) ? 'dig' : 'game'); // the Deep Dig has its own music
      tutorial.update(dt, view);
      const under = hidden();
      // looping decoration behind a solid screen is never seen: hold it still
      if (under !== covered) shell.classList.toggle('is-covered', (covered = under));
      if (!under) renderer.render(view);
    }
    started = true;
    requestAnimationFrame(frame);
  };
  syncLayout();
  requestAnimationFrame((now) => {
    frame(now);
    const splash = document.getElementById('splash');
    splash?.classList.add('gone');
    setTimeout(() => splash?.remove(), 350);
  });
}

/** As an artifact, the save is fetched from the player's account before the game is built. */
function start(hotData: unknown): void {
  const claude = (window as unknown as { claude?: ClaudeHost }).claude;
  if (!claude?.use) return boot(hotData);
  void openCloudBackend(claude, 10_000)
    .catch(() => undefined)
    .then((backend) => {
      boot(hotData, backend);
    });
}

const hot = (window as unknown as { claude?: HotHost }).claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data);
