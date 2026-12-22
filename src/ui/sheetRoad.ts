/**
 * The Level Road: the face of level scaling. All twelve ranks sit in one list, each with what it
 * pays in full, so what is coming can be read at a glance; a rank opens into its levels. Where you
 * are stays on top, "Jump to me" and "Claim all" stay under the thumb. Past the last level, Mastery
 * Stars. Styles: road.css.
 */
import { levelRewards, rewardLabel } from '../data/rewards';
import * as B from '../game/balance';
import { drawHammerPreview } from '../render/hammerRenderer';
import { spriteUrl } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { Engine, LevelRoadInfo, Reward } from '../shared/types';
import { burst, button, centreIn, el, pop, reducedMotion, setClass } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, chestIcon, chevronIcon, hammerIcon, lockIcon, masteryStarIcon, pinIcon, skillsIcon, trophyIcon } from './icons';
import { bar, medal } from './kit';
import { type Rank, rankEmblem, RANKS, rewardTile, rankFor } from './text';
import './goals.css';
import './road.css';

// ---------- ranks and unlocks (also used by Goals and the level-up reveal) ----------
/** All twelve ranks (text.ts carries the v4 three). */
export const ALL_RANKS: Rank[] = RANKS;
export const rankAt = rankFor;

export const rankSprite = (level: number): string => `rank/${ALL_RANKS.indexOf(rankAt(level)) + 1}`;

/** A rank badge, with the level on a plate under it when asked. */
export function rankBadge(level: number, cls = '', showLevel = false): string {
  const r = rankAt(level);
  const art = spriteUrl(rankSprite(level));
  if (!art) return rankEmblem(Math.min(level, RANKS[RANKS.length - 1]!.level), cls, showLevel);
  return `<span class="rbadge ${cls}" style="--hue:${r.hue};--deep:${r.deep}"><img alt="" src="${art}">${showLevel ? `<b>${level}</b>` : ''}</span>`;
}

export interface Unlock {
  key: 'skill' | 'power' | 'row' | 'mastery';
  icon: string;
  text: string;
}

/** Power levels an old save keeps on top of the rank maximum (engine.upgradeLimit counts them). */
export function powerCredit(engine: Engine): number {
  const cap = engine.upgradeLimit?.('hammer').cap;
  const rank = B.powerCap?.(engine.levelRoad().level);
  return cap !== undefined && rank !== undefined && Number.isFinite(cap) && Number.isFinite(rank) ? Math.max(0, cap - rank) : 0;
}

/** What reaching `level` opens, beyond its road rewards. `credit` comes from powerCredit. */
export function unlocksAt(level: number, credit = 0): Unlock[] {
  const out: Unlock[] = [];
  if (level < 2) return out;
  const cap = B.powerCap?.(level);
  if (cap !== undefined && cap > B.powerCap(level - 1)) {
    out.push({ key: 'power', icon: hammerIcon(), text: Number.isFinite(cap) ? `Power max ${cap + credit}` : 'Power: no limit' });
  }
  if (B.SKILL_ROW_LEVELS?.includes(level)) out.push({ key: 'row', icon: skillsIcon(), text: 'New skill row' });
  if (level - 1 <= (B.SKILL_POINTS_MAX ?? 0)) out.push({ key: 'skill', icon: skillsIcon(), text: '+1 skill point' });
  if (level === B.ARTISAN_MAX) out.push({ key: 'mastery', icon: masteryStarIcon(), text: 'Mastery Stars begin' });
  return out;
}

/** Rewards of several claims as one hand: amounts added up, one card per kind or hammer. */
export function mergeRewards(list: Reward[]): Reward[] {
  const by = new Map<string, Reward>();
  for (const x of list) {
    const key = x.kind === 'hammer' ? `hammer:${x.hammer}` : x.kind;
    const seen = by.get(key);
    if (!seen) by.set(key, { ...x });
    else if (x.kind === 'workshop') seen.era = Math.max(seen.era ?? 0, x.era ?? 0);
    else if (x.kind !== 'hammer') seen.amount += x.amount;
  }
  return [...by.values()];
}

