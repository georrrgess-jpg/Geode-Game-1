/** The HUD: top bar, stage overlays and the glue to the dock, sheets and reward sequences. */
import { firstGoal, onBoard } from '../game/firstGoals';
import { pipEggIcon, placeEggIcon } from './art';
import { claimPip } from './goalNow';
import { STREAK_STEPS } from '../game/streak';
import './chrome.css';
import { getCrystal, getTier } from '../data/catalog';
import { createDigScreen } from '../dig/ui';
import { createDigEntry } from '../dig/uiEntry';
import { createTitanUi } from '../titan/uiEntry';
import { createTravel } from './travel';
import { setWornSkin } from '../vault/skinArt';
import { createVaultScreen } from '../vault/ui';
import { createVaultEntry } from '../vault/uiEntry';
import { fullRow, visit } from './ask';
import {
  BOOST_MULT, HAMMER_LOOK_LEVELS, hammerVisual, masteryProgress, POWER_SURGE_MULT, TUTORIAL_DONE, xpForLevel,
} from '../game/balance';
import { FLIGHT_TIME } from '../game/find';
import { waitingCounts } from '../game/waiting';
import { spriteUrl } from '../render/sprites';
import { levelWeight } from './scenes/level';
import { rankSprite } from './sheetRoad';
import { type Box, computeStage, notch, stageRects, type Stage } from '../shared/layout';
import { formatNum } from '../shared/theme';
import type { Engine, GameEvent, HammerId, Hud, Point, RenderView, Reward, SoundSystem } from '../shared/types';
import { createCelebrations, forceReveal, seeCapsule } from './celebrate';
import { createDock, type NavKey } from './dock';
import { warmRoom } from './hammerStand';
import { createRecutPanel } from './recutPanel';
import { reducedMotion, animate,
  burst, button, centreIn, createArtLoop, el, floatLabel, flyIcons, pop, setClass, setText, type UiContext,
} from './dom';
import { installPass } from '../pass/ui';
import { createDrawers, type DrawerKind, type OpenOptions } from './drawers';
import {
  coinIcon, flameIcon, gearIcon, gemIcon, hammerIcon, installIconDefs, keyIcon, lanternIcon, starIcon, trophyIcon, boostIcon,
} from './icons';
import { createNest } from './nest';
import { hushHammer } from '../render/upgradeAnswer';
import { createNextStrip } from './nextStrip';
import { createAimStrip } from './aimStrip';
import { roundRocks } from '../game/aims';
import { createObjective, type ObjectiveKind } from './objective';
import { createRewardModals } from './rewardModals';
import { chestGrade, chestPicture, parcelPicture } from './rewardScene';
import { GOAL_ICON, openAt, showHaul } from './sheetGoals';
import { rankArt, rankFor, rewardTile } from './text';
import { stageBox } from './stageBox';
import { voice } from './voice';

/** Under a lid of the dock (tutorial/staging.ts): when it opens. */
const LID_OPENS: Record<NavKey, string> = {
  map: 'Opens in a few rocks', shop: 'Opens at place 2', skills: 'Opens at place 2', shelf: 'Opens with 3 crystals', goals: 'Opens with your first rock',
};

interface Counter {
  node: HTMLElement;
  shown: number;
}

interface Toast {
  /** Where a tap on it leads. */
  go?: () => void;
  /** Looked up at the moment it is shown, not when it is asked for. */
  late?: () => { text: string; go?: () => void };
  key: string;
  icon: string;
  title: string;
  /** Shown as text, or built from icons and numbers of our own with `rich`. */
  text: string;
  rich?: boolean;
  /** The moment it can be read. */
  shown?: () => void;
}

