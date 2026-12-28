/**
 * The objective bar under the wallet at the top of the screen: the one place that says what to do next. It
 * shows the lesson, a place that can be paid for, an egg that is ready, and otherwise always a goal; news may
 * borrow it for a moment, once (see ask.ts). It lets you claim or open the thing on the spot. Other parts of the game join in through `urgent()`.
 */
import { isReady, nestEgg } from '../buddy/eggs';
import { getTier } from '../data/catalog';
import { SHELF_BONUS, TUTORIAL_DONE, xpForLevel } from '../game/balance';
import { onBoard } from '../game/firstGoals';
import { askRest, BORROW, createBarPicker, forgetAsks, fullRow, RANK, visit, type Asks, type Candidate } from './ask';
import { formatNum } from '../shared/theme';
import type { GoalView, Reward } from '../shared/types';
import { animate, button, el, pop, setClass, setText, type UiContext } from './dom';
import { pipEggIcon, placeEggIcon } from './art';
import { FIRST_ICON, goalNow, type Aim, type AimId } from './goalNow';
import { crystalsIcon, mapIcon, trophyIcon } from './icons';
import { GOAL_ICON } from './sheetGoals';
import { rewardTile } from './text';

export type ObjectiveKind = 'goal' | 'claim' | 'chest' | 'daily' | 'level' | 'place' | 'shelf' | 'hammer';

export { RANK } from './ask';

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
  /** It keeps the bar until it is done. */
  stays?: boolean;
  go(from: Element): void;
}

const sources = new Set<() => UrgentEntry | null>();

/** Offer entries to the bar: `source` is asked a few times a second. Returns the way to stop. */
export function urgent(source: () => UrgentEntry | null): () => void {
  sources.add(source);
  return () => sources.delete(source);
}

/** The bar is about slow things: it is looked over this often, not every frame. */
const LOOK_EVERY_MS = 120;
/** Where a tap on it leads; the others open the goals. */
const FIRST_TARGET: Partial<Record<AimId, string>> = {
  power: 'upgrade-info-hammer', crystals: 'shelf-btn', fortune: 'upgrade-info-luck', level: 'artisan', pip: 'artisan', chest: 'chest-btn',
};

export interface ObjectiveHooks {
  /** Tapping the bar: go where the message points. */
  open(kind: ObjectiveKind, fromKeyboard: boolean): void;
  /** The button on the bar: do it now. */
  act(kind: ObjectiveKind, from: Element, slot: number): void;
}

export interface Objective {
  node: HTMLElement;
  /** `hidden`: something lies over the bench, so nothing on the bar counts as told. */
  update(hidden?: boolean): void;
  /** Nudge it: goal progress was made. */
  bump(): void;
  /** Goals that have paid themselves: the bar stands full until told() turns it gold for a moment. */
  paid(news: PaidGoals): void;
  /** The rock lies still: from here their prize leaves. The bar turns to the next goal once it could be read. */
  told(): HTMLElement;
  /** It is telling right now: a card that can wait lets it finish. */
  readonly telling: boolean;
  /** What the bar, the stage badge and the dock should say now: one thing each (ask.ts). */
  ask(): Asks;
  /** The player has seen the hammer shop: its dot goes. */
  sawShop(): void;
  reset(): void;
}

export interface PaidGoals {
  title: string;
  icon: string;
  rewards: readonly Reward[];
}
/** The bar stands gold until its line has been read, longer than its prize is under way; then it turns to the next goal. */
const HOLD_MS = 1300;
const FLIP_MS = 200;
/** A strike and its break take about this long. */
const SHOW_MS = 2800;

interface State {
  kind: ObjectiveKind | 'egg' | 'entry';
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
  /** The control a tap on the bar goes to instead of a sheet. */
  target?: string;
}

