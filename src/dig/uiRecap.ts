/** The end of a dig, in the reward frame: how deep, what the cart brought up, and down again. */
import { formatNum } from '../shared/theme';
import { button, el, pop, reducedMotion, animate, type UiContext } from '../ui/dom';
import { rewardFrame } from '../ui/frame';
import { coinIcon, gemIcon, lanternIcon } from '../ui/icons';
import { button as kitButton } from '../ui/kit';
import { digUrl, hammerUrl, moodOf, oreIcon } from './uiArt';
import type { DigHaul, DigView, GearId } from './types';

export interface DigTally {
  best: number; // the deepest floor before this run; -1 when the run was picked up after a reload
  bosses: number;
  relics: number; // found for the first time
  hammer: string; // a hammer won on the way
}

export interface RecapHooks {
  /** To the camp, and with a gear to that card. */
  camp(gear?: GearId): void;
  again(): void;
  later(ms: number, run: () => void): void;
  /** The plate of a new record has just struck: sparks around it. */
  record(plate: HTMLElement): void;
}

const many = (n: number, one: string, more = `${one}s`): string => `${formatNum(n)} ${n === 1 ? one : more}`;
/** Where each fallen rock lies, from the middle, and how wide it is. */
const RUBBLE: readonly (readonly [number, number])[] = [
  [-190, 96], [-120, 78], [120, 84], [185, 104], [-60, 92], [66, 88], [0, 104], [-155, 60], [150, 56], [-28, 60], [34, 62],
];
const haulWords = (h: DigHaul): string => [
  h.coins && many(h.coins, 'coin'), h.gems && many(h.gems, 'gem'), h.ore && `${formatNum(h.ore)} ore`,
].filter(Boolean).join(', ');

/** The one thing this run brings closest: the cheapest gear still to be had. */
function advice(v: DigView): { id: GearId; text: string } | null {
  const g = v.gear.filter((x) => x.cost !== null).sort((a, b) => a.cost! - b.cost!)[0];
  if (!g) return null;
  const need = g.cost! - v.save.ore;
  return { id: g.id, text: need > 0 ? `${formatNum(need)} more ore for the ${g.name}` : `Enough ore for the ${g.name}` };
}

export function renderRecap(ui: UiContext, v: DigView, tally: Readonly<DigTally>, milestone: string, on: RecapHooks): HTMLElement {
  const { engine, sound } = ui;
  const run = v.save.run!;
  const fell = run.outcome === 'collapsed';
  // a floor counts as reached once its stairs were found
  const best = v.save.bestFloor;
  const record = tally.best >= 0 && best > tally.best;

  // fallen on a floor beyond the record: two floor numbers would read as a mistake, so one is reached and the others are cleared
  const words = record ? (best < run.floor ? `New record: ${many(best, 'floor')} cleared` : 'New deepest floor!') : best >= run.floor ? `Best: floor ${best}` : best ? `Best: ${many(best, 'floor')} cleared` : 'No floor cleared yet';

  // ---- what came up, as things rather than as a list
  // banked: the cart at the mouth of the mine. A cave-in: down where it happened, on the rocks that fell
  const picture = el('div', 'dg-haulstage',
    `<img class="dg-haulback" src="${digUrl(fell ? `wall-${moodOf(run.floor).key}` : 'camp')}" alt="" draggable="false">${fell ? `<span class="dg-rubble">${RUBBLE.map(([x, size], i) =>
      `<img src="${digUrl(`${moodOf(run.floor).key}_fall${i % 3}`)}" alt="" style="--x:${x};--s:${size}">`).join('')}</span>` : ''}`);
  const row = el('div', 'dg-landed');
  picture.appendChild(row);
  const things: [string, string, number][] = [['coins', coinIcon(), run.haul.coins], ['gems', gemIcon(), run.haul.gems], ['ore', oreIcon(), run.haul.ore]];
  const landed = things.filter(([, , n]) => n > 0);
  // what was saved from the rocks is the news of a cave-in
  if (fell && landed.length) row.appendChild(el('p', 'dg-kept', 'You kept'));
  landed.forEach(([cls, art, n], i) => row.appendChild(el('span', `dg-thing is-${cls}${i ? '' : ' is-main'}`, `<i>${art}</i><b>${formatNum(n)}</b>`)));
  if (!landed.length) row.appendChild(el('p', 'dg-nothing', 'The cart came up empty'));

  const plate = el('p', `rf-line dg-bestline${record ? ' is-record' : ''}`, words);
  const lines: (string | Node)[] = [plate];
  if (milestone) {
    lines.push(el('p', 'rf-line dg-wonline', `${tally.hammer ? `<img class="ico" alt="" src="${hammerUrl(engine.state(), tally.hammer)}">` : ''}<span>Won: ${milestone}</span>`));
  }
  const lost = haulWords(run.lost ?? { coins: 0, gems: 0, ore: 0 });
  if (fell && lost) lines.push(el('p', 'rf-line dg-lostline', `Left below: ${lost}`, 'dig-lost'));
  const tip = advice(v);
  if (tip) lines.push(button('dg-advice', `<span>${tip.text}</span>`, 'dig-advice', () => on.camp(tip.id)));

  const camp = kitButton({ kind: v.save.lanterns > 0 ? 'quiet' : 'go', label: 'Camp', testid: 'dig-camp', onClick: () => on.camp() });
  const again = kitButton({ kind: 'go', label: 'Dig again', price: `${lanternIcon()}1`, testid: 'dig-again', onClick: on.again });
  again.setAttribute('aria-label', 'Dig again for 1 lantern');
  const frame = rewardFrame({
    kicker: fell ? 'Cave-in' : 'Banked', title: `${fell ? 'Reached floor' : 'Floor'} ${run.floor}`, picture, lines,
    buttons: v.save.lanterns > 0 ? [again, camp] : [camp], cls: `dg-end${fell ? ' is-fallen' : ''}`, testid: 'dig-summary',
  });

  // ---- each lands in turn and its number runs up
  if (!reducedMotion()) {
    const nodes = row.querySelectorAll<HTMLElement>('.dg-thing');
    landed.forEach(([cls, , n], i) => {
      const thing = nodes[i]!;
      const label = thing.querySelector('b')!;
      const at = 240 + i * 190;
      animate(thing, [
        { transform: 'translateY(-70px) scale(0.8)', opacity: 0 }, { transform: 'translateY(0) scale(1.08, 0.88)', opacity: 1, offset: 0.62 },
        { transform: 'translateY(-7px) scale(0.98, 1.03)', offset: 0.8 }, { transform: 'none', opacity: 1 },
      ], { duration: 420, delay: at, easing: 'ease-in', fill: 'backwards' });
      label.textContent = '0';
      const steps = Math.min(10, n);
      for (let k = 1; k <= steps; k++) {
        on.later(at + 270 + (k / steps) * 260, () => {
          label.textContent = formatNum(Math.round((n * k) / steps));
          if (k === 1) sound.ui(cls === 'coins' ? 'reward' : 'claim');
          else if (k % 3 === 0) sound.ui('countUp');
          if (k === steps) pop(thing, 1.1, 240);
        });
      }
    });
    if (record) {
      // the last word of the run, once the numbers stand
      const at = 420 + landed.length * 190;
      animate(plate, [
        { transform: 'scale(2.4)', opacity: 0 }, { transform: 'scale(0.9)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 },
      ], { duration: 300, delay: at, easing: 'ease-in', fill: 'backwards' });
      on.later(at + 210, () => on.record(plate));
    }
  }
  return frame.el;
}
