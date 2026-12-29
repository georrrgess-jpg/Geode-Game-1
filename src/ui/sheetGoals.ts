/**
 * Goals: two tabs. "Now" holds three goals and the three tasks of today, each a row that turns gold and is then its
 * own button; "Pass" is the stamp card (pass/ui.ts). Rows are built once and only patched while the page is open.
 */
import { goldRockIcon } from './art';
import { formatNum } from '../shared/theme';
import type { GoalType, Reward } from '../shared/types';
import { TUTORIAL_DONE } from '../game/balance';
import { firstGoal, onBoard } from '../game/firstGoals';
import { waitingCounts } from '../game/waiting';
import { spriteUrl } from '../render/sprites';
import { HAND } from '../tutorial/hand';
import { animate, burst, button, centreIn, el, floatLabel, flyIcons, pop, reducedMotion, setClass, setText, slam, type UiContext } from './dom';
import type { SheetFactory } from './drawers';
import { claimPip, FIRST_HOW, FIRST_ICON, goalNow, PIP_HOW, pipStep } from './goalNow';
import {
  checkIcon, coinIcon, crystalsIcon, geodeIcon, goalsIcon,
  hammerIcon, starIcon, streakIcon,
} from './icons';
import { button as kitButton, stateLine } from './kit';
import { openTitans, titanFace, titansMet } from '../titan/uiEntry';
import { passPart, stampIcon, TASK_ICON } from '../pass/ui';
import { PASS_OPEN_LEVEL } from '../pass/data';
import { dayWords } from './rewardModals';
import { chestGrade, chestPicture, parcelPicture } from './rewardScene';
import { mergeRewards } from './sheetRoad';
import { rewardTile } from './text';
import './goals.css';

/** A rock out of its pack once that is there, the plain one until then. */
const picture = (name: string) => (): string => {
  const url = spriteUrl(name);
  return url ? `<img class="ico" alt="" draggable="false" src="${url}">` : geodeIcon();
};

export const GOAL_ICON: Record<GoalType, () => string> = {
  crack: geodeIcon, perfect: goalsIcon, jackpot: () => starIcon(), rare: picture('geode/1-rare'), streak: streakIcon, upgrade: hammerIcon,
  mega: picture('geode/1-common'), fever: goldRockIcon, recut: crystalsIcon, coins: coinIcon,
};

// ====================================================================== the moment something big is collected
export interface Haul {
  /** What the prize was for: it is stamped as a medal first. Without it the prizes come at once. */
  medal?: string;
  title: string;
  rewards: readonly Reward[];
  tier: number;
  /** Where a prize flies to in the end; null where the screen shows no purse for it. */
  purse(kind: Reward['kind']): Element | null;
  /** What the player holds of it now, the prize included: a counter comes down for it and counts it in. */
  held?(kind: Reward['kind']): number | null;
  /** The page the counters hang in: they leave with it, and never lie on the bench's own. */
  page?: HTMLElement;
}
const HAUL_MS = 1400;

