/** Goals: the three treasures waiting to be collected, the quests in hand and what comes after them. */
import { dailyRewards, goalFor, levelRewards } from '../data/rewards';
import { MEGA_EVERY } from '../game/balance';
import { formatNum } from '../shared/theme';
import type { GoalType, GoalView, Reward } from '../shared/types';
import { paintChest } from './art';
import { burst, button, centreIn, el, flyIcons, floatLabel, pop } from './dom';
import type { SheetFactory } from './drawers';
import {
  checkIcon, coinIcon, flameIcon, gemIcon, geodeIcon, giftIcon, goalsIcon, hammerIcon, hammersIcon, starIcon, crystalsIcon,
  trophyIcon,
} from './icons';
import { badge, bar, divider, medal } from './kit';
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
  perfect: 'Stop the sweep in the bright zone',
  jackpot: 'Stop the sweep on the tiny core',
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
    floatLabel(ctx.fx, from.x - 30, from.y, 'Goal complete!');
    const wallet = ctx.root.querySelector('.sheet .wallet');
    if (wallet && rewards.some((r) => r.kind === 'gems')) flyIcons(ctx.fx, from, centreIn(ctx.root, wallet), gemIcon(), 8);
    const coins = ctx.root.querySelector('.coin-pill');
    if (coins && rewards.some((r) => r.kind === 'coins')) flyIcons(ctx.fx, from, centreIn(ctx.root, coins), coinIcon(), 9);
    ctx.refresh();
    const fresh = ctx.find(`goal-claim-${slot}`)?.closest('.gq-card');
    if (fresh) {
      fresh.classList.add('is-fresh');
      pop(fresh, 1.05, 420);
    }
  };

  const questCard = (goal: GoalView, lead: boolean, tier: number): HTMLElement => {
    const ratio = ratioOf(goal);
    const have = Math.min(goal.progress, goal.def.target);
    const li = el('li', `gq-card${goal.done ? ' is-done' : ''}${lead ? ' is-lead' : ''}`);
    if (lead) li.appendChild(badge(goal.done ? 'Reward ready' : 'Do this next', goal.done ? 'red' : 'green', 'kit-flag'));
    const dial = el('span', 'gq-dial');
    dial.style.setProperty('--p', `${ratio * 360}deg`);
    dial.appendChild(medal(GOAL_ICON[goal.def.type](), 'md', goal.done ? 'is-lit' : ''));
    dial.appendChild(el('i', '', goal.done ? checkIcon() : `${Math.floor(ratio * 100)}%`));
    const body = el('div', 'gq-body',
      `<h3>${goal.def.title}</h3><p>${goal.done ? 'Done! Collect your reward' : HOW[goal.def.type]}</p>`);
    body.appendChild(bar(ratio, { tone: goal.done ? 'gold' : undefined, label: `${formatNum(have)} / ${formatNum(goal.def.target)}` }).node);

    // The prize chest of the card: what it pays, and the Claim button once it is earned.
    const prize = goal.def.rewards.map((r) => {
      const t = rewardTile(r, tier);
      return `<span class="gq-prize">${t.icon}<b>${t.short}</b></span>`;
    }).join('');
    const b = button(
      goal.done ? 'gq-take is-ready can-buy btn btn-gold' : 'gq-take',
      `${prize}<em>${goal.done ? 'Claim' : 'Reward'}</em>`,
      `goal-claim-${goal.slot}`,
      () => claim(goal.slot, centreIn(ctx.root, b)),
    );
    b.disabled = !goal.done;
    b.setAttribute('aria-label', `${goal.done ? 'Claim' : 'Reward'}: ${goal.def.rewards.map((r) => rewardTile(r, tier).label).join(' and ')}`);
    li.append(dial, body, b);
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
    box.append(el('h4', '', title), stage, extra, el('small', 'gt-note', note), act);
    return box;
  };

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
    const act = button(`btn ${ready ? 'btn-gold can-buy' : 'btn-slate'} gt-go`, 'Open', undefined, () => ctx.rewards.chest());
    act.disabled = !ready;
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
      return [
        engine.goals().map((g) => `${g.def.title}:${g.progress}:${g.done}`).join(),
        c.ready, c.charge, d.claimable, d.day, r.claimable.length, r.level, Math.floor(r.xp), engine.state().nextGoalIndex,
        engine.state().selectedTier,
      ].join('|');
    },
    render(root) {
      const tier = engine.state().selectedTier;
      const goals = engine.goals();
      const ready = goals.filter((g) => g.done).length;
      const lead = [...goals].sort((a, b) => Number(b.done) - Number(a.done) || ratioOf(b) - ratioOf(a))[0];

      const layout = el('div', 'gq-layout');
      const main = el('div', 'gq-col');
      main.appendChild(divider(ready ? `${ready} ${ready === 1 ? 'quest' : 'quests'} complete` : 'Quests'));
      const list = el('ol', 'gq-list kit-stagger');
      for (const goal of goals) list.appendChild(questCard(goal, goal.slot === lead?.slot, tier));
      main.append(list, divider('Up next'), upcoming(tier));

      const vault = el('div', 'gt-row kit-stagger');
      vault.append(dailyCard(tier), chestCard(), roadCard(tier));

      // the trophy shelf closes the sheet: how far this workshop has come
      const s = engine.state();
      const tally = el('div', 'gq-tally',
        `<span>${geodeIcon()}<b>${formatNum(s.totalCracks)}</b><small>Geodes</small></span>` +
          `<span>${trophyIcon()}<b>${formatNum(Math.max(0, s.nextGoalIndex - goals.length))}</b><small>Goals done</small></span>` +
          `<span>${coinIcon()}<b>${formatNum(s.lifetimeCoins)}</b><small>Earned</small></span>`);
      layout.append(vault, main, tally);
      root.appendChild(layout);
    },
  };
};
