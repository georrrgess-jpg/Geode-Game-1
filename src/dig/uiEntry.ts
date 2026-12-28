/** The Deep Dig button on the workbench: lanterns ready, the next one filling, or still locked. */
import { burst, button, centreIn, el, pop, setClass, setText, type UiContext } from '../ui/dom';
import { lanternIcon, lockIcon } from '../ui/icons';
import { TUTORIAL_DONE } from '../game/balance';
import { waitingCounts } from '../game/waiting';
import './dig.css';
import { DIG_UNLOCK_CRACKS } from './data';

export interface DigEntry {
  node: HTMLElement;
  update(): void;
}

export function createDigEntry(
  ui: UiContext, fxLayer: HTMLElement,
  hooks: { open(): void; news(title: string, text: string): void },
): DigEntry {
  const { engine, sound, root } = ui;
  const node = button(
    'dg-entry',
    `<span class="dg-entry-ring"><span class="dg-entry-ico">${lanternIcon()}</span><span class="dg-entry-lock">${lockIcon()}</span><b class="dg-entry-count"></b></span><small></small><i class="dot" hidden></i>`,
    'dig-btn',
    () => {
      const v = engine.dig.view();
      if (v.unlocked) return hooks.open();
      sound.ui('denied');
      pop(node, 1.12);
      hooks.news('Deep Dig is locked', v.unlockHint);
    },
  );
  const ring = node.querySelector<HTMLElement>('.dg-entry-ring')!;
  const count = el('b');
  const countNode = node.querySelector<HTMLElement>('.dg-entry-count')!;
  countNode.replaceChildren(count);
  const label = node.querySelector('small')!;
  const dot = node.querySelector<HTMLElement>('.dot')!;

  let key = '';
  let lanterns = -1;
  let locked: boolean | null = null;

  return {
    node,
    update() {
      const s = engine.state();
      const d = s.dig;
      const unlocked = s.totalCracks >= DIG_UNLOCK_CRACKS;
      const running = !!d.run && d.run.phase !== 'over';
      const lit = waitingCounts(s).lanterns;
      // A newcomer learns the bench first; after that the dish is there whenever a dig can be made or finished.
      node.hidden = s.tutorial < TUTORIAL_DONE || !unlocked || !(running || lit > 0);
      const next = `${unlocked}|${d.lanterns}|${unlocked ? d.charge : s.totalCracks}|${running}|${d.runs}`;
      if (next === key) return;
      key = next;
      const v = engine.dig.view();
      setClass(node, 'is-locked', !unlocked);
      setClass(node, 'is-ready', unlocked && (running || v.save.lanterns > 0));
      setClass(node, 'is-new', unlocked && d.runs === 0);
      const fill = !unlocked ? s.totalCracks / DIG_UNLOCK_CRACKS
        : d.lanterns >= v.maxLanterns ? 1 : d.charge / v.needCharge;
      ring.style.setProperty('--p', Math.min(1, fill).toFixed(3));
      setText(count, String(lit));
      countNode.hidden = lit < 2;
      setText(label, 'Deep Dig');
      dot.hidden = !running;
      dot.textContent = running ? '!' : '';
      node.setAttribute('aria-label', unlocked
        ? `Deep Dig, ${d.lanterns} ${d.lanterns === 1 ? 'lantern' : 'lanterns'}${running ? ', a dig is waiting' : ''}`
        : v.unlockHint);

      const opened = locked === true && unlocked;
      const gained = lanterns >= 0 && d.lanterns > lanterns && unlocked;
      if (opened || gained) {
        pop(node, 1.35, 700);
        const at = centreIn(root, ring);
        burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#FF9A1E'], 20, 70);
        sound.ui('reward');
        if (opened) hooks.news('The Deep Dig is open!', 'Tap the lantern to head down');
      }
      lanterns = d.lanterns;
      locked = !unlocked;
    },
  };
}