const TOAST_SECONDS = 1.9;
/** The welcome after a break is read before anything opens over it. */
const WELCOME_SECONDS = 4;
/** Passive popups wait this long after the game has gone quiet. */
const CALM_SECONDS = 0.3;
/** A breath between one reward screen closing and the next reveal opening. */
const BETWEEN_SCREENS = 0.4;
/** Pop-ups the player did not ask for leave this much play after the last one. */
const REVEAL_GAP = 6;
const GIFT_GAP = 10;
const GIFT_CRACKS = 40;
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
      if (on && name !== 'drawer') fxLayer.querySelectorAll('.fx-label, .fx-surge, .fx-stamp, .fx-orb, .up-coin, .up-gem, .up-spark').forEach((n) => n.remove());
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
  const revealLayer = el('div', 'layer layer-reveal');
  const fxLayer = el('div', 'layer layer-fx');

  // ------------------------------------------------------------ top bar
  const topbar = el('header', 'topbar');
  const artisan = button(
    'artisan',
    `<span class="artisan-ring"><span class="artisan-core"><img class="artisan-art" alt="" hidden><small>LV</small><b>1</b></span></span><i class="dot" hidden></i>`,
    'artisan',
    (ev) => open('road', {}, ev.detail === 0),
  );
  const artisanRing = artisan.querySelector<HTMLElement>('.artisan-ring')!;
  const artisanLevel = artisan.querySelector('b')!;
  const artisanArt = artisan.querySelector<HTMLImageElement>('.artisan-art')!;
  const artisanDot = artisan.querySelector<HTMLElement>('.dot')!;

  const coinPill = el('div', 'pill coin-pill', `<span class="pill-ico">${coinIcon()}</span><span class="pill-val" data-testid="coins">0</span>`);
  coinPill.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  coinPill.addEventListener('click', () => {
    sound.ui('tap');
    toast('coins', `<span class="toast-ico">${coinIcon()}</span>`, 'Coins', 'They buy upgrades and places');
  });
  const gemPill = button(
    'pill gem-pill',
    `<span class="pill-ico">${gemIcon()}</span><span class="pill-val" data-testid="gems">0</span>`,
    undefined,
    (ev) => {
      if (onBoard(engine.state(), 'hammers')) return open('shop', {}, ev.detail === 0);
      sound.ui('tap');
      toast('gems', `<span class="toast-ico">${gemIcon()}</span>`, 'Gems', 'Hammers open at place 2');
    },
  );
  gemPill.setAttribute('aria-label', 'Gems. Open the Hammer Shop.');
  const coinIco = coinPill.querySelector<HTMLElement>('.pill-ico')!;
  const gemIco = gemPill.querySelector<HTMLElement>('.pill-ico')!;

  const settingsBtn = button('icon-btn settings-btn', gearIcon('spin'), 'settings-btn', (ev) => open('settings', {}, ev.detail === 0));
  settingsBtn.setAttribute('aria-label', 'Settings');
  // the wave of light when a payout is home (chrome.css, .pill-lit)
  for (const pill of [coinPill, gemPill]) pill.append(el('i', 'pill-lit', '<i class="pill-sheen"></i>'));
  topbar.append(artisan, coinPill, gemPill, settingsBtn);

  // ------------------------------------------------------------ stage overlays
  const banner = button(
    'banner',
    '<span class="banner-face"></span><b></b><span class="banner-stars"></span>',
    'tier-chip',
    (ev) => open('map', {}, ev.detail === 0),
  );
  const bannerName = banner.querySelector('b')!;
  const bannerStars = banner.querySelector<HTMLElement>('.banner-stars')!;

  /** The chest that waits, gold when it holds a key: half open once it is ready. */
  const chestPic = (ready: boolean): string => chestPicture(chestGrade(engine.chest().key), ready).outerHTML;
  const chestBtn = button(
    'chest-btn',
    `<span class="chest-ring"><span class="chest-ico">${chestPic(false)}</span></span><small>Open</small><b class="dish-count" hidden></b>`,
    'chest-btn',
    () => {
      const c = engine.chest();
      if (c.ready > 0) {
        used('chest');
        rewards.chest();
        return;
      }
      sound.ui('tap');
      toast('chest', `<span class="toast-ico">${chestPic(false)}</span>`, 'Geode Chest', `${c.need - c.charge} more ${c.need - c.charge === 1 ? 'crack' : 'cracks'} to open`);
    },
  );
  const chestIco = chestBtn.querySelector<HTMLElement>('.chest-ico')!;
  // the day's parcel, on the same spot while no chest waits there
  const giftBtn = button('chest-btn gift-btn is-ready is-named', '<span class="chest-ring"><span class="chest-ico"></span></span><small>Gift</small>', 'gift-btn', () => rewards.daily());
  giftBtn.hidden = true;
  let giftDay = 0;
  let giftLook = -1;
  let chestShown = false;
  const chestCount = chestBtn.querySelector<HTMLElement>('.dish-count')!;
  /** A dish wears its name until it has been opened this often. */
  const NAMED = 3;
  const timesUsed = (dish: string): number => {
    const { tips } = engine.state();
    let n = 0;
    while (n < NAMED && tips.includes(`v8-used-${dish}-${n + 1}`)) n++;
    return n;
  };
  const used = (dish: string): void => {
    const n = timesUsed(dish);
    if (n < NAMED) engine.markTip(`v8-used-${dish}-${n + 1}`);
  };

  const streak = el('div', 'streak', `<span class="streak-top">${flameIcon('streak-flame')}<b>0</b></span><small></small>`, 'streak');
  const streakValue = streak.querySelector('b')!;
  const streakPrize = streak.querySelector('small')!;

  const objective = createObjective(ui, {
    open(kind, fromKeyboard) {
      const sheets: Partial<Record<ObjectiveKind, DrawerKind>> = {
        goal: 'goals', claim: 'goals', place: 'map', level: 'road', shelf: 'shelf', hammer: 'shop',
      };
      const sheet = sheets[kind];
      if (sheet) open(sheet, kind === 'place' ? { tier: engine.state().unlockedTier + 1 } : {}, fromKeyboard);
      else if (kind === 'chest') rewards.chest();
      else rewards.daily();
    },
    act(kind, from, slot) {
      if (kind === 'claim') claimGoal(from, slot);
      else if (kind === 'level') {
        const egg = firstGoal(engine.state())?.id === 'pip' ? claimPip(engine) : null;
        if (egg) return rewards.granted(egg.title, egg.got);
        const level = engine.levelRoad().claimable[0];
        const got = level === undefined ? null : engine.claimLevel(level);
        if (got) rewards.granted(`Level ${level} reward`, got);
      } else if (kind === 'shelf') {
        const tier = fullRow(engine.state());
        if (tier && engine.claimShelf(tier)) sound.ui('claim');
      } else this.open(kind, false);
    },
  });
  installPass(ui, () => {
    openAt(1);
    open('goals', {}, false);
  });
  // One-time announcements: a small chip in the stage's news band, so the goal stays readable.
  const toastHost = el('div', 'toasts');
  toastHost.setAttribute('aria-live', 'polite');
  const shell = root.parentElement ?? root;

  /** Claiming from the bar pays out right there: sparks, icons into the wallet, the amount in big letters. */
  function claimGoal(button: Element, slot: number): void {
    const from = centreIn(root, button);
    const goal = engine.goals()[slot]?.def;
    const got = engine.claimGoal(slot);
    if (!got || !goal) return;
    sound.ui('claim');
    if (goal.big) {
      return showHaul({ root, sound, fx: fxLayer }, {
        medal: GOAL_ICON[goal.type](), title: goal.title, rewards: got, tier: engine.state().selectedTier,
        purse: (kind) => (kind === 'coins' ? coinIco : kind === 'gems' ? gemIco : null),
      });
    }
    burst(fxLayer, from.x, from.y, ['#FFD23F', '#FFF4DC', '#7CF29C'], 24, 90);
    for (const r of got) {
      if (r.kind === 'gems') flyIcons(fxLayer, from, centreIn(root, gemIco), gemIcon(), 7);
      else if (r.kind === 'coins') flyIcons(fxLayer, from, centreIn(root, coinIco), coinIcon(), 8);
    }
    const words = got.map((r) => (r.kind === 'coins' || r.kind === 'gems' ? `+${formatNum(r.amount)} ${r.kind}` : rewardTile(r, engine.state().selectedTier).label));
    // it rises to the foot of the news band and stays out of it: the word of a strike has that room
    const { news } = stageNow();
    floatLabel(fxLayer, from.x - 40, Math.max(from.y + 46, news.y + news.h + 48), words.join(' · '), 'gain');
  }

  const recut = createRecutPanel(ui);

  stageLayer.append(banner, chestBtn, giftBtn, streak);

  // ------------------------------------------------------------ dock and overlays
  /** The stage as it is laid out right now, in HUD coordinates. */
  const stageNow = (): Stage => {
    const none = { x: 0, y: 0 };
    const b = stageBox(root) ?? { width: root.clientWidth, height: root.clientHeight, top: topbar.offsetHeight, bottom: dock.node.offsetHeight };
    return computeStage({ width: b.width, height: b.height, dpr: 1, safeTop: b.top, safeBottom: b.bottom, coinTarget: none, gemTarget: none });
  };

  let shortAt = 0;
  const dock = createDock(ui, fxLayer, {
    coinIcon: coinIco,
    coinPill,
    short: (missing) => {
      // said once, not at every tap
      if (performance.now() < shortAt) return;
      shortAt = performance.now() + 4000;
      toast('coins', `<span class="toast-ico">${coinIcon()}</span>`, `${formatNum(missing)} short`, 'Crack rocks to earn coins');
    },
    info: (kind, fromKeyboard) => open('upgrade', { upgrade: kind }, fromKeyboard),
    buddies: (fromKeyboard) => open('buddies', {}, fromKeyboard),
    nav: (key: NavKey, fromKeyboard) => open(key, {}, fromKeyboard),
    // a lid answers too: what lies under it, and when it opens
    lid: (key, icon, label) => toast('lid', `<span class="toast-ico">${icon}</span>`, label, LID_OPENS[key]),
  });

  // the hammer room is fetched while the finger is still down, so that the page comes up whole
  for (const way of [gemPill, dock.node.querySelector('.nav-shop')!]) {
    way.addEventListener('pointerdown', () => {
      const s = engine.state();
      if (onBoard(s, 'hammers')) warmRoom(hammerVisual(s.hammerLevel, s.equippedHammer));
    }, { passive: true });
  }

  // The goal bar is the header's second row, directly under the wallet; the way to the next place runs along its foot.
  const nextStrip = createNextStrip(ui, (tier, fromKeyboard) => open('map', { tier }, fromKeyboard));
  const aimStrip = createAimStrip(ui, open);
  topbar.append(objective.node, nextStrip.node, aimStrip.node);
  // The sell or re-cut offer stands over the upgrade cards and CRACK, clear of the new crystal.
  dock.node.append(recut.node);

  const digLayer = el('div', 'layer layer-dig');
  const vaultLayer = el('div', 'layer layer-vault');
  const titanLayer = el('div', 'layer layer-titan');
  root.append(stageLayer, topbar, toastHost, dock.node, drawerLayer, digLayer, titanLayer, vaultLayer, revealLayer, fxLayer);

  const rewards = createRewardModals(revealLayer, fxLayer, ui, { coins: () => coinIco, gems: () => gemIco });
  const drawers = createDrawers(drawerLayer, fxLayer, ui, rewards);
  const celebrations = createCelebrations(revealLayer, ui, {
    openSkills: () => open('skills', {}, false),
    openPower: () => open('upgrade', { upgrade: 'hammer' }, false),
    box: () => {
      const { x, y, w, h, geode, benchY, bar } = stageNow();
      // over an open menu a moment has the whole screen; over the bench it stays off the header and the dock
      if (drawers.kind) return { x: 0, y: 0, w: root.clientWidth, h: root.clientHeight, rock: geode, benchY, foot: bar.y, bar: null };
      return { x, y, w, h, rock: geode, benchY, foot: y + h, bar: bar.y };
    },
    andMore: (text) => icoToast('more', trophyIcon(), 'Also done', text),
  });

  /** Hammers found underground wait for the rock in front of the player, and the draft waits for them. */
  const dugUp: HammerId[] = [];
  const digScreen = createDigScreen(digLayer, ui, () => celebrations.active || rewards.active);
  const digEntry = createDigEntry(ui, fxLayer, {
    open: () => { used('dig'); digScreen.show(); },
    news: (title, text) => { if (onBoard(engine.state(), 'dig')) icoToast('dig', lanternIcon(), title, text); },
  });
  const nest = createNest(ui, () => open('buddies', {}, false), (title, text) => icoToast('nest', pipEggIcon(), title, text));
  stageLayer.append(digEntry.node, nest.node);
  // a picture that cannot be fetched leaves its place empty, never the browser's broken frame
  root.addEventListener('error', (ev) => {
    if (ev.target instanceof HTMLImageElement) ev.target.style.visibility = 'hidden';
  }, true);
  // a page that shows the way down (sheetBuddies.ts)
  root.addEventListener('go-dig', () => {
    drawers.close();
    used('dig');
    digScreen.show();
  });
  // the Vault shows where its wanted crystal is found (openPage.ts)
  root.addEventListener('go-place', (ev) => open('map', { tier: (ev as CustomEvent<number>).detail }, false));
  // the Vault's button "Your skins" (openPage.ts): they live in the hammer room
  root.addEventListener('go-skins', () => {
    vaultScreen.hide();
    open('shop', { part: 'skins' }, false);
  });
  setWornSkin(engine.state().vault.worn);
  const vaultScreen = createVaultScreen(vaultLayer, ui);
  const vaultEntry = createVaultEntry(ui, { fx: fxLayer, screen: vaultLayer }, {
    open: () => {
      visit('vault', engine);
      vaultScreen.show();
    },
    said: (amount, from) => icoToast('keys', keyIcon(), from, amount > 1 ? `+${amount} keys` : '+1 key'),
  });
  stageLayer.append(vaultEntry.node);
  const titanScreen = createTitanUi(ui, titanLayer, {
    closeSheets: () => drawers.close(),
    ready: () => !digScreen.open && !vaultScreen.open && !rewards.active && !celebrations.active,
  });

  const travel = createTravel(ui, {
    busy: () => celebrations.active || rewards.active || digScreen.open || titanScreen.open || vaultScreen.open || titleShown(),
    closeSheets: () => drawers.close(),
    rock: () => stageNow().geode,
    insets: () => ({ safeTop: topbar.offsetHeight, safeBottom: dock.node.offsetHeight }),
  });
  travel.resume();

  // tests open every pop-up by name; the hook itself was put up by the engine
  if (window.__GEODE_DEBUG__) Object.assign(window.__GEODE_DEBUG__, { forceReveal, openCapsule: seeCapsule, forceGranted: rewards.granted, forceDaily: rewards.daily });

  let dailyPending = false;
  let calmFor = 0;
  let breather = 0;
  /** What is left of the welcome line: nothing opens by itself before it is read. */
  let greeting = 0;
  /** Play since a pop-up last covered the game, and since this visit began. */
  let sinceScreen = GIFT_GAP;
  let sessionAge = 0;
  /** Rocks opened at the last look; -1 for a game just loaded. */
  let rocksTold = -1;
  let newcomer = engine.state().tutorial < TUTORIAL_DONE;
  /** Set while the events of a claim are arriving: they are the prizes, not the player's own taps. */
  let fromReward = false;

  function open(kind: DrawerKind, opts: OpenOptions, fromKeyboard: boolean): void {
    if (kind === 'shop') objective.sawShop();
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
    } else if (vaultScreen.open) vaultScreen.escape();
    else if (vaultEntry.introOpen) vaultEntry.closeIntro();
    else if (titanScreen.open) titanScreen.escape();
    else if (digScreen.open) digScreen.hide();
    else if (drawers.kind) drawers.close();
  });

  // ------------------------------------------------------------ toasts: said by the stage's one voice (voice.ts)
  /** Each one waiting or up, by its key: a newer one takes the older one's place. */
  const toasts = new Map<string, () => void>();
  let toastNode: HTMLElement | null = null;

  function toast(key: string, icon: string, title: string, text: string, more: Pick<Toast, 'rich' | 'shown' | 'late'> = {}, seconds = TOAST_SECONDS): void {
    dropToasts(key);
    while (toasts.size >= 4) {
      const oldest = toasts.keys().next().value!;
      toasts.get(oldest)!();
      toasts.delete(oldest);
    }
    toasts.set(key, voice.say({
      kind: 'toast',
      seconds,
      show: () => showToast({ key, icon, title, text, ...more }),
      hide: (ms) => {
        const node = toastNode;
        if (!node) return;
        toastNode = null;
        node.classList.add('leaving');
        node.style.setProperty('--leave', `${ms}ms`);
        window.setTimeout(() => {
          node.remove();
          if (!toastNode) shell.removeAttribute('data-toast');
        }, ms);
      },
    }));
  }

  /** A menu or a scene stands in front of the bench. */
  const benchHidden = (): boolean =>
    !!drawers.kind || digScreen.open || titanScreen.open || vaultScreen.open || vaultEntry.introOpen || rewards.active || celebrations.active || titleUp();
  /** Announcements wait while something else has the player's attention. */
  const covered = (): boolean => benchHidden() || engine.state().tutorial < TUTORIAL_DONE;

  function showToast(asked: Toast): void {
    const item: Toast = { ...asked, ...asked.late?.() };
    toastHost.textContent = '';
    toastNode = el('span', `toast toast-${item.key.split(':')[0]}`, `${item.icon}<span class="toast-body"><small></small><b></b></span>`);
    toastNode.querySelector('small')!.textContent = item.title;
    const said = toastNode.querySelector('b')!;
    if (item.rich) said.innerHTML = item.text;
    else said.textContent = item.text;
    const node = toastNode;
    if (item.go) {
      node.classList.add('is-door');
      node.setAttribute('role', 'button');
      node.dataset.testid = 'toast-door';
      node.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      node.addEventListener('click', (ev) => { ev.stopPropagation(); dropToasts(item.key); item.go!(); });
    }
    toastHost.appendChild(node);
    shell.setAttribute('data-toast', '');
    item.shown?.();
  }

  function dropToasts(key: string): void {
    toasts.get(key)?.();
    toasts.delete(key);
  }
  const icoToast = (key: string, icon: string, title: string, text: string): void =>
    toast(key, `<span class="toast-ico">${icon}</span>`, title, text);

  /**
   * Goals that paid by themselves and have not been told yet. They finish in the middle of a blow, so the purse keeps
   * their prize back until the line that explains it can be read. Several become one line.
   */
  const goalNews = { titles: [] as string[], icon: '', prizes: [] as Reward[], coins: 0, gems: 0, age: 0 };
  /** The purse waits no longer than this for its line: a player who strikes without a pause leaves no quiet moment.
   *  Time behind a menu or a scene does not count, as the line could not be read there. */
  const GOAL_HOLD = 8;
  /** What was just bought answers first (upgradeShow.ts): a goal it finished keeps still this long. */
  const AFTER_BUY_MS = 850;
  /** A new hammer bought on the bench: the card has said its number, then the forge scene opens. */
  const EVOLVE_AFTER_MS = 400;
  let boughtAt = -1e9;

  function goalPaid(rewards: readonly Reward[]): void {
    if (!goalNews.titles.length) return;
    for (const r of rewards) {
      const seen = goalNews.prizes.find((p) => p.kind === r.kind);
      if (seen) seen.amount += r.amount;
      else goalNews.prizes.push({ ...r });
      // under an open menu the purse has to be right at once
      if (!drawers.kind && (r.kind === 'coins' || r.kind === 'gems')) goalNews[r.kind] += r.amount;
    }
    goalNews.age = 0;
    if (performance.now() - boughtAt >= AFTER_BUY_MS) showGoal();
  }

  function showGoal(): void {
    const [first] = goalNews.titles;
    objective.paid({ title: goalNews.titles.length > 1 ? `${goalNews.titles.length} goals` : first!, icon: goalNews.icon, rewards: goalNews.prizes.map((p) => ({ ...p })) });
  }

  /** The rock lies still: the prize leaves the goal bar for its purse, which counts up when it arrives. */
  function tellGoal(): void {
    showGoal();
    const prizes = goalNews.prizes.slice();
    // measured as the next frame opens, before anything has been written to the page
    requestAnimationFrame(() => {
      const from = centreIn(root, objective.told());
      for (const p of prizes) {
        if (p.kind === 'coins') flyIcons(fxLayer, from, centreIn(root, coinIco), coinIcon(), 6);
        else if (p.kind === 'gems') flyIcons(fxLayer, from, centreIn(root, gemIco), gemIcon(), 6);
      }
    });
    sound.ui('reward');
    goalNews.titles.length = goalNews.prizes.length = 0;
    // the purse lets go with the first of them
    goalNews.age = GOAL_HOLD - 0.4;
  }

  function clearGoalNews(): void {
    goalNews.titles.length = goalNews.prizes.length = 0;
    goalNews.coins = goalNews.gems = 0;
  }

  function burstAt(node: Element, colors: string[]): void {
    if (!node.getClientRects().length) return; // not on the board yet
    const at = centreIn(root, node);
    burst(fxLayer, at.x, at.y, colors, 16, 56);
  }

  // ------------------------------------------------------------ measuring
  /** A low stage: the nest borrows the place of a dish. */
  let tight = false;
  let nestUpper = false;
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
    // (the header keeps 9 px of air of its own, a dish 6)
    const air = getComputedStyle(topbar);
    const past = (pad: string): number => { const n = parseFloat(pad) || 0; return n > 9 ? n - 4 : 0; };
    notch.left = past(air.paddingLeft);
    notch.right = past(air.paddingRight);
    stageBox(root, true); // the side is placed by it, just below
    insetCache = { safeTop, safeBottom, coinTarget: offsetIn(coinIco), gemTarget: offsetIn(gemIco) };
    stageLayer.style.top = `${safeTop}px`;
    stageLayer.style.bottom = `${safeBottom}px`;
    placeSide();
  }

  /** Everything beside the rock stands where the stage's one geometry puts it. */
  function placeSide(): void {
    const stage = stageNow();
    const { side } = stage;
    const put = (n: HTMLElement, b: Box): void => {
      n.style.left = `${b.x}px`;
      n.style.top = `${b.y - stage.y}px`;
    };
    tight = side.tight;
    stageLayer.style.setProperty('--dish', `${side.chest.w}px`);
    stageLayer.style.setProperty('--nest', `${side.nest.w}px`);
    put(chestBtn, side.chest);
    put(giftBtn, side.chest);
    put(digEntry.node, side.dig);
    put(nest.node, nestUpper ? side.chest : side.nest);
    put(vaultEntry.node, side.vault);
    const { news } = stage;
    for (const [k, v] of [['left', news.x], ['top', news.y], ['width', news.w], ['height', news.h]] as const) toastHost.style[k] = `${v}px`;
    const { ribbon } = stageRects(stage);
    for (const [n, b] of [[streak, side.streak], [banner, ribbon!]] as const) {
      put(n, b);
      n.style.width = `${b.w}px`;
      n.style.height = `${b.h}px`;
    }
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

  /** Shrink a wallet number just enough to sit whole in its well. */
  const fit = (node: HTMLElement): void => {
    node.style.fontSize = '';
    const room = node.clientWidth;
    const { fontSize, fontFamily, fontWeight } = getComputedStyle(node);
    const small = room > 0 && node.scrollWidth > room;
    if (room > 0) wellOf.set(node, { room, font: `${fontWeight} ${fontSize} ${fontFamily}`, small });
    if (small) {
      const base = parseFloat(fontSize);
      node.style.fontSize = `${Math.max(11, Math.floor(((base * room) / (node.scrollWidth + 1)) * 2) / 2)}px`;
    }
  };
  const pen = document.createElement('canvas').getContext('2d');
  /** Each well as fit() last found it: its room, the lettering at full size, and whether that was shrunk. */
  const wellOf = new WeakMap<HTMLElement, { room: number; font: string; small: boolean }>();
  /** The same without asking the page: a number that has room, and had it before, needs no layout. */
  const roomy = (node: HTMLElement, text: string): boolean => {
    const well = wellOf.get(node);
    if (!pen || !well || well.small) return false;
    pen.font = well.font;
    return pen.measureText(text).width + 2 < well.room;
  };
  // measured only when the number changes shape or the well changes size, never per frame
  const shapes = new WeakMap<HTMLElement, string>();
  if (typeof ResizeObserver === 'function') {
    const wells = new ResizeObserver((list) => list.forEach((e) => fit(e.target as HTMLElement)));
    wells.observe(coins.node);
    wells.observe(gems.node);
  }
  void document.fonts?.ready.then(() => { fit(coins.node); fit(gems.node); });

  function roll(c: Counter, target: number, dt: number): void {
    if (c.shown !== target) {
      c.shown += (target - c.shown) * Math.min(1, dt * 16);
      if (Math.abs(target - c.shown) < 1) c.shown = target;
    }
    const text = formatNum(Math.round(c.shown));
    if (!setText(c.node, text)) return;
    const shape = text.replace(/\d/g, '0');
    if (shapes.get(c.node) !== shape) {
      shapes.set(c.node, shape);
      if (!roomy(c.node, shape)) fit(c.node);
    }
  }

  /** Paid already, but still in the air: the pill counts it only as its coins land. */
  const aloft = { coins: 0, gems: 0, age: 0, flush: 0 };
  /** Gems of an upgrade's fifth segment that are still on their way from its card. */
  let fromCard = 0;
  let cardRound = 0;
  /** A payout whose coins never report in is counted after this long all the same. */
  const LOST = 2.8;

  function settleAloft(dt: number): void {
    if (!aloft.coins && !aloft.gems) return;
    aloft.age += dt;
    if (aloft.age > LOST) aloft.flush = aloft.flush || 0.15;
    if (!aloft.flush) return;
    // the next rock is being struck: what is left comes in at once
    const part = Math.min(1, dt / aloft.flush);
    aloft.flush = Math.max(0, aloft.flush - dt);
    aloft.coins = part >= 1 ? 0 : aloft.coins * (1 - part);
    aloft.gems = part >= 1 ? 0 : aloft.gems * (1 - part);
    coins.shown = Math.max(0, engine.state().coins - aloft.coins - goalNews.coins);
    gems.shown = Math.max(0, engine.state().gems - aloft.gems - goalNews.gems - fromCard);
  }

  const cache = {
    banner: '', streak: -1, level: -1, xp: -1, offer: false, chest: '', dots: '',
  };
  let seenLook = engine.state().hammerLevel;
  let lastBump = 0;
  const lastLit = { coin: -1e9, gem: -1e9 };

  function syncStage(view: RenderView): void {
    const s = engine.state();
    const tier = view.selectedTier;
    const prog = masteryProgress(s.tierCracks[tier - 1] ?? 0);
    const key = `${tier}|${prog.stars}`;
    if (key !== cache.banner) {
      cache.banner = key;
      bannerName.textContent = getTier(tier).place;
      bannerStars.hidden = !prog.stars;
      bannerStars.innerHTML = `${starIcon()}${prog.stars}`;
      banner.setAttribute('aria-label', `${getTier(tier).place}, ${prog.stars} stars. Open the map.`);
    }
    if (view.streak !== cache.streak) {
      const up = view.streak > cache.streak && cache.streak >= 0;
      cache.streak = view.streak;
      // the rim fills toward the next step of the ladder
      const next = view.streakNext;
      const from = STREAK_STEPS[view.streakStep - 1] ?? 0;
      setText(streakValue, String(view.streak));
      setText(streakPrize, next ? `${next.label} at ${next.at}` : 'Blazing');
      streak.style.setProperty('--p', (next ? (view.streak - from) / (next.at - from) : 1).toFixed(3));
      streak.dataset.step = String(view.streakStep);
      setClass(streak, 'on', view.streak > 0);
      setClass(streak, 'is-electric', view.streak >= 5);
      if (up && view.streak > 0) pop(streak, 1.18, 380);
    }

    // a dish stands there only while there is something in it to do
    const chests = waitingCounts(s).chests;
    const chestNews = `${chests}|${s.chestKeys > 0}`;
    if (chestNews !== cache.chest) {
      cache.chest = chestNews;
      setClass(chestBtn, 'has-key', chests > 0 && s.chestKeys > 0);
      const ready = chests > 0;
      chestBtn.hidden = !ready;
      setClass(chestBtn, 'is-ready', ready);
      setClass(chestBtn, 'is-named', timesUsed('chest') < NAMED);
      setClass(digEntry.node, 'is-named', timesUsed('dig') < NAMED);
      chestCount.hidden = chests < 2;
      setText(chestCount, String(chests));
      if (ready !== chestShown || ready) {
        chestShown = ready;
        chestIco.replaceChildren(chestPicture(chestGrade(s.chestKeys > 0), ready));
      }
      chestBtn.setAttribute('aria-label', `Open your geode chest, ${chests} ready`);
    }
    if (Math.abs(sessionAge - giftLook) > 0.5) {
      giftLook = sessionAge;
      const info = engine.daily();
      const day = info.claimable && (!newcomer || sessionAge >= NEWCOMER_SECONDS) ? info.day : 0;
      if (day && day !== giftDay) {
        giftBtn.querySelector('.chest-ico')!.replaceChildren(parcelPicture(day, 'closed'));
        giftBtn.setAttribute('aria-label', `Open your gift of day ${day}`);
      }
      giftDay = day;
    }
    giftBtn.hidden = !giftDay || chests > 0;
    nest.update(view);
    const dig = digEntry.node;
    // on a low stage the nest takes whichever place is free. With both taken an egg that is ready goes before the dig, a warming one waits
    const upper = tight && chestBtn.hidden && giftBtn.hidden;
    const digAway = tight && nest.ready && !upper;
    setClass(dig, 'is-giving-way', digAway);
    const nestAway = !nest.full || (tight && !upper && !nest.ready && !dig.hidden);
    if (upper !== nestUpper) {
      nestUpper = upper;
      placeSide();
    }
    if (nest.node.hidden !== nestAway) nest.node.hidden = nestAway;
    nextStrip.update(Math.round(coins.shown));

    objective.update(benchHidden());
    setClass(stageLayer, 'is-recutting', !!view.recut);
    setClass(root, 'is-striking', !!(view.swing || view.split || view.recut));

    // the plate leaves the picture to a great rock, to every swing and break, and to the choice after them
    const great = view.geode.rarity !== 'COMMON';
    setClass(banner, 'is-away', !!(great || (view.swing && !view.swing.isAuto) || view.split || view.recutOffer || view.recut || voice.busy()));

    // the find is shown before the choice about it is asked
    const offer = view.recutOffer; // (the engine holds it back until then)
    if (!!offer !== cache.offer) {
      cache.offer = !!offer;
      offerBack?.();
      offerBack = null;
      if (offer) {
        offerBack = voice.say({
          kind: 'offer', seconds: Infinity,
          show: () => showOffer(true),
          hide: () => showOffer(false),
        });
      }
    }
    recut.update(view, offerUp && !!offer);
  }

  /** The choice about a find is one of the stage's lines: tips and toasts leave for it, and it waits for the find's name. */
  let offerBack: (() => void) | null = null;
  let offerUp = false;
  function showOffer(on: boolean): void {
    offerUp = on;
    dock.offer(on);
  }

  /** One badge on the stage, one bead in the dock and one light on the Vault, all chosen in one place (ask.ts). */
  function syncDots(): void {
    const { stage, dock: key, dockCount, vault } = objective.ask();
    const claims = onBoard(engine.state(), 'levels') ? engine.levelRoad().claimable.length : 0;
    const now = `${claims}|${stage}|${key}|${dockCount}|${vault}`;
    if (now === cache.dots) return;
    cache.dots = now;
    artisanDot.hidden = !claims;
    artisanDot.textContent = claims ? String(claims) : '';
    setClass(artisan, 'has-dot', claims > 0);
    dock.bead(key, dockCount);
    setClass(chestBtn, 'is-asked', stage === 'chest');
    setClass(digEntry.node, 'is-asked', stage === 'dig');
    setClass(vaultEntry.node, 'is-asked', vault);
  }

  const titleShown = (): boolean => !!root.parentElement?.querySelector('[data-testid="title-screen"]');
  const titleUp = (): boolean => travel.active || titleShown();

  /** Between two blows on one rock, or with its weak spots waiting, the bench is not quiet. */
  const midRock = (view: RenderView): boolean => view.geode.hitsDone > 0 || view.megaSpots !== null;

  /** Popups take turns, and never interrupt a strike, a choice, fever, the title or the tutorial. */
  function popups(dt: number, view: RenderView): void {
    const title = titleUp();
    breather = rewards.active ? BETWEEN_SCREENS : Math.max(0, breather - dt);
    const hold = title || breather > 0;
    const calm =
      !hold && !drawers.kind && !digScreen.open && !titanScreen.open && !vaultScreen.open && !vaultEntry.introOpen && engine.state().tutorial >= TUTORIAL_DONE && view.phase === 'IDLE' &&
      !midRock(view) && !view.recutOffer && !view.recut && !view.feverActive && !objective.telling;
    greeting = Math.max(0, greeting - dt);
    calmFor = calm && !greeting ? calmFor + dt : 0;
    if (celebrations.active || rewards.active) sinceScreen = 0;
    else sinceScreen += dt;
    celebrations.update(calmFor >= CALM_SECONDS && (sinceScreen >= REVEAL_GAP || celebrations.inRow), hold);
    // it waits for its turn (staging.ts); whoever comes back another time finds it once the bench is familiar
    const giftDue = onBoard(engine.state(), 'gift') || (!newcomer && engine.state().totalCracks >= GIFT_CRACKS);
    if (dailyPending && giftDue && calmFor >= CALM_SECONDS * 2 && sinceScreen >= GIFT_GAP && !celebrations.active) {
      dailyPending = false;
      if (engine.daily().claimable) rewards.daily();
    }
  }

  /** First finds on their way to the Crystals tab. */
  const flights: string[] = [];

  /** The find leaves the bench and drops into the Crystals tab, which answers. Nothing to tap. */
  function flyHome(view: RenderView): void {
    if (!flights.length) return;
    const split = view.split;
    if (view.recutOffer || view.recut) return;
    if (split) {
      const r = split.result.rarity;
      const held = (r === 'EPIC' || r === 'MYTHIC' || split.result.isMega) && !split.result.isAuto; // (a Mega's find stays to the last)
      if (held || split.t < split.duration - FLIGHT_TIME) return;
    }
    const tab = dock.node.querySelector<HTMLElement>('[data-testid="shelf-btn"]');
    const { x, y, r } = stageNow().geode;
    for (const [i, id] of flights.splice(0).entries()) {
      if (!tab || !tab.offsetWidth) continue;
      const to = centreIn(root, tab);
      const land = (): void => {
        pop(tab, 1.22, 420);
        burst(fxLayer, to.x, to.y, ['#FFD23F', '#FFF4DC', getCrystal(id).color], 12, 44);
      };
      const url = spriteUrl(`crystal/${id}`);
      if (!url || reducedMotion()) {
        land();
        continue;
      }
      // once the next rock is coming down it leaves small and low, so it never covers that rock
      const late = !split;
      const size = r * (late ? 0.6 : 1.5);
      const startY = y + r * (late ? 0.3 : -0.09);
      // and beside the rock, as the sum it was sold for stands at the foot of it
      const startX = late ? x + (to.x < x ? -1 : 1) * r * 1.3 : x + (flightsApart(split) ? (i ? 1 : -1) * r * 0.62 : 0);
      const node = el('img', 'fx-find');
      node.src = url;
      node.alt = '';
      node.style.width = node.style.height = `${size}px`;
      node.style.left = `${startX - size / 2}px`;
      node.style.top = `${startY - size / 2}px`;
      fxLayer.appendChild(node);
      const dx = to.x - startX;
      const dy = to.y - startY;
      const an = animate(node, late ? [
        { transform: 'translate(0,0) scale(0.4)', opacity: 0, easing: 'ease-out' },
        { transform: 'translate(0,-6px) scale(1.1)', opacity: 1, offset: 0.35, easing: 'cubic-bezier(.5,0,.9,.7)' },
        // down past the end of the sum before it turns to the tab
        { transform: `translate(${dx * 0.12}px, ${dy * 0.6}px) scale(0.7)`, opacity: 1, offset: 0.75, easing: 'linear' },
        { transform: `translate(${dx}px, ${dy}px) scale(0.32) rotate(20deg)`, opacity: 1 },
      ] : [
        { transform: 'translate(0,0) scale(1)', opacity: 1, easing: 'cubic-bezier(.3,0,.6,1)' },
        { transform: `translate(${dx * 0.25}px, ${-r * 0.35}px) scale(0.86) rotate(-8deg)`, opacity: 1, offset: 0.3, easing: 'cubic-bezier(.5,0,.9,.7)' },
        { transform: `translate(${dx}px, ${dy}px) scale(0.16) rotate(20deg)`, opacity: 1 },
      ], { duration: late ? 560 : 640, delay: i * 90, fill: 'backwards' });
      if (an) an.onfinish = () => { node.remove(); land(); };
      else { node.remove(); land(); }
    }
  }
  const flightsApart = (split: RenderView['split']): boolean => !!split?.result.isNewCrystal && !!split.result.isNewTwin;

  /** Eggs laid in one breath: what an old save had earned before there were any. One line for all of them, right after the start. */
  let eggsLaid = 0;
  let welcomed = false;
  function welcomeBack(): void {
    // once: a further egg in these first seconds must not push the line away while it is read
    if (!welcomed && sessionAge < 10) {
      welcomed = true;
      greeting = WELCOME_SECONDS;
      const eggs = eggsLaid;
      toast('eggs', `<span class="toast-ico">${placeEggIcon()}</span>`, 'Welcome back!', '', {
        // on a low stage the nest may have given its place to a dish: then the line itself is the way to the egg
        late: () => nest.node.hidden
          ? { text: `Tap to see your ${eggs === 1 ? 'egg' : `${eggs} eggs`}`, go: () => open('buddies', {}, false) }
          : { text: `${eggs === 1 ? 'An egg waits' : `${eggs} eggs wait`} in the nest` },
        // it may have to wait for the title or another line
        shown: () => { greeting = WELCOME_SECONDS; },
      }, WELCOME_SECONDS);
    }
    eggsLaid = 0;
  }

  function update(dt: number, view: RenderView): void {
    travel.update();
    // a new bench is unveiled in its own moment: until then the old one stays
    if (celebrations.oldEra !== null) view.era = celebrations.oldEra;
    fromReward = false;
    // (a breath later, and once the nest has been told of the egg: only then is it known whether it stands in sight)
    if (eggsLaid && nest.full && sessionAge > 0.2) welcomeBack();
    sessionAge += dt;
    if (!insetCache) measure();
    const s = engine.state();
    if (!rewards.holding) {
      settleAloft(dt);
      const unseen = goalNews.titles.length > 0 && benchHidden();
      if (!unseen) goalNews.age += dt;
      if (goalNews.age > GOAL_HOLD || drawers.kind) goalNews.coins = goalNews.gems = 0;
      // a scene about to start goes first, or it would cover the bar halfway through its line
      const quiet = view.phase === 'IDLE' && !root.hasAttribute('data-reveal-pending');
      if (goalNews.titles.length && !unseen && (quiet || (goalNews.age > GOAL_HOLD && !view.swing && !view.split && !view.recut && !view.recutOffer)) && performance.now() - boughtAt >= AFTER_BUY_MS) tellGoal();
      roll(coins, Math.max(0, s.coins - aloft.coins - goalNews.coins), dt);
      roll(gems, Math.max(0, s.gems - aloft.gems - goalNews.gems - (drawers.kind ? 0 : fromCard)), dt);
    }
    if (s.artisanLevel + s.masteryStars !== cache.level || s.artisanXp !== cache.xp) {
      cache.level = s.artisanLevel + s.masteryStars;
      cache.xp = s.artisanXp;
      // past the end of the road every Mastery Star is a master level, as the Journey counts them
      const level = s.artisanLevel + s.masteryStars;
      setText(artisanLevel, String(level));
      artisan.dataset.digits = String(String(level).length);
      artisanRing.style.setProperty('--p', Math.min(1, s.artisanXp / xpForLevel(s.artisanLevel)).toFixed(3));
      const rank = rankFor(s.artisanLevel);
      const badge = rankArt(s.artisanLevel);
      if (badge && artisanArt.getAttribute('src') !== badge) artisanArt.src = badge;
      artisanArt.hidden = !badge;
      setClass(artisan, 'has-art', !!badge);
      artisan.style.setProperty('--hue', rank.hue);
      artisan.style.setProperty('--deep', rank.deep);
      artisan.setAttribute('aria-label', `${s.masteryStars > 0 ? 'Master level' : 'Level'} ${level}, ${rank.name}. Open the Level Road.`);
    }

    syncStage(view);
    if (!benchHidden()) aimStrip.update(dt);
    const round = rocksTold < 0 ? null : roundRocks(rocksTold, s.totalCracks);
    rocksTold = s.totalCracks;
    if (round) icoToast('round', hammerIcon(), round.title, round.text);
    flyHome(view);
    dock.update(view);
    syncDots();
    digEntry.update();
    digScreen.update(dt);
    // the keys fly once nothing stands in front of the button; the unlock card waits for a quiet bench
    const clear = !covered();
    vaultEntry.update(clear, clear && calmFor >= CALM_SECONDS && !celebrations.active && !(dailyPending && !newcomer));
    if (dugUp.length && !digScreen.busy) celebrations.push({ kind: 'hammer', id: dugUp.shift()! }, true);
    popups(dt, view);
    drawers.update();
    // the canvas still speaks for itself: while it does, the voice waits
    voice.hold(covered() || shell.hasAttribute('data-news'));
    voice.rockOpen(view.phase !== 'IDLE' || midRock(view) || !!view.split || !!view.recutOffer || !!view.recut);
    art.tick(dt);
  }

  // ------------------------------------------------------------ events
  function handle(e: GameEvent): void {
    /** A reveal caused from inside a sheet is shown at once. */
    const inMenu = drawers.kind !== null;
    aimStrip.handle(e);
    switch (e.type) {
      // a claim announces itself first; what it grants follows in the same breath
      case 'level-reward':
      case 'chest-opened':
      case 'daily-claimed':
        fromReward = true;
        break;
      case 'goal-claimed':
        fromReward = true;
        goalPaid(e.rewards);
        break;
      // the sheet and the reward windows tell it themselves
      case 'upgrade':
        if (!inMenu && !fromReward) {
          boughtAt = performance.now();
          dock.show.bought(e.kind);
        }
        break;
      case 'milestone':
        if (!inMenu && !fromReward) {
          const home = dock.show.prize(e.kind);
          const round = cardRound;
          if (home) {
            fromCard += e.gems;
            window.setTimeout(() => { if (round === cardRound) fromCard -= e.gems; }, home);
          }
        }
        break;
      case 'unlock-tier':
        // the journey there tells what the place brings: one show, no card after it
        travel.bought(e.tier);
        break;
      case 'select-tier':
        pop(banner, 1.12);
        travel.go(e.tier);
        break;
      case 'buy-hammer':
        if (digScreen.open) dugUp.push(e.id);
        else if (fromReward && drawers.kind === 'map') break; // the Journey shows its own great prizes
        else celebrations.push({ kind: 'hammer', id: e.id }, !fromReward);
        break;
      case 'hammer-evolve': {
        const look = HAMMER_LOOK_LEVELS.find((l) => l.visual === e.visual);
        if (look && look.level > 1 && look.level > seenLook) {
          seenLook = look.level;
          // after a prestige it is a hammer from long ago: a line is enough
          if (engine.state().totalShards > 0) icoToast('evolve', hammerIcon(), `Power ${look.level}`, `+${Math.round((POWER_SURGE_MULT - 1) * 100)}% coins`);
          else {
            hushHammer();
            celebrations.push({ kind: 'evolve', visual: e.visual, level: engine.state().hammerLevel }, !fromReward, inMenu ? 0 : EVOLVE_AFTER_MS);
          }
        }
        break;
      }
      case 'level-up': {
        celebrations.push({ kind: 'level', level: e.level });
        // the tens and the new titles have a scene of their own (celebrate.ts); every other level gets its ribbon
        if (levelWeight(e.level) === 'small' && !covered()) {
          toast('level', '<i class="lvl-rays"></i><i class="lvl-tail"></i><i class="lvl-tail is-right"></i>' +
            `<span class="lvl-seal"><img src="${spriteUrl(rankSprite(e.level)) ?? ''}" alt=""></span>`, 'Level up!', `Level ${e.level}`, {
            shown: () => {
              const at = centreIn(root, toastHost);
              burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#FF8A5C'], 18, 96);
            },
          }, 2.1);
        }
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
        flights.push(c.id); // its show is on the stage: here it only goes home
        break;
      }
      case 'shelf-complete':
        celebrations.push({ kind: 'shelf-complete', tier: e.tier });
        break;
      case 'shelf-claim':
        celebrations.push({ kind: 'shelf-claim', tier: e.tier }, true);
        break;
      case 'star-up': {
        // it flies from the rock into the plate of its place
        const { geode } = stageNow();
        if (e.tier === engine.state().selectedTier) flyIcons(fxLayer, { x: geode.x, y: geode.y }, centreIn(root, bannerStars.hidden ? banner : bannerStars), starIcon(), 1);
        pop(banner, 1.14);
        break;
      }
      case 'goal-progress':
        objective.bump();
        break;
      // the objective bar and the chest button say it themselves; nothing should cover their buttons
      case 'goal-done': {
        const def = e.auto ? e.def : undefined;
        if (!def) {
          sound.ui('reward');
          break;
        }
        goalNews.titles.push(def.title);
        goalNews.icon = GOAL_ICON[def.type]();
        break;
      }
      case 'egg-laid':
        eggsLaid++;
        break;
      case 'chest-ready':
        chestBtn.hidden = false;
        pop(chestBtn, 1.3, 700);
        // (nor over the Titans, the Vault or a reward: whatever covers the bench makes it inert)
        if (!inMenu && !stageLayer.inert) burstAt(chestBtn, ['#FFD23F', '#FFF4DC', '#C98BFF']);
        break;
      case 'buddy-chip':
        dock.chip();
        break;
      case 'payout':
        if (e.source === 'crack' || e.source === 'sell' || e.source === 'recut') {
          aloft.coins += Math.max(0, e.coins);
          aloft.gems += Math.max(0, e.gems);
          aloft.age = aloft.flush = 0;
        }
        break;
      case 'swing':
        if (!e.isAuto && (aloft.coins || aloft.gems)) aloft.flush = 0.15;
        break;
      case 'impact':
        if (!e.isAuto) dock.impact(e.grade);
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
        pop(streak, 1.18, 500);
        break;
      case 'streak-lost':
        if (e.from >= 3) {
          const at = centreIn(root, streak);
          burst(fxLayer, at.x, at.y, ['#B8A8B8', '#8A7A8A', '#FF7A2F'], 10, 42);
          // the badge itself is already starting over: its broken shell falls away with the count reached
          const shell = el('div', 'streak on is-lost', `<span class="streak-top"><b></b></span><small></small>
            <svg viewBox="0 0 64 31" preserveAspectRatio="none" aria-hidden="true"><path d="M37 0l-9 9 8 5-9 8 5 9"/></svg>`);
          shell.querySelector('b')!.textContent = `×${e.from}`;
          shell.querySelector('small')!.textContent = e.isBest ? 'New best' : `Best ${e.best}`;
          for (const at of ['left', 'top', 'width', 'height'] as const) shell.style[at] = streak.style[at];
          shell.addEventListener('animationend', () => shell.remove(), { once: true });
          streak.after(shell);
        }
        break;
      case 'streak-step':
        streak.classList.remove('is-step');
        requestAnimationFrame(() => streak.classList.add('is-step')); // start the flash over
        break;
      case 'fever-start':
        dock.pulseFever();
        break;
      case 'vault-keys':
        // the page of a chest or a gift has shown its key and flown it home
        if (e.source !== 'chest' && e.source !== 'daily') vaultEntry.paid(e.amount, e.source);
        vaultScreen.refresh();
        break;
      case 'vault-wear':
        setWornSkin(e.id);
        break;
      case 'prestige':
        digScreen.hide();
        titanScreen.hide();
        vaultScreen.hide();
        drawers.close();
        celebrations.clear();
        seenLook = 1;
        travel.cancel();
        celebrations.push({ kind: 'prestige', shards: e.shards, total: engine.state().totalShards }, true);
        break;
      case 'reset':
        rocksTold = -1;
        digScreen.hide();
        titanScreen.hide();
        vaultScreen.hide();
        vaultEntry.reset();
        setWornSkin(engine.state().vault.worn); // a loaded save starts here too, not only an empty one
        dugUp.length = 0;
        drawers.close();
        rewards.close();
        celebrations.clear();
        voice.clear();
        offerBack = null;
        cache.offer = false;
        toasts.clear();
        clearGoalNews();
        seenLook = engine.state().hammerLevel;
        dailyPending = false;
        greeting = 0;
        travel.cancel();
        travel.resume();
        newcomer = engine.state().tutorial < TUTORIAL_DONE;
        sessionAge = 0;
        objective.reset();
        aloft.coins = aloft.gems = aloft.flush = fromCard = 0;
        cardRound++;
        flights.length = 0;
        coins.shown = engine.state().coins;
        gems.shown = engine.state().gems;
        cache.level = cache.xp = -1;
        break;
      default:
        break;
    }
  }

  return {
    openBuddies: () => {
      if (!covered()) open('buddies', {}, false);
    },
    insets: () => {
      if (!insetCache) measure();
      return insetCache ?? { safeTop: 60, safeBottom: 260, coinTarget: { x: 90, y: 30 }, gemTarget: { x: 240, y: 30 } };
    },
    update,
    handle,
    bump(kind, left) {
      const at = kind === 'coin' ? 'coins' : 'gems';
      // each one that lands brings its share, and the last brings the exact sum
      aloft[at] = left > 0 ? aloft[at] * (1 - 1 / (left + 1)) : 0;
      aloft.age = 0;
      if (!aloft[at]) (at === 'coins' ? coins : gems).shown = Math.max(0, engine.state()[at] - goalNews[at] - (at === 'gems' ? fromCard : 0));
      const now = performance.now();
      if (left <= 0 && now - lastLit[kind] > 500) {
        // the last one is home: light runs over the counter and a few sparks leave it
        lastLit[kind] = now;
        const pill = kind === 'coin' ? coinPill : gemPill;
        const lit = pill.querySelector('.pill-lit')!;
        animate(lit, [{ opacity: 0 }, { opacity: 1, offset: 0.18 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: 620, easing: 'ease-out' });
        animate(lit.firstElementChild!, [{ transform: 'translateX(-70%)' }, { transform: 'translateX(70%)' }], { duration: 520, easing: 'cubic-bezier(.3,.1,.4,1)' });
        const at = centreIn(root, kind === 'coin' ? coinIco : gemIco);
        burst(fxLayer, at.x, at.y, kind === 'coin' ? ['#FFD23F', '#FFF4DC', '#FFB347'] : ['#7CF7FF', '#FFFFFF', '#4CC3FF'], 8, 34);
      }
      if (now - lastBump < 45) return;
      lastBump = now;
      pop(kind === 'coin' ? coinPill : gemPill, 1.12, 220);
      pop(kind === 'coin' ? coinIco : gemIco, 1.35, 260);
    },
  };
}
