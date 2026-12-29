/**
 * What the hammer room puts on over itself: the question before dust is spent, the forging of a crafted skin, and the
 * opening of a skin seen once more. The shows are the Vault's own (vault/uiOpening.ts); here they only get a place to stand.
 */
import { skinById } from '../vault/catalog';
import { CRAFT_COST, SKIN_RARITY } from '../vault/types';
import { cardNode, dustImg, rarityClass } from '../vault/uiArt';
import { openingsIn, playOpening, replayOpening, type Opening } from '../vault/uiOpening';
import { animate, button, el, type UiContext } from './dom';

export interface ArmoryShow {
  /** Ask, and then forge it. `after` runs once the player is back in the room. */
  craft(id: string, after: () => void): void;
  replay(id: string): void;
  close(): void;
}

export function createArmoryShow(ui: UiContext, page: () => HTMLElement): ArmoryShow {
  const { engine, sound } = ui;
  let host: HTMLElement | null = null;
  let opening: Opening | null = null;
  let ask: { node: HTMLElement; no(): void } | null = null;

  // Escape belongs to what lies on top, not to the page under it
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key !== 'Escape') return;
    ev.stopImmediatePropagation();
    if (opening) opening.escape();
    else ask?.no();
  };
  const listen = (): void => {
    window.removeEventListener('keydown', onKey, true);
    if (opening || ask) window.addEventListener('keydown', onKey, true);
  };

  function closeAsk(): void {
    ask?.node.remove();
    ask = null;
    listen();
  }

  function raise(): HTMLElement {
    // the styles of an opening belong to the vault's screen: it stands in one of its own
    host = el('div', 'vault-screen ar-show is-opening');
    host.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    (ui.root.querySelector('.layer-vault') ?? ui.root).append(host);
    ui.lock('armory-show', true);
    return host;
  }
  function lower(): void {
    opening = null;
    host?.remove();
    host = null;
    openingsIn(null);
    ui.lock('armory-show', false);
    listen();
  }

  async function forge(id: string, after: () => void): Promise<void> {
    const skin = skinById(id);
    if (opening || !skin || !engine.vault.craft(id)) return;
    sound.ui('forge');
    const show = playOpening(raise(), ui, [{ skinId: id, rarity: skin.rarity, duplicate: false, dust: 0 }], {
      forge: true, keys: () => 0, worn: () => engine.vault.view().worn, owned: (one) => engine.vault.view().owned[one] ?? 0,
    });
    opening = show;
    listen();
    const said = await show.done;
    if (opening !== show) return;
    show.close();
    lower();
    if (said.kind === 'wear' && engine.vault.wear(said.id)) sound.ui('skinEquip');
    after();
  }

  return {
    craft(id, after) {
      const skin = skinById(id);
      const v = engine.vault.view();
      if (!skin || ask || opening) return;
      const cost = CRAFT_COST[skin.rarity];
      const card = el('div', 'vi', '', 'vault-craft-ask');
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-modal', 'true');
      card.setAttribute('aria-label', `Craft ${skin.name}?`);
      const panel = el('div', 'vi-card');
      const no = (): void => {
        sound.ui('close');
        closeAsk();
      };
      const buttons = el('div', 'vi-buttons');
      buttons.append(
        button('vi-later', 'Not now', 'vault-craft-cancel', no),
        button('vi-go', `${dustImg()}<span>Craft it</span>`, 'vault-craft-confirm', () => {
          closeAsk();
          void forge(skin.id, after);
        }),
      );
      const head = el('h2');
      head.textContent = `Craft ${skin.name}?`;
      panel.append(
        cardNode(el('div', 'vi-craft-card'), skin, false, true), head,
        el('p', `vi-rar ${rarityClass(skin.rarity)}`, SKIN_RARITY[skin.rarity].label),
        el('p', '', `It costs <b>${cost.toLocaleString('en-US')} dust</b>. You will have <b>${(v.dust - cost).toLocaleString('en-US')}</b> left.`),
        buttons,
      );
      card.append(panel);
      page().append(card);
      ask = { node: card, no };
      listen();
      sound.ui('tap');
      animate(panel, [{ transform: 'scale(0.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.3,1.5,.5,1)' });
      card.querySelector<HTMLElement>('.vi-later')?.focus({ preventScroll: true });
    },
    replay(id) {
      if (opening) return;
      openingsIn(raise(), ui);
      const show = replayOpening(id);
      if (!show) return lower();
      opening = show;
      listen();
      void show.done.then(() => {
        if (opening === show) lower();
      });
    },
    close() {
      closeAsk();
      const show = opening;
      if (!show) return;
      opening = null;
      show.close();
      lower();
    },
  };
}
