/** Goals: what to do now, what comes next, and everything else waiting to be collected. */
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
import { rankEmblem, rankFor, rewardTile } from './text';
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
    burst(ctx.fx, from.x, from.y, ['#FFD23F', '#FFF4DC', '#7CF29C', '#FF6AD5'], 30, 100);
    floatLabel(ctx.fx, from.x - 30, from.y, 'Goal complete!');
    const wallet = ctx.root.querySelector('.sheet .wallet');
    if (wallet && rewards.some((r) => r.kind === 'gems')) flyIcons(ctx.fx, from, centreIn(ctx.root, wallet), gemIcon(), 8);
    const coins = ctx.root.querySelector('.coin-pill');
    if (coins && rewards.some((r) => r.kind === 'coins')) flyIcons(ctx.fx, from, centreIn(ctx.root, coins), coinIcon(), 9);
    ctx.refresh();
    const fresh = ctx.find(`goal-claim-${slot}`)?.closest('.gl-card');
    if (fresh) pop(fresh, 1.04, 420);
  };

  const goalCard = (goal: GoalView, lead: boolean, tier: number): HTMLElement => {
    const ratio = ratioOf(goal);
    const pct = Math.floor(ratio * 100);
    const have = Math.min(goal.progress, goal.def.target);
    const li = el('li', `gl-card${goal.done ? ' is-done' : ''}${lead ? ' is-lead' : ''}`);
    li.innerHTML =
      (lead ? `<span class="gl-flag">${goal.done ? 'Reward ready' : 'Do this next'}</span>` : '') +
      `<span class="gl-ring"><span class="gl-ico">${GOAL_ICON[goal.def.type]()}</span></span>` +
      `<div class="gl-body"><h3>${goal.def.title}</h3>` +
      `<p class="gl-how">${goal.done ? 'Done! Collect your reward' : HOW[goal.def.type]}</p>` +
      `<span class="gl-meter"><i style="width:${pct}%"></i><b>${formatNum(have)} / ${formatNum(goal.def.target)}</b></span>` +
      `<span class="gl-rewards">${chips(goal.def.rewards, tier)}</span></div>`;
    // Until it is finished this is a progress dial, not a button: it only turns into Claim at 100%.
    const b = button(
      goal.done ? 'btn btn-gold can-buy gl-claim' : 'gl-dial',
      goal.done ? `${giftIcon()}<span>Claim</span>` : `<b>${pct}%</b>`,
      `goal-claim-${goal.slot}`,
      () => claim(goal.slot, centreIn(ctx.root, b)),
    );
    if (!goal.done) {
      b.style.setProperty('--p', `${ratio * 360}deg`);
      b.setAttribute('aria-label', `${pct}% done`);
    }
    b.disabled = !goal.done;
    li.appendChild(b);
    return li;
  };

  const upcoming = (tier: number): HTMLElement => {
    const next = engine.state().nextGoalIndex;
    const box = el('section', 'gl-panel gl-next', '<h4>Coming up next</h4>');
    const list = el('ol', '');
    for (let i = 0; i < 3; i++) {
      const def = goalFor(next + i, tier);
      list.appendChild(
        el('li', '', `<span class="gl-mini">${GOAL_ICON[def.type]()}</span><span class="gl-next-title">${def.title}</span>` +
          `<span class="gl-rewards">${chips(def.rewards, tier)}</span>`),
      );
    }
    box.appendChild(list);
    return box;
  };

  const dailyPanel = (tier: number): HTMLElement => {
    const daily = engine.daily();
    const box = el('section', `gl-panel gl-daily${daily.claimable ? ' is-ready' : ''}`);
    const head = el(
      'div', 'gl-panel-head',
      `<span class="gl-art">${giftIcon()}</span><div><h4>Daily Gift</h4>` +
        `<small>${daily.claimable ? `Day ${daily.day} is waiting for you` : `Day ${daily.day} collected. Back tomorrow!`}</small></div>`,
    );
    head.appendChild(
      button(`btn ${daily.claimable ? 'btn-gold can-buy' : 'btn-slate'} gl-go`, daily.claimable ? 'Open' : 'See', undefined, () => ctx.rewards.daily()),
    );
    const strip = el('ol', 'gl-week');
    for (let day = 1; day <= 7; day++) {
      const got = day < daily.day || (day === daily.day && !daily.claimable);
      const today = day === daily.day && daily.claimable;
      const first = dailyRewards(day, tier)[0]!;
      strip.appendChild(
        el('li', `${got ? 'is-got' : ''}${today ? ' is-today' : ''}`, `${got ? checkIcon() : rewardTile(first, tier).icon}<small>${day}</small>`),
      );
    }
    box.append(head, strip);
    return box;
  };

  const chestPanel = (): HTMLElement => {
    const chest = engine.chest();
    const ready = chest.ready > 0;
    const left = Math.max(0, chest.need - chest.charge);
    const box = el('section', `gl-panel gl-chest${ready ? ' is-ready' : ''}`);
    const head = el('div', 'gl-panel-head');
    head.append(
      ctx.canvas('gl-art', (c, _time, w, h, age) => paintChest(c, w, h, { age, since: -1, shake: null })),
      el(
        'div', '',
        `<h4>Geode Chest</h4><span class="gl-meter is-gold"><i style="width:${ready ? 100 : (chest.charge / chest.need) * 100}%"></i></span>` +
          `<small>${ready ? `${chest.ready} ready to open` : `${left} more ${left === 1 ? 'crack' : 'cracks'}`}</small>`,
      ),
    );
    const open = button(`btn ${ready ? 'btn-gold can-buy' : 'btn-slate'} gl-go`, 'Open', undefined, () => ctx.rewards.chest());
    open.disabled = !ready;
    head.appendChild(open);
    box.appendChild(head);
    return box;
  };

  const roadPanel = (tier: number): HTMLElement => {
    const road = engine.levelRoad();
    const waiting = road.claimable.length;
    const next = road.level + 1;
    const box = el('section', `gl-panel gl-road${waiting ? ' is-ready' : ''}`);
    const head = el(
      'div', 'gl-panel-head',
      `<span class="gl-art">${rankEmblem(road.level, '', false)}</span>` +
        `<div><h4>${rankFor(road.level).name}</h4><span class="gl-meter is-xp"><i style="width:${Math.min(100, (road.xp / Math.max(1, road.xpNeeded)) * 100)}%"></i></span>` +
        `<small>Level ${road.level}: ${formatNum(Math.floor(road.xp))} / ${formatNum(road.xpNeeded)} XP</small></div>`,
    );
    head.appendChild(
      button(`btn ${waiting ? 'btn-gold can-buy' : 'btn-slate'} gl-go`, 'View', undefined, () => ctx.open('road')),
    );
    const rewards = levelRewards(waiting ? road.claimable[0]! : next);
    box.append(
      head,
      el('p', 'gl-road-next', `<span>${waiting ? `${waiting} level ${waiting === 1 ? 'reward' : 'rewards'} to claim` : `Level ${next} gives`}</span>` +
        `<span class="gl-rewards">${chips(rewards, tier)}</span>`),
    );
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

      const layout = el('div', 'gl-layout');
      const main = el('div', 'gl-col');
      main.appendChild(
        el('div', `gl-banner${ready ? ' is-ready' : ''}`,
          `<span class="gl-banner-ico">${ready ? trophyIcon() : goalsIcon()}</span>` +
            `<div><h3>${ready ? `${ready} ${ready === 1 ? 'reward' : 'rewards'} ready!` : 'Your goals'}</h3>` +
            '<p>Finish a goal and a new one takes its place</p></div>'),
      );
      const list = el('ol', 'gl-list');
      for (const goal of goals) list.appendChild(goalCard(goal, goal.slot === lead?.slot, tier));
      main.append(list, upcoming(tier));

      const side = el('div', 'gl-col');
      side.append(
        el('h4', 'gl-title', 'More to collect'),
        dailyPanel(tier), chestPanel(), roadPanel(tier),
      );
      layout.append(main, side);
      root.appendChild(layout);
    },
  };
};
