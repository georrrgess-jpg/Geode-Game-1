/**
 * The buddy capsule as a plate for the Vault's page: its picture in a ring of stones, one for every open it needs, and one
 * line that says how far it is. A tap on a full one opens it; before that it tells what it is. It keeps itself up to date
 * when paint() is called.
 *
 *   const capsule = createCapsuleBadge(ui);  page.append(capsule.node);  capsule.paint() after every opening
 */
import { spriteUrl } from '../render/sprites';
import { animate, button, pop, reducedMotion, setClass, setText, type UiContext } from '../ui/dom';
import { seeCapsule } from '../ui/celebrate';
import { warmCapsule } from './capsuleShow';
import './capsule.css';

export interface CapsuleBadge {
  /** 100% wide, 84 px high (72 on the smallest screens). */
  node: HTMLElement;
  paint(): void;
}

const RING = 44;

/** So many stones on a ring of radius 44 in a box of 100. */
function ring(need: number): string {
  const gap = need > 10 ? 5 : 9;
  const step = 360 / need;
  const at = (deg: number): string => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(50 + RING * Math.cos(a)).toFixed(2)} ${(50 + RING * Math.sin(a)).toFixed(2)}`;
  };
  return Array.from({ length: need }, (_, i) => `<path d="M${at(i * step + gap / 2)}A${RING} ${RING} 0 0 1 ${at((i + 1) * step - gap / 2)}"/>`).join('');
}

export function createCapsuleBadge(ui: UiContext): CapsuleBadge {
  const node = button('bcap', `<span class="bcap-pic"><i class="bcap-glow"></i><svg viewBox="0 0 100 100" aria-hidden="true"></svg><span class="bcap-box"><img class="bcap-base" alt=""><img class="bcap-lid" alt=""></span></span>
    <span class="bcap-words"><b>Buddy capsule</b><small></small></span><em></em>`, 'vault-capsule', () => {
    if (ui.engine.wardrobe.capsule().ready) {
      ui.sound.ui('open');
      return seeCapsule(paint);
    }
    ui.sound.ui('tap');
    pop(node.querySelector('.bcap-box')!, 1.1, 260);
  });
  const dots = node.querySelector('svg')!;
  const small = node.querySelector('small')!;
  const count = node.querySelector('em')!;
  const pics = ['base', 'lid'].map((n) => [node.querySelector<HTMLImageElement>(`.bcap-${n}`)!, `wardrobe/set_${n}`] as const);
  const dress = (): void => pics.forEach(([img, name]) => {
    const url = spriteUrl(name);
    img.style.visibility = url ? '' : 'hidden';
    if (url && img.src !== url) img.src = url;
  });
  dress();
  void warmCapsule().then(dress);
  let need = 0;
  let had = -1;
  let warmed = false;

  function paint(): void {
    const c = ui.engine.wardrobe.capsule();
    if (c.need !== need) {
      need = c.need;
      dots.innerHTML = ring(need);
      had = -1;
    }
    if (c.have !== had) {
      [...dots.children].forEach((p, i) => {
        setClass(p, 'is-on', i < c.have);
        // the stones that came in just now light up one after another
        if (had >= 0 && i >= had && i < c.have && !reducedMotion()) animate(p, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: (i - had) * 70, fill: 'backwards' });
      });
      had = c.have;
    }
    const left = c.need - c.have;
    setClass(node, 'is-ready', c.ready > 0);
    setText(small, c.ready ? (c.gems ? 'Full. Every look is yours, so it holds gems' : 'Full. Choose a new look')
      : `${left} more ${left === 1 ? 'open' : 'opens'} to ${c.gems ? '40 gems' : 'a new look'}`);
    setText(count, c.ready ? (c.ready > 1 ? `Open ${c.ready}` : 'Open') : `${c.have}/${c.need}`);
    node.setAttribute('aria-label', `Buddy capsule, ${c.have} of ${c.need}. ${small.textContent}`);
    if (c.ready && !warmed) {
      warmed = true;
      void warmCapsule(ui.engine.wardrobe.offer());
    }
  }
  paint();
  return { node, paint };
}
