/**
 * The Treasure Vault: a page with two tabs. "Open" spends keys (openPage.ts), "My skins" finds, tries and uses
 * skins (skinsPage.ts). This file holds the page itself, the cards that ask, and the openings put on over it.
 */
import { animate, button, el, reducedMotion, shake, type UiContext } from '../ui/dom';
import { crossIcon } from '../ui/icons';
import { skinById } from './catalog';
import { createOpenPage } from './openPage';
import { createSkinsPage, type SkinsPage } from './skinsPage';
import { art, cardNode, dustImg, keyImg, rarityClass } from './uiArt';
import { foundCard } from './uiEntry';
import { openingsIn, playOpening, replayOpening, type After, type Opening } from './uiOpening';
import { CRAFT_COST, SKIN_RARITIES, SKIN_RARITY, type OpenResult, type SkinRarity } from './types';
import './vault.css';

export interface VaultScreen {
  readonly open: boolean;
  /** An opening or a forging is on screen. */
  readonly busy: boolean;
  show(): void;
  hide(): void;
  escape(): void;
  /** The vault's numbers changed under the screen. */
  refresh(): void;
}

const tierOf = (r: SkinRarity): number => SKIN_RARITIES.indexOf(r);

type Tab = 'open' | 'skins';

/** After this an opening has faded in and covers what lies under it. */
const FADED_MS = 260;

