/** Goals: the three treasures waiting to be collected, the quests in hand and what comes after them. */
import { dailyRewards, goalFor, levelRewards } from '../data/rewards';
import { MEGA_EVERY } from '../game/balance';
import { formatNum } from '../shared/theme';
import type { GoalType, GoalView, Reward } from '../shared/types';
import { paintChest } from './art';
import { burst, button, centreIn, el, flyIcons, pop } from './dom';
import type { SheetFactory } from './drawers';
import { onBoard, type FirstGoal } from '../game/firstGoals';
import { FIRST_HOW, FIRST_ICON, goalNow } from './goalNow';
import {
  checkIcon, coinIcon, flameIcon, gemIcon, geodeIcon, giftIcon, goalsIcon, hammerIcon, hammersIcon, starIcon, crystalsIcon,
  trophyIcon,
} from './icons';
import { badge, bar, divider, medal } from './kit';
import { passPart } from '../pass/ui';
import { rankAt, rankBadge } from './sheetRoad';
import { rewardTile } from './text';
import './goals.css';

export const GOAL_ICON: Record<GoalType, () => string> = {
  crack: geodeIcon, perfect: goalsIcon, jackpot: starIcon, rare: crystalsIcon, streak: flameIcon, upgrade: hammerIcon,
  mega: hammersIcon, fever: flameIcon, recut: crystalsIcon, coins: coinIcon,
};

/** One plain line that tells the player how to move each goal forward. */
const HOW: Record<GoalType, string> = {
  crack: 'Tap CRACK to split geodes',
  perfect: 'Stop the sweep in the green window',
  jackpot: 'Stop the sweep on the gold bar',
  rare: 'Fortune brings rarer geodes',
  streak: 'Land Perfect hits back to back',
  upgrade: 'Buy from the cards above CRACK',
  mega: `Every ${MEGA_EVERY}th rock is a Mega Geode`,
  fever: 'Keep cracking to fill the fever bar',
  recut: 'Take a re-cut on a great crystal',
  coins: 'Every coin you earn counts',
};

const ratioOf = (g: GoalView): number => Math.min(1, g.progress / Math.max(1, g.def.target));

