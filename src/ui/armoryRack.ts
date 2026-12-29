/**
 * The part "Hammers" of the hammer room: what the chosen hammer does in two lines, all ten in their rack, and one button.
 * A pick changes only text and one niche: every node stays. The stage above it is the page's (sheetShop.ts).
 */
import { ALL_HAMMERS, getHammer } from '../data/catalog';
import {
  DRILL_CHEST_STEP, EMBER_FEVER_BONUS, FEVER_EVERY_CRUSHER, GUARD_COOLDOWN, HAMMER_LOOK_LEVELS,
  HAMMER_MASTERY_AT, HAMMER_MASTERY_BONUS, hammerCoinMult, hammerLookForLevel, LUCKY_ODDS_BONUS,
} from '../game/balance';
import { freeHammerLevel } from '../data/rewards';
import { FORGE_BONUS, FORGE_COST, forgeStep, GEM_BOOST, nextForge } from '../game/forging';
import { PERK_PIPS } from '../game/hammerPerks';
import { GRID, SPRITE_BOUNDS } from '../render/spriteBounds';
import { sprite } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { EquippedHammer, HammerId, HammerVisual } from '../shared/types';
import { clamp01, goldRockIcon, spriteImg } from './art';
import { animate, button as press, el, pop, setClass, setText } from './dom';
import { still } from './armoryStage';
import type { SheetContext } from './drawers';
import { drawParts, stillBox } from './hammerStand';
import {
  checkIcon, chestIcon, cloverIcon, coinIcon, crossIcon, gemIcon, hammersIcon, skillIcon, starIcon, shieldIcon,
} from './icons';
import { button, stateLine } from './kit';
import { coinsPerCrack } from './text';

const LOOK_ACCENT: Record<string, string> = {
  wood: '#E9AE6A', iron: '#A9C2E8', brass: '#F2B84B', gold: '#FFD23F', plasma: '#7CF6FF',
};
/** This few levels before the road gives a hammer, waiting for it is the first thing to offer. */
const FREE_SOON = 5;
const IDS: EquippedHammer[] = ['standard', ...ALL_HAMMERS.map((h) => h.id)];
const ROMAN = ['I', 'II', 'III'] as const;

/** What it does all the time besides coins, in a few words. */
const TRAIT: Record<HammerId, Array<[icon: () => string, text: string]>> = {
  magnet: [],
  guard: [[shieldIcon, `Saves a streak every ${GUARD_COOLDOWN}s`]],
  fever: [[goldRockIcon, `Gold Fever every ${FEVER_EVERY_CRUSHER} rocks`]],
  prism: [[() => skillIcon('steady'), '+35% Jackpot zone'], [gemIcon, '+1 a Jackpot']],
  lucky: [[cloverIcon, `+${Math.round((LUCKY_ODDS_BONUS - 1) * 100)}% rare geodes`]],
  cosmic: [[() => skillIcon('steady'), '+20% Perfect zone']],
  drill: [[chestIcon, `Chests ${DRILL_CHEST_STEP} rocks sooner`]],
  ember: [[goldRockIcon, `Fever ${EMBER_FEVER_BONUS}s longer`]],
  starfall: [[starIcon, 'Twice the golden geodes']],
};
/** What its perk gives when it goes off (game/hammerPerks.ts). */
const PERK: Record<HammerId, string> = {
  magnet: '+5% coins', guard: 'a spare shield', fever: '+1 to Gold Fever', prism: '+1 gem', lucky: '+1 gem',
  cosmic: '+10% coins', drill: '+1 to chest', ember: '+5% coins', starfall: '+1 gem',
};

/** The still of a hammer from close by: its head as wide as its box, at the top of it, and the haft running out below. */
function closeUp(visual: HammerVisual, cls: string): HTMLElement {
  const [left, top, right] = SPRITE_BOUNDS[`hammer/${visual}`] ?? [14, 8, 80, 90];
  const node = el('span', cls);
  const share = (v: number): string => `${((v / GRID) * 100).toFixed(1)}%`;
  node.style.setProperty('--wide', `${((GRID / (right - left)) * 100).toFixed(1)}%`);
  node.style.setProperty('--mid', share(-(left + right) / 2));
  node.style.setProperty('--top', share(-top));
  // (without the empty edges of the picture)
  node.style.setProperty('--crop', `inset(${share(top)} ${share(GRID - right)} 0 ${share(left)})`);
  const img = spriteImg(`hammer/${visual}`, 'hs-head', hammersIcon());
  // (a picture that cannot be fetched leaves a drawn hammer; its name stands below in any case)
  img.addEventListener('error', () => img.replaceWith(el('span', 'hs-head', hammersIcon())), { once: true });
  node.append(img);
  return node;
}
/** What stands under it: one short word. */
const shortName = (visual: HammerVisual): string => visual.charAt(0).toUpperCase() + visual.slice(1);

