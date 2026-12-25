/**
 * The Treasure Vault showroom: the worn skin large and alive, the keys, the guarantees and odds in
 * plain sight, the whole collection, and how keys are earned. Also the unlock moment.
 */
import { getCrystal, getTier } from '../data/catalog';
import { spriteUrl } from '../render/sprites';
import { animate, button, el, pop, shake, type UiContext } from '../ui/dom';
import { skinById, SKINS } from './catalog';
import { MAX_STARS, STAR_LOOK, starLine, starsOf } from './stars';
import { art, cardNode, dustImg, img, keyImg, paintSkin, rarityClass, starRow } from './uiArt';
import { foundCard } from './uiEntry';
import { playOpening, type After, type Opening } from './uiOpening';
import {
  CRACKS_PER_KEY, CRAFT_COST, KEY_REWARD, PITY, SKIN_RARITIES, SKIN_RARITY,
  type OpenResult, type SkinRarity, type VaultView,
} from './types';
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

const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#2b1a14" stroke-width="5.400"/><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#fff4d8" stroke-width="2.400"/><rect x="4" y="10.500" width="16" height="11" rx="3" fill="#ffc52e" stroke="#2b1a14" stroke-width="1.800"/><path d="M12 14.500v3" stroke="#2b1a14" stroke-width="2.200" stroke-linecap="round"/></svg>';

const pct = (r: SkinRarity): string => `${+(SKIN_RARITY[r].odds * 100).toFixed(1)}%`;

const tierOf = (r: SkinRarity): number => SKIN_RARITIES.indexOf(r);

const EARN: Array<[number, string]> = [
  [KEY_REWARD.cracks, `every ${CRACKS_PER_KEY} geodes you crack`],
  [KEY_REWARD.rank, 'every artisan level'],
  [KEY_REWARD.chest, 'every geode chest'],
  [KEY_REWARD.daily, 'every daily reward'],
  [KEY_REWARD.boss, 'every Deep Dig boss'],
  [KEY_REWARD.crystal, 'a new Epic or Mythic crystal'],
  [KEY_REWARD.shelf, 'a full shelf'],
  [KEY_REWARD.wanted, "today's wanted crystal"],
];

