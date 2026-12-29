/**
 * The part "Skins" of the hammer room: chips to filter, and the collection as large cards, two to a row. The stage above it, the
 * plate with the name and the one button belong to the page (ui/sheetShop.ts), which asks here what to write on them.
 * Cards are made once and only move when the filter changes: a tap never builds the collection again.
 */
import { hammerVisual } from '../game/balance';
import { spriteUrl } from '../render/sprites';
import { FEAT, HEART, skinCard, type Card } from '../ui/armoryCard';
import { animate, button, el, setText, shake, type UiContext } from '../ui/dom';
import { pinIcon, replayIcon } from '../ui/icons';
import { button as kitButton, stateLine } from '../ui/kit';
import { skinById, SKINS } from './catalog';
import { inVault } from './model';
import { maxStars, STAR_LOOK, starsOf, toNextStar } from './stars';
import { dustImg, gemSvg, rarityClass, starRow } from './uiArt';
import { CRAFT_COST, SKIN_RARITIES, SKIN_RARITY, type SkinRarity, type VaultView } from './types';

export interface SkinsPage {
  /** The chips, the line about the chosen one, and the list. */
  node: HTMLElement;
  /** Name, rank and stars; and the one button: for the plate under the stage. */
  plate: HTMLElement;
  foot: HTMLElement;
  /** Round buttons for the stage: heart, dust goal, opening. */
  tools: HTMLElement[];
  readonly chosen: string | null;
  paint(v: VaultView): void;
  /** Show this one: chosen, in the list and in sight. */
  select(id: string | null): void;
  /** The next one in the list, for a swipe. */
  step(by: number): void;
  /** The part has come on screen: sort the list afresh and show the chosen card. */
  enter(): void;
}

type Filter = 'owned' | 'all' | SkinRarity;
const KEEP = 'geode-vault-filter';
const PLAIN = 'plain';
/** From the rarest down, as they stand in the list. */
const RANKS = [...SKIN_RARITIES].reverse().filter((r) => SKINS.some((s) => s.rarity === r));

const num = (n: number): string => n.toLocaleString('en-US');

function recall(): 'owned' | 'all' | null {
  try {
    // (an older version kept a rarity behind a stroke, and knew "missing")
    const kept = (localStorage.getItem(KEEP) ?? '').split('|')[0];
    return kept === 'owned' ? 'owned' : kept === 'all' || kept === 'missing' ? 'all' : null;
  } catch {
    return null;
  }
}

export interface SkinsHooks {
  /** Another one is looked at: the old one leaves to this side. */
  picked(side: number): void;
  /** One was put on. */
  worn(): void;
  craft(id: string): void;
  replay(id: string): void;
  say(text: string): void;
}

/** What the next star of this skin takes and brings, in one line: a long name leaves no room to say what it looks like. */
function nextStar(name: string, left: number, level: number): string {
  const need = `${name}: ${left} more ${left === 1 ? 'copy' : 'copies'} for`;
  const whole = `${need} ${STAR_LOOK[level]}`;
  return whole.length > 54 ? `${need} star ${level + 1}` : whole;
}

