/**
 * The objective bar under the wallet at the top of the screen: the one place that says what to do next. It
 * shows the single best thing waiting (see RANK), else the goal nearest to done, else the way to the next
 * place, and lets you claim or open it on the spot. Other parts of the game join in through `urgent()`.
 */
import { getTier, HAMMERS, MAX_TIER } from '../data/catalog';
import { TUTORIAL_DONE } from '../game/balance';
import { formatNum } from '../shared/theme';
import type { GoalView } from '../shared/types';
import { button, el, pop, setClass, setText, type UiContext } from './dom';
import { chestIcon, giftIcon, hammersIcon, keyIcon, mapIcon, trophyIcon, crystalsIcon } from './icons';
import { GOAL_ICON } from './sheetGoals';
import { rewardTile } from './text';

export type ObjectiveKind = 'goal' | 'claim' | 'chest' | 'daily' | 'level' | 'place' | 'shelf' | 'hammer';

/** What goes first when several things wait. Lower is sooner; leave room between them for new entries. */
export const RANK = {
  news: 0, place: 10, goal: 20, level: 30, chest: 40, daily: 50, keys: 60, shelf: 70, hammer: 80,
} as const;

/** Something waiting for the player, as another part of the game describes it. */
export interface UrgentEntry {
  /** Changes when the bar should be drawn again as something new. */
  id: string;
  rank: number;
  icon(): string;
  /** Two or three words over the text. */
  label: string;
  text: string;
  /** Word on the gold button; without it the bar only opens. */
  act?: string;
  /** 0..1 fills the thin bar. */
  ratio?: number;
  go(from: Element): void;
}

const sources = new Set<() => UrgentEntry | null>();

/** Offer entries to the bar: `source` is asked a few times a second. Returns the way to stop. */
export function urgent(source: () => UrgentEntry | null): () => void {
  sources.add(source);
  return () => sources.delete(source);
}

/** Vault keys worth pointing at. */
export const KEYS_WAITING = 5;
/** The next place is shown once no goal is past this. */
const GOAL_NEAR = 0.5;
/** The bar is about slow things: it is looked over this often, not every frame. */
const LOOK_EVERY_MS = 120;
/** The goal every new player starts with, and the one the lesson ends on. */
const FIRST_GOAL = 0;

export interface ObjectiveHooks {
  /** Tapping the bar: go where the message points. */
  open(kind: ObjectiveKind, fromKeyboard: boolean): void;
  /** The button on the bar: do it now. */
  act(kind: ObjectiveKind, from: Element, slot: number): void;
  /** Whether the daily gift may be offered yet (a brand new player is left alone for a while). */
  giftDue(): boolean;
}

export interface Objective {
  node: HTMLElement;
  update(): void;
  /** Nudge it: goal progress was made. */
  bump(): void;
  /** The player has seen the hammer shop: stop pointing at what they can already afford. */
  sawShop(): void;
  reset(): void;
}

interface State {
  kind: ObjectiveKind | 'next' | 'keys' | 'entry';
  slot: number;
  icon: () => string;
  key: string;
  label: string;
  text: string;
  count: string;
  ratio: number | null;
  reward: string;
  act: string;
  entry?: UrgentEntry;
}