/** The counters of a haul. Each waits with the old sum, catches its prize and runs up to the new one. */
function hangCounters(ui: { root: HTMLElement; fx: HTMLElement }, h: Haul): Map<Reward['kind'], { icon: Element; land(): void }> {
  const { fx } = ui;
  const host = h.page ?? fx;
  host.querySelector('.gm-counters')?.remove();
  const out = new Map<Reward['kind'], { icon: Element; land(): void }>();
  const bar = el('div', 'gm-counters');
  // only what the haul shows flies, and only that has a counter
  for (const r of h.rewards.slice(0, 4)) {
    const now = h.held?.(r.kind) ?? null;
    if (now === null || out.has(r.kind)) continue;
    const node = el('span', '', `${rewardTile(r, h.tier).icon}<b></b>`);
    const text = node.querySelector('b')!;
    const old = Math.max(0, now - r.amount);
    text.textContent = formatNum(old);
    // as wide as it will be: nothing beside it moves while it counts
    text.style.minWidth = `${Math.max(formatNum(now).length, formatNum(old).length) * 0.6}em`;
    bar.append(node);
    out.set(r.kind, {
      icon: node.firstElementChild!,
      land() {
        // the page was closed meanwhile: its counter is gone from sight, and the bench shows the new sum
        if (!node.getClientRects().length) return;
        if (reducedMotion()) return void (text.textContent = formatNum(now));
        const at = centreIn(ui.root, node.firstElementChild!);
        burst(fx, at.x, at.y, ['#FFF0B4', '#FFC53F', '#FFFFFF'], 12, 54);
        pop(node, 1.16, 420);
        const born = performance.now();
        const run = (): void => {
          const k = Math.min(1, (performance.now() - born) / 420);
          text.textContent = formatNum(Math.round(old + (now - old) * (1 - (1 - k) ** 3)));
          if (k < 1 && node.isConnected) requestAnimationFrame(run);
        };
        run();
      },
    });
  }
  if (!out.size) return out;
  host.append(bar);
  animate(bar, [{ transform: 'translateY(-90px)' }, { transform: 'translateY(5px)', offset: 0.7 }, { transform: 'none' }], { duration: 380, delay: h.medal ? HAUL_MS - 420 : 80, easing: 'ease-out', fill: 'backwards' });
  window.setTimeout(() => {
    const away = animate(bar, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-60px)', opacity: 0 }], { duration: 240, easing: 'ease-in', fill: 'forwards' });
    if (away) away.onfinish = () => bar.remove();
    else bar.remove();
  }, HAUL_MS + 1000);
  return out;
}

