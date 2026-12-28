/**
 * The Level Road: the face of level scaling. Twelve ranks are twelve stretches of one winding road;
 * a rank opens into its levels, each a plinth with its prizes standing on it. You are the badge that
 * walks the road as XP comes in. On top: where you are and how far the next big prize is. Under the
 * thumb: "Jump to me" and "Claim all". Past the last level, Mastery Stars. Styles: road.css.
 */
import { getHammer } from '../data/catalog';
import { levelRewards, rewardLabel } from '../data/rewards';
import { stopRewards, type RoadExtraView } from '../game/roadExtra';
import * as B from '../game/balance';
import { spriteUrl } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { Engine, LevelRoadInfo, Reward } from '../shared/types';
import { animate, burst, button, centreIn, el, pop, reducedMotion, setClass } from './dom';
import { spriteHtml } from './art';
import type { SheetFactory } from './drawers';
import { checkIcon, chestIcon, chevronIcon, hammerIcon, lockIcon, masteryStarIcon, pinIcon, skillsIcon, trophyIcon, workshopIcon } from './icons';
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
    const key = x.kind === 'hammer' ? `hammer:${x.hammer}` : x.kind === 'skin' ? `skin:${x.skin}` : x.kind;
    const seen = by.get(key);
    if (!seen) by.set(key, { ...x });
    else if (x.kind === 'workshop') seen.era = Math.max(seen.era ?? 0, x.era ?? 0);
    else if (x.kind === 'egg') {
      seen.amount += x.amount;
      if (x.epic) seen.epic = true;
    } else if (x.kind !== 'hammer') seen.amount += x.amount;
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

// ---------- the road itself ----------
/** Room a level takes on the road; a big prize stands on a bigger plinth. */
const STEP = 114;
const BIG_STEP = 150;
/** Where the stops stand across the road, in hundredths of its width. */
const SIDES = [27, 73] as const;

interface Spot {
  x: number;
  y: number;
}
type Curve = [Spot, Spot, Spot, Spot];

/** From one stop to the next: straight out of the first, sweeping over, straight into the second. */
const curve = (a: Spot, b: Spot): Curve => {
  const k = (b.y - a.y) * 0.56;
  return [a, { x: a.x, y: a.y + k }, { x: b.x, y: b.y - k }, b];
};
const mix = (a: Spot, b: Spot, t: number): Spot => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
/** The first `t` of a curve. Its last point is the spot on the road there. */
const cut = ([a, b, c, d]: Curve, t: number): Curve => {
  const ab = mix(a, b, t);
  const bc = mix(b, c, t);
  const abc = mix(ab, bc, t);
  return [a, ab, abc, mix(abc, mix(bc, mix(c, d, t), t), t)];
};
const at = (p: Spot): string => `${p.x.toFixed(2)} ${p.y.toFixed(1)}`;
const trace = (list: Curve[]): string =>
  list.length ? `M${at(list[0]![0])}${list.map(([, b, c, d]) => `C${at(b)} ${at(c)} ${at(d)}`).join('')}` : '';

interface Big {
  level: number;
  icon: string;
  name: string;
  hue: string;
  /** Worth naming at the top of the road while it is still far off. */
  prime: boolean;
}

const hammerArt = (id: string): string => spriteHtml(`hammer/${id}`, 'ico rd-hammer', hammerIcon());
const rewardArt = (x: Reward, tier: number): string => (x.kind === 'hammer' ? hammerArt(x.hammer!) : rewardTile(x, tier).icon);

/** The thing a later stop is about, whether it is in the game yet or not. */
const stopThing = (s: RoadExtraView): Reward => (s.what === 'entrance' ? { kind: 'workshop', amount: 1 } : stopRewards(s, true).at(-1)!);
const stopOf = (info: LevelRoadInfo, level: number): RoadExtraView | undefined => info.extras.find((s) => s.level === level && !s.paid);