export function createSkinsPage(ui: UiContext, hooks: SkinsHooks): SkinsPage {
  const { engine, sound } = ui;
  const first = engine.vault.view();
  /** null is the plain hammer. */
  let chosen: string | null = first.worn;
  let base: 'owned' | 'all' = recall() ?? (Object.keys(first.owned).length ? 'owned' : 'all');
  let filter: Filter = base;

  const node = el('div', 'ar-skins', '', 'vault-page-skins');

  // ---------------------------------------------------------------- what stands on the plate and beside the stage
  const plate = el('div', 'ar-title');
  const name = el('h2', '', '', 'vault-selected');
  const facts = el('p', 'ar-sub');
  const rank = el('span', 'ar-rank');
  const stars = el('span', 'ar-stars', '', 'vault-stars');
  facts.append(rank, stars);
  plate.append(name, facts);

  const tool = (icon: string, label: string, testid: string, act: () => void): HTMLButtonElement => {
    const b = button('ar-tool', `<span>${icon}</span><small>${label}</small>`, testid, act);
    return b;
  };
  const heart = tool(HEART, 'Heart', 'vault-heart', () => {
    if (!chosen) return;
    const on = engine.vault.favourite(chosen);
    sound.ui(on ? 'starLand' : 'tap');
    if (on) animate(heart.firstElementChild!, [{ transform: 'scale(0.5)' }, { transform: 'scale(1.35)', offset: 0.5 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
    paint(engine.vault.view());
  });
  const pin = tool(pinIcon(), 'Save up', 'vault-pin', () => {
    if (!chosen) return;
    const on = engine.vault.view().pinned !== chosen;
    engine.vault.pin(on ? chosen : null);
    sound.ui(on ? 'learn' : 'tap');
    hooks.say(on ? 'Your dust goal. Copies you win pay dust.' : 'No dust goal now.');
    paint(engine.vault.view());
  });
  const again = tool(replayIcon(), 'Opening', 'vault-replay', () => {
    if (chosen) hooks.replay(chosen);
  });
  again.setAttribute('aria-label', 'See its opening again');

  function use(id: string | null): void {
    if (engine.vault.view().worn === id || !engine.vault.wear(id)) return;
    sound.ui('skinEquip');
    hooks.worn();
    paint(engine.vault.view());
  }

  // ---------------------------------------------------------------- the chips
  const bar = el('div', 'ar-chips');
  const own = button('ar-chip is-own', '<b></b><small></small>', 'vault-filter-own', () => {
    // with a rarity up it leads back; otherwise it goes from the ones I have to all there are
    if (filter === base) {
      base = base === 'owned' ? 'all' : 'owned';
      try {
        localStorage.setItem(KEEP, base);
      } catch {
        // a private window: it lasts as long as the page
      }
    }
    refilter(base);
  });
  bar.append(own);
  const gems = new Map(RANKS.map((r) => {
    const b = button(`ar-chip ${rarityClass(r)}`, `${gemSvg(r)}<small></small>`, `vault-jump-${r.toLowerCase()}`, () => refilter(filter === r ? base : r));
    bar.append(b);
    return [r, b] as const;
  }));

  function refilter(to: Filter): void {
    sound.ui('tabTick');
    filter = to;
    fill();
    list.scrollTop = 0;
    animate(list, [{ opacity: 0.1 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
  }

  function paintChips(v: VaultView): void {
    const have = (r?: SkinRarity): number => SKINS.filter((s) => (!r || s.rarity === r) && v.owned[s.id]).length;
    setText(own.firstElementChild!, base === 'owned' ? 'Owned' : 'All');
    setText(own.lastElementChild!, String(base === 'owned' ? have() : SKINS.length));
    own.setAttribute('aria-pressed', String(filter === base));
    own.setAttribute('aria-label', filter !== base ? `Back to ${base === 'owned' ? 'the skins you own' : 'all skins'}` : base === 'owned' ? 'Showing the skins you own. Show all' : 'Showing all skins. Show the ones you own');
    for (const [r, b] of gems) {
      const [n, of] = [have(r), SKINS.filter((s) => s.rarity === r).length];
      setText(b.lastElementChild!, `${n}/${of}`);
      b.setAttribute('aria-pressed', String(filter === r));
      b.setAttribute('aria-label', `${SKIN_RARITY[r].label}, ${n} of ${of} found`);
    }
  }

  // ---------------------------------------------------------------- the line about the chosen one
  const line = el('p', 'ar-line', '', 'vault-line');

  // ---------------------------------------------------------------- the collection
  const list = el('div', 'ar-list', '', 'vault-grid');
  list.dataset.scroll = '';
  list.tabIndex = -1;
  // light moves over the cards in view, and over no others
  const near = new IntersectionObserver((seen) => {
    for (const one of seen) one.target.classList.toggle('is-near', one.isIntersecting);
  }, { root: list });
  const tap = (id: string | null) => (): void => {
    if (chosen !== id) {
      sound.ui('tap');
      choose(id);
      return;
    }
    // a second tap says yes
    if (id === null || engine.vault.view().owned[id]) use(id);
  };
  const look = hammerVisual(engine.state().hammerLevel, engine.state().equippedHammer);
  const cards = new Map<string, Card>([
    [PLAIN, skinCard(null, spriteUrl(`hammer/${look}`) || spriteUrl('hammer/wood') || '', tap(null))],
    ...SKINS.map((s) => [s.id, skinCard(s, '', tap(s.id))] as const),
  ]);
  for (const card of cards.values()) near.observe(card.node);
  /** The ones in the list, in their order. */
  let order: string[] = [];

  function shelf(ids: string[], head?: { r: SkinRarity; have: number; of: number }): void {
    if (!ids.length) return;
    order.push(...ids);
    const part = el('section', head ? rarityClass(head.r) : '');
    if (head) {
      part.append(el('h3', 'ar-head', `${gemSvg(head.r)}<b>${SKIN_RARITY[head.r].label}</b><span>${head.have} of ${head.of}</span><i><u style="transform:scaleX(${head.have / head.of})"></u></i>`));
    }
    const grid = el('div', 'ar-grid');
    grid.append(...ids.map((id) => cards.get(id)!.node));
    part.append(grid);
    list.append(part);
  }

  /** Lay the collection out for the filter. The only place where cards change their order. */
  function fill(): void {
    const v = engine.vault.view();
    paintChips(v);
    list.replaceChildren();
    order = [];
    // what is worn comes first, then what has a heart, then the rest from the rarest down; the ones I have before the ones I miss
    const loved = (id: string): number => (v.worn === id ? 0 : v.favourites.includes(id) ? 1 : v.owned[id] ? 2 : 3);
    const sorted = (r: SkinRarity): string[] => SKINS.filter((s) => s.rarity === r).map((s) => s.id).sort((a, b) => loved(a) - loved(b));
    if (filter !== 'owned' && filter !== 'all') {
      const ids = sorted(filter);
      shelf(ids, { r: filter, have: ids.filter((id) => v.owned[id]).length, of: ids.length });
      return;
    }
    const mine = RANKS.flatMap(sorted).filter((id) => v.owned[id]);
    const front = [...(v.worn ? [v.worn] : []), PLAIN, ...v.favourites.filter((id) => id !== v.worn && v.owned[id])];
    if (filter === 'owned') {
      shelf([...front, ...mine.filter((id) => !front.includes(id))]);
      if (!mine.length) {
        const empty = el('div', 'ar-empty', '<p>No skins yet. Keys open them.</p>');
        empty.append(button('kb kb-quiet', 'See what is out there', 'vault-see-missing', () => {
          base = 'all';
          refilter('all');
        }));
        list.append(empty);
      }
      return;
    }
    shelf(front.slice(0, v.worn ? 2 : 1));
    for (const r of RANKS) {
      const ids = sorted(r);
      shelf(ids.filter((id) => id !== v.worn), { r, have: ids.filter((id) => v.owned[id]).length, of: ids.length });
    }
  }

  function reveal(): void {
    const card = cards.get(chosen ?? PLAIN)?.node;
    if (!card?.isConnected) return;
    const [a, b] = [card.getBoundingClientRect(), list.getBoundingClientRect()];
    if (a.top >= b.top && a.bottom <= b.bottom) return;
    list.scrollTop = Math.max(0, a.top - b.top + list.scrollTop - Math.max(8, (b.height - a.height) / 2));
  }

  // ---------------------------------------------------------------- the button
  const foot = el('div', 'ar-act');
  let footKey = '';
  function paintFoot(v: VaultView): void {
    const skin = chosen ? skinById(chosen) : undefined;
    const has = !skin || !!v.owned[skin.id];
    const inUse = v.worn === chosen;
    const key = `${chosen}|${has}|${inUse}|${v.dust}`;
    if (key === footKey) return;
    footKey = key;
    if (has && inUse) {
      const state = stateLine('In use');
      state.dataset.testid = 'vault-in-use';
      return foot.replaceChildren(state);
    }
    if (has) return foot.replaceChildren(kitButton({ kind: 'go', label: skin ? 'Put it on' : 'Take it', testid: 'vault-wear', onClick: () => use(chosen) }));
    // a feat is told in the line below: there is nothing to press
    if (!inVault(skin!)) return foot.replaceChildren();
    const cost = CRAFT_COST[skin!.rarity];
    const can = v.dust >= cost;
    const craft = kitButton({
      kind: can ? 'go' : 'later', label: 'Craft', price: `${dustImg()}<span>${num(cost)}</span>`,
      ...(can ? {} : { note: `${num(cost - v.dust)} dust short` }), testid: 'vault-craft',
      onClick: () => {
        if (engine.vault.view().dust >= cost) return hooks.craft(skin!.id);
        sound.ui('denied');
        shake(craft);
        hooks.say('Copies of skins you own pay dust. Open the vault with keys.');
      },
    });
    craft.setAttribute('aria-disabled', String(!can));
    foot.replaceChildren(craft);
  }

  // ---------------------------------------------------------------- keeping it up to date
  function choose(id: string | null): void {
    const [from, to] = [order.indexOf(chosen ?? PLAIN), order.indexOf(id ?? PLAIN)];
    const other = chosen !== id;
    chosen = id;
    if (id) engine.vault.markSeen(id);
    if (other) hooks.picked(to < from ? 1 : -1);
    paint(engine.vault.view());
  }

  function paint(v: VaultView): void {
    const skin = chosen ? skinById(chosen) : undefined;
    const has = !skin || !!v.owned[skin.id];
    const copies = skin ? v.owned[skin.id] ?? 0 : 0;
    const most = skin ? maxStars(skin.id) : 0;
    const level = skin ? starsOf(skin.id, copies) : 0;
    setText(name, skin?.name ?? 'Plain hammer');
    name.classList.toggle('is-long', (skin?.name.length ?? 0) > 15);
    rank.innerHTML = skin ? `${gemSvg(skin.rarity)}<span>${SKIN_RARITY[skin.rarity].label}</span>` : '<span>As it was forged</span>';
    stars.hidden = !skin || !has;
    if (skin && has) {
      stars.innerHTML = starRow(level, most);
      stars.setAttribute('aria-label', `${level} of ${most} stars`);
    }
    const left = skin && has ? toNextStar(skin.id, copies) : 0;
    setText(line, !skin ? 'Skins change how your hammer looks, never what it does.'
      : !has ? (inVault(skin) ? skin.blurb : FEAT[skin.source as 'titan' | 'pass'] ?? skin.blurb)
      : left ? nextStar(skin.name, left, level)
      : `All stars earned. ${skin.blurb}`);
    const crafts = !!skin && !has && inVault(skin);
    heart.hidden = again.hidden = !skin || !has;
    pin.hidden = !crafts;
    heart.setAttribute('aria-pressed', String(!!skin && v.favourites.includes(skin.id)));
    pin.setAttribute('aria-pressed', String(!!skin && v.pinned === skin.id));

    for (const [id, card] of cards) {
      const times = v.owned[id] ?? 0;
      card.set({
        times, stars: id === PLAIN ? 0 : starsOf(id, times), most: id === PLAIN ? 0 : maxStars(id), worn: (v.worn ?? PLAIN) === id,
        loved: v.favourites.includes(id), pinned: v.pinned === id, fresh: !!times && !v.seen.includes(id), chosen: (chosen ?? PLAIN) === id,
      });
    }
    paintChips(v);
    paintFoot(v);
  }

  node.append(line, bar, list);
  return {
    node, plate, foot, tools: [again, pin, heart],
    get chosen() {
      return chosen;
    },
    paint,
    select(id) {
      choose(id);
      fill();
      if (!cards.get(id ?? PLAIN)?.node.isConnected) {
        filter = base = 'owned';
        fill();
      }
      if (!cards.get(id ?? PLAIN)?.node.isConnected) {
        filter = base = 'all';
        fill();
      }
      reveal();
    },
    step(by) {
      const at = order.indexOf(chosen ?? PLAIN);
      const id = order[(at + by + order.length) % order.length] ?? PLAIN;
      choose(id === PLAIN ? null : id);
      reveal();
    },
    enter() {
      fill();
      paint(engine.vault.view());
      reveal();
    },
  };
}
