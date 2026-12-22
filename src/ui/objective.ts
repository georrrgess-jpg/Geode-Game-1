/**
 * The objective bar under the wallet at the top of the screen: always says what to do next, shows the goal's
 * progress and reward, and lets you claim it on the spot. Announcements flip into it.
 */
import { getTier, HAMMERS } from '../data/catalog';
import { TUTORIAL_DONE } from '../game/balance';
import { formatNum } from '../shared/theme';
import type { GoalView } from '../shared/types';
import { button, el, pop, setClass, setText, type UiContext } from './dom';
import { chestIcon, giftIcon, hammersIcon, mapIcon, trophyIcon, crystalsIcon } from './icons';
import { GOAL_ICON } from './sheetGoals';
import { rewardTile } from './text';

export type ObjectiveKind = 'goal' | 'claim' | 'chest' | 'daily' | 'level' | 'place' | 'shelf' | 'hammer';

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
  /** The host announcements are shown in. */
  toasts: HTMLElement;
  update(): void;
  /** Nudge it: goal progress was made. */
  bump(): void;
  /** The player has seen the hammer shop: stop pointing at what they can already afford. */
  sawShop(): void;
  reset(): void;
}

interface State {
  kind: ObjectiveKind;
  slot: number;
  icon: () => string;
  key: string;
  label: string;
  text: string;
  count: string;
  ratio: number | null;
  reward: string;
  act: string;
}

export function createObjective(ui: UiContext, hooks: ObjectiveHooks): Objective {
  const { engine } = ui;
  const node = el('div', 'objective');
  let kind: ObjectiveKind = 'goal';
  let slot = 0;
  const seenHammers = new Set<string>();

  const main = button(
    'goal-pill',
    `<span class="goal-face"><span class="obj-ico"></span>
      <span class="obj-body"><span class="obj-top"><small></small><b></b></span><span class="obj-text"></span><span class="obj-bar"><i></i></span></span>
      <span class="obj-reward"></span></span>`,
    'goal-pill',
    (ev) => hooks.open(kind, ev.detail === 0),
  );
  const act = button('btn btn-gold obj-act can-buy', '', 'goal-bar-claim', () => hooks.act(kind, act, slot));
  act.hidden = true;
  const toasts = el('span', 'toasts');
  toasts.setAttribute('aria-live', 'polite');
  node.append(main, act, toasts);

  const ico = main.querySelector<HTMLElement>('.obj-ico')!;
  const label = main.querySelector('small')!;
  const count = main.querySelector('b')!;
  const text = main.querySelector<HTMLElement>('.obj-text')!;
  const bar = main.querySelector<HTMLElement>('.obj-bar')!;
  const fill = bar.querySelector('i')!;
  const reward = main.querySelector<HTMLElement>('.obj-reward')!;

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

  const plain = (k: ObjectiveKind, icon: () => string, lab: string, msg: string, go: string): State => ({
    kind: k, slot: 0, icon, key: `${k}|${msg}`, label: lab, text: msg, count: '', ratio: null, reward: '', act: go,
  });

  /** Something waiting that is worth more than the next goal. */
  const urgent = (): State | null => {
    const s = engine.state();
    const chest = engine.chest();
    if (chest.ready > 0) return plain('chest', chestIcon, 'Chest ready', 'Open your geode chest', 'Open');
    if (engine.daily().claimable && hooks.giftDue()) return plain('daily', giftIcon, 'Daily gift', 'Your gift is waiting', 'Open');
    const next = engine.costs().nextTier;
    if (next !== null && s.coins >= next) {
      return plain('place', mapIcon, 'New place!', `Unlock ${getTier(s.unlockedTier + 1).place}`, 'Go');
    }
    const level = engine.levelRoad().claimable[0];
    if (level !== undefined) return plain('level', trophyIcon, 'Level reward', `Claim your level ${level} prize`, 'Claim');
    const shelf = [1, 2, 3, 4, 5, 6, 7, 8].find(
      (t) => !s.shelfClaimed.includes(t) && getTier(t).crystalIds.every((id) => (s.discovered[id] ?? 0) > 0),
    );
    if (shelf !== undefined) return plain('shelf', crystalsIcon, 'Shelf complete', 'Claim your crystal bonus', 'Go');
    const hammer = HAMMERS.find((h) => !s.ownedHammers.includes(h.id) && !seenHammers.has(h.id) && s.gems >= h.gemCost);
    if (hammer) return plain('hammer', hammersIcon, 'New hammer', `You can buy ${hammer.name}`, 'Shop');
    return null;
  };

  /** What matters most right now. */
  const pick = (): State | null => {
    const s = engine.state();
    const goals = engine.goals();
    const done = goals.find((g) => g.done);
    const goalState = (g: GoalView, isDone: boolean): State => ({
      kind: isDone ? 'claim' : 'goal',
      slot: g.slot,
      // once done, the big picture is the prize itself
      icon: isDone ? () => rewardTile(g.def.rewards[0]!, s.selectedTier).icon : GOAL_ICON[g.def.type],
      // the coin reward grows with Power, so its amount is part of what was drawn
      key: `g|${g.slot}|${g.def.title}|${g.progress}|${isDone}|${s.selectedTier}|${g.def.rewards[0]?.amount}`,
      label: isDone ? 'Goal done!' : 'Your goal',
      text: g.def.title,
      count: isDone ? '' : `${formatNum(Math.min(g.progress, g.def.target))}/${formatNum(g.def.target)}`,
      ratio: isDone ? null : Math.min(1, g.progress / Math.max(1, g.def.target)),
      reward: rewardHtml(g),
      act: isDone ? 'Claim' : '',
    });
    if (done) return goalState(done, true);
    // While the tutorial runs, the bar sticks to the goals it is explaining.
    const errand = s.tutorial >= TUTORIAL_DONE ? urgent() : null;
    if (errand) return errand;

    let best = goals[0];
    const score = (g: GoalView): number => g.progress / Math.max(1, g.def.target);
    for (const g of goals) if (score(g) > score(best!)) best = g;
    return best ? goalState(best, false) : null;
  };

  const LABELS: Record<ObjectiveKind, string> = {
    goal: 'Open goals', claim: 'Open goals', chest: 'Open your chest', daily: 'Open your daily gift',
    place: 'Open the map', level: 'Open the Level Road', shelf: 'Open the crystal shelf', hammer: 'Open the Hammer Shop',
  };

  let cache = '';
  let shown: ObjectiveKind | '' = '';

  const update = (): void => {
    const st = pick();
    const key = st ? st.key : '';
    if (key === cache) return;
    cache = key;
    node.hidden = !st;
    if (!st) return;
    kind = st.kind;
    slot = st.slot;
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
    main.setAttribute('aria-label', `${st.label}: ${st.text}${st.count ? `, ${st.count}` : ''}. ${LABELS[st.kind]}.`);
    act.setAttribute('aria-label', `${st.act}: ${st.text}`);
    // something new to do: make it noticed
    if (shown && shown !== st.kind && st.act) pop(node, 1.05, 420);
    shown = st.kind;
  };

  return {
    node,
    toasts,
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
    },
  };
}