/** The still of a hammer as a picture whose foot stands on the lower edge of its box and that fills its height. */
function standing(visual: HammerVisual, cls: string): HTMLElement {
  const [, top, , low] = SPRITE_BOUNDS[`hammer/${visual}`] ?? [0, 2, 0, 90];
  const foot = stillBox(visual, 1).foot;
  const size = 1 / (foot - top / GRID);
  const node = el('span', cls);
  node.style.setProperty('--size', `${(size * 100).toFixed(1)}%`);
  node.style.setProperty('--sink', `${((1 - Math.min(foot, low / GRID)) * size * -100).toFixed(1)}%`);
  node.append(spriteImg(`hammer/${visual}`, 'hs-pic'));
  return node;
}

export interface Rack {
  /** Its lines, the rack and the button, in the order they stand in. */
  nodes: HTMLElement[];
  /** Name, notches and what the road gives: for the plate under the stage. */
  plate: HTMLElement[];
  readonly selected: EquippedHammer;
  select(id: EquippedHammer, leaves?: number): void;
  /** The next one in the rack, for a swipe. */
  step(by: number): void;
  visual(): HammerVisual;
  forged(): number;
  accent(): string;
  name(): string;
  /** The hammers beside it, to be fetched ahead. */
  near(): HammerVisual[];
  sync(): void;
  signature(): string;
  /** A small card left open is not what the next visit is about. */
  shut(): void;
}

