/**
 * The hall of the Titans: who is restless today, all eight with their stages and stars, and what the stars
 * bring. It only shows and asks; the screen in ui.ts opens the cards and the fights.
 */
import { spriteImg } from '../ui/art';
import { getTier } from '../data/catalog';
import { formatNum } from '../shared/theme';
import { animate, burst, button as press, el, pop, setClass } from '../ui/dom';
import { chestIcon, coinIcon } from '../ui/icons';
import { button, page } from '../ui/kit';
import { RANKS, STAR_PRIZES, STARS_ALL, wakeAt } from './data';
import { clockText, MARK_NAMES, markOf, MARKS_ALL } from './records';
import { type StarKind, starBit } from './save';
import type { TitanEntry, TitanRank, TitanView } from './types';
import { lookOf } from './uiFight';
import { watchIcon } from './uiRecord';

export const ROMAN = ['', 'I', 'II', 'III'] as const;
export const FLAME = `<svg viewBox="0 0 28 34" aria-hidden="true"><path class="tt-glass" d="M8 6h12l3 5v14l-3 5H8l-3-5V11z"/><g class="tt-fire"><path d="M14 8c4 5 6 8 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 0 2 1 3 2 3 1-2 0-5 1-8z" fill="#f2560c"/><path d="M14 16c2 2 3 4 3 5.500a3 3 0 0 1-6 0c0-2 2-3 3-5.500z" fill="#fff6d0"/></g><path class="tt-frame" d="M10 2h8v4h-8zM7 30h14v3H7zM5 11h18M5 25h18"/></svg><u></u>`;
export const STAR = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2.500l4.200 8.700 9.500 1.300-6.900 6.600 1.700 9.500L16 24l-8.500 4.600 1.700-9.500-6.900-6.600 9.500-1.300z"/></svg>';
const KINDS: readonly StarKind[] = ['win', 'flames', 'clean'];

export interface HallHooks {
  view(): TitanView;
  /** Open the card of one that is awake. */
  open(tier: number): void;
  takeChest(): boolean;
  close(): void;
  /** Something was tapped that cannot be had yet. */
  denied(): void;
}

const short = (name: string): string => name.replace(/^The /, '');
/** Cracks one that sleeps still asks for, in the words that fit its state. */
const wakes = (t: TitanEntry): string => {
  if (t.state === 'hidden') return `Wakes after ${wakeAt(t.tier)[0]} rocks at ${getTier(t.tier).place}`;
  return `Wakes after ${t.cracksToWake} more ${t.cracksToWake === 1 ? 'rock' : 'rocks'}`;
};

/** Both eyes of each head picture, in percent: left, right, how far down. */
const HEAD_EYES = [
  [41.7, 62.3, 49], [38.6, 61.4, 39.5], [42.5, 59.2, 41.7], [36.4, 62.7, 43.4], [37.7, 62.3, 38.6], [35.1, 61, 37.3], [37.7, 61, 41.2], [36.8, 63.2, 47.8],
] as const;

function headOf(tier: number, asleep: boolean): HTMLElement {
  const node = el('span', `th-head${asleep ? ' is-dark' : ''}`);
  node.style.setProperty('--light', lookOf(tier).light);
  node.style.setProperty('--hue', lookOf(tier).hue);
  node.append(spriteImg(`titan/head-${tier}`, 'th-pic'));
  if (asleep) {
    const [left, right, y] = HEAD_EYES[tier - 1]!;
    node.insertAdjacentHTML('beforeend', `<i class="th-eye" style="left:${left}%;top:${y}%"></i><i class="th-eye" style="left:${right}%;top:${y}%"></i>`);
  }
  return node;
}

function stagesOf(t: TitanEntry): string {
  const col = (r: TitanRank): string => {
    const stars = KINDS.map((k) => `<i class="${t.stars & starBit(r, k) ? 'is-won' : ''}">${STAR}</i>`).join('');
    return `<span class="th-stage r${r}${t.rank >= r ? ' is-won' : t.fights === r ? ' is-ready' : ''}"><b>${ROMAN[r]}</b><span>${stars}</span></span>`;
  };
  return `<span class="th-stages">${RANKS.map(col).join('')}</span>`;
}

