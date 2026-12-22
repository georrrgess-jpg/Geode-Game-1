/**
 * The Level Road: the face of level scaling. Where you are and what you hold up top, a jump grid of
 * the twelve ranks under it, and one rank's levels at a time below: what each pays and unlocks.
 * Past the last level, Mastery Stars.
 */
import { levelRewards, rewardLabel } from '../data/rewards';
import * as B from '../game/balance';
import { drawHammerPreview } from '../render/hammerRenderer';
import { spriteUrl } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { Engine, Reward } from '../shared/types';
import { button, el } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, chestIcon, hammerIcon, lockIcon, masteryStarIcon, skillsIcon, starIcon, trophyIcon } from './icons';
import { badge, bar, medal } from './kit';
import { type Rank, rankEmblem, RANKS, rewardTile, rankFor } from './text';
import './goals.css';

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

export const roadSheet: SheetFactory = (ctx) => {
  const { engine } = ctx;
  /** The rank page on show; null until the first render has picked it. */
  let page: number | null = null;
  let turned = false;

  /** Too short to pin the badge grid above the road (phones on their side have it beside the road). */
  const tight = (): boolean => {
    const h = ctx.root.clientHeight;
    return h > 0 && h <= 660 && !(h <= 540 && ctx.root.clientWidth >= 500);
  };

  const range = (i: number, max: number): [number, number] => [
    ALL_RANKS[i]!.level,
    Math.min(max, i + 1 < ALL_RANKS.length ? ALL_RANKS[i + 1]!.level - 1 : max),
  ];

  const turn = (i: number): void => {
    if (i === page) return;
    page = i;
    turned = true;
    ctx.sound.ui('tick');
    ctx.refresh(true);
    const list = ctx.find('level-road');
    if (!list) return;
    const here = list.querySelector<HTMLElement>('[data-focus]');
    list.scrollTop = 0;
    if (here) {
      const t = here.getBoundingClientRect();
      const s = list.getBoundingClientRect();
      list.scrollTop = Math.max(0, t.top - s.top - (s.height - t.height) / 2);
    }
  };

  const claim = (level: number): void => {
    const got = engine.claimLevel(level);
    if (!got) return;
    ctx.refresh();
    ctx.rewards.granted(`Level ${level} reward`, got);
  };

  const claimAll = (): void => {
    const all: Reward[] = [];
    let count = 0;
    for (const level of engine.levelRoad().claimable) {
      const got = engine.claimLevel(level);
      if (!got) continue;
      count++;
      all.push(...got);
    }
    if (!count) return;
    ctx.refresh();
    ctx.rewards.granted(`${count} level rewards`, mergeRewards(all));
  };

  const tiles = (rewards: Reward[], tier: number): HTMLElement => {
    const box = el('div', 'rd-tiles');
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

  return {
    title: 'Level Road',
    icon: trophyIcon(),
    signature() {
      const i = engine.levelRoad();
      return [
        i.level, i.xp, i.claimed.length, i.claimable.join(), i.masteryStars ?? 0, engine.state().selectedTier, page, tight(),
      ].join('|');
    },
    render(root) {
      const info = engine.levelRoad();
      const tier = engine.state().selectedTier;
      const max = info.maxLevel ?? B.ARTISAN_MAX;
      const stars = info.masteryStars ?? 0;
      const topped = info.level >= max;
      const rank = rankAt(info.level);
      const here = ALL_RANKS.indexOf(rank);
      const nextRank = ALL_RANKS[here + 1];
      if (page === null) {
        const [from, to] = range(here, max);
        const waiting = info.claimable[0];
        page = waiting !== undefined && !info.claimable.some((l) => l >= from && l <= to)
          ? ALL_RANKS.indexOf(rankAt(waiting)) : here;
      }
      root.classList.add('is-split', 'rd-body');

      // ---- where you are ----
      const head = el('div', 'rd-head');
      head.style.setProperty('--hue', rank.hue);
      head.style.setProperty('--deep', rank.deep);
      const hero = el('div', 'rd-hero');
      const toRank = nextRank ? nextRank.level - info.level : 0;
      hero.innerHTML =
        rankBadge(info.level, 'is-hero', true) +
        `<div class="rd-hero-text"><small class="rd-kicker">Artisan level ${info.level}</small><h3>${rank.name}</h3></div>`;
      const words = hero.querySelector('.rd-hero-text')!;
      words.appendChild(
        bar(info.xp / Math.max(1, info.xpNeeded), {
          tone: topped ? 'violet' : 'xp',
          label: `${formatNum(Math.floor(info.xp))} / ${formatNum(info.xpNeeded)} XP`,
        }).node,
      );
      words.appendChild(el('small', 'rd-goal',
        topped ? `${masteryStarIcon()}<span>Next Mastery Star: +1% coins</span>`
          : nextRank ? `<span>${nextRank.name} in ${toRank} ${toRank === 1 ? 'level' : 'levels'}</span>`
            : `<span>Top rank. Level ${max} opens Mastery Stars</span>`));
      head.appendChild(hero);

      // ---- what you hold ----
      const perks = el('div', 'rd-perks');
      let points = 0;
      try {
        points = engine.skills?.().points ?? 0;
      } catch {
        points = 0;
      }
      let cap = Infinity;
      try {
        cap = engine.upgradeLimit?.('hammer').cap ?? Infinity;
      } catch {
        cap = Infinity;
      }
      const perk = (cls: string, icon: string, value: string, label: string): HTMLElement =>
        el('div', `rd-perk ${cls}`, `${icon}<span><b>${value}</b><small>${label}</small></span>`);
      perks.append(
        perk(points ? 'is-hot' : '', skillsIcon(), String(points), points === 1 ? 'Skill point' : 'Skill points'),
        perk('', hammerIcon(), Number.isFinite(cap) ? String(cap) : 'No cap', 'Power max'),
      );
      if (info.claimable.length > 1) {
        const all = button('btn btn-gold can-buy rd-all', `<span>Claim all</span><i>${info.claimable.length}</i>`, 'level-claim-all', claimAll);
        perks.appendChild(all);
      } else perks.appendChild(perk(stars ? 'is-hot' : '', stars ? masteryStarIcon() : starIcon(), stars ? String(stars) : `${info.level} / ${max}`, stars ? `+${stars}% coins` : 'Levels'));
      head.appendChild(perks);

      // ---- jump to a rank ----
      const ranks = el('div', 'rd-ranks');
      ranks.setAttribute('aria-label', 'Ranks');
      ALL_RANKS.forEach((r, i) => {
        const [from, to] = range(i, max);
        const waiting = info.claimable.some((l) => l >= from && l <= to);
        const b = button(
          `rd-rank${info.level >= from ? ' is-reached' : ''}${i === here ? ' is-here' : ''}${i === page ? ' is-open' : ''}`,
          `${rankBadge(from)}<small>${from}</small>${waiting ? '<i class="rd-dot"></i>' : ''}`,
          `road-rank-${i + 1}`,
          () => turn(i),
        );
        b.style.setProperty('--hue', r.hue);
        b.setAttribute('aria-label', `${r.name}, levels ${from} to ${to}${waiting ? ', reward waiting' : ''}`);
        b.setAttribute('aria-pressed', String(i === page));
        ranks.appendChild(b);
      });
      // a short phone cannot keep the badge grid up there: it rides at the top of the road and scrolls away
      const rolls = tight();
      if (!rolls) head.appendChild(ranks);
      root.appendChild(head);

      // ---- the rank on show ----
      const shown = ALL_RANKS[page]!;
      const [from, to] = range(page, max);
      const scroller = el('div', 'scroller', '', 'level-road');
      scroller.dataset.scroll = '';
      scroller.setAttribute('aria-label', `Level road, ${shown.name}, levels ${from} to ${to}`);
      if (rolls) scroller.appendChild(ranks);
      const sheetPage = el('div', `rd-page${turned ? ' is-turned' : ''}`);
      turned = false;
      sheetPage.style.setProperty('--hue', shown.hue);
      sheetPage.style.setProperty('--deep', shown.deep);

      const reachedRank = info.level >= from;
      const credit = powerCredit(engine);
      const opens = unlocksAt(from, credit).filter((u) => u.key !== 'skill' && u.key !== 'mastery');
      const capEnd = B.powerCap?.(to);
      if (from === 1 && capEnd !== undefined) opens.push({ key: 'power', icon: hammerIcon(), text: `Power max ${capEnd + credit}` });
      const banner = el('div', `rd-banner${reachedRank ? ' is-reached' : ''}`,
        `${rankBadge(from, 'is-banner')}<div class="rd-banner-text"><small>Rank ${page + 1} of ${ALL_RANKS.length} · Levels ${from} to ${to}</small>` +
          `<h4>${shown.name}</h4><p>${chips(opens)}</p></div><span class="rd-mark">${reachedRank ? checkIcon() : lockIcon()}</span>`);
      sheetPage.appendChild(banner);

      const list = el('ol', 'rd-levels');
      for (let level = from; level <= to; level++) {
        const reached = level <= info.level;
        const claimable = info.claimable.includes(level);
        const claimed = info.claimed.includes(level);
        const rewards = levelRewards(level);
        const li = el('li', `rd-lvl${reached ? ' is-reached' : ''}${claimable ? ' is-claimable' : ''}` +
          `${claimed ? ' is-claimed' : ''}${level === info.level ? ' is-now' : ''}${level === info.level + 1 ? ' is-next' : ''}` +
          `${level === from && level > 1 ? ' is-big' : ''}${level === max ? ' is-big' : ''}`);
        if (level === info.level) li.dataset.focus = '';
        li.appendChild(el('span', 'rd-node', `<b>${level}</b>`));
        const card = el('div', 'rd-card');
        const body = el('div', 'rd-card-body');
        if (rewards.length) body.appendChild(tiles(rewards, tier));
        else if (level === 1) body.appendChild(el('span', 'rd-start', 'Your journey begins here'));
        const unlocks = unlocksAt(level, credit);
        if (unlocks.length) body.appendChild(el('div', 'rd-unlocks', chips(unlocks)));
        card.appendChild(body);
        if (claimable) card.appendChild(button('btn btn-gold can-buy rd-claim', 'Claim', `level-claim-${level}`, () => claim(level)));
        else if (claimed) card.appendChild(el('span', 'rd-state is-done', `${checkIcon()}<small>Claimed</small>`));
        else if (rewards.length) {
          card.appendChild(el('span', 'rd-state', reached ? '' : `${lockIcon()}<small>${level - info.level} to go</small>`));
        }
        if (level === info.level) li.appendChild(el('span', 'rd-you', 'You are here'));
        li.appendChild(card);
        list.appendChild(li);
      }
      sheetPage.appendChild(list);

      if (page === ALL_RANKS.length - 1) {
        const m = el('div', `rd-mastery${topped ? ' is-open' : ''}`);
        m.append(
          medal(masteryStarIcon(), 'lg', topped ? 'is-lit' : 'is-off'),
          el('div', '', `<h4>Mastery Stars${stars ? `\u00a0×\u00a0${formatNum(stars)}` : ''}</h4>` +
            `<p>Past level ${max}, every ${formatNum(B.xpForLevel(max))} XP earns a star: <b>+1% coins</b>, without end.</p>`),
          el('span', 'rd-mastery-chest', chestIcon()),
        );
        sheetPage.appendChild(m);
      }

      const nav = el('div', 'rd-nav');
      for (const [dir, id] of [[-1, 'road-prev'], [1, 'road-next']] as const) {
        const i = page + dir;
        const r = ALL_RANKS[i];
        if (!r) {
          nav.appendChild(el('span', ''));
          continue;
        }
        const art = rankBadge(r.level);
        const label = `<span><small>${dir < 0 ? 'Previous rank' : 'Next rank'}</small><b>${r.name}</b></span>`;
        const b = button(`rd-turn is-${dir < 0 ? 'prev' : 'next'}`, dir < 0 ? art + label : label + art, id, () => turn(i));
        b.style.setProperty('--hue', r.hue);
        nav.appendChild(b);
      }
      sheetPage.appendChild(nav);
      if (info.level === 1 && page === 0) sheetPage.appendChild(el('p', 'rd-hint', badge('Tip', 'violet').outerHTML + ' Crack geodes to earn XP and climb.'));
      scroller.appendChild(sheetPage);
      root.appendChild(scroller);
    },
  };
};
