/** The choice after a great find: sell it or cut it again. It stands over the upgrade cards and CRACK (dock.ts). */
import type { RecutDialState } from '../game/dialState';
import { formatNum } from '../shared/theme';
import type { RenderView } from '../shared/types';
import { button, el, pop, setClass, type UiContext } from './dom';
import { coinIcon, crystalsIcon } from './icons';
import './recut.css';

/**
 * Two buttons, each a verb and what it pays, and one line that says what a miss leaves. After a clean cut
 * the same two: bank it, or cut once more. It also tells the dock when the blade has been stopped, so
 * that the button goes grey with the tap.
 */
export function createRecutPanel({ engine, sound, root }: UiContext): {
  node: HTMLElement;
  /** The offer to show, or null; `left` is the share of its time still to run. */
  update(view: RenderView, open: boolean): void;
} {
  const node = el('div', 'recut');
  const title = el('b', 'recut-title');
  const pips = el('div', 'recut-pips', '<i></i><i></i><i></i>');
  const pick = el('div', 'recut-pick');
  const row = el('div', 'recut-row');
  const take = button('btn btn-gold recut-btn recut-take', `<i>${coinIcon()}</i><span></span>`, 'recut-sell', () => {
    if (engine.view().recutStage?.canBank) engine.recutBank();
    else engine.sellOffer(); // the coins ring by themselves
  });
  const cut = button('btn btn-green recut-btn recut-cut', `<i>${crystalsIcon()}</i><span></span>`, 'recut-go', () => {
    engine.startRecut();
    sound.ui('tap');
  });
  const [takeText, cutText] = [take, cut].map((b) => b.querySelector('span')!) as [HTMLElement, HTMLElement];
  const risk = el('p', 'recut-risk');
  row.append(take, cut);
  // the title and the row of cuts stand over the buttons, which sit where the cards were
  const head = el('div', 'recut-head');
  head.append(title, pips);
  pick.append(head, row, risk);
  // CRACK's place only holds the clock, so a tap in rhythm lands on nothing
  const foot = el('div', 'recut-foot', '<div class="recut-timer"><i></i></div><small></small>');
  const fill = foot.querySelector('i')!;
  const hint = foot.querySelector('small')!;
  node.append(pick, foot);
  node.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  let was = false;
  let spinning = false;
  let settled = false;
  let early = false;
  /** The offer whose chime has been heard: a line of the stage may put the panel away and bring it back. */
  let rung: unknown = null;
  return {
    node,
    update(view, open) {
      const offer = view.recutOffer;
      const stage = view.recutStage;
      const dial = view.recut as RecutDialState | null;
      const spin = dial !== null && !open;
      const done = spin && dial.result !== null;
      // CRACK stays grey until a tap can hit
      const soon = spin && !done && !dial.armed;
      if (soon !== early) {
        early = soon;
        node.parentElement?.toggleAttribute('data-cut-early', soon);
      }
      if (spin !== spinning || done !== settled) {
        spinning = spin;
        settled = done;
        const dock = node.parentElement;
        dock?.toggleAttribute('data-cutting', spin);
        // CRACK alone takes a tap or a key now; `inert` also holds for the buttons inside, which switch themselves on (.pressable)
        dock?.querySelectorAll<HTMLElement>(':scope > :is(.cards, .navbar)').forEach((n) => { n.inert = spin; });
        // nor does the top bar open a page over the wheel; the settings stay as a way out
        root.querySelectorAll<HTMLElement>('.topbar > :not([data-testid="settings-btn"])').forEach((n) => { n.inert = spin; });
        dock?.toggleAttribute('data-cut-done', done);
      }
      if (open !== was) {
        was = open;
        setClass(node, 'on', open);
        if (open && offer && stage) {
          const again = stage.canBank;
          const first = !!offer.waits;
          if (offer !== rung && !again) sound.ui('recutOffer');
          rung = offer;
          setClass(node, 'is-first', first);
          title.textContent = again ? (stage.made > 1 ? 'Two clean cuts' : 'One clean cut') : 'A great find!';
          takeText.textContent = `${again ? 'Bank' : 'Sell'} ${formatNum(offer.value)}`;
          cutText.textContent = `Cut: win ${formatNum(stage.win)}`;
          risk.textContent = stage.free ? 'First cut: nothing to lose' : `A miss pays ${formatNum(stage.lose)}`;
          setClass(risk, 'is-free', stage.free);
          hint.textContent = first ? 'Hit the green to win. Nothing to lose.' : again ? 'No pick? It banks when the bar runs out.' : 'No pick? It sells when the bar runs out.';
          [...pips.children].forEach((p, i) => {
            setClass(p as HTMLElement, 'done', i < stage.made);
            setClass(p as HTMLElement, 'next', i === stage.made);
          });
          pips.setAttribute('aria-label', `Cut ${stage.cut} of ${stage.maxCuts}`);
          pop(row, 1.04, 280);
        }
      }
      if (open && offer) fill.style.transform = `scaleX(${Math.max(0, offer.timeLeft / Math.max(0.1, offer.duration)).toFixed(3)})`;
    },
  };
}