/** Its best times, hung from the frame of its picture: one watch for each stage. Only once there is one to show. */
function watchesOf(t: TitanEntry): string {
  if (!t.times.some((n) => n > 0)) return '';
  return `<span class="th-watches">${RANKS.map((r) => watchIcon(markOf(t.tier, r, t.times[r - 1]!))).join('')}</span>`;
}
const timesOf = (t: TitanEntry): string => RANKS.filter((r) => t.times[r - 1]! > 0).map((r) => {
  const mark = markOf(t.tier, r, t.times[r - 1]!);
  return `, stage ${r} in ${clockText(t.times[r - 1]!)}${mark ? ` (${MARK_NAMES[mark]})` : ''}`;
}).join('');

export function hallPage(hooks: HallHooks): HTMLElement {
  const body = el('div', 'sheet-body th-body');
  const card = page({ title: 'Titans', body, testid: 'titan-hall', cls: 'th-page', onClose: hooks.close });
  // a picture that cannot be had leaves two eyes in the dark, never a broken frame
  body.addEventListener('error', (ev) => {
    if (ev.target instanceof HTMLImageElement) ev.target.replaceWith(el('span', 'th-eyes', '<i></i><i></i>'));
  }, true);
  // over the body: a burst on the page itself would fly behind the prize bar
  const sparks = el('div', 'th-sparks');
  card.el.append(sparks);
  const count = card.el.querySelector<HTMLElement>('.wallet')!;
  count.hidden = false;
  count.setAttribute('data-testid', 'titan-star-count');

  const restlessRow = (v: TitanView): HTMLElement => {
    const { restless } = v;
    const row = el('section', 'th-restless', '', 'titan-restless');
    const words = el('div', 'th-words', '<small></small><b></b><p></p>');
    const [over, name, line] = [...words.children] as HTMLElement[];
    if (!restless) {
      const next = v.titans.filter((t) => t.state !== 'hidden').sort((a, b) => a.cracksToWake - b.cracksToWake)[0] ?? v.titans[0]!;
      over!.textContent = 'All asleep';
      name!.textContent = short(next.def.name);
      line!.textContent = wakes(next);
      row.append(headOf(next.tier, true), words);
      return row;
    }
    const t = v.titans[restless.tier - 1]!;
    row.classList.toggle('is-calm', restless.done);
    over!.textContent = restless.done ? 'Calm again' : 'Restless today';
    name!.textContent = short(t.def.name);
    if (restless.done) line!.textContent = 'Another one stirs tomorrow';
    else line!.innerHTML = `<span>Beat it for</span> <span>${coinIcon()}${formatNum(restless.coins)}</span>`;
    row.append(headOf(t.tier, false), words);
    if (!restless.done) row.append(button({ kind: 'go', label: 'Fight', testid: 'titan-restless-go', onClick: () => hooks.open(t.tier) }));
    return row;
  };

  const cardOf = (t: TitanEntry, v: TitanView): HTMLElement => {
    const asleep = t.fights === null;
    const fresh = !asleep && t.fights === t.nextRank;
    const b = press(`th-card${asleep ? ' is-asleep' : ''}${fresh ? ' is-fresh' : ''}`, `<b class="th-name">${short(t.def.name)}</b>`, `titan-card-${t.tier}`, () => {
      if (!asleep) return hooks.open(t.tier);
      hooks.denied();
      animate(b, [{ transform: 'none' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 180 });
    });
    const line = el('span', 'th-row');
    const words = asleep ? `<span class="th-sleeps">${wakes(t)}</span>` : stagesOf(t);
    const head = headOf(t.tier, asleep);
    head.insertAdjacentHTML('beforeend', watchesOf(t));
    line.append(head, el('span', 'th-side', words));
    b.append(line);
    b.setAttribute('aria-disabled', String(asleep));
    b.setAttribute('aria-label', asleep ? `${t.def.name}. ${wakes(t)}` : `${t.def.name}, ${t.rank} of 3 stages won${fresh ? `, stage ${t.fights} is ready` : ''}${timesOf(t)}`);
    if (v.stars >= STAR_PRIZES[1]) b.classList.add('has-frame');
    return b;
  };

  /** After the last star: the best times, which nobody is ever quite done with. */
  const recordRow = (v: TitanView): HTMLElement => {
    const [bronze, silver, gold] = v.marks;
    const row = el('section', 'th-prizes is-records', '', 'titan-records');
    row.append(el('span', 'th-track', `<i style="transform:translateX(${(((bronze + silver + gold) / (3 * MARKS_ALL)) * 100 - 100).toFixed(1)}%)"></i>`));
    const list = el('div', 'th-marks');
    ([[1, bronze], [2, silver], [3, gold]] as const).forEach(([mark, n]) => {
      list.append(el('span', `th-mark is-got${n >= MARKS_ALL ? ' is-all' : ''}`, `<i>${watchIcon(mark)}</i><span><b>${MARK_NAMES[mark]}</b><small>${n} of ${MARKS_ALL}</small></span>`));
    });
    row.append(list);
    return row;
  };

  const prizeRow = (v: TitanView): HTMLElement => {
    const row = el('section', 'th-prizes', '', 'titan-star-prizes');
    // thirds of the bar, one for each prize
    const share = Math.min(1, v.stars / STARS_ALL);
    row.append(el('span', 'th-track', `<i style="transform:translateX(${(share * 100 - 100).toFixed(1)}%)"></i>`));
    const list = el('div', 'th-marks');
    const PICS = [chestIcon(), `<span class="th-frame">${STAR}</span>`, `<span class="tt-flame is-eight">${FLAME}</span>`];
    const NAMES = ['Chest', 'Frames', 'Lantern'];
    STAR_PRIZES.forEach((at, i) => {
      const got = v.stars >= at;
      const waits = i === 0 && v.chestWaits;
      const inner = `<i>${PICS[i]}</i><span><b>${NAMES[i]}</b><small>${waits ? 'Take it' : got ? 'Yours' : `${at} stars`}</small></span>`;
      if (!waits) {
        list.append(el('span', `th-mark${got ? ' is-got' : ''}`, inner));
        return;
      }
      const take = press('th-mark is-got is-waiting', inner, 'titan-star-chest', () => {
        const at = take.getBoundingClientRect();
        const own = card.el.getBoundingClientRect();
        if (!hooks.takeChest()) return;
        draw();
        const icon = body.querySelector('.th-mark > i'); // the chest is the first of the three
        if (icon) pop(icon, 1.3, 420);
        burst(sparks, at.left - own.left + at.width / 2, at.top - own.top + at.height / 2, ['#ffc53f', '#fff6d8'], 14, 60);
      });
      list.append(take);
    });
    row.append(list);
    return row;
  };

  const draw = (): void => {
    const v = hooks.view();
    count.innerHTML = `<span class="th-count">${STAR}</span><span>${v.stars} of ${STARS_ALL} stars</span>`;
    const grid = el('div', 'th-grid');
    setClass(card.el, 'is-golden', v.marks[2] >= MARKS_ALL);
    // what a second win over any of them is worth, in one place for all
    const { coins, left } = v.replay;
    const pays = v.titans.some((t) => t.rank > 0) ? el('p', 'th-pays', left > 0
      ? `<span>Any won stage again:</span> <span>${coinIcon()}${formatNum(coins)},</span> <span>${left} more today</span>`
      : 'Coins again tomorrow. Records count today', 'titan-replay') : null;
    grid.append(...v.titans.map((t) => cardOf(t, v)));
    body.replaceChildren(restlessRow(v), ...(pays ? [pays] : []), grid, v.stars >= STARS_ALL && !v.chestWaits ? recordRow(v) : prizeRow(v));
  };
  draw();
  return card.el;
}
