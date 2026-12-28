/**
 * What is special about the waiting rock. A slim ribbon in the place plate's spot names it and says what it does,
 * then leaves; from there on a small sign on the rock's stand keeps it in mind. Neither takes input, and neither
 * covers the rock or the meter. Styles: tutorial.css.
 */
import { TRAITS } from '../data/traits';
import { ARMORED_MULT, STUDDED_GEMS_MAX, VOLATILE_WIN_MULT } from '../game/balance';
import { stageRects, type Stage } from '../shared/layout';
import type { RenderView, RockTrait } from '../shared/types';
import { traitIcon } from '../ui/icons';
import { stageBox } from '../ui/stageBox';
import { RULES } from '../game/placeRules';
import { ruleIcon } from '../render/fxPlaceRule';

const RULE: Record<RockTrait, string> = {
  studded: `Good hit: up to ${STUDDED_GEMS_MAX} gems`,
  volatile: `Faster! Perfect ×${VOLATILE_WIN_MULT}, Miss ×½`,
  armored: `2 hits, pays ×${ARMORED_MULT}`,
  twin: '2 crystals inside',
};

/** Seconds the ribbon stands: the rock lands in the first of them. */
const STAYS = 1.8;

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
  const sign = document.createElement('div');
  sign.className = 'trait-sign';
  sign.setAttribute('aria-hidden', 'true');
  let shown = '';
  let since = 0;
  let placed = '';

  const hideTag = (): void => {
    if (!node.isConnected) return;
    node.remove();
    root.removeAttribute('data-trait-up');
  };
  const hide = (): void => {
    hideTag();
    if (sign.isConnected) sign.remove();
    placed = '';
  };

  return {
    update(view, stage, told = false) {
      const own = view.geode.trait;
      const play = own ? null : view.rule?.id ?? null; // a place rule wears the same ribbon
      const trait = own ?? play;
      const waiting = (view.phase === 'IDLE' || view.phase === 'FEVER') && !view.recutOffer;
      if (!trait || !stage || !waiting) return hide();
      const broken = trait === 'armored' && view.geode.hitsDone > 0;
      const key = `${view.geode.id}|${broken}`;
      if (key !== shown) {
        shown = key;
        // (said again after a menu only if it had not been read)
        since = view.time;
        const icon = play ? ruleIcon(play) : traitIcon(own!);
        const hue = play ? RULES[play].hue : '';
        for (const n of [node, sign]) {
          n.dataset.trait = trait;
          n.style.setProperty('--hue', hue);
        }
        ico.innerHTML = icon;
        sign.innerHTML = icon;
        name.textContent = broken ? 'Armor broken!' : play ? RULES[play].name : TRAITS[own!].name;
        rule.textContent = broken ? 'One more hit opens it' : play ? RULES[play].line : RULE[own!];
        node.classList.remove('pop');
        void node.offsetWidth;
        node.classList.add('pop');
      }
      const age = view.time - since;
      const speaking = age >= 0 && age < STAYS && !(told && own);
      if (speaking && !node.isConnected) {
        root.appendChild(node);
        root.setAttribute('data-trait-up', '');
        placed = '';
      } else if (!speaking) hideTag();
      if (!speaking && !sign.isConnected) {
        root.appendChild(sign);
        placed = '';
      } else if (speaking && sign.isConnected) sign.remove();

      const at = stageBox(root);
      const where = `${at?.width ?? root.clientWidth}x${at?.height ?? root.clientHeight}`;
      if (where === placed) return;
      placed = where;
      const s = stage();
      const { ribbon } = stageRects(s);
      node.style.left = `${ribbon!.x + ribbon!.w / 2}px`;
      node.style.top = `${ribbon!.y}px`;
      // as wide as its words, and never wider than the stage
      node.style.minWidth = `${ribbon!.w}px`;
      node.style.maxWidth = `${root.clientWidth - 24}px`;
      sign.style.left = `${s.sign.x - s.sign.r}px`;
      sign.style.top = `${s.sign.y - s.sign.r}px`;
      sign.style.width = sign.style.height = `${s.sign.r * 2}px`;
    },
  };
}
