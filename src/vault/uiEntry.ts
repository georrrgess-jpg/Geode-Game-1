/** The Treasure Vault button on the right of the workbench, and the moment it first appears. */
import { TUTORIAL_DONE } from '../game/balance';
import { loadPack } from '../render/sprites';
import { animate, burst, button, centreIn, el, flyIcons, pop, setClass, setText, type UiContext } from '../ui/dom';
import { skinById, SKINS } from './catalog';
import { dayVein, primordialDay } from './scenes/_day';
import { DOOR } from './doorParts';
import { setSkinStars } from './skinFx';
import { starsOf } from './stars';
import { art, cardNode, dustImg, img, keyImg, keyUrl } from './uiArt';
import { SKIN_RARITY, type KeySource, type OpenResult } from './types';
import './vault.css';

const INTRO_TIP = 'vault-intro';
/** This many keys saved up light the dish once. */
const GLOW_AT = 5;
/** Where a key came from, over the line that says how many. (The first one has a card of its own; the chest, the daily gift and the Level Road have shown theirs.) */
const SOURCE: Partial<Record<KeySource, string>> = {
  cracks: 'Key from your cracks', boss: 'Key from the dig boss',
  crystal: 'Key from a crystal', shelf: 'Keys from a full shelf', wanted: 'The wanted crystal', titan: 'Keys from the Titan',
  radiant: 'Keys from a Radiant row', pass: 'Key from the pass', critter: 'Key from the mole', streak: 'Key from your streak',
};

/** The room, the desk and the door of the page, the room first: fetched while the button is only being looked at, so the page opens whole. */
const PAGE = ['vault-room9', 'vault-desk9', 'vault-door9', 'wardrobe-set'];
const ready: HTMLImageElement[] = [];
let pageAsked = false;
const fetchPage = (): void => {
  if (pageAsked) return;
  pageAsked = true;
  const go = (): void => void PAGE.reduce((before, pack) => before.then(() => loadPack(pack)), Promise.resolve())
    // unpacked one after the other while nobody waits; the browser may let go of them again when it needs the room
    .then(async () => {
      for (const name of ['room9_front', 'room9_back', ...Object.values(DOOR).map((part) => part.art)]) {
        if (!art(name)) continue;
        const pic = img(art(name), '');
        ready.push(pic);
        await pic.decode().catch(() => {});
      }
    });
  if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 1500 });
  else window.setTimeout(go, 400);
};

const rarest = (): void => void loadPack('scene-primordial');

export interface VaultEntry {
  node: HTMLElement;
  /** The unlock card is on screen. */
  readonly introOpen: boolean;
  /** Keys were paid: they fly to the button as soon as nothing is in the way. */
  paid(amount: number, source?: KeySource): void;
  /** `clear`: nothing covers the bench. `calm`: and nothing is happening on it either. */
  update(clear: boolean, calm: boolean): void;
  closeIntro(): void;
  reset(): void;
}

/**
 * What the last opening held, for a player who never saw it end (the page was closed or reloaded).
 * The finds are already theirs; this only says which they are.
 */
export function foundCard(finds: OpenResult[], actions: { ok(): void; see?(): void }): HTMLElement {
  const card = el('div', 'vi', '', 'vault-found');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-label', 'What your last opening held');
  card.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  card.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return;
    ev.stopPropagation();
    actions.ok();
  }, true);
  const panel = el('div', 'vi-card');
  const list = el('ul', finds.length > 1 ? 'vi-finds is-many' : 'vi-finds');
  for (const find of finds) {
    const skin = skinById(find.skinId);
    if (!skin) continue;
    const row = el('li', `r-${find.rarity.toLowerCase()}`, `<span><b></b><small>${SKIN_RARITY[find.rarity].label}</small><em>${find.duplicate ? `${dustImg()}+${find.dust.toLocaleString('en-US')} dust` : 'NEW'}</em></span>`);
    row.querySelector('b')!.textContent = skin.name;
    row.prepend(cardNode(el('i'), skin, false, true));
    list.appendChild(row);
  }
  const buttons = el('div', 'vi-buttons');
  if (actions.see) buttons.appendChild(button('vi-later', 'See the vault', 'vault-found-see', actions.see));
  buttons.appendChild(button('vi-go', 'Lovely', 'vault-found-ok', actions.ok));
  panel.append(
    el('h2', '', finds.length > 1 ? `Your ${finds.length} finds are safe` : 'Your find is safe'),
    el('p', '', 'The vault was closed before you could see it. Here is what it held.'),
    list,
    buttons,
  );
  card.appendChild(panel);
  return card;
}

