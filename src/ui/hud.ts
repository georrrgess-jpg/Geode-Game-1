/** The HUD: top bar, stage overlays and the glue to the dock, sheets and reward sequences. */
import { getCrystal, getTier, HAMMERS } from '../data/catalog';
import {
  BOOST_MULT, buddyCount, buddyForm, HAMMER_LOOK_LEVELS, RECUT_WIN_MULT, masteryProgress, TUTORIAL_DONE, xpForLevel,
} from '../game/balance';
import { drawCrystal } from '../render/crystalArt';
import { drawGeodePreview } from '../render/geodeRenderer';
import { BANNER_TOP, computeStage, GOAL_TOP } from '../shared/layout';
import { formatNum, RARITY_LABEL } from '../shared/theme';
import type { Engine, GameEvent, Hud, Point, RenderView, SoundSystem, UpgradeKind } from '../shared/types';
import { createCelebrations } from './celebrate';
import { createDock, type NavKey } from './dock';
import {
  animate, burst, button, centreIn, createArtLoop, el, pop, setClass, setText, type UiContext,
} from './dom';
import { createDrawers, type DrawerKind, type OpenOptions } from './drawers';
import {
  chestIcon, coinIcon, flameIcon, gearIcon, gemIcon, installIconDefs, starIcon, trophyIcon, boostIcon,
} from './icons';
import { createOfflineModal } from './offline';
import { createRewardModals } from './rewardModals';
import { GOAL_ICON } from './sheetGoals';
import { rankFor, upgradeText, UPGRADE_LOOK } from './text';

interface Counter {
  node: HTMLElement;
  shown: number;
}

interface Toast {
  key: string;
  icon: string;
  title: string;
  text: string;
  paint?: (c: HTMLCanvasElement) => void;
}

const TOAST_SECONDS = 1.9;
/** Passive popups wait this long after the game has gone quiet. */
const CALM_SECONDS = 0.3;
/** A breath between one reward screen closing and the next reveal opening. */
const BETWEEN_SCREENS = 0.4;
/** Pop-ups the player did not ask for leave this much play after the last one. */
const REVEAL_GAP = 6;
const GIFT_GAP = 10;
/** How long a brand new player plays before the daily gift is offered. */
const NEWCOMER_SECONDS = 180;