export const goalsSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;

  const chips = (rewards: Reward[], tier: number): string =>
    rewards
      .map((r) => {
        const t = rewardTile(r, tier);
        return `<span class="gl-chip">${t.icon}<b>${t.short}</b></span>`;
      })
      .join('');

  const claim = (slot: number, from: { x: number; y: number }): void => {
    const rewards = engine.claimGoal(slot);
    if (!rewards) return;
    sound.ui('claim');
    burst(ctx.fx, from.x, from.y, ['#FFD23F', '#FFF4DC', '#7CF29C', '#FFB347'], 34, 120);
    cheer('Quest complete!', rewards);
    const wallet = ctx.root.querySelector('.sheet .wallet');
    if (wallet && rewards.some((r) => r.kind === 'gems')) flyIcons(ctx.fx, from, centreIn(ctx.root, wallet), gemIcon(), 8);
    const coins = ctx.root.querySelector('.coin-pill');
    if (coins && rewards.some((r) => r.kind === 'coins')) flyIcons(ctx.fx, from, centreIn(ctx.root, coins), coinIcon(), 9);
    ctx.refresh();
    const fresh = ctx.find(`goal-card-${slot}`);
    if (fresh) {
      fresh.classList.add('is-fresh');
      pop(fresh, 1.05, 420);
    }
  };

  /** The reward, held up high for a moment: rays, the prize and what it was for. */
  const cheer = (title: string, rewards: Reward[]): void => {
    const tier = engine.state().selectedTier;
    ctx.fx.querySelector('.gq-cheer')?.remove();
    const node = el('div', `gq-cheer${rewards.length > 2 ? ' is-many' : ''}`, `<i></i><strong>${title}</strong><div>${rewards.map((r) => {
      const t = rewardTile(r, tier);
      return `<span>${t.icon}<b>${t.short}</b></span>`;
    }).join('')}</div>`);
    ctx.fx.appendChild(node);
    const middle = centreIn(ctx.root, ctx.root.querySelector<HTMLElement>('.sheet') ?? ctx.root);
    burst(ctx.fx, middle.x, middle.y, ['#FFD23F', '#FFF4DC', '#7CF29C', '#57E6D2'], 40, 190);
    setTimeout(() => node.remove(), 1500);
  };

  const pass = passPart(ctx, cheer);

  const prizes = (goal: GoalView, tier: number): string =>
    goal.def.rewards.map((r) => {
      const t = rewardTile(r, tier);
      return `<span class="gq-prize">${t.icon}<b>${t.short}</b></span>`;
    }).join('');

  /** The Claim button of a quest. Until it can be pressed there is none: the meter says how far it is. */
  const take = (goal: GoalView, tier: number): HTMLButtonElement[] => {
    if (!goal.done) return [];
    const b = button(
      'gq-take is-ready can-buy btn btn-gold',
      '<em>Claim</em>',
      `goal-claim-${goal.slot}`,
      () => claim(goal.slot, centreIn(ctx.root, b)),
    );
    b.setAttribute('aria-label', `Claim: ${goal.def.rewards.map((r) => rewardTile(r, tier).label).join(' and ')}`);
    return [b];
  };

  /** Short quests are counted out pip by pip; long ones fill a bar. */
  const meter = (progress: number, target: number): HTMLElement => {
    const have = Math.min(progress, target);
    const box = el('div', 'gq-meter');
    if (target <= 10) {
      const pips = el('ol', 'gq-pips', Array.from({ length: target },
        (_, i) => `<li class="${i < have ? 'is-on' : i === have ? 'is-next' : ''}"></li>`).join(''));
      pips.setAttribute('aria-hidden', 'true');
      box.appendChild(pips);
    } else {
      box.appendChild(bar(have / Math.max(1, target), { tone: 'gold' }).node);
    }
    box.appendChild(el('b', '', `${formatNum(have)} / ${formatNum(target)}`));
    return box;
  };

  const dialFor = (goal: GoalView): HTMLElement => {
    const dial = el('span', 'gq-dial');
    dial.style.setProperty('--p', `${ratioOf(goal) * 360}deg`);
    dial.appendChild(medal(GOAL_ICON[goal.def.type](), 'md', goal.done ? 'is-lit' : ''));
    dial.appendChild(el('i', '', goal.done ? checkIcon() : `${Math.floor(ratioOf(goal) * 100)}%`));
    return dial;
  };

  /** One of the first ten of a new game. It pays nothing by itself, so the thing to do stands on the stage. */
  const firstCard = (goal: FirstGoal): HTMLElement => {
    const li = el('li', 'gq-card is-hero is-first', '', 'goal-card-first');
    li.appendChild(badge('Do this next', 'green', 'kit-flag'));
    li.appendChild(el('div', 'gq-show', `<i class="gq-rays"></i><span class="gq-loot"><span class="gq-prize">${FIRST_ICON[goal.id]()}</span></span>`));
    const words = el('div', 'gq-body', `<h3>${goal.title}</h3><p>${FIRST_HOW[goal.id]}</p>`);
    li.append(words);
    if (goal.need > 1) li.append(meter(goal.have, goal.need));
    return li;
  };

  /** The quest closest to paying: its prize on a lit stage, its progress big. */
  const heroCard = (goal: GoalView, tier: number): HTMLElement => {
    const li = el('li', `gq-card is-hero${goal.done ? ' is-done' : ''}`, '', `goal-card-${goal.slot}`);
    li.appendChild(badge(goal.done ? 'Reward ready!' : 'Do this next', goal.done ? 'red' : 'green', 'kit-flag'));
    li.appendChild(el('div', 'gq-show', `<i class="gq-rays"></i><span class="gq-loot">${prizes(goal, tier)}</span>`));
    const head = el('div', 'gq-head');
    head.append(dialFor(goal), el('div', 'gq-body',
      `<h3>${goal.def.title}</h3><p>${goal.done ? 'Done! Collect your reward' : HOW[goal.def.type]}</p>`));
    li.append(head, meter(goal.progress, goal.def.target), ...take(goal, tier));
    return li;
  };

  /** The other quests in hand, side by side. */
  const sideCard = (goal: GoalView, tier: number): HTMLElement => {
    const li = el('li', `gq-card is-side${goal.done ? ' is-done' : ''}`, '', `goal-card-${goal.slot}`);
    li.append(
      dialFor(goal),
      el('div', 'gq-body', `<h3>${goal.def.title}</h3>`),
      meter(goal.progress, goal.def.target),
      el('span', 'gq-loot', prizes(goal, tier)),
      ...take(goal, tier),
    );
    return li;
  };

  const upcoming = (tier: number): HTMLElement => {
    const next = engine.state().nextGoalIndex;
    const list = el('ol', 'gq-next kit-stagger');
    for (let i = 0; i < 3; i++) {
      const def = goalFor(next + i, tier);
      list.appendChild(
        el('li', '', `<span class="gq-mini">${GOAL_ICON[def.type]()}</span><span class="gq-next-title">${def.title}</span>` +
          `<span class="gl-rewards">${chips(def.rewards, tier)}</span>`),
      );
    }
    return list;
  };

  const treasure = (cls: string, title: string, art: Node, note: string, extra: Node, act: HTMLButtonElement, ready: boolean): HTMLElement => {
    const box = el('div', `gt-card ${cls}${ready ? ' is-ready' : ''}`);
    const stage = el('div', 'gt-art');
    stage.appendChild(art);
    const words = el('div', 'gt-words');
    words.append(el('h4', '', title), el('small', 'gt-note', note), extra);
    box.append(stage, words, act);
    return box;
  };

  /** In a new game the gift has its own turn (staging.ts); whoever has had one keeps the row. */
  const giftArrived = (): boolean => onBoard(engine.state(), 'gift') || engine.state().dailyLast !== '';

  const dailyCard = (tier: number): HTMLElement => {
    const daily = engine.daily();
    const today = rewardTile(dailyRewards(daily.day, tier)[0]!, tier);
    const pips = el('ol', 'gt-pips');
    pips.setAttribute('aria-label', `Day ${daily.day} of 7`);
    for (let day = 1; day <= 7; day++) {
      const got = day < daily.day || (day === daily.day && !daily.claimable);
      pips.appendChild(el('li', `${got ? 'is-got' : ''}${day === daily.day && daily.claimable ? ' is-today' : ''}`));
    }
    const art = el('span', 'gt-pic', giftIcon());
    const act = button(`btn ${daily.claimable ? 'btn-gold can-buy' : 'btn-plate'} gt-go`, daily.claimable ? 'Open' : 'See week', undefined,
      () => ctx.rewards.daily());
    return treasure('is-daily', 'Daily Gift', art,
      daily.claimable ? `Day ${daily.day}: ${today.short} waiting` : `Day ${daily.day} done`, pips, act, daily.claimable);
  };

  const chestCard = (): HTMLElement => {
    const chest = engine.chest();
    const ready = chest.ready > 0;
    const left = Math.max(0, chest.need - chest.charge);
    const art = ctx.canvas('gt-pic', (c, _time, w, h, age) => paintChest(c, w, h, { age, since: -1, shake: null, ajar: ready }));
    const meter = bar(ready ? 1 : chest.charge / chest.need, { tone: 'gold' }).node;
    const act = button(`btn ${ready ? 'btn-gold can-buy' : 'btn-wait'} gt-go`, 'Open', undefined, () => ctx.rewards.chest());
    act.disabled = !ready;
    act.style.setProperty('--p', String(chest.charge / chest.need));
    return treasure('is-chest', 'Geode Chest', art,
      ready ? `${chest.ready} ready to open` : `${left} more ${left === 1 ? 'crack' : 'cracks'}`, meter, act, ready);
  };

  const roadCard = (tier: number): HTMLElement => {
    const road = engine.levelRoad();
    const waiting = road.claimable.length;
    const art = el('span', 'gt-pic', rankBadge(road.level, 'is-card', true));
    const meter = bar(road.xp / Math.max(1, road.xpNeeded), { tone: 'xp' }).node;
    meter.title = `${formatNum(Math.floor(road.xp))} / ${formatNum(road.xpNeeded)} XP`;
    const gives = levelRewards(waiting ? road.claimable[0]! : road.level + 1);
    const act = button(`btn ${waiting ? 'btn-gold can-buy' : 'btn-plate'} gt-go`, 'View', undefined, () => ctx.open('road'));
    const box = treasure('is-road', 'Level Road', art,
      waiting ? `${waiting} ${waiting === 1 ? 'reward' : 'rewards'} to claim` : gives.length ? 'Next level gives' : rankAt(road.level).name,
      meter, act, waiting > 0);
    if (!waiting && gives.length) box.querySelector('.gt-note')!.insertAdjacentHTML('beforeend', ` ${chips(gives.slice(0, 1), tier)}`);
    return box;
  };

  return {
    title: 'Goals',
    icon: goalsIcon(),
    wallet: () => `${gemIcon()}<span>${formatNum(engine.state().gems)}</span>`,
    signature() {
      const c = engine.chest();
      const d = engine.daily();
      const r = engine.levelRoad();
      const { first } = goalNow(engine);
      return [
        first && `${first.id}:${first.have}`,
        engine.goals().map((g) => `${g.def.title}:${g.progress}:${g.done}`).join(),
        c.ready, c.charge, giftArrived(), d.claimable, d.day, r.claimable.length, r.level, Math.floor(r.xp), engine.state().nextGoalIndex,
        engine.state().selectedTier, pass.signature(),
      ].join('|');
    },
    render(root) {
      const tier = engine.state().selectedTier;
      const goals = engine.goals();
      const ready = goals.filter((g) => g.done).length;
      const { first, goal } = goalNow(engine);
      const lead = first ? null : goal;

      const layout = el('div', 'gq-layout');
      const main = el('div', 'gq-col');
      main.appendChild(divider(ready ? `${ready} ${ready === 1 ? 'goal' : 'goals'} done` : 'Goals'));
      const list = el('ol', 'gq-list kit-stagger');
      if (first) list.appendChild(firstCard(first));
      if (lead) list.appendChild(heroCard(lead, tier));
      for (const goal of goals) if (goal.slot !== lead?.slot) list.appendChild(sideCard(goal, tier));
      main.appendChild(list);
      const today = pass.today();
      if (today) main.appendChild(today);

      const side = el('div', 'gq-col gq-side');
      const vault = el('div', 'gt-row kit-stagger');
      if (giftArrived()) vault.appendChild(dailyCard(tier));
      vault.append(chestCard(), roadCard(tier));
      side.append(divider('Treasures'), vault, divider('Up next'), upcoming(tier));

      // the trophy shelf closes the sheet: how far this workshop has come
      const s = engine.state();
      const tally = el('div', 'gq-tally',
        `<span>${geodeIcon()}<b>${formatNum(s.totalCracks)}</b><small>Geodes</small></span>` +
          `<span>${trophyIcon()}<b>${formatNum(Math.max(0, s.nextGoalIndex - goals.length))}</b><small>Goals done</small></span>` +
          `<span>${coinIcon()}<b>${formatNum(s.lifetimeCoins)}</b><small>Earned</small></span>`);
      side.appendChild(tally);
      layout.append(pass.panel(), main, side);
      root.appendChild(layout);
      if (root.isConnected) pass.settle();
    },
    // (built ahead it has no widths yet)
    shown: () => pass.settle(),
  };
};