/** The medal is struck, the prize leaps out of it and leaves for its purse: 1.4 s, and nothing waits for it. */
export function showHaul(ui: Pick<UiContext, 'root' | 'sound'> & { fx: HTMLElement }, h: Haul): void {
  const { fx } = ui;
  fx.querySelector('.gm-haul')?.remove();
  const node = el('div', `gm-haul${h.medal ? ' has-medal' : ''}`, `<i class="gm-shade"></i><i class="gm-rays"></i><i class="gm-ring"></i>${
    h.medal ? `<span class="gm-medal is-big"><i class="gm-ribbon"></i><span class="gm-pic">${h.medal}</span></span>` : ''
  }<strong></strong><div class="gm-prizes" style="--n:${Math.min(4, h.rewards.length)}">${h.rewards.slice(0, 4).map((r) => {
    const t = rewardTile(r, h.tier);
    return `<span>${t.icon}<b>${t.short}</b></span>`;
  }).join('')}</div>`);
  const word = node.querySelector('strong')!;
  word.textContent = h.title;
  node.setAttribute('role', 'status');
  fx.appendChild(node);
  const ease = 'cubic-bezier(.2,.9,.3,1)';
  const start = h.medal ? 420 : 0;
  const medal = node.querySelector<HTMLElement>('.gm-medal');
  if (medal) {
    // brass is heavy: it hangs, falls, and stands still
    animate(medal, [
      { transform: 'translateY(-26px) scale(1.5)', opacity: 0 }, { transform: 'translateY(-30px) scale(1.56)', opacity: 1, offset: 0.55 },
      { transform: 'translateY(0) scale(.96)', offset: 0.86 }, { transform: 'none' },
    ], { duration: 330, easing: 'ease-in' });
    animate(node.querySelector('.gm-ring')!, [{ transform: 'scale(.4)', opacity: 0.95 }, { transform: 'scale(1.7)', opacity: 0 }],
      { duration: 460, delay: 285, easing: ease });
    window.setTimeout(() => {
      const c = centreIn(ui.root, medal);
      burst(fx, c.x, c.y, ['#FFF0B4', '#FFC53F', '#FFB46B'], 18, 96);
    }, reducedMotion() ? 0 : 290);
  }
  slam(word, { delay: h.medal ? 240 : 0 });
  const prizes = [...node.querySelectorAll<HTMLElement>('.gm-prizes > span')];
  prizes.forEach((p, i) => animate(p, [
    { transform: `translateY(${h.medal ? 96 : 40}px) scale(.2)`, opacity: 0 }, { transform: 'translateY(-16px) scale(1.12)', opacity: 1, offset: 0.62 },
    { transform: 'none', opacity: 1 },
  ], { duration: 340, delay: start + i * 60, easing: 'ease-out', fill: 'backwards' }));
  const counters = hangCounters(ui, h);
  window.setTimeout(() => {
    prizes.forEach((p, i) => {
      const r = h.rewards[i]!;
      const counter = counters.get(r.kind);
      if (counter) {
        // a second haul has taken the place of this one
        if (!node.isConnected) return;
        // it bursts out of its place and streams up into its counter
        const at = centreIn(ui.root, p);
        burst(fx, at.x, at.y, ['#FFF0B4', '#FFC53F', '#FFB46B'], 14, 80);
        flyIcons(fx, at, centreIn(ui.root, counter.icon), `<span class="gm-fly">${rewardTile(r, h.tier).icon}</span>`, 9);
        window.setTimeout(counter.land, reducedMotion() ? 0 : 430);
        return;
      }
      const to = h.purse(r.kind);
      if (to && node.isConnected) flyIcons(fx, centreIn(ui.root, p), centreIn(ui.root, to), rewardTile(r, h.tier).icon, 6);
    });
    const out = animate(node, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
    if (out) out.onfinish = () => node.remove();
    else window.setTimeout(() => node.remove(), 500);
  }, HAUL_MS - 220);
}

// ====================================================================== a row
/** What a row shows; everything in it can change while it stays the same row. */
interface RowData {
  /** Another one: the row turns over to it. */
  key: string;
  icon(): string;
  title: string;
  have: number;
  need: number;
  prize: string;
  amount: string;
  /** The prize in words, for those who listen. */
  says: string;
  big?: boolean;
  ready: boolean;
  /** Finished and collected: nothing left to do here. */
  done?: boolean;
}

interface Row {
  node: HTMLElement;
  set(d: RowData): void;
}

const FLIP_MS = 200;

function makeRow(cls: string, id: string, claimId: string, take: (from: { x: number; y: number }) => void, root: () => HTMLElement): Row {
  const node = el('li', `gw-row ${cls}`,
    `<div class="gw-face"><span class="gm-medal"><i class="gm-ribbon"></i><span class="gm-pic"></span></span>
      <div class="gw-body"><h3></h3><div class="gw-line"><span class="gw-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></span><small></small></div></div>
      <span class="gw-prize"><span></span><b></b></span></div>`, id);
  const q = <T extends Element>(s: string): T => node.querySelector<T>(s)!;
  const face = q<HTMLElement>('.gw-face');
  const pic = q('.gm-pic');
  const title = q('h3');
  const track = q('.gw-bar');
  const fill = q<HTMLElement>('.gw-bar i');
  const count = q<HTMLElement>('small');
  const prize = q('.gw-prize');
  const prizePic = q('.gw-prize > span');
  const amount = q('.gw-prize b');
  let hit: HTMLButtonElement | null = null;
  let was: RowData | null = null;
  let picHtml = '';
  let prizeHtml = '';

  const write = (d: RowData): void => {
    const html = d.done ? checkIcon() : d.icon();
    if (html !== picHtml) pic.innerHTML = picHtml = html;
    setText(title, d.title);
    const p = d.done ? 1 : Math.max(0, Math.min(1, d.have / Math.max(1, d.need)));
    fill.style.transform = `translateX(${(p * 100 - 100).toFixed(2)}%)`;
    track.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    // the title already says how many it takes: the count begins with the first one
    setText(count, d.ready || d.done || d.need <= 1 || d.have <= 0 ? '' : `${formatNum(Math.min(d.have, d.need))} of ${formatNum(d.need)}`);
    // (compared with what is drawn: `was` already is the new one while the card turns)
    if (d.prize !== prizeHtml) prizePic.innerHTML = prizeHtml = d.prize;
    setText(amount, d.amount);
    prize.setAttribute('aria-label', d.says);
    setClass(node, 'is-big', !!d.big);
    setClass(node, 'is-ready', d.ready);
    setClass(node, 'is-done', !!d.done);
    if (d.ready && !hit) {
      hit = button('gw-hit', '', claimId, () => take(centreIn(root(), prize)));
      node.appendChild(hit);
    } else if (!d.ready && hit) {
      hit.remove();
      hit = null;
    }
    hit?.setAttribute('aria-label', `Collect ${d.says}: ${d.title}`);
    was = d;
  };

  return {
    node,
    set(d) {
      if (!was || was.key === d.key || !node.isConnected) return write(d);
      // the next goal comes round on the same card
      const out = animate(face, [{ transform: 'rotateX(0)' }, { transform: 'rotateX(88deg)' }], { duration: FLIP_MS / 2, easing: 'ease-in', fill: 'forwards' });
      if (!out) return write(d);
      was = d;
      out.onfinish = () => {
        write(d);
        out.cancel();
        animate(face, [{ transform: 'rotateX(-88deg)' }, { transform: 'rotateX(0)' }], { duration: FLIP_MS / 2, easing: 'ease-out' });
      };
    },
  };
}

// ====================================================================== a door to a chest or a gift
interface DoorData {
  /** Another one: the picture is changed. */
  key: string;
  picture(): HTMLElement;
  title: string;
  text: string;
  says: string;
  ready: boolean;
}

function makeDoor(id: string, onClick: () => void): { node: HTMLButtonElement; set(d: DoorData): void } {
  const node = button('gw-door', '<span class="gw-door-pic"></span><span class="gw-door-say"><b></b><small></small></span>', id, onClick);
  const pic = node.querySelector('.gw-door-pic')!;
  const title = node.querySelector('b')!;
  const text = node.querySelector('small')!;
  let key = '';
  return {
    node,
    set(d) {
      if (d.key !== key) pic.replaceChildren(d.picture());
      key = d.key;
      setText(title, d.title);
      setText(text, d.text);
      setClass(node, 'is-ready', d.ready);
      node.setAttribute('aria-label', d.says);
    },
  };
}

// ====================================================================== the page
/** The tab the next opening should show; news on the goal bar may ask for the pass. */
let wanted = 0;
export const openAt = (tab: 0 | 1): void => void (wanted = tab);

export const goalsSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  let now: HTMLElement | null = null;
  let tab = 0;
  /** What was ready when the page opened: the big button keeps its room as long as the page is open. */
  let offered = 0;
  let visits = 0;
  const scroll = [0, 0];

  const purse = (kind: Reward['kind']): Element | null => (kind === 'coins' ? ctx.root.querySelector('.coin-pill') : null);
  const haul = (title: string, rewards: readonly Reward[], medal?: string): void =>
    showHaul(ctx, { title, rewards, medal, tier: engine.state().selectedTier, purse, page: ctx.page.el,
      held: (kind) => (kind === 'coins' ? engine.state().coins : kind === 'gems' ? engine.state().gems : null) });
  const pass = passPart(ctx, haul);

  // ---------------------------------------------------------------- collecting
  const takeGoal = (slot: number): void => {
    const view = engine.goals()[slot];
    if (!view?.done) return;
    const rewards = engine.claimGoal(slot);
    if (!rewards) return;
    sound.ui('claim');
    haul(view.def.title, rewards, GOAL_ICON[view.def.type]());
    ctx.refresh();
  };

  /** Stamps fly to the pass: its word is right there in the tabs. */
  const takeTask = (id: string, from: { x: number; y: number }): number => {
    const stamps = engine.pass.collect(id);
    if (!stamps) return 0;
    sound.ui('passClaim');
    burst(ctx.fx, from.x, from.y, ['#FFC53F', '#FFF0B4', '#2CC4B0'], 16, 60);
    const to = ctx.page.el.querySelector('[data-testid="goals-tab-pass"]');
    if (to) flyIcons(ctx.fx, from, centreIn(ctx.root, to), stampIcon(), 5);
    collect.stamps += stamps;
    ctx.refresh();
    return stamps;
  };
  /** They have arrived: the tab says how many. */
  const stampsHome = (stamps: number): void => {
    if (!stamps) return;
    window.setTimeout(() => {
      const to = ctx.page.el.querySelector('[data-testid="goals-tab-pass"]');
      if (!to?.isConnected) return;
      const at = centreIn(ctx.root, to);
      pop(to, 1.08, 320);
      floatLabel(ctx.fx, at.x, at.y + 46, `+${stamps} stamps`, 'stamps');
    }, reducedMotion() ? 0 : 560);
  };

  const collectAll = (): void => {
    const got: Reward[] = [];
    let medal = '';
    let done = 0;
    for (const g of engine.goals()) {
      if (!g.done) continue;
      const rewards = engine.claimGoal(g.slot);
      if (!rewards) continue;
      done++;
      medal ||= GOAL_ICON[g.def.type]();
      for (const r of rewards) {
        const same = got.find((x) => x.kind === r.kind);
        if (same) same.amount += r.amount;
        else got.push({ ...r });
      }
    }
    let stamps = 0;
    for (const q of engine.pass.view().quests) {
      if (!q.ready) continue;
      const prize = ctx.find(`pass-quest-${q.id}`)?.querySelector('.gw-prize');
      stamps += takeTask(q.id, centreIn(ctx.root, prize ?? collect.node));
    }
    stampsHome(stamps);
    if (got.length) {
      sound.ui('claim');
      haul(done > 1 ? `${done} goals done` : 'Goal done', got, medal);
    }
    ctx.refresh();
  };

  // ---------------------------------------------------------------- the parts of "Now"
  const collect = { node: el('div', 'gw-collect'), shown: '', stamps: 0 };
  collect.node.hidden = true;
  const goalList = el('ol', 'gw-list');
  const goalRows: Row[] = [];
  const first = { node: el('div', 'gw-first', '', 'first-goal'), key: '' };
  /** In a new game chest and gift each have their own turn (staging.ts); whoever has had a gift keeps it. */
  const giftHere = (): boolean => onBoard(engine.state(), 'gift') || engine.state().dailyLast !== '';
  const chestHere = (): boolean => onBoard(engine.state(), 'chest');
  const todayBox = el('section', 'gw-today', '<h3 class="gw-head">Today<small>New tasks tomorrow</small></h3>');
  const taskList = el('ol', 'gw-list is-tasks');
  todayBox.appendChild(taskList);
  const tasks = new Map<string, Row>();
  let taskKey = '';
  const foot = el('div', 'gw-foot');
  const soon = el('p', '', `Daily tasks open at level ${PASS_OPEN_LEVEL}`);
  // the bench shows chest and gift only when they can be opened: here is where to see what they will bring
  const chestDoor = makeDoor('goals-chest', () => ctx.rewards.chest());
  const giftDoor = makeDoor('goals-gift', () => ctx.rewards.daily());
  const doors = el('div', 'gw-doors');
  const hallDoor = makeDoor('goals-titans', openTitans);
  doors.append(chestDoor.node, giftDoor.node, hallDoor.node);
  foot.append(doors, soon);

  const syncCollect = (): void => {
    const c = waitingCounts(engine.state());
    const ready = c.goals + c.tasks;
    // the button names what it gives, all rows together
    const prizes = mergeRewards(engine.goals().filter((g) => g.done).flatMap((g) => g.def.rewards)).map((r) => {
      const t = rewardTile(r, engine.state().selectedTier);
      return t.icon + t.short;
    });
    const stamps = c.tasks ? engine.pass.view().quests.reduce((n, q) => n + (q.ready ? q.xp : 0), 0) : 0;
    if (stamps) prizes.unshift(`${stampIcon()}${stamps}`);
    const price = prizes.slice(0, 3).join('');
    const say = !offered ? '' : ready ? `Collect${price}` : collect.stamps ? `${collect.stamps} stamps added to your Pass` : 'All collected';
    if (say === collect.shown) return;
    collect.shown = say;
    collect.node.hidden = !say;
    collect.node.replaceChildren(...(!say ? [] : ready
      ? [kitButton({ kind: 'claim', label: 'Collect', price, testid: 'goals-collect', onClick: collectAll })]
      : [stateLine(say)]));
  };

  /** The card does what the goal bar does: it leads to the bench, and takes or hatches Pip's egg there. */
  const goFirst = (): void => {
    const step = firstGoal(engine.state())?.id === 'pip' ? pipStep(engine) : null;
    sound.ui('tap');
    ctx.close();
    if (step === 'hatch') return void engine.hatch();
    const egg = step === 'claim' ? claimPip(engine) : null;
    if (egg) ctx.rewards.granted(egg.title, egg.got);
  };

  /** The first ten goals of a new game come one at a time, large, with a hand that shows what to do. */
  const syncFirst = (): boolean => {
    const g = goalNow(engine).first;
    const have = g ? Math.min(g.have, g.need) : 0;
    const step = g?.id === 'pip' ? pipStep(engine) : null;
    const key = g ? `${g.id}|${g.title}|${have}|${step}` : '';
    if (key !== first.key) {
      first.key = key;
      first.node.innerHTML = !g ? '' : `<span class="gw-show">${FIRST_ICON[g.id]()}${step === 'warm' || step === 'soon' ? '' : `<i>${HAND}</i>`}</span>
        <div class="gw-body"><h3>${g.title}</h3><p>${step ? PIP_HOW[step] : FIRST_HOW[g.id]}</p>${g.need > 1
          ? `<div class="gw-line"><span class="gw-bar"><i style="transform:translateX(${((have / g.need) * 100 - 100).toFixed(1)}%)"></i></span><small>${formatNum(have)} of ${formatNum(g.need)}</small></div>` : ''}</div>`;
      if (g) {
        const hit = button('gw-tap', '', 'first-goal-go', goFirst);
        hit.setAttribute('aria-label', `${g.title}. ${step ? PIP_HOW[step] : FIRST_HOW[g.id]}.`);
        first.node.append(hit);
      }
    }
    first.node.hidden = !g;
    // (the place to save for has no goals of its own to stand in for)
    return !!firstGoal(engine.state());
  };

  const syncGoals = (alone: boolean): void => {
    const s = engine.state();
    for (const g of engine.goals()) {
      let row = goalRows[g.slot];
      if (!row) {
        row = goalRows[g.slot] = makeRow('is-goal', `goal-card-${g.slot}`, `goal-claim-${g.slot}`, () => takeGoal(g.slot), () => ctx.root);
        goalList.appendChild(row.node);
      }
      const tiles = g.def.rewards.map((r) => rewardTile(r, s.selectedTier));
      row.set({
        key: String(s.goals[g.slot]?.index), icon: GOAL_ICON[g.def.type], title: g.def.title, have: g.progress, need: g.def.target,
        prize: tiles[0]!.icon, amount: tiles[0]!.short, says: tiles.map((t) => t.label).join(' and '), big: g.def.big, ready: g.done,
      });
      // while the first ten goals run, only a big prize that waits stands beside them
      row.node.hidden = alone && !g.done;
    }
    goalList.hidden = alone && !engine.goals().some((g) => g.done);
  };

  const syncToday = (): void => {
    const v = engine.pass.view();
    todayBox.hidden = !v.open;
    const key = v.quests.map((q) => q.id).join();
    if (key !== taskKey) {
      taskKey = key;
      tasks.clear();
      taskList.replaceChildren(...v.quests.map((q) => {
        const row = makeRow('is-task', `pass-quest-${q.id}`, `task-claim-${q.id}`, (from) => stampsHome(takeTask(q.id, from)), () => ctx.root);
        tasks.set(q.id, row);
        return row.node;
      }));
    }
    for (const q of v.quests) {
      tasks.get(q.id)?.set({
        key: q.id, icon: TASK_ICON[q.id] ?? geodeIcon, title: q.title, have: q.progress, need: q.target, prize: stampIcon(), amount: String(q.xp),
        says: `${q.xp} stamps`, ready: q.ready, done: q.done,
      });
    }
  };

  const syncFoot = (): void => {
    const s = engine.state();
    soon.hidden = s.artisanLevel >= PASS_OPEN_LEVEL;
    chestDoor.node.hidden = !chestHere();
    giftDoor.node.hidden = !giftHere();
    hallDoor.node.hidden = !titansMet(engine);
    doors.hidden = s.tutorial < TUTORIAL_DONE || (chestDoor.node.hidden && giftDoor.node.hidden);
    if (doors.hidden) return;
    const chest = engine.chest();
    const ready = chest.ready > 0;
    const how = ready ? (chest.ready > 1 ? `${chest.ready} are ready` : 'Ready now') : `${chest.charge} of ${chest.need} rocks`;
    chestDoor.set({
      key: `${ready}${chest.key}`, picture: () => chestPicture(chestGrade(chest.key), ready), title: 'Chest', text: how, ready,
      says: `Geode chest, ${how}${chest.key ? ', holds a key' : ''}`,
    });
    setClass(chestDoor.node, 'has-key', chest.key);
    const gift = engine.daily();
    const day = gift.claimable ? gift.day : (gift.day % 7) + 1;
    const words = gift.claimable ? 'Ready now' : dayWords(day, s.selectedTier);
    giftDoor.set({
      key: String(day), picture: () => parcelPicture(day, 'closed'), title: gift.claimable ? 'Your gift' : 'Tomorrow', text: words, ready: gift.claimable,
      says: gift.claimable ? `Open your gift of day ${day}` : `Tomorrow's gift: ${words}`,
    });
    if (hallDoor.node.hidden) return;
    const { titans } = engine.titan.view();
    const last = [...titans].reverse().find((t) => t.rank > 0) ?? titans[0]!;
    const beaten = titans.filter((t) => t.rank > 0).length;
    const tale = `${beaten} of ${titans.length} beaten`;
    hallDoor.set({
      key: `${last.tier}|${last.rank > 0}`, picture: () => el('span', 'gw-titan', titanFace(last.tier, last.rank > 0)), title: 'Titans', text: tale, ready: false,
      says: `Titans, ${tale}`,
    });
  };

  // ---------------------------------------------------------------- both tabs
  const syncDot = (): void => {
    const c = waitingCounts(engine.state());
    // one dot at most, on the tab that is not open
    ctx.page.dot(tab !== 0 && c.goals + c.tasks > 0 ? 0 : tab !== 1 && c.prizes > 0 ? 1 : null);
  };

  const sync = (): void => {
    if (!now) return;
    syncCollect();
    syncGoals(syncFirst());
    syncToday();
    syncFoot();
    pass.sync();
    syncDot();
  };

  const show = (i: number): void => {
    const { body, foot: pageFoot } = ctx.page;
    scroll[tab] = body.scrollTop;
    tab = i;
    if (!now) return;
    now.hidden = i !== 0;
    pass.node.hidden = i !== 1;
    pageFoot.replaceChildren(...(i === 1 ? [pass.foot] : []));
    body.scrollTop = scroll[i] ?? 0;
    if (i === 1) pass.shown();
    syncDot();
  };

  return {
    title: 'Goals',
    icon: goalsIcon(),
    tabs: [{ label: 'Now', testid: 'goals-tab-now' }, { label: 'Pass', testid: 'goals-tab-pass' }],
    onTab(i) {
      sound.ui('tabTick');
      show(i);
    },
    opening() {
      visits++;
      const c = waitingCounts(engine.state());
      offered = c.goals + c.tasks;
      collect.stamps = 0;
      scroll[0] = scroll[1] = 0;
      const to = wanted;
      wanted = 0;
      sync();
      pass.opening();
      if (ctx.page.tab() !== to) ctx.page.tab(to);
      else show(to);
    },
    signature() {
      const s = engine.state();
      return [
        visits, engine.goals().map((g) => `${s.goals[g.slot]?.index}:${g.progress}:${g.def.rewards[0]?.amount}`).join(), s.selectedTier,
        first.key && `${goalNow(engine).first?.title}${goalNow(engine).first?.have}`, chestHere(), giftHere(), titansMet(engine) && engine.titan.view().titans.map((t) => t.rank).join(''), engine.daily().claimable, s.dailyCount, s.chestsReady, s.chestCharge, s.chestKey,
        s.artisanLevel, pass.signature(),
      ].join('|');
    },
    render(root) {
      now = el('div', 'gw-now');
      const left = el('div', 'gw-col');
      left.append(collect.node, first.node, goalList);
      const right = el('div', 'gw-col');
      right.append(todayBox, foot);
      now.append(left, right);
      root.classList.add('is-goals');
      root.append(now, pass.node);
      sync();
      show(tab);
    },
    shown() {
      // the light runs into the tubes, one after the other
      if (tab === 0) {
        now?.querySelectorAll<HTMLElement>('.gw-bar i').forEach((light, i) =>
          animate(light, [{ transform: 'translateX(-100%)' }, { transform: light.style.transform || 'none' }], { duration: 620, delay: i * 70, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }));
      }
      if (tab === 1) pass.shown();
    },
    patch: sync,
  };
};