/** Everything a whole rank opens, said once each. */
function rankUnlocks(from: number, to: number, credit: number): Unlock[] {
  const out: Unlock[] = [];
  const cap = B.powerCap(to);
  if (from === 1 || cap > B.powerCap(from - 1)) {
    out.push({ key: 'power', icon: hammerIcon(), text: Number.isFinite(cap) ? `Power max ${cap + credit}` : 'Power: no limit' });
  }
  let points = 0;
  let row = false;
  for (let l = from; l <= to; l++) {
    for (const u of unlocksAt(l, credit)) {
      if (u.key === 'skill') points++;
      if (u.key === 'row') row = true;
    }
  }
  if (row) out.push({ key: 'row', icon: skillsIcon(), text: 'New skill row' });
  if (points) out.push({ key: 'skill', icon: skillsIcon(), text: `+${points} skill ${points === 1 ? 'point' : 'points'}` });
  if (to >= B.ARTISAN_MAX) out.push({ key: 'mastery', icon: masteryStarIcon(), text: 'Mastery Stars' });
  return out;
}

export const roadSheet: SheetFactory = (ctx) => {
  const { engine } = ctx;
  /** The ranks folded out; null until the first render has picked them. Kept across redraws. */
  let open: Set<number> | null = null;

  const range = (i: number, max: number): [number, number] => [
    ALL_RANKS[i]!.level,
    Math.min(max, i + 1 < ALL_RANKS.length ? ALL_RANKS[i + 1]!.level - 1 : max),
  ];

  const spray = (node: Element, count: number): void => {
    if (reducedMotion()) return;
    const at = centreIn(ctx.root, node);
    burst(ctx.fx, at.x, at.y, ['#FFD23F', '#FFF4DC', '#7CF0A0', '#FFB347'], count, 90);
  };

  const claim = (level: number, from: Element): void => {
    const got = engine.claimLevel(level);
    if (!got) return;
    spray(from, 22);
    ctx.refresh();
    ctx.rewards.granted(`Level ${level} reward`, got);
  };

  const claimAll = (from: Element): void => {
    const all: Reward[] = [];
    let count = 0;
    for (const level of engine.levelRoad().claimable) {
      const got = engine.claimLevel(level);
      if (!got) continue;
      count++;
      all.push(...got);
    }
    if (!count) return;
    spray(from, 34);
    ctx.refresh();
    ctx.rewards.granted(`${count} level rewards`, mergeRewards(all));
  };

  const tiles = (rewards: Reward[], tier: number, cls = ''): HTMLElement => {
    const box = el('span', `rd-tiles ${cls}`);
    for (const x of rewards) {
      const t = rewardTile(x, tier);
      const tile = el('span', 'rd-tile', `<b>${t.short}</b>`);
      tile.style.setProperty('--hue', t.hue);
      tile.title = t.label;
      tile.setAttribute('aria-label', rewardLabel(x));
      if (x.kind === 'hammer') {
        tile.prepend(ctx.canvas('rd-tile-art', (c, time, w, h) => drawHammerPreview(c, x.hammer!, w / 2, h / 2, Math.min(w, h) * 1.05, time)));
      } else tile.insertAdjacentHTML('afterbegin', t.icon);
      box.appendChild(tile);
    }
    return box;
  };

  const chips = (unlocks: Unlock[]): string =>
    unlocks.map((u) => `<span class="rd-unlock is-${u.key}">${u.icon}<span>${u.text}</span></span>`).join('');

  /** One level on an open rank. */
  const levelRow = (level: number, info: LevelRoadInfo, tier: number, credit: number): HTMLElement => {
    const max = info.maxLevel ?? B.ARTISAN_MAX;
    const reached = level <= info.level;
    const claimable = info.claimable.includes(level);
    const claimed = info.claimed.includes(level);
    const now = level === info.level;
    const rewards = levelRewards(level);
    const li = el('li', `rd-lvl${reached ? ' is-reached' : ''}${claimable ? ' is-claimable' : ''}` +
      `${claimed ? ' is-claimed' : ''}${now ? ' is-now' : ''}${level === info.level + 1 ? ' is-next' : ''}${level === max ? ' is-last' : ''}`);
    li.dataset.level = String(level);
    if (now) li.dataset.focus = '';
    li.appendChild(el('span', 'rd-node', `<b>${level}</b>`));
    const card = el('div', 'rd-card');
    const body = el('div', 'rd-card-body');
    if (now) body.appendChild(el('span', 'rd-you', `${pinIcon()}<span>You are here</span>`));
    if (rewards.length) body.appendChild(tiles(rewards, tier));
    else if (level === 1) body.appendChild(el('span', 'rd-start', 'Your journey begins here'));
    const unlocks = unlocksAt(level, credit);
    if (unlocks.length) body.appendChild(el('div', 'rd-unlocks', chips(unlocks)));
    card.appendChild(body);
    if (claimable) {
      const b = button('btn btn-gold can-buy rd-claim', 'Claim', `level-claim-${level}`, () => claim(level, b));
      card.appendChild(b);
    } else if (claimed) card.appendChild(el('span', 'rd-state is-done', `${checkIcon()}<small>Claimed</small>`));
    else if (!reached) card.appendChild(el('span', 'rd-state', `${lockIcon()}<small>${level - info.level} to go</small>`));
    li.appendChild(card);
    return li;
  };

  return {
    title: 'Level Road',
    icon: trophyIcon(),
    signature() {
      const i = engine.levelRoad();
      return [i.level, i.xp, i.claimed.length, i.claimable.join(), i.masteryStars ?? 0, engine.state().selectedTier].join('|');
    },
    render(root) {
      const info = engine.levelRoad();
      const tier = engine.state().selectedTier;
      const max = info.maxLevel ?? B.ARTISAN_MAX;
      const stars = info.masteryStars ?? 0;
      const topped = info.level >= max;
      const credit = powerCredit(engine);
      const rank = rankAt(info.level);
      const here = ALL_RANKS.indexOf(rank);
      const nextRank = ALL_RANKS[here + 1];
      if (open === null) {
        open = new Set([here]);
        // the oldest rank with something still waiting opens too
        const waiting = info.claimable[0];
        if (waiting !== undefined) open.add(ALL_RANKS.indexOf(rankAt(waiting)));
      }
      const opened = open;
      root.classList.add('is-split', 'rd-body');

      // ---- where you are ----
      const head = el('div', 'rd-head');
      head.style.setProperty('--hue', rank.hue);
      head.innerHTML = rankBadge(info.level, 'is-hero', true);
      const words = el('div', 'rd-hero-text',
        `<small class="rd-kicker">Artisan level ${info.level}<i> · Rank ${here + 1} of ${ALL_RANKS.length}</i></small><h3>${rank.name}</h3>`);
      words.appendChild(
        bar(info.xp / Math.max(1, info.xpNeeded), {
          tone: topped ? 'violet' : 'xp',
          label: `${formatNum(Math.floor(info.xp))} / ${formatNum(info.xpNeeded)} XP`,
        }).node,
      );
      words.appendChild(el('small', 'rd-goal',
        topped ? `${masteryStarIcon()}<span>${stars ? `${formatNum(stars)} ${stars === 1 ? 'star' : 'stars'}: +${formatNum(stars)}% coins` : 'Next Mastery Star: +1% coins'}</span>`
          : nextRank ? `<span>Next rank: <b>${nextRank.name}</b> at level ${nextRank.level}</span>`
            : `<span>Top rank. Level ${max} opens Mastery Stars</span>`));
      head.appendChild(words);
      const track = el('div', 'rd-track', ALL_RANKS.map((r, i) =>
        `<i class="${i < here ? 'is-past' : i === here ? 'is-here' : ''}" style="--hue:${r.hue}"></i>`).join(''));
      track.setAttribute('aria-hidden', 'true');
      head.appendChild(track);
      root.appendChild(head);

      // ---- the road ----
      const scroller = el('div', 'scroller rd-road', '', 'level-road');
      scroller.dataset.scroll = '';
      scroller.setAttribute('aria-label', 'All ranks and their rewards');
      const chapters = el('ol', 'rd-chapters');

      const fill = (ch: HTMLElement, i: number, fresh: boolean): void => {
        if (ch.querySelector('.rd-levels')) return;
        const [from, to] = range(i, max);
        const list = el('ol', `rd-levels${fresh ? ' is-unfolding' : ''}`);
        for (let level = from; level <= to; level++) {
          const row = levelRow(level, info, tier, credit);
          row.style.setProperty('--i', String(level - from));
          list.appendChild(row);
        }
        ch.appendChild(list);
      };

      const setOpen = (ch: HTMLElement, i: number, on: boolean, fresh: boolean): void => {
        if (on) {
          opened.add(i);
          fill(ch, i, fresh);
        } else {
          opened.delete(i);
          ch.querySelector('.rd-levels')?.remove();
        }
        setClass(ch, 'is-open', on);
        ch.querySelector('.rd-ch-head')!.setAttribute('aria-expanded', String(on));
      };

      ALL_RANKS.forEach((r, i) => {
        const [from, to] = range(i, max);
        const waiting = info.claimable.filter((l) => l >= from && l <= to).length;
        const reached = info.level >= from;
        const state = i === here ? 'is-here' : reached ? 'is-done' : i === here + 1 ? 'is-next is-ahead' : 'is-ahead';
        const ch = el('li', `rd-ch ${state}${waiting ? ' has-prize' : ''}`);
        ch.style.setProperty('--hue', r.hue);
        ch.style.setProperty('--deep', r.deep);

        const status = waiting ? `<em class="rd-status is-claim">Claim ${waiting}</em>`
          : i === here ? `<em class="rd-status is-you">${pinIcon()}You</em>`
            : reached ? `<em class="rd-status is-done">${checkIcon()}Done</em>`
              : `<em class="rd-status">${lockIcon()}${from - info.level} ${from - info.level === 1 ? 'level' : 'levels'}</em>`;
        const headBtn = button(
          'rd-ch-head',
          `${rankBadge(from, 'is-chapter')}<span class="rd-ch-words"><small>Levels ${from} to ${to}</small><b>${r.name}</b>${status}</span>` +
            `<span class="rd-fold">${chevronIcon()}</span>`,
          `road-rank-${i + 1}`,
          () => {
            ctx.sound.ui('tick');
            setOpen(ch, i, !opened.has(i), true);
          },
        );
        headBtn.setAttribute('aria-label', `${r.name}, levels ${from} to ${to}${waiting ? `, ${waiting} rewards waiting` : ''}`);
        ch.appendChild(headBtn);

        // the whole rank's takings, readable without opening it
        const all: Reward[] = [];
        for (let l = from; l <= to; l++) all.push(...levelRewards(l));
        const sum = el('div', 'rd-sum');
        if (all.length) sum.appendChild(tiles(mergeRewards(all), tier, 'is-sum'));
        sum.appendChild(el('div', 'rd-unlocks', chips(rankUnlocks(from, to, credit))));
        ch.appendChild(sum);
        chapters.appendChild(ch);
        setOpen(ch, i, opened.has(i), false);
      });
      scroller.appendChild(chapters);

      const mastery = el('div', `rd-mastery${topped ? ' is-open' : ''}`);
      mastery.append(
        medal(masteryStarIcon(), 'lg', topped ? 'is-lit' : 'is-off'),
        el('div', '', `<h4>Mastery Stars${stars ? `\u00a0×\u00a0${formatNum(stars)}` : ''}</h4>` +
          `<p>Past level ${max}, every ${formatNum(B.xpForLevel(max))} XP earns a star: <b>+1% coins</b>, without end.</p>`),
        el('span', 'rd-mastery-chest', chestIcon()),
      );
      scroller.appendChild(mastery);
      root.appendChild(scroller);

      // ---- under the thumb ----
      const foot = el('div', 'rd-foot');
      const jump = button('btn btn-plate rd-jump', `${pinIcon()}<span>Jump to me</span>`, 'road-jump', () => {
        const ch = chapters.children[here] as HTMLElement;
        setOpen(ch, here, true, false);
        const row = ch.querySelector<HTMLElement>(`[data-level="${info.level}"]`);
        if (!row) return;
        const t = row.getBoundingClientRect();
        const s = scroller.getBoundingClientRect();
        scroller.scrollTo({
          top: scroller.scrollTop + t.top - s.top - Math.max(0, (s.height - t.height) / 2),
          behavior: reducedMotion() ? 'auto' : 'smooth',
        });
        pop(row, 1.04, 520);
      });
      foot.appendChild(jump);
      if (info.claimable.length) {
        const n = info.claimable.length;
        const all = button('btn btn-gold can-buy rd-all', `<span>${n > 1 ? 'Claim all' : 'Claim'}</span><i>${n}</i>`, 'level-claim-all', () => claimAll(all));
        foot.appendChild(all);
      } else {
        const gives = topped ? [] : levelRewards(info.level + 1);
        const next = el('div', 'rd-next-prize', `<span><small>${topped ? 'Road complete' : `Level ${info.level + 1} pays`}</small></span>`);
        if (gives.length) {
          next.querySelector('span')!.insertAdjacentHTML('beforeend', `<b>${gives.map((x) => {
            const t = rewardTile(x, tier);
            return `<span>${t.icon}${t.short}</span>`;
          }).join('')}</b>`);
        }
        foot.appendChild(next);
      }
      root.appendChild(foot);
    },
  };
};