export function createHud(root: HTMLElement, engine: Engine, sound: SoundSystem): Hud {
  root.textContent = '';
  installIconDefs(root);
  const art = createArtLoop();
  const locks = new Set<string>();
  const ui: UiContext = {
    engine,
    sound,
    root,
    art,
    lock(name, on) {
      if (on) locks.add(name);
      else locks.delete(name);
      // "+30 coins a crack" must not float over the card that just took over the screen
      if (on && name !== 'drawer') fxLayer.querySelectorAll('.fx-label').forEach((n) => n.remove());
      const covered = locks.size > 0;
      engine.setPaused(covered, 'hud');
      // Keyboard and screen readers stay inside whatever is on top.
      for (const n of [topbar, stageLayer, dock.node]) n.inert = covered;
      drawerLayer.inert = locks.has('reveal') || locks.has('reward');
    },
  };

  // ------------------------------------------------------------ layers
  const stageLayer = el('div', 'stage-layer');
  const drawerLayer = el('div', 'layer layer-drawer');
  const modalLayer = el('div', 'layer layer-modal');
  const revealLayer = el('div', 'layer layer-reveal');
  const fxLayer = el('div', 'layer layer-fx');

  // ------------------------------------------------------------ top bar
  const topbar = el('header', 'topbar');
  const artisan = button(
    'artisan',
    `<span class="artisan-ring"><span class="artisan-core"><small>LV</small><b>1</b></span></span><i class="dot" hidden></i>`,
    'artisan',
    (ev) => open('road', {}, ev.detail === 0),
  );
  const artisanRing = artisan.querySelector<HTMLElement>('.artisan-ring')!;
  const artisanLevel = artisan.querySelector('b')!;
  const artisanDot = artisan.querySelector<HTMLElement>('.dot')!;

  const coinPill = el('div', 'pill coin-pill', `<span class="pill-ico">${coinIcon()}</span><span class="pill-val" data-testid="coins">0</span>`);
  coinPill.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  const gemPill = button(
    'pill gem-pill',
    `<span class="pill-ico">${gemIcon()}</span><span class="pill-val" data-testid="gems">0</span>`,
    undefined,
    (ev) => open('shop', {}, ev.detail === 0),
  );
  gemPill.setAttribute('aria-label', 'Gems. Open the Hammer Shop.');
  const coinIco = coinPill.querySelector<HTMLElement>('.pill-ico')!;
  const gemIco = gemPill.querySelector<HTMLElement>('.pill-ico')!;

  const settingsBtn = button('icon-btn settings-btn', gearIcon('spin'), 'settings-btn', (ev) => open('settings', {}, ev.detail === 0));
  settingsBtn.setAttribute('aria-label', 'Settings');
  topbar.append(artisan, coinPill, gemPill, settingsBtn);

  // ------------------------------------------------------------ stage overlays
  const banner = button(
    'banner',
    `<canvas class="banner-art"></canvas><span class="banner-text"><b></b><span class="banner-stars"></span></span><span class="banner-bar"><i></i></span><i class="dot" hidden></i>`,
    'tier-chip',
    (ev) => open('map', {}, ev.detail === 0),
  );
  const bannerArt = banner.querySelector('canvas')!;
  const bannerName = banner.querySelector('b')!;
  const bannerStars = banner.querySelector<HTMLElement>('.banner-stars')!;
  const bannerBar = banner.querySelector<HTMLElement>('.banner-bar > i')!;
  const bannerDot = banner.querySelector<HTMLElement>('.dot')!;

  const chestBtn = button(
    'chest-btn',
    `<span class="chest-ring"><span class="chest-ico">${chestIcon()}</span></span><small></small><i class="dot" hidden></i>`,
    'chest-btn',
    () => {
      const c = engine.chest();
      if (c.ready > 0) {
        rewards.chest();
        return;
      }
      sound.ui('tap');
      toast('chest', `<span class="toast-ico">${chestIcon()}</span>`, 'Geode Chest', `${c.need - c.charge} more ${c.need - c.charge === 1 ? 'crack' : 'cracks'} to open`);
    },
  );
  const chestRing = chestBtn.querySelector<HTMLElement>('.chest-ring')!;
  const chestText = chestBtn.querySelector('small')!;
  const chestDot = chestBtn.querySelector<HTMLElement>('.dot')!;

  const streak = el('div', 'streak', `${flameIcon('streak-flame')}<b>×0</b><small>streak</small>`, 'streak');
  const streakValue = streak.querySelector('b')!;

  const goalPill = button(
    'goal-pill',
    `<span class="goal-face"><span class="goal-pill-ico"></span><span class="goal-pill-text"></span><b></b><span class="goal-pill-bar"><i></i></span></span>`,
    'goal-pill',
    (ev) => open('goals', {}, ev.detail === 0),
  );
  const goalIco = goalPill.querySelector<HTMLElement>('.goal-pill-ico')!;
  const goalText = goalPill.querySelector<HTMLElement>('.goal-pill-text')!;
  const goalCount = goalPill.querySelector('b')!;
  const goalBar = goalPill.querySelector<HTMLElement>('.goal-pill-bar > i')!;

  // Announcements take over the goal pill itself, so two things can never stack in that slot.
  const toastHost = el('span', 'toasts');
  toastHost.setAttribute('aria-live', 'polite');
  goalPill.appendChild(toastHost);
  for (const n of [banner, chestBtn, streak]) n.style.top = `${BANNER_TOP}px`;
  /** News is wider than the goal, so it sits a little lower to clear the chest and streak. It stays
   *  slim so the grade and reward words drawn on the canvas below it are never covered. */
  const setNews = (on: boolean): void => {
    setClass(goalPill, 'is-news', on);
    // the goal pill's touch area is 44px tall around a 30px face
    goalPill.style.top = `${on ? GOAL_TOP + 5 : GOAL_TOP - 4}px`;
  };
  setNews(false);

  const recut = el('div', 'recut');
  const recutRow = el('div', 'recut-row');
  const sell = button('btn btn-gold recut-btn', `<small>Sell now</small><span>${coinIcon()}<b></b></span>`, 'recut-sell', () => {
    engine.sellOffer();
    sound.ui('claim');
  });
  const go = button('btn btn-violet recut-btn', `<small>Re-cut it</small><span><b>${RECUT_WIN_MULT}×</b> or half</span>`, 'recut-go', () => {
    engine.startRecut();
    sound.ui('tap');
  });
  const sellValue = sell.querySelector('b')!;
  recutRow.append(sell, go);
  const recutTimer = el('div', 'recut-timer', '<i></i>');
  const recutFill = recutTimer.firstElementChild as HTMLElement;
  recut.append(recutRow, recutTimer);
  recut.addEventListener('pointerdown', (ev) => ev.stopPropagation());

  stageLayer.append(banner, chestBtn, streak, goalPill, recut);

  // ------------------------------------------------------------ dock and overlays
  const dock = createDock(ui, fxLayer, {
    coinIcon: coinIco,
    coinPill,
    info: (kind, fromKeyboard) => open('upgrade', { upgrade: kind }, fromKeyboard),
    nav: (key: NavKey, fromKeyboard) => open(key, {}, fromKeyboard),
  });

  root.append(stageLayer, topbar, dock.node, drawerLayer, modalLayer, revealLayer, fxLayer);

  const rewards = createRewardModals(revealLayer, fxLayer, ui, { coins: () => coinIco, gems: () => gemIco });
  const drawers = createDrawers(drawerLayer, fxLayer, ui, rewards);
  const celebrations = createCelebrations(revealLayer, ui, {
    openShelf: (tier) => drawers.open('shelf', { tier }),
    claimLevel: (level) => {
      const got = engine.claimLevel(level);
      if (got) rewards.granted(`Level ${level} reward`, got);
    },
  });
  const offline = createOfflineModal(modalLayer, fxLayer, ui, () => coinIco);

  let newCrystals = false;
  let dailyPending = false;
  let calmFor = 0;
  let breather = 0;
  /** Play since a pop-up last covered the game, and since this visit began. */
  let sinceScreen = GIFT_GAP;
  let sessionAge = 0;
  let newcomer = engine.state().tutorial < TUTORIAL_DONE;
  /** Set while the events of a claim are arriving: they are the prizes, not the player's own taps. */
  let fromReward = false;

  function open(kind: DrawerKind, opts: OpenOptions, fromKeyboard: boolean): void {
    if (kind === 'shelf') newCrystals = false;
    drawers.open(kind, { ...opts, fromKeyboard });
  }

  // Focus rings only for people who are actually tabbing around.
  window.addEventListener('pointerdown', () => root.classList.remove('kbd'), true);
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Tab') root.classList.add('kbd');
    if (ev.key !== 'Escape') return;
    if (celebrations.active) celebrations.dismiss();
    else if (rewards.active) {
      if (!rewards.holding) rewards.close();
    } else if (drawers.kind) drawers.close();
  });

  // ------------------------------------------------------------ toasts
  const toastQueue: Toast[] = [];
  let toastNode: HTMLElement | null = null;
  let toastLeft = 0;
  let toastItem: Toast | null = null;

  function toast(key: string, icon: string, title: string, text: string, paint?: Toast['paint']): void {
    const item = { key, icon, title, text, paint };
    const i = toastQueue.findIndex((t) => t.key === key);
    if (i >= 0) toastQueue[i] = item;
    else toastQueue.push(item);
    if (toastQueue.length > 4) toastQueue.shift();
    if (toastNode) toastLeft = Math.min(toastLeft, 0.7);
  }

  function clearToast(): void {
    const node = toastNode;
    if (!node) return;
    toastNode = null;
    toastItem = null;
    node.classList.add('leaving');
    window.setTimeout(() => {
      node.remove();
      if (!toastNode) setNews(false);
    }, 200);
  }

  /** Announcements wait while something else has the player's attention. */
  const covered = (): boolean =>
    !!drawers.kind || rewards.active || celebrations.active || offline.open || titleUp() ||
    engine.state().tutorial < TUTORIAL_DONE;

  /** News that waited behind a pop-up may no longer be true: the chest was opened, the goal claimed. */
  const stale = (key: string): boolean => {
    const [kind, id] = key.split(':');
    if (kind === 'chest') return id === 'ready' && engine.chest().ready <= 0;
    return kind === 'goal' && !engine.goals()[Number(id)]?.done;
  };

  function runToasts(dt: number): void {
    const hidden = covered();
    if (toastNode) {
      toastLeft -= dt;
      // cut off before it could be read: say it again afterwards
      if (hidden && toastLeft > 0.8 && toastItem) toastQueue.unshift(toastItem);
      if (hidden || toastLeft <= 0) clearToast();
      return;
    }
    if (hidden) return;
    let next = toastQueue.shift();
    while (next && stale(next.key)) next = toastQueue.shift();
    if (!next) return;
    toastItem = next;
    toastHost.textContent = '';
    toastNode = el('span', `toast toast-${next.key.split(':')[0]}`, `${next.icon}<span class="toast-body"><small></small><b></b></span>`);
    toastNode.querySelector('small')!.textContent = next.title;
    toastNode.querySelector('b')!.textContent = next.text;
    toastHost.appendChild(toastNode);
    const canvas = toastNode.querySelector('canvas');
    if (canvas) next.paint?.(canvas);
    toastLeft = TOAST_SECONDS;
    setNews(true);
  }

  function dropToasts(key: string): void {
    for (let i = toastQueue.length - 1; i >= 0; i--) if (toastQueue[i]!.key === key) toastQueue.splice(i, 1);
    if (toastItem?.key === key) clearToast();
  }
  const icoToast = (key: string, icon: string, title: string, text: string): void =>
    toast(key, `<span class="toast-ico">${icon}</span>`, title, text);

  // ------------------------------------------------------------ measuring
  let insetCache: { safeTop: number; safeBottom: number; coinTarget: Point; gemTarget: Point } | null = null;

  const offsetIn = (node: HTMLElement): Point => {
    let x = node.offsetWidth / 2;
    let y = node.offsetHeight / 2;
    let n: HTMLElement | null = node;
    while (n && n !== root) {
      x += n.offsetLeft;
      y += n.offsetTop;
      n = n.offsetParent as HTMLElement | null;
    }
    return { x, y };
  };

  function measure(): void {
    const width = root.clientWidth;
    const height = root.clientHeight;
    const safeTop = topbar.offsetHeight;
    const safeBottom = dock.node.offsetHeight;
    if (!width || !height || !safeTop || !safeBottom) return;
    insetCache = { safeTop, safeBottom, coinTarget: offsetIn(coinIco), gemTarget: offsetIn(gemIco) };
    const stage = computeStage({
      width, height, dpr: 1, safeTop, safeBottom,
      coinTarget: insetCache.coinTarget, gemTarget: insetCache.gemTarget,
    });
    stageLayer.style.top = `${safeTop}px`;
    stageLayer.style.bottom = `${safeBottom}px`;
    // covers the meter; on short stages it rides a little higher so the dock never cuts it off
    recut.style.top = `${Math.min(stage.pill.y - stage.y, stage.h - (height <= 600 ? 41 : 48))}px`;
  }

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => measure());
    ro.observe(root);
    ro.observe(topbar);
    ro.observe(dock.node);
  }
  window.addEventListener('resize', measure);
  measure();

  // ------------------------------------------------------------ per-frame sync
  const coins: Counter = { node: coinPill.querySelector('.pill-val')!, shown: engine.state().coins };
  const gems: Counter = { node: gemPill.querySelector('.pill-val')!, shown: engine.state().gems };
  setText(coins.node, formatNum(coins.shown));
  setText(gems.node, formatNum(gems.shown));

  function roll(c: Counter, target: number, dt: number): void {
    if (c.shown !== target) {
      c.shown += (target - c.shown) * Math.min(1, dt * 11);
      if (Math.abs(target - c.shown) < 1) c.shown = target;
    }
    const text = formatNum(Math.round(c.shown));
    if (setText(c.node, text)) setClass(c.node, 'is-long', text.length >= 5 && c.node.clientWidth < 62);
  }

  const cache = {
    banner: '', bannerBar: -1, streak: -1, level: -1, xp: -1, offer: false, chest: '', goal: '', dots: '',
  };
  let seenLook = engine.state().hammerLevel;
  let seenBuddy = engine.state().chiselLevel;
  let lastBump = 0;

  function drawBanner(tier: number, stars: number): void {
    const size = 34;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    bannerArt.width = bannerArt.height = size * dpr;
    const ctx = bannerArt.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    drawGeodePreview(ctx, tier, size / 2, size / 2, size * 0.45, stars, 0.6);
  }

  function syncStage(view: RenderView): void {
    const s = engine.state();
    const tier = view.selectedTier;
    const prog = masteryProgress(s.tierCracks[tier - 1] ?? 0);
    const key = `${tier}|${prog.stars}`;
    if (key !== cache.banner) {
      cache.banner = key;
      bannerName.textContent = getTier(tier).place;
      bannerStars.innerHTML = Array.from({ length: 5 }, (_, i) => starIcon('', i >= prog.stars)).join('');
      banner.setAttribute('aria-label', `${getTier(tier).place}, ${prog.stars} mastery stars. Open the map.`);
      drawBanner(tier, prog.stars);
    }
    // The thin bar fills toward the next place, then toward the next star.
    const next = engine.costs().nextTier;
    const ratio = Math.round((next === null ? prog.ratio : Math.min(1, s.coins / next)) * 200) / 200;
    if (ratio !== cache.bannerBar) {
      cache.bannerBar = ratio;
      bannerBar.style.transform = `scaleX(${ratio})`;
      const can = next !== null && ratio >= 1;
      setClass(banner, 'can-unlock', can);
      bannerDot.hidden = !can;
      bannerDot.textContent = can ? '!' : '';
    }

    if (view.streak !== cache.streak) {
      const up = view.streak > cache.streak && cache.streak >= 0;
      cache.streak = view.streak;
      streakValue.textContent = `×${view.streak}`;
      setClass(streak, 'on', view.streak > 0);
      setClass(streak, 'is-electric', view.streak >= 5);
      if (up && view.streak > 0) pop(streak, 1.3, 380);
    }

    const chest = engine.chest();
    const chestKey = `${chest.ready}|${chest.charge}|${chest.need}`;
    if (chestKey !== cache.chest) {
      cache.chest = chestKey;
      const ready = chest.ready > 0;
      chestRing.style.setProperty('--p', ready ? '1' : (chest.charge / Math.max(1, chest.need)).toFixed(3));
      chestText.textContent = ready ? 'OPEN' : `${chest.charge}/${chest.need}`;
      setClass(chestBtn, 'is-ready', ready);
      chestDot.hidden = chest.ready < 1;
      chestDot.textContent = ready ? String(chest.ready) : '';
      chestBtn.setAttribute('aria-label', ready ? `Open your geode chest, ${chest.ready} ready` : `Geode chest, ${chest.need - chest.charge} cracks to go`);
    }

    syncGoal();

    const offer = view.recutOffer;
    if (!!offer !== cache.offer) {
      cache.offer = !!offer;
      setClass(recut, 'on', cache.offer);
      if (offer) {
        setText(sellValue, `+${formatNum(offer.value)}`);
        pop(recutRow, 1.1, 380);
      }
    }
    if (offer) recutFill.style.transform = `scaleX(${Math.max(0, offer.timeLeft / Math.max(0.1, offer.duration)).toFixed(3)})`;
  }

  function syncGoal(): void {
    const goals = engine.goals();
    let best = goals[0];
    const score = (g: (typeof goals)[number]): number => (g.done ? 2 : g.progress / Math.max(1, g.def.target));
    for (const g of goals) if (score(g) > score(best!)) best = g;
    const key = best ? `${best.slot}|${best.def.title}|${best.progress}|${best.done}` : '';
    if (key === cache.goal) return;
    cache.goal = key;
    goalPill.hidden = !best;
    if (!best) return;
    goalIco.innerHTML = best.done ? gemIcon() : GOAL_ICON[best.def.type]();
    goalText.textContent = best.done ? 'Goal done! Claim it' : best.def.title;
    goalCount.textContent = best.done ? '' : `${formatNum(Math.min(best.progress, best.def.target))}/${formatNum(best.def.target)}`;
    goalBar.style.transform = `scaleX(${Math.min(1, best.progress / Math.max(1, best.def.target)).toFixed(3)})`;
    setClass(goalPill, 'is-done', best.done);
    goalPill.setAttribute('aria-label', `Goal: ${best.def.title}. Open goals.`);
  }

  function syncDots(): void {
    const s = engine.state();
    const road = engine.levelRoad();
    const shelfReady = [1, 2, 3, 4, 5, 6, 7, 8].some(
      (t) => !s.shelfClaimed.includes(t) && getTier(t).crystalIds.every((id) => (s.discovered[id] ?? 0) > 0),
    );
    const shopReady = HAMMERS.some((h) => !s.ownedHammers.includes(h.id) && s.gems >= h.gemCost);
    const prestige = engine.prestigeInfo().eligible;
    const next = engine.costs().nextTier;
    const canUnlock = next !== null && s.coins >= next;
    const done = engine.goals().filter((g) => g.done).length;
    const extra = engine.chest().ready > 0 || engine.daily().claimable;
    const key = `${road.claimable.length}|${shelfReady}|${newCrystals}|${shopReady}|${prestige}|${canUnlock}|${done}|${extra}`;
    if (key === cache.dots) return;
    cache.dots = key;
    const claims = road.claimable.length;
    artisanDot.hidden = !claims;
    artisanDot.textContent = claims ? String(claims) : '';
    setClass(artisan, 'has-dot', claims > 0);
    dock.dot('map', canUnlock || prestige, '!');
    dock.dot('shop', shopReady);
    dock.dot('shelf', shelfReady || newCrystals, shelfReady ? '!' : '');
    dock.dot('goals', done > 0 || extra, done ? String(done) : '');
  }

  const titleUp = (): boolean => !!root.parentElement?.querySelector('[data-testid="title-screen"]');

  /** Popups take turns, and never interrupt a strike, a choice, fever, the title or the tutorial. */
  function popups(dt: number, view: RenderView): void {
    const title = titleUp();
    if (!title && view.phase === 'OFFLINE_CLAIM' && !offline.open && engine.pendingOffline() > 0) {
      offline.show(engine.pendingOffline());
    }
    breather = rewards.active ? BETWEEN_SCREENS : Math.max(0, breather - dt);
    const hold = title || offline.open || breather > 0;
    const calm =
      !hold && !drawers.kind && engine.state().tutorial >= TUTORIAL_DONE && view.phase === 'IDLE' &&
      !view.recutOffer && !view.recut && !view.feverActive;
    calmFor = calm ? calmFor + dt : 0;
    if (celebrations.active || rewards.active || offline.open) sinceScreen = 0;
    else sinceScreen += dt;
    celebrations.update(calmFor >= CALM_SECONDS && sinceScreen >= REVEAL_GAP, hold);
    // the level-up card says it all
    if (celebrations.kind === 'level') dropToasts('level');
    const giftDue = !newcomer || sessionAge >= NEWCOMER_SECONDS;
    if (dailyPending && giftDue && calmFor >= CALM_SECONDS * 2 && sinceScreen >= GIFT_GAP && !celebrations.active) {
      dailyPending = false;
      if (engine.daily().claimable) rewards.daily();
    }
  }

  function update(dt: number, view: RenderView): void {
    fromReward = false;
    sessionAge += dt;
    if (!insetCache) measure();
    const s = engine.state();
    if (!rewards.holding) {
      roll(coins, s.coins, dt);
      roll(gems, s.gems, dt);
    }
    if (s.artisanLevel !== cache.level || s.artisanXp !== cache.xp) {
      cache.level = s.artisanLevel;
      cache.xp = s.artisanXp;
      setText(artisanLevel, String(s.artisanLevel));
      artisanRing.style.setProperty('--p', Math.min(1, s.artisanXp / xpForLevel(s.artisanLevel)).toFixed(3));
      const rank = rankFor(s.artisanLevel);
      artisan.style.setProperty('--hue', rank.hue);
      artisan.style.setProperty('--deep', rank.deep);
      artisan.setAttribute('aria-label', `Level ${s.artisanLevel}, ${rank.name}. Open the Level Road.`);
    }

    syncStage(view);
    dock.update(view);
    syncDots();
    popups(dt, view);
    drawers.update();
    runToasts(dt);
    art.tick(dt);
  }

  // ------------------------------------------------------------ events
  function handle(e: GameEvent): void {
    /** A reveal caused from inside a sheet is shown at once. */
    const inMenu = drawers.kind !== null;
    switch (e.type) {
      // a claim announces itself first; what it grants follows in the same breath
      case 'level-reward':
      case 'goal-claimed':
      case 'chest-opened':
      case 'daily-claimed':
        fromReward = true;
        break;
      case 'upgrade': {
        const kind: UpgradeKind = e.kind;
        if (!inMenu && !fromReward) {
          const t = upgradeText(engine, kind);
          const gain = kind === 'hammer' ? `${t.now} coins a crack!` : kind === 'luck' ? `${t.now} rare!` : e.level === 1 ? 'Pip joins!' : 'Buddy up!';
          dock.celebrate(kind, gain);
        }
        if (kind === 'chisel') {
          const before = seenBuddy;
          seenBuddy = e.level;
          const joined = buddyCount(e.level) > buddyCount(before);
          if (joined || buddyForm(e.level) > buddyForm(before)) {
            celebrations.push({ kind: 'buddy', level: e.level, joined }, inMenu && !fromReward);
          }
        }
        break;
      }
      case 'milestone': {
        const t = upgradeText(engine, e.kind);
        icoToast(`milestone:${e.kind}`, UPGRADE_LOOK[e.kind].icon(), `${t.name} milestone`, `Level ${e.level}: +${e.gems} gems`);
        sound.ui('reward');
        break;
      }
      case 'unlock-tier':
        celebrations.push({ kind: 'tier', tier: e.tier }, inMenu);
        break;
      case 'select-tier':
        pop(banner, 1.12);
        break;
      case 'buy-hammer':
        celebrations.push({ kind: 'hammer', id: e.id }, !fromReward);
        break;
      case 'hammer-evolve': {
        const look = HAMMER_LOOK_LEVELS.find((l) => l.visual === e.visual);
        if (look && look.level > 1 && look.level > seenLook) {
          seenLook = look.level;
          celebrations.push({ kind: 'evolve', visual: e.visual, level: engine.state().hammerLevel }, inMenu && !fromReward);
        }
        break;
      }
      case 'level-up': {
        celebrations.push({ kind: 'level', level: e.level });
        icoToast('level', trophyIcon(), `Level ${e.level}!`, 'Tap your level badge for the reward');
        pop(artisan, 1.3, 500);
        const at = centreIn(root, artisan);
        burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#2FE6C8'], 16, 52);
        break;
      }
      case 'era-up':
        celebrations.push({ kind: 'era', era: e.era });
        break;
      case 'new-crystal': {
        const c = getCrystal(e.crystalId);
        newCrystals = true;
        if (c.rarity === 'EPIC' || c.rarity === 'MYTHIC') celebrations.push({ kind: 'crystal', id: c.id });
        else {
          toast(`crystal:${c.id}`, '<canvas class="toast-art"></canvas>', `New ${RARITY_LABEL[c.rarity]} crystal`, c.name, (canvas) => {
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            canvas.width = canvas.height = 34 * dpr;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.scale(dpr, dpr);
            drawCrystal(ctx, c, 17, 17, 32, 0.5);
          });
        }
        break;
      }
      case 'shelf-complete':
        celebrations.push({ kind: 'shelf-complete', tier: e.tier });
        break;
      case 'shelf-claim':
        celebrations.push({ kind: 'shelf-claim', tier: e.tier }, true);
        break;
      case 'star-up':
        icoToast('star', starIcon(), getTier(e.tier).place, `Mastery star ${e.stars} of 5`);
        pop(banner, 1.14);
        break;
      case 'goal-progress':
        animate(goalPill.firstElementChild!, [{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 300 });
        break;
      case 'goal-done':
        icoToast(`goal:${e.slot}`, trophyIcon(), 'Goal complete', 'Tap Goals to claim it');
        sound.ui('reward');
        break;
      case 'chest-ready':
        icoToast('chest:ready', chestIcon(), 'Chest ready!', 'Tap the chest to open it');
        pop(chestBtn, 1.18, 600);
        break;
      case 'daily-ready':
        dailyPending = true;
        break;
      case 'boost-start':
        icoToast('boost', boostIcon(), `${BOOST_MULT}x coins`, `For your next ${e.cracks} cracks`);
        break;
      case 'boost-end':
        icoToast('boost', boostIcon(), `${BOOST_MULT}x coins`, 'Boost used up');
        break;
      case 'streak-saved':
        pop(streak, 1.35, 500);
        break;
      case 'streak-lost':
        if (e.from >= 2) {
          const at = centreIn(root, streak);
          burst(fxLayer, at.x, at.y, ['#B8A8B8', '#8A7A8A', '#FF7A2F'], 10, 42);
        }
        break;
      case 'fever-start':
        dock.pulseFever();
        break;
      case 'prestige':
        drawers.close();
        celebrations.clear();
        seenLook = 1;
        seenBuddy = 0;
        celebrations.push({ kind: 'prestige', shards: e.shards, total: engine.state().totalShards }, true);
        break;
      case 'reset':
        drawers.close();
        offline.close();
        rewards.close();
        celebrations.clear();
        toastQueue.length = 0;
        clearToast();
        seenLook = 1;
        seenBuddy = 0;
        newCrystals = false;
        dailyPending = false;
        newcomer = true;
        sessionAge = 0;
        coins.shown = engine.state().coins;
        gems.shown = engine.state().gems;
        cache.level = cache.xp = -1;
        break;
      default:
        break;
    }
  }

  return {
    insets: () => {
      if (!insetCache) measure();
      return insetCache ?? { safeTop: 60, safeBottom: 260, coinTarget: { x: 90, y: 30 }, gemTarget: { x: 240, y: 30 } };
    },
    update,
    handle,
    bump(kind) {
      const now = performance.now();
      if (now - lastBump < 45) return;
      lastBump = now;
      pop(kind === 'coin' ? coinPill : gemPill, 1.12, 220);
      pop(kind === 'coin' ? coinIco : gemIco, 1.35, 260);
    },
  };
}