/** The levels worth walking towards: a hammer, a skill row, a new room, a higher Power maximum. */
function bigAt(level: number, credit: number, stop?: RoadExtraView): Big | null {
  if (level < 2 || level > B.ARTISAN_MAX) return null;
  const got = levelRewards(level);
  if (stop) return { level, icon: rewardArt(stopThing(stop), 1), name: stop.name, hue: rewardTile(stopThing(stop), 1).hue, prime: true };
  const hammer = got.find((x) => x.kind === 'hammer');
  if (hammer) return { level, icon: hammerArt(hammer.hammer!), name: getHammer(hammer.hammer!).name, hue: getHammer(hammer.hammer!).accent, prime: true };
  if (B.SKILL_ROW_LEVELS.includes(level)) return { level, icon: skillsIcon(), name: 'New skill row', hue: '#4fe396', prime: true };
  if (level === B.ARTISAN_MAX) return { level, icon: masteryStarIcon(), name: 'Mastery Stars', hue: '#ffc93c', prime: true };
  if (got.some((x) => x.kind === 'workshop')) return { level, icon: workshopIcon(), name: 'New workshop room', hue: '#ff9a6a', prime: true };
  const cap = B.powerCap(level);
  if (cap > B.powerCap(level - 1)) {
    return { level, icon: hammerIcon(), name: Number.isFinite(cap) ? `Power max ${cap + credit}` : 'Power: no limit', hue: '#ff9440', prime: false };
  }
  const chests = got.find((x) => x.kind === 'chest' && x.amount >= 3);
  return chests ? { level, icon: chestIcon(), name: `${chests.amount} chests`, hue: '#ffc93c', prime: false } : null;
}

const nextBig = (info: LevelRoadInfo, credit: number): Big | null => {
  for (let l = info.level + 1; l <= B.ARTISAN_MAX; l++) {
    const big = bigAt(l, credit, stopOf(info, l));
    if (big?.prime) return big;
  }
  return null;
};

/** A prize in a few plain words, short enough to stand beside its plinth. */
const prizeName = (x: Reward, tier: number): string => {
  const t = rewardTile(x, tier);
  switch (x.kind) {
    case 'coins': return `${t.short} coins`;
    case 'gems': return `${t.short} gems`;
    case 'fever': return 'Gold Fever';
    case 'hammer': return getHammer(x.hammer!).name;
    case 'boost': return t.label;
    default: return t.short;
  }
};

interface Prize {
  x: Reward;
  name: string;
}
const THING = { egg: 'egg', skin: 'skin', bench: 'bench', forge: 'step', entrance: 'entrance' } as const;

