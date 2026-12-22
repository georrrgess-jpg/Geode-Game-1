/** The Treasure Vault button on the right of the workbench, and the moment it first appears. */
import { TUTORIAL_DONE } from '../game/balance';
import { BANNER_TOP } from '../shared/layout';
import { animate, burst, button, centreIn, el, floatLabel, flyIcons, pop, setClass, setText, type UiContext } from '../ui/dom';
import { art, img, keyImg } from './uiArt';
import './vault.css';

const INTRO_TIP = 'vault-intro';

export interface VaultEntry {
  node: HTMLElement;
  /** The unlock card is on screen. */
  readonly introOpen: boolean;
  /** Keys were paid: they fly to the button as soon as nothing is in the way. */
  paid(amount: number): void;
  /** `clear`: nothing covers the bench. `calm`: and nothing is happening on it either. */
  update(clear: boolean, calm: boolean): void;
  closeIntro(): void;
  reset(): void;
}

export function createVaultEntry(
  ui: UiContext, layers: { fx: HTMLElement; screen: HTMLElement }, hooks: { open(): void },
): VaultEntry {
  const { engine, sound, root } = ui;
  const node = button(
    'vault-btn',
    `<span class="vb-face"><i class="vb-glow"></i><img class="vb-ico" alt="" src="${art('icon')}"></span><span class="vb-keys">${keyImg()}<b data-testid="vault-btn-keys">0</b></span><small>VAULT</small>`,
    'vault-btn',
    () => {
      closeIntro();
      hooks.open();
    },
  );
  node.style.top = `${BANNER_TOP}px`;
  node.hidden = true;
  const face = node.querySelector<HTMLElement>('.vb-face')!;
  const count = node.querySelector<HTMLElement>('.vb-keys b')!;

  let pending = 0;
  let shown = -1;
  let intro: HTMLElement | null = null;

  function closeIntro(): void {
    const card = intro;
    if (!card) return;
    intro = null;
    ui.lock('vault-intro', false);
    card.remove();
  }

  function showIntro(keys: number): void {
    engine.markTip(INTRO_TIP);
    const card = el('div', 'vi', '', 'vault-intro');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', 'The Treasure Vault is open');
    card.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    card.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      ev.stopPropagation();
      closeIntro();
    }, true);
    const panel = el('div', 'vi-card');
    const picture = el('div', 'vi-art');
    picture.append(el('i', 'vi-rays'), img(art('icon'), 'vi-ico'));
    for (let i = 0; i < 3; i++) picture.appendChild(img(art('key'), `vi-key k${i}`));
    panel.append(
      picture,
      el('h2', '', 'The Treasure Vault is open!'),
      el('p', '', 'New hammer skins to win, from Common all the way to <b>Celestial</b>. Keys come from playing. Here are your first ones.'),
      el('p', 'vi-count', `${keyImg()}<b>×${keys}</b>`),
      button('vi-go', 'Open the vault', 'vault-intro-open', () => {
        closeIntro();
        hooks.open();
      }),
      button('vi-later', 'Later', 'vault-intro-later', () => {
        sound.ui('close');
        closeIntro();
      }),
    );
    card.appendChild(panel);
    layers.screen.appendChild(card);
    intro = card;
    ui.lock('vault-intro', true);
    sound.ui('celebrate');
    animate(panel, [{ transform: 'scale(0.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.3,1.6,.5,1)' });
    panel.querySelectorAll('.vi-key').forEach((key, i) => {
      animate(key, [{ translate: '0 -90px', opacity: 0 }, { translate: '0 8px', opacity: 1, offset: 0.75 }, { translate: '0 0', opacity: 1 }], { duration: 520, delay: 260 + i * 150, fill: 'backwards', easing: 'ease-in' });
    });
    card.querySelector<HTMLElement>('.vi-go')?.focus({ preventScroll: true });
  }

  function arrive(amount: number): void {
    const to = centreIn(root, face);
    const from = { x: root.clientWidth / 2, y: root.clientHeight * 0.42 };
    flyIcons(layers.fx, from, to, keyImg(), Math.min(5, amount + 1));
    window.setTimeout(() => {
      if (!node.isConnected || node.hidden) return;
      pop(node, 1.3, 520);
      burst(layers.fx, to.x, to.y, ['#FFD23F', '#FFF4DC', '#2CC4B0'], 14, 52);
      floatLabel(layers.fx, to.x, to.y + 34, amount === 1 ? '+1 key' : `+${amount} keys`, 'vault');
    }, 420);
    sound.ui('claim');
  }

  return {
    node,
    get introOpen() {
      return !!intro;
    },
    paid(amount) {
      pending += amount;
    },
    update(clear, calm) {
      const s = engine.state();
      const unlocked = s.tutorial >= TUTORIAL_DONE;
      if (node.hidden === unlocked) node.hidden = !unlocked;
      if (!unlocked) return;
      const keys = s.vault.keys;
      if (keys !== shown) {
        shown = keys;
        setText(count, keys > 99 ? '99+' : String(keys));
        setClass(node, 'is-ready', keys > 0);
        node.setAttribute('aria-label', `Treasure Vault, ${keys} ${keys === 1 ? 'key' : 'keys'}`);
      }
      if (calm && s.vault.gifted && !intro && !s.tips.includes(INTRO_TIP)) {
        pending = 0;
        showIntro(keys);
      }
      if (clear && pending > 0 && !intro) {
        arrive(pending);
        pending = 0;
      }
    },
    closeIntro,
    reset() {
      pending = 0;
      closeIntro();
    },
  };
}
