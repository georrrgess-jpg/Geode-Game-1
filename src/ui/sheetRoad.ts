/** The Level Road: levels 1 to 40, what each one gives, where you are. */
import { levelRewards, rewardLabel } from '../data/rewards';
import { ROAD_MAX_LEVEL, xpForLevel } from '../game/balance';
import { drawHammerPreview } from '../render/hammerRenderer';
import { formatNum } from '../shared/theme';
import { button, el } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, lockIcon, trophyIcon } from './icons';
import { RANKS, rankEmblem, rankFor, rewardTile } from './text';

export const roadSheet: SheetFactory = (ctx) => {
  const { engine } = ctx;
  return {
    title: 'Level Road',
    icon: trophyIcon(),
    signature() {
      const i = engine.levelRoad();
      return [i.level, i.xp, i.claimed.length, i.claimable.join(), engine.state().selectedTier].join('|');
    },
    render(root) {
      const info = engine.levelRoad();
      const tier = engine.state().selectedTier;
      const rank = rankFor(info.level);
      const nextRank = RANKS.find((r) => r.level > info.level);
      const pct = Math.min(100, (info.xp / Math.max(1, info.xpNeeded)) * 100);
      root.classList.add('is-split');

      root.appendChild(
        el(
          'div', 'road-head',
          `${rankEmblem(info.level, 'big')}<div class="road-head-text"><h3>${rank.name}</h3>` +
            `<span class="meter xp"><i style="width:${pct}%"></i></span>` +
            `<small>${formatNum(info.xp)} / ${formatNum(info.xpNeeded)} XP to level ${info.level + 1}</small>` +
            `<small class="dim">${nextRank ? `Next rank: ${nextRank.name} at ${nextRank.level}` : 'Top rank reached'}</small></div>`,
        ),
      );

      const scroller = el('div', 'scroller', '', 'level-road');
      scroller.dataset.scroll = '';
      const list = el('ol', 'levels');
      const focusLevel = info.claimable[0] ?? info.level;
      const last = Math.max(ROAD_MAX_LEVEL, info.level + 2);
      for (let level = 1; level <= last; level++) {
        const r = rankFor(level);
        if (r.level === level) {
          const head = el('li', `rank-row${level <= info.level ? ' is-reached' : ''}`,
            `${rankEmblem(level, '', false)}<b>${r.name}</b><small>Level ${level}</small>`);
          head.style.setProperty('--hue', r.hue);
          list.appendChild(head);
        }
        const reached = level <= info.level;
        const claimable = info.claimable.includes(level);
        const claimed = info.claimed.includes(level);
        const rewards = levelRewards(level);
        const li = el(
          'li',
          `lvl${reached ? ' is-reached' : ''}${claimable ? ' is-claimable' : ''}${claimed ? ' is-claimed' : ''}` +
            `${level === info.level ? ' is-now' : ''}${level === info.level + 1 ? ' is-next' : ''}`,
        );
        if (level === focusLevel) li.dataset.focus = '';
        li.appendChild(el('span', 'lvl-node', String(level)));
        const card = el('div', 'lvl-card');
        const tiles = el('div', 'lvl-rewards');
        if (!rewards.length) tiles.appendChild(el('span', 'lvl-start', 'Your journey begins'));
        for (const x of rewards) {
          const t = rewardTile(x, tier);
          const tile = el('span', 'tile', `<b>${t.short}</b>`);
          tile.style.setProperty('--hue', t.hue);
          tile.title = t.label;
          tile.setAttribute('aria-label', rewardLabel(x));
          if (x.kind === 'hammer') {
            tile.prepend(ctx.canvas('tile-art', (c, time, w, h) => drawHammerPreview(c, x.hammer!, w / 2, h / 2, Math.min(w, h) * 1.05, time)));
          } else tile.insertAdjacentHTML('afterbegin', t.icon);
          tiles.appendChild(tile);
        }
        card.appendChild(tiles);
        if (claimable) {
          card.appendChild(
            button('btn btn-gold lvl-claim', 'Claim', `level-claim-${level}`, () => {
              const got = engine.claimLevel(level);
              if (!got) return;
              ctx.refresh();
              ctx.rewards.granted(`Level ${level} reward`, got);
            }),
          );
        } else if (claimed) card.appendChild(el('span', 'lvl-state done', `${checkIcon()}<small>Claimed</small>`));
        else if (rewards.length) card.appendChild(el('span', 'lvl-state', `${lockIcon()}<small>Level ${level}</small>`));
        if (level === info.level) li.appendChild(el('span', 'you', 'You are here'));
        li.appendChild(card);
        list.appendChild(li);
      }
      list.appendChild(el('li', 'road-end', 'The road goes on: gems at every level, chests every fifth.'));
      scroller.appendChild(list);
      root.appendChild(scroller);
      // The XP the next level asks for, for screen readers.
      scroller.setAttribute('aria-label', `Level road, level ${info.level}, next level needs ${formatNum(xpForLevel(info.level))} XP`);
    },
  };
};
