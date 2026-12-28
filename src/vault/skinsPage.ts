/**
 * The tab "My skins": a stage with the chosen skin, one row with a gem for each rarity, the cabinet three across with every name, and one button.
 * Cards are made once and only move when the filter changes: a tap never builds the cabinet again.
 */
import { hammerVisual } from '../game/balance';
import { spriteUrl } from '../render/sprites';
import { animate, button, el, reducedMotion, setText, shake, type UiContext } from '../ui/dom';
import { checkIcon, lockIcon, pinIcon, playIcon, replayIcon } from '../ui/icons';
import { button as kitButton, meter, stateLine } from '../ui/kit';
import { skinById, SKINS } from './catalog';
import { inVault } from './model';
import { maxStars, STAR_LOOK, starsOf, toNextStar } from './stars';
import { createTryOut } from './tryOut';
import { art, cardNode, dustImg, gemSvg, img, rarityClass, starRow } from './uiArt';
import { CRAFT_COST, SKIN_RARITIES, SKIN_RARITY, type SkinDef, type SkinRarity, type VaultView } from './types';

export interface SkinsPage {
  node: HTMLElement;
  paint(v: VaultView): void;
  select(id: string | null): void;
  /** The page has come on screen: sort the cabinet afresh and show the chosen card. */
  enter(): void;
  leave(): void;
  dispose(): void;
}

type Own = 'owned' | 'all' | 'missing';
const OWN: ReadonlyArray<[Own, string]> = [['owned', 'Owned'], ['all', 'All'], ['missing', 'Missing']];
const KEEP = 'geode-vault-filter';
const PLAIN = 'plain';

const HEART = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.500 2.500 12 2.500 8.300 2.500 5.300 4.800 3.200 7.500 3.200c1.900 0 3.500 1 4.500 2.700 1-1.700 2.600-2.700 4.500-2.700 2.700 0 5 2.100 5 5.100C21.500 12 19 15.500 12 21z"/></svg>';

/** What to do for a skin that no key opens. */
const FEAT: Record<'titan' | 'pass', string> = {
  titan: 'Beat all eight Titans to win it.',
  pass: 'The Level Road brings it, at level 44.',
};

const num = (n: number): string => n.toLocaleString('en-US');

function recall(): Own | null {
  try {
    // (an older version kept a rarity behind a stroke)
    const kept = (localStorage.getItem(KEEP) ?? '').split('|')[0];
    return OWN.find(([k]) => k === kept)?.[0] ?? null;
  } catch {
    return null;
  }
}