export function createVaultEntry(
  ui: UiContext, layers: { fx: HTMLElement; screen: HTMLElement }, hooks: { open(): void; said(amount: number, from: string): void },
): VaultEntry {
  const { engine, sound, root } = ui;
  const node = button(
    'vault-btn',
    `<i class="vb-warm"></i><span class="vb-face"><img class="vb-ico" alt="" src="${art('icon')}"></span><span class="vb-keys">${keyImg()}<b data-testid="vault-btn-keys">0</b></span>`,
    'vault-btn',
    () => {
      closeFound(false);
      closeIntro();
      // the pictures of the usual openings come while the page is being looked at
      void Promise.all(['vault-room9', 'vault-desk9', 'vault-door9', 'vault-roll', 'scene-common', 'scene-rare', 'scene-epic'].map(loadPack))
        // the rarest scene is the heaviest: it comes when all that is likely has come and the page has nothing to do
        .then(() => (typeof requestIdleCallback === 'function' ? requestIdleCallback(rarest, { timeout: 4000 }) : window.setTimeout(rarest, 2500)));
      hooks.open();
    },
  );
  node.hidden = true;
  const badge = node.querySelector<HTMLElement>('.vb-keys')!;
  const count = badge.querySelector<HTMLElement>('b')!;

  let pending = 0;
  let from: KeySource | null = null;
  let shown = -1;
  /** When the last keys were won: the coins of the same blow go first. */
  let due = 0;
  /** Keys in flight, and until when the badge says how many came. */
  let flying = 0;
  let said = 0;
  let intro: HTMLElement | null = null;
  let found: HTMLElement | null = null;
  let fire: HTMLElement | null = null;

  function closeFound(seen: boolean): void {
    const card = found;
    if (!card) return;
    found = null;
    if (seen) engine.vault.acknowledge();
    ui.lock('vault-intro', false);
    card.remove();
  }

  function showFound(finds: OpenResult[]): void {
    found = foundCard(finds, {
      ok: () => {
        sound.ui('close');
        closeFound(true);
      },
      see: () => {
        closeFound(true);
        hooks.open();
      },
    });
    layers.screen.appendChild(found);
    ui.lock('vault-intro', true);
    sound.ui('claim');
    found.querySelector<HTMLElement>('.vi-go')?.focus({ preventScroll: true });
  }

  function closeIntro(): void {
    closeFound(true);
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
    picture.appendChild(img(keyUrl(), 'vi-key')); // one, as many as are given
    panel.append(
      picture,
      el('h2', '', 'The Treasure Vault is open!'),
      el('p', '', `New hammer skins to win, from Common to <b>${SKINS.some((s) => s.rarity === 'PRIMORDIAL') ? 'Primordial' : 'Celestial'}</b>. Keys come from playing. ${keys > 1 ? `Your ${keys} keys open it.` : 'Here is your first one.'}`),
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
    // the key comes to the lock tip first, then turns in it
    const key = panel.querySelector('.vi-key');
    if (key) {
      animate(key, [
        { transform: 'translate(70px, -52px) rotate(0deg)', opacity: 0, easing: 'cubic-bezier(.3,0,.4,1)' },
        { transform: 'none', opacity: 1, offset: 0.55, easing: 'cubic-bezier(.4,0,.2,1)' },
        { transform: 'rotate(26deg)', opacity: 1 },
      ], { duration: 950, delay: 300, fill: 'backwards' });
    }
    card.querySelector<HTMLElement>('.vi-go')?.focus({ preventScroll: true });
  }

  /** Keys hop from the bench into the button, whose own badge says how many came. */
  function arrive(amount: number): void {
    const to = centreIn(root, badge);
    // from beside the rock, on the button's own side, so they never cross the find
    flyIcons(layers.fx, { x: to.x - root.clientWidth * 0.12, y: to.y + root.clientHeight * 0.2 }, to, keyImg(), Math.min(5, amount));
    flying += amount;
    window.setTimeout(() => {
      flying = Math.max(0, flying - amount);
      if (!node.isConnected || node.hidden) return;
      said = performance.now() + 900;
      shown = -1;
      setText(count, `+${amount}`);
      pop(badge, 1.45, 420);
      pop(node, 1.12, 420);
      burst(layers.fx, to.x, to.y, ['#FFD23F', '#FFF4DC', '#2CC4B0'], 12, 44);
      sound.ui('vaultKey'); // as it lands, not as it takes off
    }, 430);
    const words = from ? SOURCE[from] : undefined;
    from = null;
    if (words) hooks.said(amount, words);
  }

  return {
    node,
    get introOpen() {
      return !!intro || !!found;
    },
    paid(amount, source) {
      pending += amount;
      if (source) from = source;
      due = performance.now() + 1900;
    },
    update(clear, calm) {
      const s = engine.state();
      setSkinStars(s.vault.worn ? starsOf(s.vault.worn, s.vault.owned[s.vault.worn] ?? 0) : 0);
      const unlocked = s.tutorial >= TUTORIAL_DONE;
      if (node.hidden === unlocked) node.hidden = !unlocked;
      if (unlocked) fetchPage();
      if (!unlocked) return;
      const keys = Math.max(0, s.vault.keys - pending - flying);
      if (keys !== shown && performance.now() >= said) {
        shown = keys;
        setText(count, keys > 99 ? '99+' : String(keys));
        setClass(node, 'is-ready', keys > 0);
        setClass(node, 'is-rich', keys >= GLOW_AT);
        node.setAttribute('aria-label', `Treasure Vault, ${keys} ${keys === 1 ? 'key' : 'keys'}`);
      }
      // a vein of fire for the rest of the day on which a Primordial was found
      if (primordialDay() !== !!fire) fire = fire ? (fire.remove(), null) : node.querySelector('.vb-face')!.appendChild(dayVein());
      // the button may not have come yet, or be landing right now
      const waiting = !!node.closest('.is-staged:not(.show-vault), [data-arriving="vault"]');
      if (calm && s.vault.gifted && !intro && !s.tips.includes(INTRO_TIP) && !waiting) {
        pending = 0;
        showIntro(s.vault.keys);
      }
      if (calm && !intro && !found && s.vault.unseen.length) showFound(s.vault.unseen);
      if (clear && !waiting && pending > 0 && performance.now() >= due && !intro && !found) {
        arrive(pending);
        pending = 0;
      }
    },
    closeIntro,
    reset() {
      pending = flying = said = 0;
      closeFound(false);
      closeIntro();
    },
  };
}
