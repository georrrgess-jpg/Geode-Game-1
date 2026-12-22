/** The Level Road: levels 1 to 40, what each one gives, where you are. */
import { levelRewards, rewardLabel } from '../data/rewards';
import { ROAD_MAX_LEVEL, xpForLevel } from '../game/balance';
import { drawHammerPreview } from '../render/hammerRenderer';
import { formatNum } from '../shared/theme';
import { button, el } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, lockIcon, trophyIcon } from './icons';
import { RANKS, rankEmblem, rankFor, rewardTile } from './text';

/** Past the end of the road only what is still waiting is listed, this many at most. */
const EXTRA_WAITING = 8;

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

      const toRank = nextRank ? nextRank.level - info.level : 0;
      const head = el(
        'div', 'road-head',
        `<div class="road-hero">${rankEmblem(info.level, 'big')}<div class="road-head-text"><small class="road-kicker">Level ${info.level}</small><h3>${rank.name}</h3>` +
          `<span class="meter xp"><i style="width:${pct}%"></i><em>${formatNum(info.xp)} / ${formatNum(info.xpNeeded)} XP</em></span>` +
          `<small class="dim">${nextRank ? `${nextRank.name} in ${toRank} ${toRank === 1 ? 'level' : 'levels'}` : 'Top rank reached'}</small></div>` +
          `${nextRank ? `<span class="road-next">${rankEmblem(nextRank.level, '', false)}<small>Next</small></span>` : ''}</div>` +
          `<ol class="rank-ladder" aria-label="Ranks">${RANKS.map((r) =>
            `<li class="${info.level >= r.level ? 'is-reached' : ''}${r === rank ? ' is-here' : ''}" title="${r.name}, level ${r.level}">${rankEmblem(r.level, '', false)}</li>`).join('')}</ol>`,
      );
      head.style.setProperty('--hue', rank.hue);
      root.appendChild(head);

      const scroller = el('div', 'scroller', '', 'level-road');
      scroller.dataset.scroll = '';
      const list = el('ol', 'levels');
      // The road has a real end: levels 1 to 40, then only what is waiting and the step ahead.
      const levels = Array.from({ length: ROAD_MAX_LEVEL }, (_, i) => i + 1);
      if (info.level >= ROAD_MAX_LEVEL) {
        const extra = [...info.claimable.filter((l) => l > ROAD_MAX_LEVEL).slice(0, EXTRA_WAITING), info.level, info.level + 1];
        levels.push(...[...new Set(extra.filter((l) => l > ROAD_MAX_LEVEL))].sort((a, b) => a - b));
      }
      for (const level of levels) {
        const r = rankFor(level);
        if (r.level === level) {
          const until = RANKS[RANKS.indexOf(r) + 1];
          const banner = el('li', `rank-row${level <= info.level ? ' is-reached' : ''}`,
            `${rankEmblem(level, 'mid', false)}<span class="rank-words"><b>${r.name}</b><small>${until ? `Levels ${level} to ${until.level - 1}` : `Level ${level} and beyond`}</small></span>` +
              `<span class="rank-mark">${level <= info.level ? checkIcon() : lockIcon()}</span>`);
          banner.style.setProperty('--hue', r.hue);
          banner.style.setProperty('--deep', r.deep);
          list.appendChild(banner);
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
        // the road opens where you are; rewards still waiting are just above
        if (level === info.level) li.dataset.focus = '';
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
      list.appendChild(el('li', 'road-end', `${trophyIcon()}<span>End of the road. Past level ${ROAD_MAX_LEVEL}: gems every level, chests every fifth.</span>`));
      scroller.appendChild(list);
      root.appendChild(scroller);
      // The XP the next level asks for, for screen readers.
      scroller.setAttribute('aria-label', `Level road, level ${info.level}, next level needs ${formatNum(xpForLevel(info.level))} XP`);
    },
  };
};