export const roadSheet: SheetFactory = (ctx) => {
  const { engine } = ctx;
  /** The ranks folded out; null until the first render has picked them. Kept across redraws. */
  let open: Set<number> | null = null;
  /** Prizes in the air, and what they add up to once they land. */
  let haul: Reward[] = [];
  let hauled: number[] = [];
  let landing = 0;

  const range = (i: number, max: number): [number, number] => [
    ALL_RANKS[i]!.level,
    Math.min(max, i + 1 < ALL_RANKS.length ? ALL_RANKS[i + 1]!.level - 1 : max),
  ];

  const spray = (x: number, y: number, count: number, radius = 90): void =>
    burst(ctx.fx, x, y, ['#FFD23F', '#FFF4DC', '#7CF0A0', '#FFB347'], count, radius);

  /** A prize leaps off its plinth, swells, and flies to the middle, where the reward opens. */
  const leap = (prize: HTMLElement, wait: number): number => {
    if (reducedMotion()) return 0;
    const art = prize.querySelector<HTMLElement>('.rd-art');
    const w = art?.offsetWidth ?? 0;
    if (!art || !w) return 0;
    const from = centreIn(ctx.root, art);
    const to = { x: ctx.root.clientWidth / 2 - from.x, y: ctx.root.clientHeight * 0.42 - from.y };
    const flyer = el('div', 'rd-flyer', `<i></i>${art.innerHTML}`);
    flyer.style.width = flyer.style.height = `${w}px`;
    flyer.style.left = `${from.x - w / 2}px`;
    flyer.style.top = `${from.y - w / 2}px`;
    ctx.fx.appendChild(flyer);
    const run = animate(flyer, [
      { transform: 'scale(0.9, 1.1)', opacity: 1, easing: 'cubic-bezier(.2,.8,.3,1.2)' },
      { transform: 'translateY(-46px) scale(1.55) rotate(-8deg)', opacity: 1, offset: 0.38, easing: 'ease-in-out' },
      { transform: 'translateY(-40px) scale(1.45) rotate(5deg)', opacity: 1, offset: 0.55, easing: 'cubic-bezier(.5,0,.8,.5)' },
      { transform: `translate(${to.x}px, ${to.y}px) scale(0.75) rotate(0deg)`, opacity: 0.9 },
    ], { duration: 620, delay: wait, fill: 'both' });
    if (!run) {
      flyer.remove();
      return 0;
    }
    run.onfinish = () => flyer.remove();
    window.setTimeout(() => spray(from.x, from.y, 14, 74), wait);
    return wait + 600;
  };

  /** Once everything in the air is down, one card shows the lot. */
  const land = (rewards: Reward[], levels: number[], wait: number): void => {
    haul.push(...rewards);
    hauled.push(...levels);
    window.clearTimeout(landing);
    const show = (): void => {
      const all = haul;
      const n = hauled;
      haul = [];
      hauled = [];
      if (!all.length) return;
      if (wait) spray(ctx.root.clientWidth / 2, ctx.root.clientHeight * 0.42, 24, 120);
      ctx.rewards.granted(n.length > 1 ? `${n.length} level rewards` : `Level ${n[0]} reward`, n.length > 1 ? mergeRewards(all) : all);
    };
    if (wait) landing = window.setTimeout(show, wait);
    else show();
  };

  const claim = (level: number, from: Element): void => {
    const prize = from.closest('.rd-lvl')?.querySelector<HTMLElement>('.rd-prize');
    const got = engine.claimLevel(level);
    if (!got) return;
    const wait = prize ? leap(prize, 0) : 0;
    ctx.refresh();
    land(got, [level], wait);
  };

  const claimAll = (from: Element): void => {
    const view = from.closest('.rd-body')?.querySelector('.rd-road')?.getBoundingClientRect();
    // only what stands in sight leaps; the rest is simply taken along
    const seen = [...(from.closest('.rd-body')?.querySelectorAll<HTMLElement>('.rd-lvl.is-claimable .rd-prize') ?? [])]
      .filter((n) => {
        const r = n.getBoundingClientRect();
        return !!view && r.bottom > view.top && r.top < view.bottom;
      }).slice(0, 7);
    const all: Reward[] = [];
    const levels: number[] = [];
    for (const level of engine.levelRoad().claimable) {
      const got = engine.claimLevel(level);
      if (!got) continue;
      levels.push(level);
      all.push(...got);
    }
    if (!levels.length) return;
    const wait = seen.reduce((most, n, i) => Math.max(most, leap(n, i * 80)), 0);
    if (!wait) {
      const p = centreIn(ctx.root, from);
      spray(p.x, p.y, 34);
    }
    ctx.refresh();
    land(all, levels, wait);
  };

  /** The takings of a rank still folded, side by side. */
  const tiles = (rewards: Reward[], tier: number): HTMLElement => {
    const box = el('span', 'rd-tiles');
    for (const x of rewards) {
      const t = rewardTile(x, tier);
      const tile = el('span', 'rd-tile', `${rewardArt(x, tier)}<b>${t.short}</b>`);
      tile.style.setProperty('--hue', t.hue);
      tile.title = t.label;
      tile.setAttribute('aria-label', rewardLabel(x));
      box.appendChild(tile);
    }
    return box;
  };

  const chips = (unlocks: Unlock[]): string =>
    unlocks.map((u) => `<span class="rd-unlock is-${u.key}">${u.icon}<span>${u.text}</span></span>`).join('');

  /** One level: its prizes on a plinth, and beside them what they are and how to have them. */
  const stop = (level: number, side: number, info: LevelRoadInfo, tier: number, credit: number): HTMLElement => {
    const max = info.maxLevel ?? B.ARTISAN_MAX;
    const reached = level <= info.level;
    const claimable = info.claimable.includes(level);
    const claimed = info.claimed.includes(level);
    const extra = stopOf(info, level);
    const big = bigAt(level, credit, extra);
    // whoever claimed the level before this version has only the later prize left to take
    const pays: Prize[] = claimed ? [] : levelRewards(level).map((x) => ({ x, name: prizeName(x, tier) }));
    if (extra) {
      const [thing, ...rest] = stopRewards(extra, extra.ready).reverse();
      pays.unshift({ x: stopThing(extra), name: extra.name }, ...rest.map((x) => ({ x, name: prizeName(x, tier) })));
      if (!extra.ready) pays.push({ x: thing!, name: `${prizeName(thing!, tier)} now, the ${THING[extra.what]} follows` });
    } else if (claimed) pays.push(...levelRewards(level).map((x) => ({ x, name: prizeName(x, tier) })));
    const rewards = pays.map((p) => p.x);
    const cls = [
      'rd-lvl', side ? 'is-right' : 'is-left', big && 'is-big', reached && 'is-reached', claimable && 'is-claimable',
      claimed && !claimable && 'is-claimed', level === info.level && 'is-now', level === info.level + 1 && 'is-next', level === max && 'is-last',
    ].filter(Boolean).join(' ');
    const li = el('li', cls);
    li.dataset.level = String(level);
    if (level === info.level) li.dataset.focus = '';
    const main = rewards[0];
    li.style.setProperty('--hue', big?.hue ?? (main ? rewardTile(main, tier).hue : '#ffc93c'));
    const art = main ? rewardArt(main, tier) : trophyIcon();
    const sides = rewards.slice(1, 3).map((x, i) => `<span class="rd-side${i ? ' is-2' : ''}">${rewardArt(x, tier)}</span>`).join('');
    const stand = el('span', 'rd-stand',
      `<span class="rd-prize">${claimable || (big && !claimed) ? '<i class="rd-rays"></i>' : ''}<i class="rd-halo"></i>` +
        `<span class="rd-art">${art}</span>${sides}</span><span class="rd-plinth"><b>${level}</b></span>`);
    const note = el('div', 'rd-note');
    if (main) {
      note.appendChild(el('b', 'rd-what', pays[0]!.name));
      if (pays.length > 1) note.appendChild(el('small', 'rd-more', pays.slice(1).map((p) => `+ ${p.name.replace(/^\+/, '')}`).join('<br>')));
    } else note.appendChild(el('b', 'rd-what', 'Your road starts here'));
    if (claimable) {
      note.appendChild(button('btn btn-gold can-buy rd-claim', 'Claim', `level-claim-${level}`, (ev) => claim(level, ev.currentTarget as Element)));
    } else if (claimed) note.appendChild(el('span', 'rd-state is-done', `${checkIcon()}<small>Claimed</small>`));
    else if (!reached) {
      // a skill point comes with every level: only what is rarer gets a sign
      const signs = unlocksAt(level, credit).filter((u) => u.key !== 'skill');
      if (signs.length) note.appendChild(el('div', 'rd-unlocks', chips(signs)));
      const far = level - info.level;
      note.appendChild(el('span', 'rd-state', `${lockIcon()}<small>${far === 1 ? 'Next level' : `${far} levels to go`}</small>`));
    }
    li.append(stand, note);
    return li;
  };

  /** The stretch of road a rank covers: paved in gold as far as you have come. */
  const stretch = (from: number, to: number, info: LevelRoadInfo, tier: number, credit: number, topped: boolean): HTMLElement => {
    const path = el('div', 'rd-path');
    const list = el('ol', 'rd-levels');
    const spots: Spot[] = [{ x: 50, y: 0 }];
    let y = 0;
    for (let level = from; level <= to; level++) {
      const side = level % 2 ? 0 : 1;
      const tall = bigAt(level, credit, stopOf(info, level)) ? BIG_STEP : STEP;
      const row = stop(level, side, info, tier, credit);
      row.style.height = `${tall}px`;
      row.style.setProperty('--i', String(level - from));
      list.appendChild(row);
      spots.push({ x: SIDES[side]!, y: y + tall - 32 });
      y += tall;
    }
    // standing on a rank's last level you need road left to stand on
    const height = y + (info.level === to && !topped ? 80 : 26);
    spots.push({ x: 50, y: height });
    const legs = spots.slice(1).map((s, i) => curve(spots[i]!, s));

    // leg i ends at level from + i, so the leg you are walking is the one after your level's stop
    const walked = info.level - from + 1;
    let lit: Curve[] = [];
    let me: Spot | null = null;
    if (walked >= legs.length) lit = legs;
    else if (walked > 0) {
      const part = topped ? 0 : Math.min(1, info.xp / Math.max(1, info.xpNeeded));
      const leg = cut(legs[walked]!, 0.47 + 0.33 * part);
      lit = [...legs.slice(0, walked), leg];
      me = leg[3];
    }
    const full = trace(legs);
    path.innerHTML =
      `<svg class="rd-way" viewBox="0 0 100 ${height}" preserveAspectRatio="none" aria-hidden="true" style="height:${height}px">` +
      `<path class="w-edge" d="${full}"/><path class="w-bed" d="${full}"/>${lit.length ? `<path class="w-lit" d="${trace(lit)}"/><path class="w-shine" d="${trace(lit)}"/>` : ''}` +
      `<path class="w-dash" d="${full}"/></svg>`;
    path.appendChild(list);
    path.style.height = `${height}px`;
    if (me) {
      const mark = el('div', 'rd-me', `<span class="rd-me-pin"><i></i>${rankBadge(info.level, 'is-pin')}</span><small>You</small>`);
      mark.style.left = `${me.x}%`;
      mark.style.top = `${me.y}px`;
      mark.setAttribute('aria-hidden', 'true');
      path.appendChild(mark);
    }
    return path;
  };

  return {
    title: 'Level Road',
    icon: trophyIcon(),
    signature() {
      const i = engine.levelRoad();
      return [i.level, i.xp, i.claimed.length, i.claimable.join(), i.extras.filter((s) => s.paid).length, i.masteryStars ?? 0, engine.state().selectedTier].join('|');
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
      const land = spriteUrl('map/backdrop');
      if (land) root.style.setProperty('--rd-land', `url("${land}")`);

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
      root.appendChild(head);

      // ---- the road ----
      const scroller = el('div', 'scroller rd-road', '', 'level-road');
      scroller.dataset.scroll = '';
      scroller.setAttribute('aria-label', 'All ranks and their rewards');
      const chapters = el('ol', 'rd-chapters');

      const fill = (ch: HTMLElement, i: number, fresh: boolean): void => {
        if (ch.querySelector('.rd-path')) return;
        const path = stretch(...range(i, max), info, tier, credit, topped);
        setClass(path, 'is-unfolding', fresh);
        ch.appendChild(path);
      };

      const setOpen = (ch: HTMLElement, i: number, on: boolean, fresh: boolean): void => {
        if (on) {
          opened.add(i);
          fill(ch, i, fresh);
        } else {
          opened.delete(i);
          ch.querySelector('.rd-path')?.remove();
        }
        setClass(ch, 'is-open', on);
        ch.querySelector('.rd-ch-head')!.setAttribute('aria-expanded', String(on));
      };

      /** Bring one level to the middle of the road, opening its rank if need be. */
      const show = (level: number): void => {
        const i = ALL_RANKS.indexOf(rankAt(level));
        const ch = chapters.children[i] as HTMLElement;
        setOpen(ch, i, true, false);
        const row = ch.querySelector<HTMLElement>(`[data-level="${level}"]`);
        if (!row) return;
        const t = row.getBoundingClientRect();
        const s = scroller.getBoundingClientRect();
        scroller.scrollTo({
          top: scroller.scrollTop + t.top - s.top - Math.max(0, (s.height - t.height) / 2),
          behavior: reducedMotion() ? 'auto' : 'smooth',
        });
        pop(row.querySelector('.rd-stand') ?? row, 1.14, 620);
      };

      // ---- the next thing worth walking to, always in sight ----
      const big = topped ? null : nextBig(info, credit);
      if (big) {
        let last = info.level;
        while (last > 1 && !bigAt(last, credit, info.extras.find((s) => s.level === last))?.prime) last--;
        const done = (info.level - last + Math.min(1, info.xp / Math.max(1, info.xpNeeded))) / (big.level - last);
        const far = big.level - info.level;
        const strip = button('rd-aim',
          `<span class="rd-aim-art"><i></i>${big.icon}</span><span class="rd-aim-words"><small>Next big prize</small><b>${big.name}</b>` +
            `<span class="rd-aim-bar"><i style="transform:scaleX(${Math.max(0.03, Math.min(1, done)).toFixed(3)})"></i></span></span>` +
            `<span class="rd-aim-far"><b>${far}</b><small>${far === 1 ? 'level to go' : 'levels to go'}</small></span>`,
          'road-next-big', () => {
            ctx.sound.ui('tick');
            show(big.level);
          });
        strip.style.setProperty('--hue', big.hue);
        strip.setAttribute('aria-label', `Next big prize: ${big.name} at level ${big.level}, ${far} ${far === 1 ? 'level' : 'levels'} to go. Show it on the road.`);
        head.appendChild(strip);
      }
      const track = el('div', 'rd-track', ALL_RANKS.map((r, i) =>
        `<i class="${i < here ? 'is-past' : i === here ? 'is-here' : ''}" style="--hue:${r.hue}"></i>`).join(''));
      track.setAttribute('aria-hidden', 'true');
      head.appendChild(track);

      ALL_RANKS.forEach((r, i) => {
        const [from, to] = range(i, max);
        const waiting = info.claimable.filter((l) => l >= from && l <= to).length;
        const reached = info.level >= from;
        const state = i === here ? 'is-here' : reached ? 'is-done' : i === here + 1 ? 'is-next is-ahead' : 'is-ahead';
        const ch = el('li', `rd-ch ${state}${waiting ? ' has-prize' : ''}`);
        ch.style.setProperty('--hue', r.hue);
        ch.style.setProperty('--deep', r.deep);
        // each rank is a country further up the map
        ch.style.setProperty('--land', `${(100 - (i * 100) / (ALL_RANKS.length - 1)).toFixed(1)}%`);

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
        for (let l = from; l <= to; l++) {
          const extra = info.extras.find((s) => s.level === l);
          all.push(...levelRewards(l), ...(extra ? stopRewards(extra, extra.ready) : []));
        }
        const sum = el('div', 'rd-sum');
        if (all.length) sum.appendChild(tiles(mergeRewards(all), tier));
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
      foot.appendChild(button('btn btn-plate rd-jump', `${pinIcon()}<span>Jump to me</span>`, 'road-jump', () => show(info.level)));
      if (info.claimable.length) {
        const n = info.claimable.length;
        const all = button('btn btn-gold can-buy rd-all', `<span>${n > 1 ? 'Claim all' : 'Claim'}</span><i>${n}</i>`, 'level-claim-all', () => claimAll(all));
        foot.appendChild(all);
      } else {
        const extra = topped ? undefined : stopOf(info, info.level + 1);
        const gives = topped ? [] : [...(extra ? stopRewards(extra, extra.ready) : []), ...levelRewards(info.level + 1)].slice(0, 3);
        const next = el('div', 'rd-next-prize', `<span><small>${topped ? 'Road complete' : `Level ${info.level + 1} pays`}</small></span>`);
        if (gives.length) {
          next.querySelector('span')!.insertAdjacentHTML('beforeend', `<b>${gives.map((x) =>
            `<span>${rewardArt(x, tier)}${rewardTile(x, tier).short}</span>`).join('')}</b>`);
        }
        foot.appendChild(next);
      }
      root.appendChild(foot);
    },
  };
};
