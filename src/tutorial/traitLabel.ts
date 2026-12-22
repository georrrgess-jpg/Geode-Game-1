/**
 * The name plate of a special rock: what it is and what its trait does, for as long as it
 * waits on the bench. One line under the sweep meter. Takes no input. Styles: tutorial.css.
 */
import { TRAITS } from '../data/traits';
import { ARMORED_MULT, STUDDED_GEMS_MAX, VOLATILE_WIN_MULT } from '../game/balance';
import type { Stage } from '../shared/layout';
import type { RenderView, RockTrait } from '../shared/types';
import { traitIcon } from '../ui/icons';

const RULE: Record<RockTrait, string> = {
  studded: `Good hit: up to ${STUDDED_GEMS_MAX} gems`,
  volatile: `Faster! Perfect ×${VOLATILE_WIN_MULT}, Miss ×½`,
  armored: `2 hits, pays ×${ARMORED_MULT}`,
  twin: '2 crystals inside',
};

export interface TraitLabel {
  /** `stage` is null while something covers the bench. */
  update(view: RenderView, stage: (() => Stage) | null): void;
}

export function createTraitLabel(root: HTMLElement): TraitLabel {
  const node = document.createElement('div');
  node.className = 'trait-tag';
  node.dataset.testid = 'trait-label';
  node.setAttribute('role', 'status');
  node.innerHTML = '<span class="trait-ico"></span><span class="trait-text"><b></b><small></small></span>';
  const ico = node.querySelector<HTMLElement>('.trait-ico')!;
  const name = node.querySelector('b')!;
  const rule = node.querySelector('small')!;
  let shown = '';
  let placed = '';

  const hide = (): void => {
    if (!node.isConnected) return;
    node.remove();
    shown = placed = '';
  };

  return {
    update(view, stage) {
      const trait = view.geode.trait;
      const waiting = (view.phase === 'IDLE' || view.phase === 'FEVER') && !view.recutOffer;
      if (!trait || !stage || !waiting) return hide();
      const broken = trait === 'armored' && view.geode.hitsDone > 0;
      const key = `${view.geode.id}|${broken}`;
      if (!node.isConnected) root.appendChild(node);
      if (key !== shown) {
        shown = key;
        placed = '';
        node.dataset.trait = trait;
        ico.innerHTML = traitIcon(trait);
        name.textContent = broken ? 'Armor broken!' : TRAITS[trait].name;
        rule.textContent = broken ? 'One more hit opens it' : RULE[trait];
        node.classList.remove('pop');
        void node.offsetWidth;
        node.classList.add('pop');
      }
      const where = `${root.clientWidth}x${root.clientHeight}`;
      if (where === placed) return;
      placed = where;
      const s = stage();
      // in the strip under the meter, so it covers neither the rock nor the sweep
      const barFoot = s.bar.y + s.bar.h;
      const floor = s.y + s.h;
      node.classList.toggle('tight', floor - barFoot < 36);
      const height = node.offsetHeight;
      const top = Math.min(floor - height - 1, barFoot + Math.max(5, (floor - barFoot - height + 4) / 2));
      node.style.left = `${s.geode.x}px`;
      node.style.top = `${Math.round(top)}px`;
    },
  };
}