export function createObjective(ui: UiContext, hooks: ObjectiveHooks): Objective {
  const { engine } = ui;
  const node = el('div', 'objective');
  let now: State | null = null;
  const seenHammers = new Set<string>();

  /** The bar does what its message says; only the goal kinds tell the bar and its button apart. */
  const go = (from: Element, fromKeyboard: boolean, isAct: boolean): void => {
    if (!now) return;
    const { kind, slot, entry } = now;
    if (kind === 'entry') entry?.go(from);
    else if (kind === 'keys') ui.root.querySelector<HTMLElement>('[data-testid="vault-btn"]')?.click();
    else if (kind === 'next') hooks.open('place', fromKeyboard);
    else if (isAct) hooks.act(kind, from, slot);
    else hooks.open(kind, fromKeyboard);
  };

  const main = button(
    'goal-pill',
    `<span class="goal-face"><span class="obj-ico"></span>
      <span class="obj-body"><span class="obj-top"><small></small><b></b></span><span class="obj-text"></span><span class="obj-bar"><i></i></span></span>
      <span class="obj-reward"></span></span>`,
    'goal-pill',
    (ev) => go(main, ev.detail === 0, false),
  );
  const act = button('btn btn-gold obj-act can-buy', '', 'goal-bar-claim', () => go(act, false, true));
  act.hidden = true;
  node.append(main, act);

  const ico = main.querySelector<HTMLElement>('.obj-ico')!;
  const label = main.querySelector('small')!;
  const count = main.querySelector('b')!;
  const text = main.querySelector<HTMLElement>('.obj-text')!;
  const bar = main.querySelector<HTMLElement>('.obj-bar')!;
  const fill = bar.querySelector('i')!;
  const reward = main.querySelector<HTMLElement>('.obj-reward')!;

  /** A new player's board still has an empty place there: the bar must not lead to it. */
  const toCome = (piece: 'map' | 'vault'): boolean => !!ui.root.parentElement?.matches(`.is-staged:not(.show-${piece})`);

  const rewardHtml = (g: GoalView): string => {
    const tier = engine.state().selectedTier;
    return g.def.rewards
      .slice(0, 2)
      .map((r) => {
        const t = rewardTile(r, tier);
        return `<span>${t.icon}<em>${t.short}</em></span>`;
      })
      .join('');
  };

  const plain = (k: State['kind'], icon: () => string, lab: string, msg: string, go: string): State => ({
    kind: k, slot: 0, icon, key: `${k}|${msg}`, label: lab, text: msg, count: '', ratio: null, reward: '', act: go,
  });

  const goalState = (g: GoalView): State => ({
    kind: g.done ? 'claim' : 'goal',
    slot: g.slot,
    // once done, the big picture is the prize itself
    icon: g.done ? () => rewardTile(g.def.rewards[0]!, engine.state().selectedTier).icon : GOAL_ICON[g.def.type],
    // the coin reward grows with Power, so its amount is part of what was drawn
    key: `g|${g.slot}|${g.def.title}|${g.progress}|${g.done}|${engine.state().selectedTier}|${g.def.rewards[0]?.amount}`,
    label: g.done ? 'Goal done!' : 'Your goal',
    text: g.def.title,
    count: g.done ? '' : `${formatNum(Math.min(g.progress, g.def.target))}/${formatNum(g.def.target)}`,
    ratio: g.done ? null : Math.min(1, g.progress / Math.max(1, g.def.target)),
    reward: rewardHtml(g),
    act: g.done ? 'Claim' : '',
  });

  /** The way to the next place. A square root lets the first savings show on the bar. */
  const nextState = (): State | null => {
    const s = engine.state();
    const cost = engine.costs().nextTier;
    if (cost === null || toCome('map')) return null;
    const saved = Math.min(1, s.coins / cost);
    const percent = Math.floor(saved * 100);
    // nought per cent is no encouragement: until then the goal has the bar
    if (percent < 1) return null;
    const { place } = getTier(s.unlockedTier + 1);
    return {
      kind: 'next', slot: 0, icon: mapIcon, key: `next|${place}|${percent}`, label: '', text: `Next: ${place}`,
      count: `${percent}%`, ratio: Math.sqrt(saved), reward: '', act: '',
    };
  };

  /** Everything waiting for the player, best first. */
  const waiting = (goals: GoalView[]): State | null => {
    const s = engine.state();
    let best: State | null = null;
    let top = Infinity;
    for (const source of sources) {
      const e = source();
      if (!e || e.rank >= top) continue;
      top = e.rank;
      best = {
        kind: 'entry', slot: 0, icon: () => e.icon(), key: `e|${e.id}|${e.text}|${e.ratio ?? ''}`, label: e.label, text: e.text,
        count: '', ratio: e.ratio ?? null, reward: '', act: e.act ?? '', entry: e,
      };
    }
    const offer = (rank: number, make: () => State | null): void => {
      if (rank >= top) return;
      const st = make();
      if (st) [best, top] = [st, rank];
    };
    offer(RANK.place, () => {
      const cost = engine.costs().nextTier;
      return cost !== null && s.coins >= cost ? plain('place', mapIcon, 'New place!', `Unlock ${getTier(s.unlockedTier + 1).place}`, 'Go') : null;
    });
    offer(RANK.goal, () => {
      const done = goals.find((g) => g.done);
      return done ? goalState(done) : null;
    });
    offer(RANK.level, () => {
      const level = engine.levelRoad().claimable[0];
      return level === undefined ? null : plain('level', trophyIcon, 'Level reward', `Claim your level ${level} prize`, 'Claim');
    });
    offer(RANK.chest, () => (engine.chest().ready > 0 ? plain('chest', chestIcon, 'Chest ready', 'Open your geode chest', 'Open') : null));
    offer(RANK.daily, () => (engine.daily().claimable && hooks.giftDue() ? plain('daily', giftIcon, 'Daily gift', 'Your gift is waiting', 'Open') : null));
    offer(RANK.keys, () => {
      const { keys } = s.vault;
      // the button arrives and the Vault introduces itself before anyone is sent there
      if (toCome('vault') || !s.tips.includes('vault-intro')) return null;
      return keys >= KEYS_WAITING ? plain('keys', keyIcon, 'Treasure Vault', `You have ${formatNum(keys)} keys`, 'Open') : null;
    });
    offer(RANK.shelf, () => {
      for (let t = 1; t <= MAX_TIER; t++) {
        if (!s.shelfClaimed.includes(t) && getTier(t).crystalIds.every((id) => (s.discovered[id] ?? 0) > 0)) {
          return plain('shelf', crystalsIcon, 'Shelf complete', 'Claim your crystal bonus', 'Go');
        }
      }
      return null;
    });
    offer(RANK.hammer, () => {
      if (toCome('vault')) return null;
      const hammer = HAMMERS.find((h) => !s.ownedHammers.includes(h.id) && !seenHammers.has(h.id) && s.gems >= h.gemCost);
      return hammer ? plain('hammer', hammersIcon, 'New hammer', `You can buy ${hammer.name}`, 'Shop') : null;
    });
    return best;
  };

  /** What matters most right now. */
  const pick = (): State | null => {
    const s = engine.state();
    const goals = engine.goals();
    const learning = s.tutorial < TUTORIAL_DONE;
    if (learning) {
      // The lesson ends on this goal, so nothing takes its place on the bar until it is claimed.
      const first = goals.find((g) => s.goals[g.slot]?.index === FIRST_GOAL) ?? goals.find((g) => g.done);
      if (first) return goalState(first);
    } else {
      const errand = waiting(goals);
      if (errand) return errand;
    }
    const score = (g: GoalView): number => g.progress / Math.max(1, g.def.target);
    let best = goals[0];
    for (const g of goals) if (score(g) > score(best!)) best = g;
    if (!learning && (!best || score(best) <= GOAL_NEAR)) {
      const next = nextState();
      if (next) return next;
    }
    return best ? goalState(best) : null;
  };

  const LABELS: Record<State['kind'], string> = {
    goal: 'Open goals', claim: 'Open goals', chest: 'Open your chest', daily: 'Open your daily gift',
    place: 'Open the map', level: 'Open the Level Road', shelf: 'Open the crystal shelf', hammer: 'Open the Hammer Shop',
    next: 'Open the map', keys: 'Open the Treasure Vault', entry: 'Open',
  };

  let cache = '';
  let shown = '';
  let lookAt = 0;

  const update = (): void => {
    const clock = performance.now();
    if (clock < lookAt) return;
    lookAt = clock + LOOK_EVERY_MS;
    const st = pick();
    const key = st ? st.key : '';
    now = st;
    if (key === cache) return;
    cache = key;
    node.hidden = !st;
    if (!st) return;
    node.dataset.kind = st.kind;
    ico.innerHTML = st.icon();
    setText(label, st.label);
    setText(count, st.count);
    setText(text, st.text);
    bar.hidden = st.ratio === null;
    if (st.ratio !== null) fill.style.transform = `scaleX(${st.ratio.toFixed(3)})`;
    reward.innerHTML = st.reward;
    reward.hidden = !st.reward;
    act.hidden = !st.act;
    act.textContent = st.act;
    setClass(node, 'is-act', !!st.act);
    main.setAttribute('aria-label', `${st.label ? `${st.label}: ` : ''}${st.text}${st.count ? `, ${st.count}` : ''}. ${LABELS[st.kind]}.`);
    act.setAttribute('aria-label', `${st.act}: ${st.text}`);
    // something new to do: make it noticed
    const topic = st.entry?.id ?? st.kind;
    if (shown && shown !== topic && (st.act || st.entry)) pop(node, 1.05, 420);
    shown = topic;
  };

  return {
    node,
    update,
    bump() {
      pop(main.firstElementChild!, 1.05, 300);
    },
    sawShop() {
      const s = engine.state();
      for (const h of HAMMERS) if (s.gems >= h.gemCost) seenHammers.add(h.id);
    },
    reset() {
      seenHammers.clear();
      cache = '';
      shown = '';
      lookAt = 0;
    },
  };
}