export function createVaultScreen(layer: HTMLElement, ui: UiContext): VaultScreen {
  const { engine, sound } = ui;
  let screen: HTMLElement | null = null;
  let opening: Opening | null = null;
  let selected = '';
  let dispose: (() => void) | null = null;
  let paint: () => void = () => undefined;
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

  /** What to put on the pedestal when the vault is opened. */
  function favourite(v: VaultView): string {
    if (v.worn) return v.worn;
    const mine = SKINS.filter((s) => v.owned[s.id]);
    if (!mine.length) return 'starheart';
    return mine.reduce((a, b) => (tierOf(b.rarity) > tierOf(a.rarity) ? b : a)).id;
  }

  function build(): HTMLElement {
    const node = el('div', 'vault-screen', '', 'vault-screen');
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-modal', 'true');
    node.setAttribute('aria-label', 'Treasure Vault');
    node.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    node.style.setProperty('--room', `url(${art('room')})`);
    // caught on the way down: a focused button keeps its own key presses from reaching the window
    node.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      ev.stopPropagation();
      api.escape();
    }, true);

    const close = button('vs-close', '<span aria-hidden="true">&times;</span>', 'vault-close', () => {
      sound.ui('close');
      api.hide();
    });
    close.setAttribute('aria-label', 'Close the vault');
    const head = el('header', 'vs-head');
    const keys = el('span', 'vs-pill is-keys', `${keyImg()}<b data-testid="vault-keys">0</b>`);
    const dust = el('span', 'vs-pill is-dust', `${dustImg()}<b data-testid="vault-dust">0</b>`);
    head.append(close, el('h1', '', 'Treasure Vault'), keys, dust);

    // the pedestal
    const show = el('section', 'vs-show');
    const stand = el('div', 'vs-stand');
    const canvas = el('canvas', 'vs-portrait');
    canvas.setAttribute('aria-hidden', 'true');
    // a skin not yet found stands there in full colour, behind glass
    stand.append(el('i', 'vs-rays'), el('i', 'vs-halo'), img(art('plinth'), 'vs-plinth'), canvas, el('i', 'vs-glass'), el('b', 'vs-unknown', LOCK));
    const plate = el('div', 'vs-plate', '<p class="vs-rarity"></p><h2 data-testid="vault-selected"></h2><p class="vs-blurb"></p><p class="vs-stars" data-testid="vault-stars"><span></span><small></small></p>');
    const action = el('div', 'vs-action');
    show.append(stand, plate, action);

    // opening
    const opens = el('section', 'vs-opens');
    const openOne = button('vs-open is-one', '', 'vault-open-1', () => void start(1, openOne));
    const openTen = button('vs-open is-ten', '', 'vault-open-10', () => void start(10, openTen));
    const note = el('p', 'vs-note', '', 'vault-note');
    note.setAttribute('role', 'status');
    opens.append(openOne, openTen, note);

    const meter = el('section', 'vs-panel vs-meter', '<div><b></b><small></small></div><span class="vs-bar"><i></i></span>');
    const wanted = el('section', 'vs-panel vs-wanted', '', 'vault-wanted');
    const pity = el('section', 'vs-panel vs-pity', '<h3>Guaranteed</h3><ul></ul>', 'vault-pity');
    const odds = el('section', 'vs-panel vs-odds', '<h3>Odds for every key</h3><ul></ul>', 'vault-odds');
    for (const r of SKIN_RARITIES) {
      odds.lastElementChild!.appendChild(el('li', rarityClass(r), `<i></i><span>${SKIN_RARITY[r].label}</span><b>${pct(r)}</b>`));
    }
    odds.appendChild(el('p', '', 'A skin you already have still pays gilding dust, and its copies earn it stars at 2, 3, 5 and 8. Dust crafts any skin you are missing.'));
    const how = el('section', 'vs-panel vs-how', '<h3>How to earn keys</h3><ul></ul><p>Keys come from playing, and from nothing else.</p>');
    for (const [n, text] of EARN) how.querySelector('ul')!.appendChild(el('li', '', `<b>${keyImg()}${n}</b><span>${text}</span>`));

    const collection = el('section', 'vs-collection', '<h3><span>Collection</span><b></b></h3>');
    const grid = el('div', 'vs-grid');
    collection.appendChild(grid);
    const cards = new Map<string, HTMLButtonElement>();
    // finest first: that is what there is to dream about
    for (const skin of [...SKINS].reverse().sort((a, b) => tierOf(b.rarity) - tierOf(a.rarity))) {
      const card = cardNode(button('vs-card', '', `vault-card-${skin.id}`, () => {
        sound.ui('tap');
        selected = skin.id;
        paint();
        animate(stand, [{ transform: 'scale(0.85)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.3,1.5,.5,1)' });
      }), skin);
      card.append(el('em', 'vs-count'), el('em', 'vs-worn', 'Worn'), el('span', 'vs-lock', LOCK), el('span', 'vs-pips'));
      cards.set(skin.id, card);
      grid.appendChild(card);
    }

    const scroll = el('div', 'vs-scroll');
    const side = el('div', 'vs-main');
    const info = el('div', 'vs-info');
    info.append(meter, wanted, pity, odds);
    side.append(opens, info, collection, how);
    scroll.append(show, side);

    // two pages of one room: opening, and the skins with the stand pinned above them
    const tabs = el('div', 'vs-tabs');
    tabs.setAttribute('role', 'tablist');
    const page = (which: 'open' | 'skins'): void => {
      node.dataset.tab = which;
      for (const [b, id] of [[tabOpen, 'open'], [tabSkins, 'skins']] as const) b.setAttribute('aria-selected', String(id === which));
      scroll.scrollTop = side.scrollTop = 0;
      paint();
    };
    const turnTo = (which: 'open' | 'skins') => (): void => {
      if (node.dataset.tab === which) return;
      sound.ui('tap');
      page(which);
      animate(side, [{ transform: `translateX(${which === 'skins' ? 26 : -26}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
    };
    const tabOpen = button('vs-tab', 'Open', 'vault-tab-open', turnTo('open'));
    const tabSkins = button('vs-tab', '<span>My skins</span><b></b>', 'vault-tab-skins', turnTo('skins'));
    for (const b of [tabOpen, tabSkins]) b.setAttribute('role', 'tab');
    tabs.append(tabOpen, tabSkins);
    node.append(head, tabs, scroll);

    dispose = ui.art.add(canvas, (ctx, time, w, h) => {
      if (opening) return;
      paintSkin(ctx, selected, w / 2, h / 2, Math.min(w, h), time, starsOf(engine.vault.view().owned[selected] ?? 0));
    }, 1.5);

    let actionKey = '';
    paint = () => {
      const v = engine.vault.view();
      keys.querySelector('b')!.textContent = String(v.keys);
      dust.querySelector('b')!.textContent = v.dust.toLocaleString('en-US');

      const skin = skinById(selected) ?? SKINS[0]!;
      const owned = !!v.owned[skin.id];
      const worn = v.worn === skin.id;
      show.className = `vs-show ${rarityClass(skin.rarity)}${owned ? '' : ' is-locked'}`;
      plate.querySelector('.vs-rarity')!.textContent = `${SKIN_RARITY[skin.rarity].label}${owned ? '' : ' · not yet found'}`;
      plate.querySelector('h2')!.textContent = skin.name;
      plate.querySelector('.vs-blurb')!.textContent = skin.blurb;
      const copies = v.owned[skin.id] ?? 0;
      const level = starsOf(copies);
      const stars = plate.querySelector<HTMLElement>('.vs-stars')!;
      stars.hidden = !owned;
      stars.setAttribute('aria-label', `${level} of ${MAX_STARS} stars. ${starLine(copies)}`);
      stars.firstElementChild!.innerHTML = starRow(level);
      // what the next star brings, so a second copy is something to look forward to
      stars.lastElementChild!.textContent = level < MAX_STARS ? `${starLine(copies)}: ${STAR_LOOK[level]}` : starLine(copies);
      show.classList.toggle('is-gilded', level >= MAX_STARS);

      const cost = CRAFT_COST[skin.rarity];
      const key = `${skin.id}|${owned}|${worn}|${v.dust >= cost}|${v.dust}`;
      if (key !== actionKey) {
        actionKey = key;
        action.replaceChildren();
        if (worn) {
          action.appendChild(button('vs-btn is-remove', 'Take it off', 'vault-remove', () => {
            if (engine.vault.wear(null)) sound.ui('close');
            paint();
          }));
        } else if (owned) {
          action.appendChild(button('vs-btn is-wear', 'Wear it', 'vault-wear', () => {
            if (engine.vault.wear(skin.id)) sound.ui('claim');
            paint();
            pop(stand, 1.12, 360);
          }));
        } else if (skin.source === 'titan') {
          action.appendChild(el('p', 'vs-from', 'Beat all eight Titans to win it.')); // not in the vault's draw
        } else {
          const can = v.dust >= cost;
          const craft = button(`vs-btn is-craft${can ? '' : ' is-off'}`, `${dustImg()}<span>${can ? 'Craft for' : 'Craft:'} ${cost.toLocaleString('en-US')}</span>`, 'vault-craft', () => {
            if (engine.vault.view().dust >= cost) {
              confirmCraft(skin.id);
              return;
            }
            sound.ui('denied');
            shake(craft);
            say(`${(cost - engine.vault.view().dust).toLocaleString('en-US')} more dust needed. Duplicates make dust.`);
          });
          craft.setAttribute('aria-disabled', String(!can));
          action.appendChild(craft);
        }
      }

      openOne.innerHTML = `<b>Open 1</b><span>${keyImg()}1 key</span>`;
      openTen.innerHTML = `<b>Open 10</b><span>${keyImg()}10 keys</span><em>Epic or better inside</em>`;
      for (const [b, n] of [[openOne, 1], [openTen, 10]] as const) {
        for (const c of ['btn', 'btn-wait']) b.classList.toggle(c, v.keys < n);
        b.style.setProperty('--p', String(v.keys / n));
        b.setAttribute('aria-disabled', String(v.keys < n));
      }
      openOne.classList.toggle('is-ready', v.keys >= 1);

      const left = v.crackMeter.need - v.crackMeter.have;
      meter.querySelector('b')!.textContent = `Next key in ${left} ${left === 1 ? 'crack' : 'cracks'}`;
      meter.querySelector('small')!.textContent = `${v.crackMeter.have}/${v.crackMeter.need}`;
      (meter.querySelector('i') as HTMLElement).style.transform = `scaleX(${v.crackMeter.have / v.crackMeter.need})`;

      wanted.hidden = !v.wanted;
      if (v.wanted) {
        const crystal = getCrystal(v.wanted.crystalId);
        wanted.classList.toggle('is-done', v.wanted.done);
        wanted.innerHTML = `<img alt="" src="${spriteUrl(`crystal/${crystal.id}`) ?? ''}"><div><h3>Wanted today</h3><b></b><small></small></div><span>${v.wanted.done ? 'Found' : `${keyImg()}+${v.wanted.keys}`}</span>`;
        wanted.querySelector('b')!.textContent = crystal.name;
        wanted.querySelector('small')!.textContent = v.wanted.done ? 'A new one is wanted tomorrow' : `Crack one from the ${getTier(crystal.tier).name}`;
      }

      pity.querySelector('ul')!.innerHTML = ([
        ['EPIC', v.pity.epic, PITY.EPIC, 'Epic or better'],
        ['LEGENDARY', v.pity.legendary, PITY.LEGENDARY, 'Legendary or better'],
        ['CELESTIAL', v.pity.celestial, PITY.CELESTIAL, 'Celestial'],
      ] as const)
        .map(([r, n, of, label]) => `<li class="${rarityClass(r)}"><span>${label}</span><b>${n === 1 ? 'next key' : `within ${n} keys`}</b><span class="vs-bar"><i style="transform:scaleX(${(of - n) / of})"></i></span></li>`)
        .join('');

      const mine = `${SKINS.filter((s) => v.owned[s.id]).length}/${SKINS.length}`;
      collection.querySelector('h3 b')!.textContent = mine;
      tabSkins.querySelector('b')!.textContent = mine;
      for (const [id, card] of cards) {
        const times = v.owned[id] ?? 0;
        card.classList.toggle('is-locked', !times);
        card.classList.toggle('is-selected', id === selected);
        card.classList.toggle('is-worn', v.worn === id);
        card.querySelector('.vs-count')!.textContent = times > 1 ? `×${times}` : '';
        const level = starsOf(times);
        card.classList.toggle('is-gilded', level >= MAX_STARS);
        const pips = card.querySelector<HTMLElement>('.vs-pips')!;
        if (pips.dataset.n !== String(times ? level : -1)) {
          pips.dataset.n = String(times ? level : -1);
          pips.innerHTML = times ? starRow(level) : '';
        }
        const s = skinById(id)!;
        card.setAttribute('aria-label', `${s.name}, ${SKIN_RARITY[s.rarity].label}, ${times ? `owned, ${level} ${level === 1 ? 'star' : 'stars'}` : 'not yet found'}`);
      }
    };

    let noteTimer = 0;
    function say(text: string): void {
      note.textContent = text;
      window.clearTimeout(noteTimer);
      noteTimer = window.setTimeout(() => (note.textContent = ''), 2600);
      animate(note, [{ transform: 'scale(0.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220 });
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

    page('open');
    return node;
  }

  /** Put a show on over the showroom and wait for the player's choice; null if the vault was shut. */
  async function stageShow(results: OpenResult[], extra: { first: boolean; forge?: boolean; brief?: boolean; seen?(): void }): Promise<After | null> {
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
    host.classList.remove('is-opening');
    own.close();
    if (after.kind === 'wear' && engine.vault.wear(after.id)) sound.ui('claim');
    return after;
  }

  /** Decide and save the result, then put on the show. */
  async function run(count: 1 | 10): Promise<void> {
    if (!screen || opening) return;
    const first = engine.vault.view().opens === 0;
    const results: OpenResult[] | null = engine.vault.open(count);
    if (!results) return;
    // the full show is for a new skin or an Epic and better; a plain one found again is told in a moment
    const brief = count === 1 && !!results[0]?.duplicate && tierOf(results[0].rarity) < 2 && engine.vault.view().opens > 3;
    const after = await stageShow(results, { first, brief, seen: () => engine.vault.acknowledge() });
    if (!after) return;
    selected = results.reduce((a, b) => (tierOf(b.rarity) > tierOf(a.rarity) ? b : a)).skinId;
    paint();
    if (after.kind === 'again') await run(after.count);
  }

  /** Craft (saved at once), then forge it in front of the player. */
  async function forge(id: string): Promise<void> {
    const skin = skinById(id);
    if (!screen || opening || !skin || !engine.vault.craft(id)) return;
    selected = id;
    sound.ui('forge');
    const after = await stageShow([{ skinId: id, rarity: skin.rarity, duplicate: false, dust: 0 }], { first: false, forge: true });
    if (after) paint();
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
      selected = favourite(engine.vault.view());
      screen = build();
      layer.appendChild(screen);
      ui.lock('vault', true);
      paint();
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
      dispose?.();
      dispose = null;
      screen = null;
      ui.lock('vault', false);
      node.classList.add('leaving');
      node.inert = true;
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