export function createSkinsPage(ui: UiContext, hooks: { craft(id: string): void; replay(id: string): void; say(text: string): void }): SkinsPage {
  const { engine, sound } = ui;
  const first = engine.vault.view();
  /** null is the plain hammer. */
  let chosen: string | null = first.worn;
  let own: Own = recall() ?? (Object.keys(first.owned).length ? 'owned' : 'all');
  /** The row shows Owned, All and Missing in place of the gems. */
  let asking = false;

  const node = el('div', 'vp vp-skins', '', 'vault-page-skins');

  // ---------------------------------------------------------------- the stage
  const stage = el('section', 'vk-stage');
  const canvas = el('canvas', 'vk-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const niche = el('div', 'vk-niche');
  niche.append(img(art('plinth'), 'vk-plinth'));
  const words = el('div', 'vk-words');
  const name = el('h2', '', '', 'vault-selected');
  const rank = el('p', 'vk-rank');
  const stars = el('p', 'vk-stars', '<span></span>', 'vault-stars');
  const line = el('p', 'vk-line');
  const dust = meter(0, 1, 'dust');
  const tools = el('div', 'vk-tools');
  const tool = (icon: string, label: string, testid: string, act: () => void): HTMLButtonElement => button('vk-tool', `${icon}<small>${label}</small>`, testid, act);
  const tryIt = tool(playIcon(), 'Try', 'vault-try', () => {
    if (trial.playing) return;
    sound.ui('press');
    void swing();
  });
  const heart = tool(HEART, 'Heart', 'vault-heart', () => {
    if (!chosen) return;
    const on = engine.vault.favourite(chosen);
    sound.ui(on ? 'starLand' : 'tap');
    if (on) animate(heart.firstElementChild!, [{ transform: 'scale(0.5)' }, { transform: 'scale(1.35)', offset: 0.5 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
    paint(engine.vault.view());
  });
  const pin = tool(pinIcon(), 'Save for it', 'vault-pin', () => {
    if (!chosen) return;
    const on = engine.vault.view().pinned !== chosen;
    engine.vault.pin(on ? chosen : null);
    sound.ui(on ? 'learn' : 'tap');
    hooks.say(on ? 'Your dust goal. Copies you win pay dust.' : 'No dust goal now.');
    paint(engine.vault.view());
  });
  const again = tool(replayIcon(), 'Opening', 'vault-replay', () => {
    if (!chosen) return;
    trial.stop();
    hooks.replay(chosen);
  });
  again.setAttribute('aria-label', 'See its opening again');
  tools.append(tryIt, heart, pin, again);
  const facts = el('div', 'vk-facts');
  facts.append(rank, stars);
  words.append(name, facts, line, dust.el, tools);
  const stamp = el('b', 'vk-stamp', `${checkIcon()}In use`);
  stamp.setAttribute('aria-hidden', 'true');
  stage.append(niche, canvas, words, stamp);
  // the skin stands in the middle of the niche; measured when the stage changes size, never while it is drawn
  let half = 180;
  const sizes = new ResizeObserver(() => (half = niche.offsetLeft * 2 + niche.offsetWidth || half));
  sizes.observe(stage);
  const trial = createTryOut(canvas, ui, () => half);

  // the hammer needs the whole stage: the words step back for the swing. Only the last one asked for brings them back.
  let turn = 0;
  async function swing(quick = false): Promise<void> {
    const mine = ++turn;
    stage.classList.add('is-trying');
    await trial.play(quick);
    if (mine === turn) stage.classList.remove('is-trying');
  }

  async function use(id: string | null): Promise<void> {
    if (engine.vault.view().worn === id || !engine.vault.wear(id)) return;
    sound.ui('skinEquip');
    paint(engine.vault.view());
    const calm = reducedMotion();
    if (!calm) await swing(true);
    if (chosen !== id || !node.isConnected) return;
    // not through animate(): without motion the stamp still fades in and out in its place
    stamp.animate(calm ? [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }] : [
      { opacity: 0, transform: 'rotate(-8deg) scale(1.6)' }, { opacity: 1, transform: 'rotate(-8deg) scale(0.94)', offset: 0.12 },
      { opacity: 1, transform: 'rotate(-8deg)', offset: 0.2 }, { opacity: 1, transform: 'rotate(-8deg)', offset: 0.85 }, { opacity: 0, transform: 'rotate(-8deg)' },
    ], { duration: 1300, easing: 'ease-out' });
  }

  // ---------------------------------------------------------------- the filters
  const bar = el('div', 'vk-filter');
  const owns = el('div', 'vk-owns');
  const ownTabs = new Map(OWN.map(([key, label]) => {
    const b = button('vk-own', `<span>${label}</span><b></b>`, `vault-filter-${key}`, () => {
      asking = false;
      if (own === key) {
        sound.ui('tabTick');
        markFilter();
        return;
      }
      own = key;
      refilter();
    });
    owns.appendChild(b);
    return [key, b] as const;
  }));
  // the gems stand in the row; which skins they lead through is asked for with the button in front of them
  const gemRow = el('div', 'vk-gems');
  const which = button('vk-which', '<span></span><b></b>', 'vault-filter-own', () => {
    asking = true;
    sound.ui('tabTick');
    markFilter();
  });
  gemRow.appendChild(which);
  /** The shelves that stand in the cabinet now. */
  const shelves = new Map<SkinRarity, HTMLElement>();
  let here: SkinRarity | null = null;
  const gemTabs = new Map([...SKIN_RARITIES].reverse().filter((r) => SKINS.some((s) => s.rarity === r)).map((r) => {
    const b = button('vk-gem', gemSvg(r), `vault-jump-${r.toLowerCase()}`, () => jump(r));
    b.setAttribute('aria-label', `Go to ${SKIN_RARITY[r].label}`);
    gemRow.appendChild(b);
    return [r, b] as const;
  }));
  bar.append(owns, gemRow);

  function jump(r: SkinRarity): void {
    const part = shelves.get(r);
    if (!part) {
      sound.ui('denied');
      hooks.say(own === 'missing' ? `You have every ${SKIN_RARITY[r].label} skin.` : `No ${SKIN_RARITY[r].label} skin yet.`);
      return;
    }
    sound.ui('tabTick');
    list.scrollTop += part.getBoundingClientRect().top - list.getBoundingClientRect().top;
    // the last shelves may be too short to reach the top: the gem that was tapped is lit all the same, until a finger scrolls on
    led = true;
    light(r);
  }

  function light(r: SkinRarity | null): void {
    if (here === r) return;
    here = r;
    for (const [key, b] of gemTabs) b.setAttribute('aria-current', String(key === r));
  }
  /** A tapped gem leads, not the place of the list. */
  let led = false;

  function markFilter(): void {
    owns.hidden = !asking;
    gemRow.hidden = asking;
    for (const [key, b] of ownTabs) b.setAttribute('aria-pressed', String(key === own));
    const label = OWN.find(([key]) => key === own)![1];
    setText(which.querySelector('span')!, label);
    setText(which.querySelector('b')!, ownTabs.get(own)!.querySelector('b')!.textContent ?? '');
    which.setAttribute('aria-label', `Showing ${label}. Choose owned, all or missing skins`);
  }

  function refilter(): void {
    sound.ui('tabTick');
    try {
      localStorage.setItem(KEEP, own);
    } catch {
      // a private window: it lasts as long as the page
    }
    fill();
    list.scrollTop = 0;
  }

  // ---------------------------------------------------------------- the cabinet
  const list = el('div', 'vk-list', '', 'vault-grid');
  list.tabIndex = -1;
  for (const by of ['pointerdown', 'wheel', 'keydown']) list.addEventListener(by, () => (led = false), { passive: true });
  // which shelf lies under the upper edge: the browser says so, nothing is measured while the list scrolls
  const passing = new IntersectionObserver((seen) => {
    if (led) return;
    const top = seen.find((one) => one.isIntersecting);
    if (top) light([...shelves].find(([r, part]) => part === top.target && part.classList.contains(rarityClass(r)))?.[0] ?? null);
  }, { root: list, rootMargin: '-12% 0px -87% 0px' });
  const cards = new Map<string, HTMLButtonElement>();
  const tap = (id: string | null): void => {
    if (chosen !== id) {
      sound.ui('tap');
      choose(id);
      return;
    }
    // a second tap says yes
    const v = engine.vault.view();
    if (id === null || v.owned[id]) void use(id);
  };
  const plain = button('vk-card vc is-plain r-common', '', 'vault-card-plain', () => tap(null));
  {
    const look = hammerVisual(engine.state().hammerLevel, engine.state().equippedHammer);
    const face = el('span', 'vc-face');
    const pic = img(spriteUrl(`hammer/${look}`) || spriteUrl('hammer/wood') || '', 'vc-pic');
    pic.style.transform = 'scale(1.42)'; // the hammers' pictures have wide margins; beside the skins this one looked tiny
    face.append(el('i', 'vc-bg'), pic, img(art('frame-common'), 'vc-frame'));
    plain.append(face, el('span', 'vk-in', checkIcon()), el('span', 'vk-name', 'Plain hammer'));
    plain.setAttribute('aria-label', 'Plain hammer, no skin');
    cards.set(PLAIN, plain);
  }
  for (const skin of SKINS) {
    const card = cardNode(button('vk-card', '', `vault-card-${skin.id}`, () => tap(skin.id)), skin, false, true);
    card.append(el('span', 'vk-pips'), el('span', 'vk-loved', HEART), el('span', 'vk-in', checkIcon()), el('i', 'vk-new'), el('span', 'vk-lock', lockIcon()), el('span', 'vk-name'));
    card.lastElementChild!.textContent = skin.name;
    cards.set(skin.id, card);
  }

  function section(key: string, title: string, items: Node[], count?: { have: number; of: number; r: SkinRarity }): HTMLElement | null {
    if (!items.length) return null;
    const part = el('section', count ? rarityClass(count.r) : '');
    if (count) shelves.set(count.r, part);
    const head = el('h3', 'vk-head', `${count ? gemSvg(count.r) : ''}<b></b>${count ? `<span>${count.have} of ${count.of}</span><i><u style="transform:scaleX(${count.have / count.of})"></u></i>` : ''}`);
    head.querySelector('b')!.textContent = title;
    const grid = el('div', `vk-grid is-${key}`);
    grid.append(...items);
    part.append(head, grid);
    list.appendChild(part);
    return part;
  }

  /** A feat card stands beside what to do for it. */
  function feat(skin: SkinDef, v: VaultView): HTMLElement {
    const row = el('div', 'vk-feat');
    const words = el('p', '', '<b></b><span></span>');
    row.append(cards.get(skin.id)!, words);
    words.querySelector('b')!.textContent = skin.name;
    words.querySelector('span')!.textContent = v.owned[skin.id] ? 'Yours. Well earned.' : FEAT[skin.source as 'titan' | 'pass'] ?? '';
    return row;
  }

  /** Lay the cabinet out for the filter. The only place where cards change their order. */
  function fill(): void {
    const v = engine.vault.view();
    markFilter();
    list.replaceChildren();
    shelves.clear();
    passing.disconnect();
    const wanted = SKINS.filter((s) => (own === 'all' || (own === 'owned') === !!v.owned[s.id]));
    const used = new Set<string>();
    let hand: HTMLElement | null = null;
    // What is in the hand or has a heart comes first, in slim cards, with the plain hammer in front.
    // The Primordials keep their shelf to themselves and never leave it.
    if (own !== 'missing') {
      const near = [v.worn, ...v.favourites].filter((id): id is string => !!id && wanted.some((s) => s.id === id && s.rarity !== 'PRIMORDIAL'));
      for (const id of near) used.add(id);
      hand = section('hand', 'At hand', [plain, ...[...used].map((id) => cards.get(id)!)]);
    }
    for (const r of [...SKIN_RARITIES].reverse()) {
      const all = SKINS.filter((s) => s.rarity === r && inVault(s));
      const items = wanted.filter((s) => s.rarity === r && inVault(s) && !used.has(s.id));
      if (!items.length) continue;
      section('rarity', SKIN_RARITY[r].label, items.map((s) => cards.get(s.id)!), { have: all.filter((s) => v.owned[s.id]).length, of: all.length, r });
    }
    const feats = wanted.filter((s) => !inVault(s) && !used.has(s.id));
    const deeds = section('feats', 'Feats', feats.map((s) => feat(s, v)));
    // a rarity whose skins all stand at hand or among the feats has no shelf: its gem leads to them there
    for (const s of wanted) {
      const part = used.has(s.id) ? hand : feats.includes(s) ? deeds : null;
      if (part && !shelves.has(s.rarity)) shelves.set(s.rarity, part);
    }
    if (!list.childElementCount || (own === 'owned' && !wanted.length)) {
      const empty = el('div', 'vk-empty', '<p></p>');
      empty.firstElementChild!.textContent = own === 'missing' ? 'You have found all skins.' : 'No skins yet. Keys open them.';
      if (own !== 'missing') {
        empty.appendChild(button('kb kb-quiet', 'See what is out there', 'vault-see-missing', () => {
          own = 'all';
          refilter();
        }));
      }
      list.appendChild(empty);
    }
    for (const [r, b] of gemTabs) b.setAttribute('aria-disabled', String(!shelves.has(r)));
    for (const part of list.children) passing.observe(part);
  }

  function reveal(): void {
    const card = cards.get(chosen ?? PLAIN);
    if (!card?.isConnected) return;
    // measured against the list itself, so the sticky heading does not cover it
    const top = card.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    list.scrollTop = Math.max(0, top - list.clientHeight / 2 + card.offsetHeight / 2);
  }

  // ---------------------------------------------------------------- the button
  const foot = el('footer', 'vk-foot');
  let footKey = '';
  function paintFoot(v: VaultView, skin: SkinDef | undefined): void {
    const cost = skin ? CRAFT_COST[skin.rarity] : 0;
    const has = !skin || !!v.owned[skin.id];
    const inUse = v.worn === (skin?.id ?? null);
    const key = `${skin?.id}|${has}|${inUse}|${v.dust}`;
    if (key === footKey) return;
    footKey = key;
    foot.replaceChildren();
    if (has) {
      if (inUse) {
        const state = stateLine('In use');
        state.dataset.testid = 'vault-in-use';
        foot.appendChild(state);
      } else foot.appendChild(kitButton({ kind: 'go', label: skin ? 'Use this skin' : 'Use the plain hammer', testid: 'vault-wear', onClick: () => void use(skin?.id ?? null) }));
      return;
    }
    if (skin.source === 'titan' || skin.source === 'pass') {
      foot.appendChild(el('p', 'vk-from', FEAT[skin.source])); // not in the vault's draw
      return;
    }
    const can = v.dust >= cost;
    const craft = kitButton({
      kind: can ? 'go' : 'later', label: 'Craft', price: `${dustImg()}<span>${num(cost)} dust</span>`,
      ...(can ? {} : { note: `${num(cost - v.dust)} dust short` }), testid: 'vault-craft',
      onClick: () => {
        if (engine.vault.view().dust >= cost) {
          trial.stop();
          hooks.craft(skin.id);
          return;
        }
        sound.ui('denied');
        shake(craft);
        hooks.say('Copies of skins you own pay dust. Open the vault with keys.');
      },
    });
    craft.setAttribute('aria-disabled', String(!can));
    foot.appendChild(craft);
  }

  // ---------------------------------------------------------------- keeping it up to date
  function choose(id: string | null): void {
    const from = cards.get(chosen ?? PLAIN);
    chosen = id;
    from?.classList.remove('is-selected');
    trial.stop();
    trial.show(id);
    if (id) engine.vault.markSeen(id);
    paint(engine.vault.view());
    for (const part of [canvas, words]) {
      animate(part, [{ transform: 'translateX(14px)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 120, easing: 'ease-out' });
    }
  }

  const said = new Map<string, string>();
  function paint(v: VaultView): void {
    const skin = chosen ? skinById(chosen) : undefined;
    const has = !skin || !!v.owned[skin.id];
    stage.className = `vk-stage ${rarityClass(skin?.rarity ?? 'COMMON')}${has ? '' : ' is-missing'}${trial.playing && stage.classList.contains('is-trying') ? ' is-trying' : ''}`;
    setText(name, skin?.name ?? 'Plain hammer');
    name.classList.toggle('is-long', (skin?.name.length ?? 0) > 15);
    rank.innerHTML = skin ? `${gemSvg(skin.rarity)}<span>${SKIN_RARITY[skin.rarity].label}${has ? '' : ', not found yet'}</span>` : '';
    rank.hidden = !skin;
    const copies = skin ? v.owned[skin.id] ?? 0 : 0;
    const most = skin ? maxStars(skin.id) : 0;
    const level = skin ? starsOf(skin.id, copies) : 0;
    stars.hidden = !skin || !has;
    if (skin && has) {
      stars.firstElementChild!.innerHTML = starRow(level, most);
      stars.setAttribute('aria-label', `${level} of ${most} stars`);
    }
    stage.classList.toggle('is-gilded', !!skin && has && level >= most);
    setText(line, !skin ? 'Your own hammer, as it was forged.'
      : !has ? skin.blurb
      : level < most ? `${toNextStar(skin.id, copies)} more ${toNextStar(skin.id, copies) === 1 ? 'copy' : 'copies'}: ${STAR_LOOK[level]}`
      : `All stars earned. ${skin.blurb}`);
    const crafts = !!skin && !has && inVault(skin);
    dust.el.hidden = !crafts;
    if (crafts) dust.set(Math.min(v.dust, CRAFT_COST[skin.rarity]), CRAFT_COST[skin.rarity]);
    heart.hidden = again.hidden = !skin || !has;
    pin.hidden = !crafts;
    heart.setAttribute('aria-pressed', String(!!skin && v.favourites.includes(skin.id)));
    pin.setAttribute('aria-pressed', String(!!skin && v.pinned === skin.id));
    setText(pin.querySelector('small')!, skin && v.pinned === skin.id ? 'Dust goal' : 'Save for it');

    let found = 0;
    for (const [id, card] of cards) {
      if (id === PLAIN) {
        card.classList.toggle('is-selected', chosen === null);
        card.classList.toggle('is-worn', v.worn === null);
        continue;
      }
      const times = v.owned[id] ?? 0;
      if (times) found++;
      const level = starsOf(id, times);
      const state = `${times}|${level}|${v.worn === id}|${v.favourites.includes(id)}|${v.seen.includes(id)}|${chosen === id}|${v.pinned === id}`;
      if (said.get(id) === state) continue;
      said.set(id, state);
      card.classList.toggle('is-locked', !times);
      card.classList.toggle('is-selected', id === chosen);
      card.classList.toggle('is-worn', v.worn === id);
      card.classList.toggle('is-loved', v.favourites.includes(id) || v.pinned === id);
      card.classList.toggle('is-new', !!times && !v.seen.includes(id));
      card.classList.toggle('is-gilded', !!times && level >= maxStars(id));
      card.querySelector('.vk-pips')!.innerHTML = '<i></i>'.repeat(times ? level : 0);
      card.querySelector('.vk-loved')!.innerHTML = times ? HEART : pinIcon();
      const s = skinById(id)!;
      card.setAttribute('aria-label', `${s.name}, ${SKIN_RARITY[s.rarity].label}, ${times ? `owned, ${level} ${level === 1 ? 'star' : 'stars'}` : 'not found yet'}${v.worn === id ? ', in use' : ''}`);
    }
    setText(ownTabs.get('owned')!.querySelector('b')!, String(found));
    setText(ownTabs.get('all')!.querySelector('b')!, String(SKINS.length));
    setText(ownTabs.get('missing')!.querySelector('b')!, String(SKINS.length - found));
    markFilter();
    paintFoot(v, skin);
  }

  node.append(stage, bar, list, foot);
  trial.show(chosen);
  return {
    node,
    paint,
    select(id) {
      choose(id);
      if (own === 'missing' || !cards.get(id ?? PLAIN)?.isConnected) {
        own = 'owned';
      }
      asking = false;
      fill();
      reveal();
    },
    enter() {
      asking = false;
      fill();
      paint(engine.vault.view());
      reveal();
    },
    leave: () => trial.stop(),
    dispose() {
      sizes.disconnect();
      passing.disconnect();
      trial.dispose();
    },
  };
}
