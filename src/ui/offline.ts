/** Offline earnings: a bouncing treasure chest that bursts open on claim. */
import { formatNum } from '../shared/theme';
import { paintChest } from './art';
import { animate, button, centreIn, el, flyIcons, type UiContext } from './dom';
import { coinIcon } from './icons';

export interface OfflineModal {
  show(coins: number): void;
  close(): void;
  readonly open: boolean;
}

export function createOfflineModal(
  layer: HTMLElement, fxLayer: HTMLElement, ui: UiContext, coinTarget: () => Element,
): OfflineModal {
  let node: HTMLElement | null = null;
  let stop: (() => void) | null = null;

  const close = (): void => {
    if (!node) return;
    const leaving = node;
    const dispose = stop;
    node = null;
    stop = null;
    leaving.querySelectorAll('[data-testid]').forEach((n) => n.removeAttribute('data-testid'));
    leaving.removeAttribute('data-testid');
    leaving.classList.add('leaving');
    window.setTimeout(() => {
      dispose?.();
      leaving.remove();
    }, 220);
    ui.lock('offline', false);
  };

  return {
    close,
    get open() {
      return node !== null;
    },
    show(coins) {
      if (node) return;
      node = el('div', 'modal-layer', '', 'offline-modal');
      node.setAttribute('role', 'dialog');
      node.setAttribute('aria-modal', 'true');
      node.setAttribute('aria-label', 'Offline earnings');
      node.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      const card = el('div', 'modal-card');
      card.appendChild(el('div', 'ribbon', 'Welcome back'));
      const chest = el('canvas', 'chest');
      let openAt: number | null = null;
      let age = 0;
      stop = ui.art.add(chest, (ctx, _time, w, h, a) => {
        age = a;
        paintChest(ctx, w, h, { age: a, since: openAt === null ? -1 : a - openAt, shake: null, fountain: true });
      });
      card.appendChild(chest);
      card.appendChild(el('p', 'modal-line', 'Your buddy kept cracking while you were away.'));
      const amount = el('div', 'offline-amount', `${coinIcon()}<b>${formatNum(0)}</b>`);
      card.appendChild(amount);
      const value = amount.querySelector('b')!;
      const started = performance.now();
      const count = (): void => {
        const k = Math.min(1, (performance.now() - started) / 900);
        value.textContent = formatNum(coins * (1 - Math.pow(1 - k, 3)));
        if (k < 1 && value.isConnected) requestAnimationFrame(count);
        else value.textContent = formatNum(coins);
      };
      requestAnimationFrame(count);

      const claim = button('btn btn-green claim-offline', 'Claim coins', 'offline-claim', () => {
        if (claim.disabled) return;
        claim.disabled = true;
        openAt = age;
        const from = centreIn(ui.root, chest);
        ui.sound.ui('claim');
        ui.lock('offline', false);
        ui.engine.claimOffline();
        flyIcons(fxLayer, from, centreIn(ui.root, coinTarget()), coinIcon(), 10);
        window.setTimeout(close, 700);
      });
      card.appendChild(claim);
      node.appendChild(card);
      layer.appendChild(node);
      ui.lock('offline', true);
      ui.sound.ui('open');
      claim.focus({ preventScroll: true });
      animate(
        card,
        [
          { transform: 'scale(0.5) translateY(60px)', opacity: 0 },
          { transform: 'scale(1.05)', opacity: 1, offset: 0.65 },
          { transform: 'scale(1)', opacity: 1 },
        ],
        { duration: 420, easing: 'ease-out' },
      );
    },
  };
}