export function createVaultScreen(layer: HTMLElement, ui: UiContext): VaultScreen {
  const { engine, sound } = ui;
  let screen: HTMLElement | null = null;
  let opening: Opening | null = null;
  let skins: SkinsPage | null = null;
  let turn: (tab: Tab, quiet?: boolean) => void = () => undefined;
  let paint: () => void = () => undefined;
  let say: (text: string) => void = () => undefined;
  let sayTimer = 0;
  /** A card over the showroom: the craft question, or finds not yet seen. Escape answers it. */
  let ask: { node: HTMLElement; close(): void } | null = null;

  function closeAsk(): void {
    const card = ask;
    ask = null;
    card?.node.remove();
  }

  /** Dust is precious: say what it buys and what is left, and only then spend it. */
  function confirmCraft(id: string): void {
    const skin = skinById(id);
    const v = engine.vault.view();
    if (!screen || !skin || ask) return;
    const cost = CRAFT_COST[skin.rarity];
    const card = el('div', 'vi', '', 'vault-craft-ask');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', `Craft ${skin.name}?`);
    const panel = el('div', 'vi-card');
    const face = cardNode(el('div', 'vi-craft-card'), skin, false, true);
    const no = (): void => {
      sound.ui('close');
      closeAsk();
    };
    const buttons = el('div', 'vi-buttons');
    buttons.append(
      button('vi-later', 'Not now', 'vault-craft-cancel', no),
      button('vi-go', `${dustImg()}<span>Craft it</span>`, 'vault-craft-confirm', () => {
        closeAsk();
        void forge(skin.id);
      }),
    );
    panel.append(
      face,
      el('h2', '', `Craft ${skin.name}?`),
      el('p', `vi-rar ${rarityClass(skin.rarity)}`, SKIN_RARITY[skin.rarity].label),
      el('p', '', `It costs <b>${cost.toLocaleString('en-US')} dust</b>. You will have <b>${(v.dust - cost).toLocaleString('en-US')}</b> left.`),
      buttons,
    );
    card.appendChild(panel);
    screen.appendChild(card);
    ask = { node: card, close: no };
    sound.ui('tap');
    animate(panel, [{ transform: 'scale(0.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.3,1.5,.5,1)' });
    card.querySelector<HTMLElement>('.vi-later')?.focus({ preventScroll: true });
  }

  /** A quiet card with facts: odds, or how to get keys. */
  function facts(title: string, body: HTMLElement, testid: string): void {
    if (!screen || ask) return;
    const from = document.activeElement;
    const card = el('div', 'vi', '', testid);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', title);
    const panel = el('div', 'vi-card is-facts');
    const shut = (): void => {
      sound.ui('close');
      closeAsk();
      if (from instanceof HTMLElement) from.focus({ preventScroll: true });
    };
    const head = el('h2');
    head.textContent = title;
    const ok = button('vi-go', 'Got it', `${testid}-ok`, shut);
    panel.append(head, body, ok);
    card.appendChild(panel);
    card.addEventListener('click', (ev) => {
      if (ev.target === card) shut();
    });
    screen.appendChild(card);
    ask = { node: card, close: shut };
    sound.ui('open');
    animate(panel, [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
    ok.focus({ preventScroll: true });
  }

  function build(): HTMLElement {
    const node = el('div', 'vault-screen', '', 'vault-screen');
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-modal', 'true');
    node.setAttribute('aria-label', 'Vault');
    node.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    node.style.setProperty('--room', `url(${art('room')})`);
    // caught on the way down: a focused button keeps its own key presses from reaching the window
    node.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      ev.stopPropagation();
      api.escape();
    }, true);

    const close = button('vs-close', `<span aria-hidden="true">${crossIcon()}</span>`, 'vault-close', () => {
      sound.ui('close');
      api.hide();
    });
    close.setAttribute('aria-label', 'Close the vault');
    const head = el('header', 'vs-head');
    const keys = el('span', 'vs-pill is-keys', `${keyImg()}<b data-testid="vault-keys">0</b>`);
    const dust = el('span', 'vs-pill is-dust', `${dustImg()}<b data-testid="vault-dust">0</b>`);
    head.append(el('h1', '', 'Vault'), dust, keys, close);

    const door = createOpenPage(ui, {
      open: (count, from) => void start(count, from), ask: facts,
      place: (tier) => {
        api.hide();
        ui.root.dispatchEvent(new CustomEvent('go-place', { detail: tier }));
      },
    });
    const cabinet = createSkinsPage(ui, {
      craft: confirmCraft,
      replay: (id) => void replay(id),
      say: (text) => say(text),
    });
    skins = cabinet;

    const tabs = el('div', 'page-tabs vs-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.style.setProperty('--n', '2');
    const mark = el('i', 'page-tabs-mark');
    const press = (tab: Tab) => (): void => {
      if (node.dataset.tab === tab) return;
      sound.ui('tabTick');
      turn(tab);
    };
    const tabOpen = button('page-tab', '<span>Open</span>', 'vault-tab-open', press('open'));
    const tabSkins = button('page-tab', '<span>My skins</span>', 'vault-tab-skins', press('skins'));
    for (const b of [tabOpen, tabSkins]) b.setAttribute('role', 'tab');
    tabs.append(tabOpen, tabSkins, mark);
    const body = el('div', 'vs-body');
    body.append(door.node, cabinet.node);
    const note = el('p', 'vs-say', '', 'vault-note');
    note.setAttribute('role', 'status');
    node.append(head, tabs, body, note);

    // what was said belongs to the last tap: the next one takes it away, before it may say something itself
    node.addEventListener('click', () => {
      if (!note.textContent) return;
      window.clearTimeout(sayTimer);
      note.textContent = '';
    }, true);
    say = (text) => {
      note.textContent = text;
      window.clearTimeout(sayTimer);
      sayTimer = window.setTimeout(() => (note.textContent = ''), 2800);
      animate(note, [{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 180 });
    };
    turn = (tab, quiet = false) => {
      const was = node.dataset.tab;
      node.dataset.tab = tab;
      for (const [b, id] of [[tabOpen, 'open'], [tabSkins, 'skins']] as const) {
        b.setAttribute('aria-selected', String(id === tab));
        b.classList.toggle('is-active', id === tab);
      }
      mark.style.transform = `translateX(${tab === 'skins' ? 100 : 0}%)`;
      if (tab === 'skins') {
        if (was !== 'skins') cabinet.enter();
      } else cabinet.leave();
      paint();
      if (!quiet && was !== tab && !reducedMotion()) {
        animate(tab === 'skins' ? cabinet.node : door.node, [{ transform: `translateX(${tab === 'skins' ? 26 : -26}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
      }
    };
    paint = () => {
      const v = engine.vault.view();
      keys.querySelector('b')!.textContent = String(v.keys);
      dust.querySelector('b')!.textContent = v.dust.toLocaleString('en-US');
      if (node.dataset.tab === 'skins') cabinet.paint(v);
      else door.paint(v);
    };
    return node;
  }

  async function start(count: 1 | 10, from: HTMLElement): Promise<void> {
    if (opening) return;
    const have = engine.vault.view().keys;
    if (have < count) {
      sound.ui('denied');
      shake(from);
      const more = count - have;
      say(`${more} more ${more === 1 ? 'key' : 'keys'} needed. Crack geodes to earn them.`);
      return;
    }
    await run(count);
  }

  /** The opening of a skin already owned, for the joy of it. */
  async function replay(id: string): Promise<void> {
    if (opening || !screen) return;
    const show = replayOpening(id);
    if (!show) return;
    const host = screen;
    opening = show;
    host.classList.add('is-opening');
    await show.done;
    if (opening !== show) return;
    opening = null;
    host.classList.remove('is-opening');
    paint();
  }

  /** Put a show on over the showroom and wait for the player's choice; null if the vault was shut. */
  async function stageShow(results: OpenResult[], extra: { forge?: boolean; seen?(): void }): Promise<After | null> {
    const host = screen!;
    const own = playOpening(host, ui, results, {
      ...extra,
      keys: () => engine.vault.view().keys,
      worn: () => engine.vault.view().worn,
      owned: (id) => engine.vault.view().owned[id] ?? 0,
    });
    opening = own;
    window.setTimeout(() => {
      if (opening === own) host.classList.add('is-opening');
    }, 220);
    const after = await own.done;
    if (opening !== own) return null;
    opening = null;
    if (after.kind === 'again') {
      // the next show fades in over this one, so the page below is not seen in between
      own.node.inert = true;
      own.node.querySelectorAll('[data-testid]').forEach((n) => n.removeAttribute('data-testid'));
      own.node.removeAttribute('data-testid');
      window.setTimeout(() => own.close(), FADED_MS);
      return after;
    }
    host.classList.remove('is-opening');
    own.close();
    if (after.kind === 'wear' && engine.vault.wear(after.id)) sound.ui('skinEquip');
    return after;
  }

  function show(id: string): void {
    turn('skins', true);
    skins?.select(id);
  }

  /** Decide and save the result, then put on the show. */
  async function run(count: 1 | 10): Promise<void> {
    if (!screen || opening) return;
    const results: OpenResult[] | null = engine.vault.open(count);
    if (!results) return void screen.classList.remove('is-opening');
    const after = await stageShow(results, { seen: () => engine.vault.acknowledge() });
    if (!after) return;
    if (after.kind === 'again') {
      paint();
      await run(after.count);
      return;
    }
    // to the cabinet, where the best of them stands on the stage
    if (after.kind === 'wear') show(after.id);
    else {
      skins?.select(results.reduce((a, b) => (tierOf(b.rarity) > tierOf(a.rarity) ? b : a)).skinId);
      paint();
    }
  }

  /** Craft (saved at once), then forge it in front of the player. */
  async function forge(id: string): Promise<void> {
    const skin = skinById(id);
    if (!screen || opening || !skin || !engine.vault.craft(id)) return;
    sound.ui('forge');
    const after = await stageShow([{ skinId: id, rarity: skin.rarity, duplicate: false, dust: 0 }], { forge: true });
    if (after) show(id);
  }

  const api: VaultScreen = {
    get open() {
      return !!screen;
    },
    get busy() {
      return !!opening;
    },
    show() {
      if (screen) return;
      screen = build();
      layer.appendChild(screen);
      openingsIn(screen, ui);
      ui.lock('vault', true);
      turn(engine.vault.view().keys ? 'open' : 'skins', true);
      sound.ui('open');
      animate(screen, [{ opacity: 0, transform: 'translateY(30px) scale(0.98)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' });
      screen.querySelector<HTMLElement>('.vs-close')?.focus({ preventScroll: true });
      const unseen = engine.vault.view().unseen;
      if (unseen.length) {
        const ok = (): void => {
          engine.vault.acknowledge();
          closeAsk();
        };
        const card = foundCard(unseen, { ok });
        screen.appendChild(card);
        ask = { node: card, close: ok };
        card.querySelector<HTMLElement>('.vi-go')?.focus({ preventScroll: true });
      }
    },
    hide() {
      const node = screen;
      if (!node) return;
      opening?.close();
      opening = null;
      closeAsk();
      window.clearTimeout(sayTimer);
      skins?.dispose();
      skins = null;
      screen = null;
      openingsIn(null);
      ui.lock('vault', false);
      node.classList.add('leaving');
      node.inert = true;
      // whoever opens it again at once finds the new page, not the one that is fading
      node.querySelectorAll('[data-testid]').forEach((n) => n.removeAttribute('data-testid'));
      node.removeAttribute('data-testid');
      const fade = animate(node, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
      if (fade) fade.onfinish = () => node.remove();
      else node.remove();
    },
    escape() {
      if (opening) opening.escape();
      else if (ask) ask.close();
      else api.hide();
    },
    refresh() {
      if (screen && !opening) paint();
    },
  };
  return api;
}
