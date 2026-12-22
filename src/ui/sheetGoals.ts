/** Goals, plus the other things worth coming back for: the chest, the daily gift and the Level Road. */
import type { GoalType } from '../shared/types';
import { formatNum } from '../shared/theme';
import { paintChest } from './art';
import { burst, button, centreIn, el, flyIcons, floatLabel, pop } from './dom';
import type { SheetFactory } from './drawers';
import {
  chestIcon, coinIcon, flameIcon, gemIcon, giftIcon, goalsIcon, hammerIcon, hammersIcon, trophyIcon, crystalsIcon, geodeIcon, starIcon,
} from './icons';
import { rankFor, rewardTile } from './text';

export const GOAL_ICON: Record<GoalType, () => string> = {
  crack: geodeIcon, perfect: goalsIcon, jackpot: starIcon, rare: crystalsIcon, streak: flameIcon, upgrade: hammerIcon,
  mega: hammersIcon, fever: flameIcon, recut: crystalsIcon, coins: coinIcon,
};

export const goalsSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  return {
    title: 'Goals',
    icon: goalsIcon(),
    wallet: () => `${gemIcon()}<span>${formatNum(engine.state().gems)}</span>`,
    signature() {
      const c = engine.chest();
      const d = engine.daily();
      return [
        engine.goals().map((g) => `${g.def.title}:${g.progress}:${g.done}`).join(),
        c.ready, c.charge, d.claimable, d.day, engine.levelRoad().claimable.length, engine.state().artisanLevel,
      ].join('|');
    },
    render(root) {
      const tier = engine.state().selectedTier;
      const list = el('ol', 'goals');
      for (const goal of engine.goals()) {
        const pct = Math.min(100, (goal.progress / Math.max(1, goal.def.target)) * 100);
        const li = el('li', `goal${goal.done ? ' is-done' : ''}`);
        li.innerHTML =
          `<span class="goal-ico">${GOAL_ICON[goal.def.type]()}</span>` +
          `<div class="goal-main"><h3>${goal.def.title}</h3>` +
          `<span class="meter${goal.done ? ' gold' : ''}"><i style="width:${pct}%"></i><b>${formatNum(Math.min(goal.progress, goal.def.target))} / ${formatNum(goal.def.target)}</b></span></div>`;
        const rewardHtml = goal.def.rewards
          .map((r) => {
            const t = rewardTile(r, tier);
            return `${t.icon}<span>${r.kind === 'coins' ? formatNum(r.amount) : t.short}</span>`;
          })
          .join('');
        const claim = button(
          `btn ${goal.done ? 'btn-gold can-buy' : 'btn-plate'} goal-claim`,
          `<small>${goal.done ? 'Claim' : 'Reward'}</small><span>${rewardHtml}</span>`,
          `goal-claim-${goal.slot}`,
          () => {
            const from = centreIn(ctx.root, claim);
            const rewards = engine.claimGoal(goal.slot);
            if (!rewards) return;
            sound.ui('claim');
            burst(ctx.fx, from.x, from.y, ['#FFD23F', '#FFF4DC', '#7CF29C'], 24, 80);
            floatLabel(ctx.fx, from.x - 20, from.y, 'Goal complete!');
            const wallet = ctx.root.querySelector('.sheet .wallet');
            if (wallet && rewards.some((r) => r.kind === 'gems')) flyIcons(ctx.fx, from, centreIn(ctx.root, wallet), gemIcon(), 7);
            const coins = ctx.root.querySelector('.coin-pill');
            if (coins && rewards.some((r) => r.kind === 'coins')) flyIcons(ctx.fx, from, centreIn(ctx.root, coins), coinIcon(), 8);
            ctx.refresh();
            const fresh = ctx.find(`goal-claim-${goal.slot}`)?.closest('.goal');
            if (fresh) pop(fresh, 1.04, 420);
          },
        );
        claim.disabled = !goal.done;
        li.appendChild(claim);
        list.appendChild(li);
      }
      root.appendChild(list);

      const more = el('div', 'more');
      const chest = engine.chest();
      const ready = chest.ready > 0;
      const chestCard = el('div', `more-card${ready ? ' is-ready' : ''}`);
      chestCard.appendChild(
        ctx.canvas('more-art', (c, _time, w, h, age) => paintChest(c, w, h, { age, since: -1, shake: null })),
      );
      chestCard.appendChild(
        el(
          'div', 'more-text',
          `<h4>Geode Chest</h4><span class="meter gold"><i style="width:${ready ? 100 : (chest.charge / chest.need) * 100}%"></i></span>` +
            `<small>${ready ? `${chest.ready} ready to open` : `${chest.need - chest.charge} more ${chest.need - chest.charge === 1 ? 'crack' : 'cracks'}`}</small>`,
        ),
      );
      const open = button(`btn ${ready ? 'btn-gold can-buy' : 'btn-slate'} more-btn`, 'Open', undefined, () => ctx.rewards.chest());
      open.disabled = !ready;
      chestCard.appendChild(open);

      const daily = engine.daily();
      const dailyCard = el('div', `more-card${daily.claimable ? ' is-ready' : ''}`);
      dailyCard.append(
        el('span', 'more-art', giftIcon()),
        el('div', 'more-text', `<h4>Daily Gift</h4><small>Day ${daily.day} of 7${daily.claimable ? ' is waiting' : ' claimed'}</small>`),
        button(`btn ${daily.claimable ? 'btn-gold can-buy' : 'btn-slate'} more-btn`, daily.claimable ? 'Open' : 'See', undefined, () => ctx.rewards.daily()),
      );

      const road = engine.levelRoad();
      const roadCard = el('div', `more-card${road.claimable.length ? ' is-ready' : ''}`);
      roadCard.append(
        el('span', 'more-art', trophyIcon()),
        el(
          'div', 'more-text',
          `<h4>Level Road</h4><small>${road.claimable.length ? `${road.claimable.length} reward${road.claimable.length > 1 ? 's' : ''} to claim` : `Level ${road.level}, ${rankFor(road.level).name}`}</small>`,
        ),
        button(`btn ${road.claimable.length ? 'btn-gold can-buy' : 'btn-slate'} more-btn`, 'View', undefined, () => ctx.open('road')),
      );
      more.append(chestCard, dailyCard, roadCard);
      root.append(el('h4', 'section-title', `${chestIcon()}<span>More rewards</span>`), more);
    },
  };
};
