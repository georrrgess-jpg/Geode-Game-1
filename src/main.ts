/** Integration and wiring. Owned by the lead orchestrator. */
import './fonts.css';
import { requestPlaceArt } from './render/bgPlace';
import { dropSprites, preloadSprites, warmSprites } from './render/sprites';
import './styles.css';
import { createSound, soundBusy } from './audio/sound';
import { createEngine } from './game/engine';
import { createRenderer } from './render/renderer';
import { onHighFive } from './render/buddyStage';
import { radiantOpensAt } from './render/fxRadiant'; // after the renderer, which sets the order of the layers
import { createQuality } from './render/quality';
import { createStorage } from './save/storage';
import { openCloudBackend, type ClaudeHost } from './save/cloud';
import { MAX_DT } from './game/balance';
import { createHud } from './ui/hud';
import { createIntro } from './intro/intro';
import { createTutorial } from './tutorial/tutorial';
import type { GeodeDebug, SaveState } from './shared/types';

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
  const { selectedTier: here } = engine.state();
  /** What the bench needs is decoded at once; the rest is only fetched, once the title is over. */
  const benchArt = preloadSprites(`geode/${here}-`, 'geode/burst', 'geode/trait', 'crystal/', 'hammer/', 'buddy/');
  requestPlaceArt(here); // the place itself is the first thing seen after Play
  const fetchRest = (): void => {
    void benchArt.then(() => warmSprites([`geode/${here + 1}-`, 'place/', 'workshop/', 'map/', 'vault/', 'skins/', 'dig/']));
  };
  const sound = createSound();
  sound.install(window);
  sound.setOptions(engine.state().muted, engine.state().music);

  const save = engine.state();
  sound.setVolumes(save.musicVol ?? 0.8, save.sfxVol ?? 1);
  sound.setHaptics(save.haptics ?? true);
  sound.handle({ type: 'select-tier', tier: save.selectedTier }); // the music of the saved place

  const renderer = createRenderer(canvas);
  onHighFive(() => engine.highFive());
  const hud = createHud(hudRoot, engine, sound);
  const tutorial = createTutorial(shell, engine, sound);

  engine.on((e) => {
    renderer.handle(e, engine.view());
    sound.handle(e);
    hud.handle(e);
    tutorial.handle(e);
    if (e.type === 'high-five') sound.ui('highFive');
    else if (e.type === 'buddy-chip') setTimeout(() => sound.ui('buddyPick'), 200); // as the pick lands
    if (e.type === 'critter-out') sound.ui('moleRoll');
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
    renderer.setLayout({ width, height, dpr, lean: quality.lean, ...insets });
  };

  // Tapping the workbench strikes, unless it lands on a hidden spot.
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    ev.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const secret = renderer.pointer(ev.clientX - rect.left, ev.clientY - rect.top, engine.view());
    if (secret === 'critter') engine.claimCritter();
    else if (secret && secret !== 'block') engine.claimSecret(secret);
    else if (!secret) {
      const at = renderer.toRock(ev.clientX - rect.left, ev.clientY - rect.top);
      engine.tapAt(at.u, at.v);
    }
  });
  window.addEventListener('keydown', (ev) => {
    if (ev.repeat || (ev.code !== 'Space' && ev.code !== 'Enter')) return;
    const target = ev.target as HTMLElement | null;
    if (target && target.closest('button, input, [role="dialog"]')) return;
    ev.preventDefault();
    engine.tap();
  });
  shell.addEventListener('contextmenu', (ev) => ev.preventDefault());

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') engine.onHidden();
    else engine.onVisible();
  });
  window.addEventListener('pagehide', () => engine.onHidden());

  // Debug / QA hook: the engine publishes game fields, main adds renderer and audio probes.
  const debug = window.__GEODE_DEBUG__;
  if (debug) {
    Object.defineProperties(debug, {
      particles: { get: () => renderer.particleCount(), enumerable: true, configurable: true },
      audioState: { get: () => sound.status().state, enumerable: true, configurable: true },
    } satisfies Partial<Record<keyof GeodeDebug, PropertyDescriptor>>);
  }

  (window as unknown as { claude?: HotHost }).claude?.hot?.snapshot?.(() => {
    engine.flush(); // bank coins held on a re-cut offer before handing the save over
    return { save: engine.state() };
  });

  // The title screen covers the workbench; the game holds still until Play.
  let titleUp = false;
  const intro = createIntro(shell, engine, sound);
  // Settings can show the opening again.
  shell.addEventListener('watch-film', () => {
    if (titleUp) return;
    titleUp = true;
    engine.setPaused(true, 'title');
    sound.setScene('title');
    void intro.show({ film: true }).finally(() => {
      titleUp = false;
      engine.setPaused(false, 'title');
      sound.setScene('game');
      dropSprites('intro/');
    });
  });
  if (!window.__SKIP_INTRO__) {
    titleUp = true;
    engine.setPaused(true, 'title');
    sound.setScene('title');
    void intro
      .show()
      .finally(() => {
        titleUp = false;
        engine.setPaused(false, 'title');
        sound.setScene('game');
        dropSprites('intro/');
        fetchRest();
      });
  } else {
    sound.setScene('game');
    fetchRest();
  }

  // A finger on a door is the moment to decode what is behind it: the screen then opens without a hitch.
  const BEHIND: Record<string, string[]> = {
    'nav-map': ['map/'], 'tier-chip': ['map/'], 'vault-btn': ['vault/', 'skins/'], 'dig-btn': ['dig/'], 'shop-btn': ['skins/'],
    'chest-btn': ['chest/'],
  };
  const decoded = new Set<string>();
  shell.addEventListener('pointerdown', (ev) => {
    const id = (ev.target as Element | null)?.closest?.<HTMLElement>('[data-testid]')?.dataset.testid ?? '';
    if (!BEHIND[id] || decoded.has(id)) return;
    decoded.add(id);
    void preloadSprites(...BEHIND[id]);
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

  let covered = false;
  let last = performance.now();
  let artReady = false;
  const artDone = (): boolean => (artReady = true);
  benchArt.then(artDone, artDone);
  const frame = (now: number): void => {
    const dt = Math.min(MAX_DT, Math.max(0, (now - last) / 1000));
    // slow frames while pictures decode or sound is being mixed say nothing about the phone
    if (!titleUp && artReady && !soundBusy() && document.visibilityState !== 'hidden') quality.sample(now - last);
    last = now;
    syncLayout();
    const simDt = renderer.update(dt, engine.view());
    if (simDt > 0) engine.update(simDt);
    const view = engine.view();
    // Resolution only changes between rocks, where the repaint it costs goes unnoticed.
    if (view.phase === 'IDLE') quality.settle();
    hud.update(dt, view);
    if (!titleUp) {
      sound.setScene(solid(digs) ? 'dig' : 'game'); // the Deep Dig has its own music
      tutorial.update(dt, view);
      const under = hidden();
      // looping decoration behind a solid screen is never seen: hold it still
      if (under !== covered) shell.classList.toggle('is-covered', (covered = under));
      if (!under) renderer.render(view);
    }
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
