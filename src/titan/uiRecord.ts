/** Best times on screen: the little stop watch of a mark, and the row that names a time and the next one to beat. */
import { animate, burst, el, pop, reducedMotion } from '../ui/dom';
import { clockText, limitText, type Mark, MARK_NAMES, markLimit, markOf } from './records';
import type { DuelPaid, TitanRank } from './types';

/** A stop watch in the metal of its mark; an empty dark one without. */
export const watchIcon = (mark: Mark): string =>
  `<svg class="tr-watch m${mark}" viewBox="0 0 32 36" aria-hidden="true"><path class="tr-knob" d="M12.500 1.500h7v4h-7zM25 6.500l3.500 3.500-2.500 2.500-3.500-3.500z"/><circle class="tr-rim" cx="16" cy="20" r="14"/><circle class="tr-face" cx="16" cy="20" r="9.200"/><path class="tr-hand" d="M16 20V13.500M16 20l4 2.500"/></svg>`;

/** "Gold under 0:46": the next mark up, or nothing above gold. */
function nextMark(tier: number, stage: TitanRank, mark: Mark): string {
  if (mark === 3) return '';
  const up = (mark + 1) as 1 | 2 | 3;
  return `${MARK_NAMES[up]} at ${limitText(markLimit(tier, stage, up))}`;
}

function row(mark: Mark, big: string, small: string, aim: string): HTMLElement {
  const node = el('div', `tr-row m${mark}`, `<i>${watchIcon(mark)}</i><span><b></b><small></small></span><em></em>`, 'titan-record');
  node.querySelector('b')!.textContent = big;
  node.querySelector('small')!.textContent = small;
  node.querySelector('em')!.textContent = aim;
  return node;
}

/** On the page before a duel. */
export function bestRow(tier: number, stage: TitanRank, time: number): HTMLElement {
  const mark = markOf(tier, stage, time);
  if (!time) return row(0, 'No time yet', 'Win a full run', nextMark(tier, stage, 0));
  return row(mark, clockText(time), mark ? `${MARK_NAMES[mark]}, your best` : 'Your best', nextMark(tier, stage, mark));
}

/** On the card after one: what the clock said, and whether it is a record. */
export function resultRow(tier: number, stage: TitanRank, r: NonNullable<DuelPaid['record']>): HTMLElement {
  const best = markOf(tier, stage, r.isBest ? r.time : r.before);
  const small = !r.before ? 'Your first time' : r.isBest ? `New best, ${((r.before - r.time) / 10).toFixed(1)} s faster` : `Best: ${clockText(r.before)}`;
  const node = row(r.mark, clockText(r.time), r.mark ? `${MARK_NAMES[r.mark]}. ${small}` : small, nextMark(tier, stage, best));
  node.classList.toggle('is-best', r.isBest && r.before > 0);
  node.setAttribute('data-best', String(r.isBest));
  return node;
}

/** A record is worth a moment of its own: the watch jumps, and a new mark throws sparks. */
export function cheer(node: HTMLElement, r: NonNullable<DuelPaid['record']>, layer: HTMLElement, box: { left: number; top: number }): void {
  const icon = node.querySelector('i')!;
  pop(icon, 1.35, 460);
  if (reducedMotion()) return;
  animate(node, [{ transform: 'none' }, { transform: 'scale(1.045)', offset: 0.3 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
  const at = icon.getBoundingClientRect();
  const hue = ['#fff6d8', '#e79a5c', '#dbe8f4', '#ffc53f'][r.mark]!;
  burst(layer, at.left - box.left + at.width / 2, at.top - box.top + at.height / 2, [hue, '#fff6d8'], 8 + r.mark * 4, 40 + r.mark * 10);
}
