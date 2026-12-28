/** The choice after a great find: sell it or cut it again. It stands over the upgrade cards and CRACK (dock.ts). */
import { formatNum } from '../shared/theme';
import type { RenderView } from '../shared/types';
import { button, el, pop, setClass, type UiContext } from './dom';
import { coinIcon } from './icons';
import './recut.css';

/**
 * Sell or re-cut, and after a clean cut: bank it or cut again. The buttons say what each choice pays in
 * coins, never a multiplier to work out.
 */
export function createRecutPanel({ engine, sound }: UiContext): {
  node: HTMLElement;
  /** The offer to show, or null; `left` is the share of its time still to run. */
  update(view: RenderView, open: boolean): void;
} {
  const node = el('div', 'recut');
  const title = el('b', 'recut-title');
  const pips = el('div', 'recut-pips', '<i></i><i></i><i></i>');
  const pick = el('div', 'recut-pick');
  const row = el('div', 'recut-row');
  const take = button('btn btn-plate recut-btn recut-take', `<small></small><span>${coinIcon()}<b></b></span><small class="recut-note">for sure</small>`, 'recut-sell', () => {
    if (engine.view().recutStage?.canBank) engine.recutBank();
    else engine.sellOffer();
    sound.ui('claim');
  });
  const cut = button('btn recut-btn recut-cut', '<small></small><span>Win <b></b></span><small class="recut-note"></small>', 'recut-go', () => {
    engine.startRecut();
    sound.ui('tap');
  });
  const [takeWord, cutWord] = [take, cut].map((b) => b.querySelector('small')!) as [HTMLElement, HTMLElement];
  const [takeValue, winValue] = [take, cut].map((b) => b.querySelector('b')!) as [HTMLElement, HTMLElement];
  const keep = cut.querySelector<HTMLElement>('.recut-note')!;
  row.append(take, cut);
  // the title and the row of cuts stand over the buttons, which sit where the cards were
  const head = el('div', 'recut-head');
  head.append(title, pips);
  pick.append(head, row);
  // CRACK's place only holds the clock, so a tap in rhythm lands on nothing
  const foot = el('div', 'recut-foot', '<div class="recut-timer"><i></i></div><small></small>');
  const fill = foot.querySelector('i')!;
  const hint = foot.querySelector('small')!;
  node.append(pick, foot);
  node.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  let was = false;
  return {
    node,
    update(view, open) {
      const offer = view.recutOffer;
      const stage = view.recutStage;
      if (open !== was) {
        was = open;
        setClass(node, 'on', open);
        if (open && offer && stage) {
          const again = stage.canBank;
          setClass(node, 'is-again', again);
          title.textContent = again ? (stage.made > 1 ? 'Two clean cuts!' : 'Clean cut!') : 'A great find!';
          takeWord.textContent = again ? 'Bank it' : 'Sell now';
          cutWord.textContent = again ? 'Cut again' : 'Re-cut it';
          takeValue.textContent = formatNum(offer.value);
          winValue.textContent = formatNum(stage.win);
          keep.textContent = `or keep ${formatNum(stage.lose)}`;
          hint.textContent = again ? 'No pick? It banks when the bar runs out.' : 'No pick? It sells when the bar runs out.';
          [...pips.children].forEach((p, i) => {
            setClass(p as HTMLElement, 'done', i < stage.made);
            setClass(p as HTMLElement, 'next', i === stage.made);
          });
          pips.setAttribute('aria-label', `Cut ${stage.cut} of ${stage.maxCuts}`);
          pop(row, 1.08, 380);
        }
      }
      if (open && offer) fill.style.transform = `scaleX(${Math.max(0, offer.timeLeft / Math.max(0.1, offer.duration)).toFixed(3)})`;
    },
  };
}