export function createObjective(ui: UiContext, hooks: ObjectiveHooks): Objective {
  const { engine } = ui;
  const node = el('div', 'objective');
  let now: State | null = null;
  /** The player has just used the bar: it answers at once, even beside a find. */
  let touched = false;
  const picker = createBarPicker();

  /** The bar does what its message says; only the goal kinds tell the bar and its button apart. */
  const go = (from: Element, fromKeyboard: boolean, isAct: boolean): void => {
    if (!now) return;
    touched = true;
    const { kind, slot, entry } = now;
    if (kind === 'entry') entry?.go(from);
    else if (kind === 'egg') engine.hatch();
    else if (now.target && (!isAct || kind === 'goal')) ui.root.querySelector<HTMLElement>(`[data-testid="${now.target}"]`)?.click();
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

  const rewardHtml = (rewards: readonly Reward[]): string => {
    const tier = engine.state().selectedTier;
    return rewards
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

  const goalState = (g: GoalView): State => {
    // the others pay by themselves in a moment: they stand full, with nothing to press
    const done = g.done && (!!g.def.big || engine.state().tutorial < TUTORIAL_DONE);
    return {
    kind: done ? 'claim' : 'goal',
    slot: g.slot,
    // once done, the big picture is the prize itself
    icon: done ? () => rewardTile(g.def.rewards[0]!, engine.state().selectedTier).icon : GOAL_ICON[g.def.type],
    // the coin reward grows with Power, so its amount is part of what was drawn
    key: `g|${g.slot}|${g.def.title}|${g.progress}|${done}|${engine.state().selectedTier}|${g.def.rewards[0]?.amount}`,
    label: done ? (g.def.big ? 'Big goal done!' : 'Goal done!') : g.def.big ? 'Big goal' : g.done ? 'Goal done!' : 'Your goal',
    text: g.def.title,
    count: done ? '' : `${formatNum(Math.min(g.progress, g.def.target))}/${formatNum(g.def.target)}`,
    ratio: done ? null : Math.min(1, g.progress / Math.max(1, g.def.target)),
    reward: rewardHtml(g.def.rewards),
    act: done ? (g.def.big ? 'Collect' : 'Claim') : '',
  };
  };

  /** The way from one level to another, by all the XP between them. */
  const levelState = (to: number, text: string): State => {
    const from = to > 3 ? 3 : 1; // the second time from where the first one ended
    const { artisanLevel, artisanXp } = engine.state();
    let all = 0;
    let had = 0;
    for (let l = from; l < to; l++) {
      const xp = xpForLevel(l);
      all += xp;
      had += l < artisanLevel ? xp : l === artisanLevel ? Math.min(xp, artisanXp) : 0;
    }
    const at = Math.floor((had / Math.max(1, all)) * 100);
    return {
      kind: 'goal', slot: 0, icon: FIRST_ICON.level, key: `f|level|${to}|${at}`, label: 'Your goal', text, count: `${at}%`,
      ratio: at / 100, reward: '', act: '', target: onBoard(engine.state(), 'levels') ? FIRST_TARGET.level : undefined,
    };
  };

  /** The first ten goals of a new game stand in for the ordinary ones, which run on in the Goals sheet. */
  const firstState = (g: Aim): State => {
    // level 3 of the road holds the egg: it is claimed right here
    const claim = g.id === 'pip' && !engine.state().buddies.firstDone && engine.levelRoad().claimable.length > 0;
    const have = Math.min(g.have, g.need);
    // what costs coins shows the way to its price, and a level the way to its last crack: a bar that stands still says nothing
    const price = g.id === 'power' ? engine.costs().hammer : g.id === 'fortune' ? engine.costs().luck : 0;
    if (price && have < g.need) {
      const coins = Math.min(price, Math.floor(engine.state().coins));
      const rich = coins >= price;
      const what = g.id === 'power' ? 'Power' : 'Fortune';
      return {
        kind: 'goal', slot: 0, icon: FIRST_ICON[g.id], key: `f|${g.id}|${coins}|${price}`, label: 'Your goal',
        text: rich ? g.title : `Earn coins for ${what}`, count: rich ? '' : `${formatNum(coins)}/${formatNum(price)}`,
        // a full bar would say it is done: the price is there, buying is not
        ratio: rich ? null : coins / price, reward: '', act: '', target: FIRST_TARGET[g.id],
      };
    }
    if (g.id === 'level' && have < g.need) return levelState(g.need, g.title);
    if (g.id === 'place') {
      return {
        kind: 'goal', slot: 0, icon: FIRST_ICON.place, key: `f|place|${g.have}`, label: 'Your goal', text: g.title,
        count: `${formatNum(g.have)}/${formatNum(g.need)}`, ratio: g.have / g.need, reward: '', act: '', target: 'next-place',
      };
    }
    if (g.id === 'chest' && have < g.need) {
      const chest = engine.chest();
      // it fills by itself: the bar counts along, and opens it once it is there
      const ready = chest.ready > 0;
      return {
        kind: 'goal', slot: 0, icon: FIRST_ICON.chest, key: `f|chest|${ready || chest.charge}`, label: 'Your goal',
        text: ready ? 'Your chest is ready' : g.title, count: ready ? '' : `${chest.charge}/${chest.need}`,
        ratio: ready ? null : chest.charge / chest.need, reward: '', act: ready ? 'Open' : '', target: FIRST_TARGET.chest,
      };
    }
    return {
      kind: claim ? 'level' : 'goal', slot: 0, icon: FIRST_ICON[g.id], key: `f|${g.id}|${have}|${claim}`,
      label: 'Your goal', text: g.title, count: g.need > 1 ? `${have}/${g.need}` : '',
      ratio: g.need > 1 ? have / g.need : null, reward: '', act: claim ? 'Claim' : '', target: FIRST_TARGET[g.id],
    };
  };

  /** What waits for the player and may have the bar: news for a moment, the rest until it is done. */
  const waiting = (): Array<Candidate & { make(): State }> => {
    const s = engine.state();
    const out: Array<Candidate & { make(): State }> = [];
    for (const source of sources) {
      const e = source();
      if (!e) continue;
      out.push({ id: e.id, rank: e.rank, stays: e.stays, make: () => ({
        kind: 'entry', slot: 0, icon: () => e.icon(), key: `e|${e.id}|${e.text}|${e.ratio ?? ''}`, label: e.label, text: e.text,
        count: '', ratio: e.ratio ?? null, reward: '', act: e.act ?? '', entry: e,
      }) });
    }
    const cost = engine.costs().nextTier;
    if (cost !== null && s.coins >= cost) {
      out.push({ id: `place-${s.unlockedTier + 1}`, rank: RANK.place,
        make: () => plain('place', mapIcon, 'New place!', `Travel to ${getTier(s.unlockedTier + 1).place}`, 'Go') });
    }
    // a full row of crystals raises all pay for good: it waits here until it is taken
    const row = onBoard(s, 'crystals') ? fullRow(s) : undefined;
    if (row) {
      out.push({ id: `shelf-${row}`, rank: RANK.shelf,
        make: () => plain('shelf', crystalsIcon, 'All six found!', `${getTier(row).place} pays +${Math.round(SHELF_BONUS * 100)}% coins`, 'Collect') });
    }
    const egg = nestEgg(s.buddies);
    if (egg && isReady(egg)) {
      out.push({ id: `egg-${egg.n}`, rank: RANK.egg, make: () => plain('egg', egg.from === 'first' ? pipEggIcon : placeEggIcon, 'It is knocking!', 'Hatch your egg', 'Hatch') });
    }
    // (a new game hears of levels at the third)
    const level = onBoard(s, 'levels') ? engine.levelRoad().claimable[0] : undefined;
    // (nobody reads it in Gold Fever: it is told when that is over)
    if (level !== undefined && !engine.view().feverActive) {
      const make = (): State => plain('level', trophyIcon, 'Level reward', `Claim your level ${level} prize`, 'Claim');
      // told once when it is reached; after that the badge keeps it
      out.push({ id: `level-${level}`, rank: RANK.prize, make }, { id: 'level', rank: RANK.level, make });
    }
    return out;
  };

  let news: PaidGoals | null = null;
  let turnAt = 0; // when the bar turns to the next goal; 0 while the news has not been told
  // during a break it only stands full; it turns gold as the prize flies, when the eye is free
  const paidState = (n: PaidGoals): State => ({
    kind: 'goal', slot: 0, icon: () => n.icon, key: `${turnAt ? 'paid' : 'full'}|${n.title}|${n.rewards.map((r) => r.amount).join()}`,
    label: 'Goal done!',
    text: n.title, count: '', ratio: 1, reward: rewardHtml(n.rewards), act: '',
  });

  /** What matters most right now. */
  const pick = (seconds: number): State | null => {
    if (news && turnAt && performance.now() >= turnAt) news = null;
    if (news) return paidState(news);
    const s = engine.state();
    const { first, goal: best } = goalNow(engine);
    if (s.tutorial < TUTORIAL_DONE) return best ? goalState(best) : null;
    const all = waiting();
    // a big prize that waits comes before the next lesson
    const goal = first && !(best?.done && best.def.big) ? firstState(first) : best ? goalState(best) : null;
    if (goal) all.push({ id: 'goal', rank: RANK.goal, make: () => goal });
    return picker.pick(all, seconds)?.make() ?? null;
  };

  const LABELS: Record<State['kind'], string> = {
    goal: 'Open goals', claim: 'Open goals', chest: 'Open your chest', daily: 'Open your daily gift',
    place: 'Open the map', level: 'Open the Level Road', shelf: 'Open the crystal shelf', hammer: 'Open the Hammer Shop',
    egg: 'Hatch it', entry: 'Open',
  };

  let cache = '';
  let shown = '';
  let lookAt = 0;
  let lookedAt = 0;
  let inShow = false;
  let cameAt = 0; // when the line on the bar came, and whether a break has passed since
  let sawShow = false;
  let rest: Omit<Asks, 'bar'> = { stage: null, dock: null, dockCount: '', vault: false };

  const update = (hidden = false): void => {
    const clock = performance.now();
    const { swing, split, recut, recutOffer } = engine.view();
    const show = !!(swing || split || recut || recutOffer);
    if (inShow && !show) {
      lookAt = 0; // a quick player leaves it only a moment between two rocks
      sawShow = true;
    }
    inShow = show;
    if (clock < lookAt) return;
    // it has stood through one break, and with the next one it would stand too long: it goes while the bench is quiet
    if (sawShow && !show && !hidden && clock - cameAt >= BORROW * 1000 - SHOW_MS) picker.enough();
    lookAt = clock + LOOK_EVERY_MS;
    // from the strike to the end of the show the eye is on the rock: the line stays, its seconds stand still, and
    // whatever is new waits for the next rock, a finished goal too
    if (show && !touched && cache && engine.state().tutorial >= TUTORIAL_DONE) {
      lookedAt = clock;
      if (turnAt && !cache.startsWith('paid|')) turnAt = clock + HOLD_MS; // told, but nobody has seen it yet
      return;
    }
    touched = false;
    const seconds = hidden ? 0 : Math.min(0.5, (clock - lookedAt) / 1000);
    lookedAt = clock;
    const st = pick(seconds);
    rest = askRest(engine, seconds);
    const key = st ? st.key : '';
    now = st;
    if (key === cache) return;
    // the paid goal goes over the top, the next one comes up from below
    const turned = cache.startsWith('paid|') && !key.startsWith('paid|');
    cache = key;
    setClass(node, 'is-paid', key.startsWith('paid|'));
    if (turned && st) animate(main, [{ transform: 'rotateX(-80deg)' }, { transform: 'none' }], { duration: FLIP_MS, easing: 'ease-out' });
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
    if (shown && shown !== topic && (st.act || st.entry)) pop(node, 1.02, 420);
    if (shown !== topic) {
      cameAt = clock;
      sawShow = false;
    }
    shown = topic;
  };

  const ask = (): Asks => ({ bar: now && { id: now.entry?.id ?? now.kind, label: now.label, text: now.text }, ...rest });
  if (window.__GEODE_DEBUG__) Object.defineProperty(window.__GEODE_DEBUG__, 'ask', { value: ask, enumerable: true, configurable: true });

  return {
    node,
    update,
    bump() {
      pop(main.firstElementChild!, 1.02, 300);
    },
    ask,
    paid(n) {
      news = n;
      turnAt = 0;
      lookAt = 0;
    },
    told() {
      turnAt = performance.now() + HOLD_MS;
      lookAt = 0;
      update();
      return reward;
    },
    get telling() {
      return !!news && turnAt > 0;
    },
    sawShop: () => visit('shop', engine),
    reset() {
      picker.reset();
      news = null;
      forgetAsks();
      cache = '';
      shown = '';
      lookAt = 0;
    },
  };
}
