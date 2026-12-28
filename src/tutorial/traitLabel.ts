/**
 * The name plate of a special rock: what it is and what its trait does, for as long as it
 * waits on the bench. It sits in the stage's news band, in place of the place plate, so it
 * covers neither the rock nor the meter. Takes no input. Styles: tutorial.css.
 */
import { TRAITS } from '../data/traits';
import { ARMORED_MULT, STUDDED_GEMS_MAX, VOLATILE_WIN_MULT } from '../game/balance';
import type { Stage } from '../shared/layout';
import type { RenderView, RockTrait } from '../shared/types';
import { traitIcon } from '../ui/icons';
import { RULES } from '../game/placeRules';
import { ruleIcon } from '../render/fxPlaceRule';

const RULE: Record<RockTrait, string> = {
  studded: `Good hit: up to ${STUDDED_GEMS_MAX} gems`,
  volatile: `Faster! Perfect ×${VOLATILE_WIN_MULT}, Miss ×½`,
  armored: `2 hits, pays ×${ARMORED_MULT}`,
  twin: '2 crystals inside',
};

export interface TraitLabel {
  /** `stage` is null while something covers the bench. `told`: a tip says it for this rock, and one voice is enough. */
  update(view: RenderView, stage: (() => Stage) | null, told?: boolean): void;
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
    root.removeAttribute('data-trait-up');
    shown = placed = '';
  };

  return {
    update(view, stage, told = false) {
      const own = view.geode.trait;
      const play = own ? null : view.rule?.id ?? null; // a place rule wears the same plate
      const trait = own ?? play;
      const waiting = (view.phase === 'IDLE' || view.phase === 'FEVER') && !view.recutOffer;
      if (!trait || !stage || !waiting || (told && own)) return hide();
      const broken = trait === 'armored' && view.geode.hitsDone > 0;
      const key = `${view.geode.id}|${broken}`;
      if (!node.isConnected) {
        root.appendChild(node);
        root.setAttribute('data-trait-up', '');
      }
      if (key !== shown) {
        shown = key;
        placed = '';
        node.dataset.trait = trait;
        ico.innerHTML = play ? ruleIcon(play) : traitIcon(own!);
        node.style.setProperty('--hue', play ? RULES[play].hue : '');
        name.textContent = broken ? 'Armor broken!' : play ? RULES[play].name : TRAITS[own!].name;
        rule.textContent = broken ? 'One more hit opens it' : play ? RULES[play].line : RULE[own!];
        node.classList.remove('pop');
        void node.offsetWidth;
        node.classList.add('pop');
      }
      const where = `${root.clientWidth}x${root.clientHeight}`;
      if (where === placed) return;
      placed = where;
      const s = stage();
      const { news } = s;
      node.style.maxWidth = `${news.w}px`;
      node.style.left = `${news.x + news.w / 2}px`;
      node.style.top = `${Math.round(news.y + Math.max(0, (news.h - node.offsetHeight) / 2))}px`;
    },
  };
}