/** `struck`: the next picture on the stage is a blow. `picked`: another one is looked at; the old one leaves to this side. */
export function createRack(ctx: SheetContext, page: () => HTMLElement, hooks: { struck(): void; picked(side: number): void }): Rack {
  const { engine, sound } = ctx;
  const state = (): ReturnType<typeof engine.state> => engine.state();
  let selected: EquippedHammer = state().equippedHammer;

  const visualOf = (id: EquippedHammer): HammerVisual => (id === 'standard' ? hammerLookForLevel(state().hammerLevel) : id);
  const accentOf = (id: EquippedHammer): string => (id === 'standard' ? LOOK_ACCENT[visualOf(id)] ?? '#FFD23F' : getHammer(id).accent);
  const lookAt = (): number => HAMMER_LOOK_LEVELS.findIndex((l) => l.visual === visualOf('standard'));
  const nameOf = (id: EquippedHammer): string => (id === 'standard' ? HAMMER_LOOK_LEVELS[lookAt()]?.name ?? 'Hammer' : getHammer(id).name);
  const owns = (id: EquippedHammer): boolean => id === 'standard' || state().ownedHammers.includes(id);

  function select(id: EquippedHammer, leaves?: number): void {
    closeCard();
    if (selected === id) return;
    const side = leaves ?? (IDS.indexOf(id) > IDS.indexOf(selected) ? -1 : 1);
    selected = id;
    sound.ui('tabTick');
    hooks.picked(side);
    ctx.refresh();
  }

  // ---------------------------------------------------------------- what it does
  // (rounded down: a forge step must read as the 1% it is)
  const coinShare = (id: EquippedHammer): number =>
    Math.floor(1e-6 + (hammerCoinMult(id) * (1 + engine.hammerMastery(id).bonus) * (1 + FORGE_BONUS * forgeStep(state(), id)) - 1) * 100);

  const facts = (id: EquippedHammer): string[] => {
    const fact = (icon: string, text: string): string => `<span class="hs-fact">${icon}<b>${text}</b></span>`;
    if (id === 'standard') {
      // (its five forms stand below, as pictures; what it earns is on the plate)
      return ['', ''];
    }
    const share = coinShare(id);
    const traits = TRAIT[id].map(([icon, text]) => fact(icon(), text));
    // two at most: the small bonus of its notches is told on their own card
    const coins = share > 0 && traits.length < 2 ? [fact(coinIcon(), `+${share}% coins`)] : [];
    return [[...coins, ...traits].join(''), fact(skillIcon('combo'), `Every ${PERK_PIPS} Perfects: ${PERK[id]}`)];
  };

  /** A hammer the Level Road will give for nothing: at which level, and how many are left to it (0: it waits there). */
  const freeOf = (id: EquippedHammer): { level: number; left: number } | null => {
    const s = state();
    const level = id === 'standard' || owns(id) ? null : freeHammerLevel(id);
    return level === null || s.claimedLevels.includes(level) ? null : { level, left: Math.max(0, level - s.artisanLevel) };
  };
  const freeWords = ({ level, left }: { level: number; left: number }): [string, string] =>
    left ? [`Free at level ${level}`, `${left} ${left === 1 ? 'level' : 'levels'} to go`] : ['Free on the road', 'Yours to collect now'];
  const toRoad = (): void => ctx.open('road');

  // ---------------------------------------------------------------- the rack
  interface Cell { node: HTMLButtonElement; peg: HTMLElement; word: HTMLElement; tag: HTMLElement; flag: HTMLElement; visual: HammerVisual }
  const cells = new Map<EquippedHammer, Cell>();
  const cellNode = (id: EquippedHammer): HTMLElement => {
    const visual = visualOf(id);
    const peg = closeUp(visual, 'hs-peg');
    const word = el('b', 'hs-word', shortName(visual));
    const tag = el('small', 'hs-tag');
    const flag = el('i', 'hs-flag', checkIcon());
    const node = press('hs-cell', '', `hammer-card-${id}`, () => {
      // once more on the trusty hammer: the five forms it takes
      if (selected === id && id === 'standard') openCard(looksCard);
      else select(id);
    });
    node.append(peg, word, tag, flag);
    cells.set(id, { node, peg, word, tag, flag, visual });
    const li = el('li');
    li.append(node);
    return li;
  };
  const put = (node: HTMLElement, name: string, value: string): void => {
    if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  };
  const patchCell = (id: EquippedHammer): void => {
    const cell = cells.get(id)!;
    const s = state();
    const def = id === 'standard' ? null : getHammer(id);
    const owned = owns(id);
    const held = s.equippedHammer === id;
    const visual = visualOf(id);
    if (visual !== cell.visual) {
      const peg = closeUp(visual, 'hs-peg');
      cell.peg.replaceWith(peg);
      cell.word.textContent = shortName(visual);
      Object.assign(cell, { peg, visual });
    }
    const tag = held ? '' : owned ? 'Yours' : def?.digFloor ? `Floor ${def.digFloor}` : `${gemIcon()}${formatNum(def!.gemCost)}`;
    if (cell.tag.dataset.text !== tag) {
      cell.tag.dataset.text = tag;
      cell.tag.innerHTML = tag;
    }
    const was = cell.node.classList.contains('is-held');
    setClass(cell.node, 'is-held', held);
    setClass(cell.node, 'is-selected', selected === id);
    put(cell.node, 'aria-pressed', String(selected === id));
    put(cell.node, 'aria-label', `${nameOf(id)}${held ? ', in your hand' : owned ? ', yours' : def?.digFloor ? `, Deep Dig floor ${def.digFloor}` : `, ${def!.gemCost} gems`}`);
    if (held && !was && painted) pop(cell.flag, 1.6, 300);
  };

  // ---------------------------------------------------------------- the one button
  const act = (box: HTMLElement): void => {
    const s = state();
    const id = selected;
    const put = (...nodes: Node[]): void => box.replaceChildren(...nodes);
    if (s.equippedHammer === id) {
      const next = id === 'standard' ? null : nextForge(s, id);
      if (next && s.gems >= next.cost) {
        return put(button({ kind: 'go', label: `Forge step ${next.step}`, price: `${gemIcon()}${formatNum(next.cost)}`, testid: 'hammer-action', onClick: () => {
          if (!engine.forge(id as HammerId)) ctx.denied(box);
        } }));
      }
      const left = engine.gemBoostsLeft();
      if (left) {
        const lacks = GEM_BOOST.cost - s.gems;
        return put(button({
          kind: lacks > 0 ? 'later' : 'go', label: `2x coins, ${GEM_BOOST.rocks} rocks`, price: `${gemIcon()}${GEM_BOOST.cost}`,
          note: lacks > 0 ? `${formatNum(lacks)} more gems` : `${left} left today`, testid: 'hammer-action', onClick: () => {
            if (lacks > 0) openCard(hintCard('Gems come from Jackpots and goals', () => ctx.open('goals')));
            else if (!engine.buyGemBoost()) ctx.denied(box);
            ctx.refresh();
          },
        }));
      }
      const line = stateLine(left === 0 ? 'More double coins tomorrow' : 'In your hand');
      line.dataset.testid = 'hammer-action';
      return put(line);
    }
    if (owns(id)) {
      return put(button({ kind: 'go', label: 'Equip', testid: 'hammer-action', onClick: () => {
        hooks.struck();
        if (engine.equipHammer(id)) sound.ui('tap');
        ctx.refresh();
      } }));
    }
    const def = getHammer(id as HammerId);
    if (def.digFloor) {
      const dig = engine.dig.view();
      return put(button({ kind: 'later', label: `Reach Deep Dig floor ${def.digFloor}`, testid: 'hammer-action', onClick: () => {
        if (!dig.unlocked) return openCard(hintCard(dig.unlockHint));
        ctx.close();
        // the way in belongs to the bench, and it knows what has to happen first
        document.querySelector<HTMLElement>('[data-testid="dig-btn"]')?.click();
      } }));
    }
    const short = def.gemCost - s.gems;
    const buy = (kind: 'go' | 'quiet'): HTMLElement => button({ kind, label: 'Buy', price: `${gemIcon()}${formatNum(def.gemCost)}`, testid: kind === 'go' ? 'hammer-action' : 'hammer-buy', onClick: () => {
      hooks.struck();
      if (!engine.purchaseSpecialHammer(def.id)) ctx.denied(box);
      ctx.refresh();
    } });
    // nearly there for nothing: that is the way to it, and gems are only for who cannot wait
    const free = freeOf(id);
    if (free && free.left <= FREE_SOON) {
      const [label, note] = freeWords(free);
      return put(button({ kind: 'go', label, note, testid: 'hammer-action', onClick: toRoad }), ...(short > 0 ? [] : [buy('quiet')]));
    }
    if (short > 0) {
      return put(button({ kind: 'later', label: `${formatNum(short)} more gems`, testid: 'hammer-action', onClick: () => {
        openCard(hintCard('Gems come from Jackpots and goals', () => ctx.open('goals')));
      } }));
    }
    put(buy('go'));
  };

  // ---------------------------------------------------------------- the small card over the rack
  let card: HTMLElement | null = null;
  type Card = { title: string; nodes: Node[]; cls?: string };
  function closeCard(): void {
    const node = card;
    if (!node) return;
    card = null;
    notches.focus({ preventScroll: true });
    const out = animate(node.lastElementChild as HTMLElement, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(24px)', opacity: 0 }], { duration: 140, easing: 'ease-in', fill: 'forwards' });
    if (out) out.onfinish = () => node.remove();
    else node.remove();
    node.style.pointerEvents = 'none';
  }
  function openCard(build: () => Card): void {
    closeCard();
    const { title, nodes, cls } = build();
    const node = el('div', 'hs-veil');
    const box = el('section', `hs-card ${cls ?? ''}`, '', 'hammer-notes');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', title);
    const head = el('header', '', '<h4></h4>');
    head.firstElementChild!.textContent = title;
    const x = press('hs-x', crossIcon(), 'hammer-notes-close', closeCard);
    x.setAttribute('aria-label', 'Close');
    head.append(x);
    box.append(head, ...nodes);
    node.append(box);
    node.addEventListener('click', (ev) => {
      if (ev.target === node) closeCard();
    });
    page().append(node);
    card = node;
    sound.ui('open');
    animate(box, [{ transform: 'translateY(28px)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
    x.focus({ preventScroll: true });
  }

  const hintCard = (text: string, go?: () => void) => (): Card => ({
    title: text, cls: 'is-hint', nodes: go ? [button({ kind: 'go', label: 'Go to Goals', testid: 'hammer-goals', onClick: go })] : [],
  });

  /** Five notches, one after the other, for the rocks opened with it. */
  const notchTrack = (id: EquippedHammer): HTMLElement => {
    const m = engine.hammerMastery(id);
    const steps = HAMMER_MASTERY_AT.slice(0, m.max);
    const box = el('div', 'hs-mastery');
    const from = m.level > 0 ? steps[m.level - 1]! : 0;
    const track = el('ol', '', steps.map((_, i) => {
      const p = i < m.level ? 1 : i > m.level || m.need === null ? 0 : clamp01((m.cracks - from) / Math.max(1, m.need - from));
      return `<li class="${i < m.level ? 'is-cut' : ''}"><i style="--p:${p.toFixed(3)}"></i></li>`;
    }).join(''));
    const each = Math.round(HAMMER_MASTERY_BONUS * 100);
    box.append(track, el('p', '', m.need === null
      ? `All five notches: <b>+${Math.round(m.bonus * 100)}% coins</b>`
      : `Next notch at ${formatNum(m.need)} rocks: <b>+${each}% coins</b>`));
    return box;
  };
  const usedFor = (id: EquippedHammer): string => {
    const { cracks } = engine.hammerMastery(id);
    if (!cracks) return '';
    return `Used for ${formatNum(cracks)} ${cracks === 1 ? 'rock' : 'rocks'}`;
  };

  /** Where each forge step sits on the hammer: the middle and the side of a square, in shares of its frame. */
  const CLOSE = [[0.5, 0.5, 0.34], [0.5, 0.75, 0.38], [0.5, 0.27, 0.6]] as const;
  const forgeCard = (): Card => {
    const id = selected as HammerId;
    const s = state();
    const step = forgeStep(s, id);
    const row = el('ol', 'hs-steps');
    ROMAN.forEach((n, i) => {
      const [x, y, side_] = CLOSE[i]!;
      const pic = still('hs-step-art', () => !!sprite(`hammer/${id}`), (c, w, h) => {
        const tall = Math.max(w, h) / side_;
        const { size, foot } = stillBox(id, tall);
        const px = w / 2 - (x - 0.5) * tall;
        // the foot of the haft stands at 0.919 of the frame
        const py = h / 2 + (0.919 - y) * tall;
        c.drawImage(sprite(`hammer/${id}`)!, px - size / 2, py - size * foot, size, size);
        drawParts(c, id, px, py, tall, i + 1);
      });
      const li = el('li', i < step ? 'is-made' : i === step ? 'is-next' : '');
      li.append(pic.node, el('b', '', n), el('small', '', i < step ? checkIcon() : i === step ? `${gemIcon()}${formatNum(FORGE_COST[i as 0 | 1 | 2])}` : ''));
      row.append(li);
    });
    return { title: usedFor(id) || 'Waiting for its first rock', nodes: [notchTrack(id), el('p', 'hs-forge-line', `Forging: each step adds a part and <b>+1% coins</b>`), row] };
  };
  const looksCard = (): Card => {
    const now = lookAt();
    const row = el('ol', 'hs-looks');
    HAMMER_LOOK_LEVELS.forEach((look, i) => {
      const li = el('li', i === now ? 'is-now' : '');
      li.append(standing(look.visual, 'hs-peg'), el('small', '', i <= now ? (i === now ? 'Now' : '') : `Power ${look.level}`));
      li.title = `${look.name}, Power ${look.level}`;
      row.append(li);
    });
    return { title: usedFor('standard') || 'Waiting for its first rock', nodes: [notchTrack('standard'), row] };
  };

  // ---------------------------------------------------------------- the nodes
  const name = el('h3', '', '', 'hammer-name');
  const sub = el('p', 'ar-sub');
  const title = el('div', 'ar-title');
  title.append(name, sub);
  const notches = press('hs-notches', '', 'hammer-notches', () => openCard(selected === 'standard' ? looksCard : forgeCard));
  const free = press('hs-free', '<b></b><small></small>', 'hammer-free', toRoad);
  free.hidden = true;
  const earn = el('p', 'hs-earn', `${coinIcon()}<b></b>`);
  const lines = [el('p', 'hs-line'), el('p', 'hs-line')];
  const words = el('div', 'hs-facts');
  words.append(...lines);
  const rack = el('div', 'hs-rack');
  for (const row of [IDS.slice(0, 5), IDS.slice(5)]) {
    const ul = el('ul');
    const wood = el('i', 'hs-wood');
    wood.append(spriteImg('hammer/shop_rack', ''));
    ul.append(wood, ...row.map(cellNode));
    rack.append(ul);
  }
  const box = el('div', 'hs-act');
  let painted = false;
  const last = { id: '' as string, notches: '', facts: '', act: '' };

  const sync = (): void => {
    const s = state();
    const id = selected;
    const step = forgeStep(s, id);
    const owned = owns(id);
    const same = last.id === id;
    last.id = id;
    setText(name, nameOf(id));
    setText(sub, owned ? usedFor(id) : 'Not yours yet');
    // the notches: forge steps of a special hammer, forms of the trusty one
    const marks = id === 'standard'
      ? `forms ${lookAt()}`
      : ROMAN.map((n, i) => `<i class="${i < step ? 'is-on' : ''}">${n}</i>`).join('');
    if (last.notches !== marks) {
      const lit = last.notches !== '' && same && painted;
      last.notches = marks;
      if (id === 'standard') {
        const now = lookAt();
        notches.replaceChildren(...HAMMER_LOOK_LEVELS.map((look, i) => {
          const tile = el('span', `hs-form ${i <= now ? 'is-on' : i === now + 1 ? 'is-next' : ''} ${i === now ? 'is-now' : ''}`);
          tile.append(closeUp(look.visual, 'hs-peg'), ...(i === now + 1 ? [el('small', '', `Power ${look.level}`)] : []));
          return tile;
        }));
      } else notches.innerHTML = marks;
      // its forms are pictures: they take the place of the lines
      setClass(page(), 'is-own', id === 'standard');
      if (id === 'standard') words.append(notches);
      else title.after(notches);
      if (lit) notches.querySelectorAll('.is-on').forEach((n) => pop(n, 1.25, 260));
    }
    notches.hidden = !owned;
    notches.setAttribute('aria-label', id === 'standard' ? 'Its five forms' : `Forged ${step} of 3, and its notches`);
    // close to it the button below says the same
    const gift = freeOf(id);
    free.hidden = !gift || gift.left <= FREE_SOON;
    if (gift) freeWords(gift).forEach((text, i) => setText(free.children[i] as HTMLElement, text));
    earn.hidden = id !== 'standard';
    if (!earn.hidden) setText(earn.querySelector('b')!, `${formatNum(coinsPerCrack(engine, s.hammerLevel))} a crack`);
    const said = facts(id);
    if (last.facts !== said.join()) {
      last.facts = said.join();
      said.forEach((html, i) => (lines[i]!.innerHTML = html));
    }
    IDS.forEach(patchCell);
    const next = id === 'standard' ? null : nextForge(s, id);
    const key = [id, owned, s.equippedHammer === id, owned ? !!next && s.gems >= next.cost && next.step : s.gems, gift?.left, engine.gemBoostsLeft() && [engine.gemBoostsLeft(), Math.min(GEM_BOOST.cost, s.gems)]].join();
    if (last.act !== key) {
      last.act = key;
      act(box);
    }
    painted = true;
  };

  return {
    nodes: [words, rack, box],
    plate: [title, notches, free, earn],
    get selected() {
      return selected;
    },
    select,
    step: (by) => select(IDS[(IDS.indexOf(selected) + by + IDS.length) % IDS.length]!, -by),
    visual: () => visualOf(selected),
    forged: () => (owns(selected) ? forgeStep(state(), selected) : 0),
    accent: () => accentOf(selected),
    name: () => nameOf(selected),
    near: () => [IDS[IDS.indexOf(selected) + 1], IDS[IDS.indexOf(selected) - 1]].filter((n): n is EquippedHammer => !!n).map(visualOf),
    sync,
    signature() {
      const s = state();
      return `${selected}|${s.gems}|${s.ownedHammers.length}|${s.equippedHammer}|${s.hammerLevel}|${forgeStep(s, selected)}|${engine.gemBoostsLeft()}|${engine.hammerMastery(selected).level}|${engine.dig.view().unlocked}|${freeOf(selected)?.left}`;
    },
    shut() {
      card?.remove();
      card = null;
    },
  };
}
