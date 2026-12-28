/**
 * The camp at the mouth of the mine, one page and one question: how deep today? The lanterns hang on the beam, the
 * shaft lies on its side with every boss and prize on it, and the one green button goes down.
 */
import { formatNum } from '../shared/theme';
import { spriteHtml } from '../ui/art';
import { button, el, type UiContext } from '../ui/dom';
import { checkIcon, gemIcon, keyIcon, lanternIcon, pinIcon } from '../ui/icons';
import { button as kitButton, page, stateLine } from '../ui/kit';
import { BOSS_KEY_FLOOR } from '../vault/types';
import { bossFor, CART_WINS } from './data';
import { BOSS_ART, digImg, digUrl, gearArt, haulHtml, hammerUrl, moodOf, oreIcon, relicImg } from './uiArt';
import type { DigView, GearId, RelicId } from './types';

export type CampTab = 'gear' | 'relics';

export interface CampState {
  tab: CampTab;
  relic: RelicId | null;
  /** The gear card turned to its words, and whether it speaks of the ore still missing. */
  gear: GearId | null;
  short: boolean;
  /** The stop of the way that was tapped last; null: the next prize. */
  stop: number | null;
  from: number; // the floor the cart stops at
}

export interface CampHooks {
  close(): void;
  start(): void;
  redraw(): void;
  /** A gear was bought: its card is drawn anew and may be celebrated. */
  bought(id: GearId): void;
}

const HAMMER_AT: Record<number, 'drill' | 'ember' | 'starfall'> = { 5: 'drill', 10: 'ember', 15: 'starfall' };
const TABS: readonly { key: CampTab; label: string }[] = [{ key: 'gear', label: 'Gear' }, { key: 'relics', label: 'Relics' }];
const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;

/** What a boss still pays, in words: above floor 10 only the first few a day hold a key. */
export const keyLine = (floor: number, left: number): string =>
  floor >= BOSS_KEY_FLOOR ? 'Always a key' : left > 0 ? `Key: ${left} left today` : 'No key left today';

/** The line under the way for one stop. */
function stopWords(v: DigView, floor: number, keysLeft: number): { title: string; key: string; text: string } {
  if (floor === 1) return { title: 'The top', key: '', text: 'Starts at floor 1' };
  const m = v.milestones.find((x) => x.floor === floor);
  const relics = floor / 5;
  const wins = v.save.fiveWins ?? 0;
  const text = v.carts.includes(floor + 1) ? `Starts at floor ${floor + 1} with ${many(relics, 'relic')}`
    : m && !m.paid ? `First win: ${m.label}`
      : floor === 5 && wins < CART_WINS ? `${many(CART_WINS - wins, 'more win', 'more wins')} here and you may start at floor 6`
        : m ? 'Prize taken' : 'Coins, gems and ore';
  // one reward at a time: what a boss always pays is said once its first win has been paid
  return { title: `Floor ${floor}: ${bossFor(floor)!.name}`, key: m && !m.paid ? '' : keyLine(floor, keysLeft), text };
}

function wayOf(ui: UiContext, v: DigView, state: CampState, on: CampHooks, resting: boolean): HTMLElement {
  const best = v.save.bestFloor;
  const last = Math.max(30, Math.ceil(best / 5) * 5 + 5);
  const next = v.milestones.find((m) => !m.paid)?.floor ?? Math.ceil((best + 1) / 5) * 5;
  // the way in that saves the climb: said in words until a stop is tapped or the cart is already set
  const cart = resting ? 0 : v.carts[v.carts.length - 1] ?? 0;
  const offer = cart > 1 && state.stop === null && state.from === 1;
  const picked = state.stop ?? (!resting && state.from > 1 ? state.from - 1 : null);
  const shown = picked ?? next;
  const node = el('div', 'dg-way', '', 'dig-way');
  const strip = el('div', 'dg-strip');
  strip.dataset.scroll = '';
  const line = el('div', 'dg-line');
  strip.appendChild(line);
  for (let floor = 1; floor <= last; floor += floor === 1 ? 4 : 5) {
    const boss = bossFor(floor);
    const paid = floor > 1 && best >= floor;
    const hammer = HAMMER_AT[floor];
    // a beaten boss with a cart below it is a place to start
    const starts = !resting && floor > 1 && v.carts.includes(floor + 1);
    const prize = paid ? checkIcon('dg-done') : hammer ? spriteHtml(`hammer/${hammer}`, 'ico', gemIcon()) : floor <= 30 ? gemIcon() : keyIcon();
    const b = button(
      `dg-stop${paid ? ' is-paid' : ''}${floor === next ? ' is-next' : ''}${floor > 1 && !paid && floor !== next ? ' is-ahead' : ''}${picked === floor ? ' is-on' : ''}${starts ? ' is-start' : ''}${offer && floor === cart - 1 ? ' is-offer' : ''}`,
      boss ? `<img class="dg-stophead" src="${digUrl(BOSS_ART[boss.id])}" alt="" draggable="false"><b>${floor}</b>${starts ? '<span class="dg-cart">Start</span>' : `<span class="dg-stopprize">${prize}</span>`}`
        : `${digImg('pick', 'dg-stophead')}<b>Top</b>`,
      `dig-stop-${floor}`, () => {
        state.stop = floor;
        const from = floor === 1 ? 1 : floor + 1;
        if (!resting && (from === 1 || v.carts.includes(from))) state.from = from;
        ui.sound.ui('step');
        on.redraw();
      });
    b.style.backgroundImage = `url("${digUrl(`way-${moodOf(floor).key}`)}")`;
    const w = stopWords(v, floor, ui.engine.vault.view().bossKeysLeft);
    b.setAttribute('aria-label', [w.title, w.text, w.key].filter(Boolean).join('. '));
    b.setAttribute('aria-pressed', String(picked === floor));
    line.appendChild(b);
  }
  // you: at the top, on a boss, or in the gallery between two of them
  const at = resting ? v.save.run!.floor : state.from;
  const pin = el('i', 'dg-pin', pinIcon());
  pin.style.setProperty('--at', String(at === 1 ? 0.5 : at % 5 === 0 ? at / 5 + 0.5 : Math.ceil(at / 5)));
  line.appendChild(pin);

  const w = offer ? { title: 'Skip the climb', key: '', text: `Tap ${cart - 1} to start at floor ${cart} with ${many((cart - 1) / 5, 'relic')}` }
    : stopWords(v, shown, ui.engine.vault.view().bossKeysLeft);
  const words = el('p', 'dg-waywords', '<b></b><em></em><small></small>', 'dig-way-words');
  words.querySelector('b')!.textContent = w.title;
  words.querySelector('em')!.textContent = w.key;
  words.querySelector('small')!.textContent = w.text;
  node.append(strip, words);
  // the stop the words speak of is in sight when the camp opens
  strip.dataset.show = String(floor5(shown));
  if (offer) strip.dataset.cart = String(floor5(cart - 1));
  return node;
}
/** Which stop of the way a floor is, counted from the left. */
const floor5 = (floor: number): number => (floor === 1 ? 0 : floor / 5);

function gearCard(ui: UiContext, v: DigView, g: DigView['gear'][number], state: CampState, on: CampHooks): HTMLElement {
  const { engine, sound } = ui;
  const ore = v.save.ore;
  const card = el('div', `dg-gear${state.gear === g.id ? ' is-told' : ''}`);
  card.dataset.gear = g.id;
  const told = state.gear === g.id;
  const need = g.cost === null ? 0 : g.cost - ore;
  const words = told && state.short && need > 0 ? `${formatNum(need)} more ore. Ore blocks and bosses below hold it.` : g.text.replace(/\S*-\S*/g, '<u>$&</u>');
  const face = button('dg-gearface', `<span class="dg-gearart">${gearArt(g.id)}</span><span class="dg-gearbody">${
    told ? `<small>${words}</small>` : `<b>${g.name}</b>${g.repeatable ? `<span class="dg-level">Level ${g.level}</span>`
      : `<span class="dg-pips">${Array.from({ length: g.maxLevel }, (_, i) => `<i class="${i < g.level ? 'on' : ''}"></i>`).join('')}</span>`}`}</span>`,
  `dig-about-${g.id}`, () => {
    state.gear = told && !state.short ? null : g.id;
    state.short = false;
    sound.ui('tap');
    on.redraw();
  });
  face.setAttribute('aria-label', `${g.name}, level ${g.level}. ${g.text}`);
  card.appendChild(face);
  if (g.cost === null) {
    const done = stateLine('Full');
    done.classList.add('dg-full');
    done.dataset.testid = `dig-gear-${g.id}`;
    done.setAttribute('aria-label', `${g.name} is at its maximum`);
    card.appendChild(done);
    return card;
  }
  const buy = button(`btn ${need > 0 ? 'btn-slate' : 'btn-green'} dg-buy`, `${oreIcon()}<b>${formatNum(g.cost)}</b>`, `dig-gear-${g.id}`, () => {
    if (!engine.dig.buyGear(g.id)) {
      sound.ui('denied');
      state.gear = g.id;
      state.short = true;
      return on.redraw();
    }
    sound.ui('buy');
    state.gear = null;
    on.bought(g.id);
  });
  buy.setAttribute('aria-label', `Upgrade ${g.name} for ${g.cost} ore`);
  card.appendChild(buy);
  return card;
}

function relicPage(ui: UiContext, v: DigView, state: CampState, on: CampHooks): HTMLElement[] {
  const seen = new Set(v.save.relicsSeen);
  const grid = el('div', 'dg-grid');
  for (const r of v.relics) {
    const known = seen.has(r.id);
    const b = button(`dg-slot is-${r.rarity.toLowerCase()}${known ? '' : ' is-unknown'}${state.relic === r.id ? ' is-on' : ''}`,
      known ? relicImg(r.id) : `${relicImg(r.id)}<em>?</em>`, undefined, () => {
        state.relic = state.relic === r.id ? null : r.id;
        ui.sound.ui('tap');
        on.redraw();
      });
    b.setAttribute('aria-label', known ? r.name : 'A relic not found yet');
    b.setAttribute('aria-pressed', String(state.relic === r.id));
    grid.appendChild(b);
  }
  const picked = v.relics.find((r) => r.id === state.relic);
  const set = v.collection;
  const info = el('p', 'dg-relicline', '', 'dig-collection');
  if (picked && seen.has(picked.id)) {
    const combo = v.combos.find((c) => c.relics.includes(picked.id));
    const other = combo && v.relics.find((r) => r.id === combo.relics.find((x) => x !== picked.id));
    info.innerHTML = `<b>${picked.name}</b> ${picked.text}${combo && other ? ` <em>With ${other.name}: ${combo.text}</em>` : ''}`;
  } else if (picked) info.innerHTML = '<b>Not found yet</b> Relic chests below hold it.';
  else info.innerHTML = set.paid ? `<b>All ${set.total} found</b> ${set.label}` : `<b>${set.found} of ${set.total} found</b> All of them pay ${set.label}.`;
  return [info, grid];
}

export function renderCamp(ui: UiContext, v: DigView, state: CampState, on: CampHooks): HTMLElement {
  const { engine, sound } = ui;
  const save = v.save;
  const resting = v.phase !== 'idle' && v.phase !== 'over';
  if (!v.carts.includes(state.from)) state.from = 1;
  // before the first floor is behind you there is one thing to know: what digging is for
  const fresh = !save.bestFloor && !save.ore && !save.relicsSeen.length && !save.returned && save.runs <= (resting ? 1 : 0);
  if (fresh) state.tab = 'gear';

  const camp = el('div', `dg-camp is-${state.tab}${fresh ? ' is-fresh' : ''}`);
  const p = page({
    title: 'Deep Dig', body: camp, cls: 'dg-page', onClose: on.close,
    tabs: TABS.map((t) => ({ label: t.label, testid: `dig-tab-${t.key}`, dot: t.key === 'gear' && v.gear.some((g) => g.cost !== null && save.ore >= g.cost) })),
    at: TABS.findIndex((t) => t.key === state.tab),
    onTab: (i) => {
      state.tab = TABS[i]!.key;
      sound.ui('tabTick');
      on.redraw();
    },
  });
  p.pill(`${oreIcon()}<span data-testid="dig-ore">${formatNum(save.ore)}</span>`);
  const x = p.el.querySelector<HTMLElement>('.close-btn')!;
  x.dataset.testid = 'dig-close';
  x.setAttribute('aria-label', 'Leave the Deep Dig');

  // ---- the mouth of the mine: the lanterns that are lit, and the record on the plank
  const lamps = Array.from({ length: v.maxLanterns }, (_, i) =>
    `<span class="dg-lamp${i < save.lanterns ? ' is-lit' : ''}" style="--i:${i}">${lanternIcon()}</span>`).join('');
  const mouth = el('div', 'dg-mouth', `<div class="dg-mouthart"><img src="${digUrl('camp')}" alt="" draggable="false">
    <div class="dg-lamps" role="img" aria-label="${save.lanterns} of ${v.maxLanterns} lanterns lit" data-testid="dig-lanterns">${lamps}</div>
    <p class="dg-best"><small>Deepest</small><b>${save.bestFloor ? `Floor ${save.bestFloor}` : 'None yet'}</b></p></div>`);

  const body = el('div', `dg-body is-${state.tab}`);
  body.dataset.scroll = '';
  if (save.returned) {
    const back = el('div', 'dg-returned', `<span><b>The Deep Dig was rebuilt.</b><small>Your old dig was banked for you:</small>
      <span class="dg-sum">${haulHtml(save.returned) || 'nothing to carry'}</span></span>`, 'dig-returned');
    back.appendChild(button('btn btn-slate btn-sm', '<b>Nice</b>', 'dig-returned-ok', () => {
      sound.ui('claim');
      engine.dig.seenReturn();
      on.redraw();
    }));
    body.appendChild(back);
  }
  if (fresh) {
    body.appendChild(el('div', 'dg-first', `<div class="dg-firststage">${spriteHtml('land/base_pedestal', 'dg-firstbase')}${
      digImg('peek-ore', 'dg-firstfind')}${digImg('peek-coins', 'dg-firstfind is-right')}${spriteHtml('hammer/drill', 'dg-firstpic', gemIcon())}</div>
      <p>Dig down for ore and a new hammer at floor 5</p>`, 'dig-first'));
  } else if (state.tab === 'gear') {
    const grid = el('div', 'dg-gears');
    for (const g of v.gear) grid.appendChild(gearCard(ui, v, g, state, on));
    body.appendChild(grid);
  } else body.append(...relicPage(ui, v, state, on));

  // ---- the one action
  const foot = el('div', 'dg-campfoot');
  const ready = resting || save.lanterns > 0;
  const toGo = v.needCharge - save.charge;
  foot.appendChild(ready
    ? kitButton({
      kind: 'go', testid: 'dig-start', onClick: on.start,
      label: resting ? `Go on, floor ${save.run!.floor}` : v.carts.length ? `Dig from floor ${state.from}` : 'Dig',
      price: resting ? '' : `${lanternIcon()}1 lantern`,
    })
    : kitButton({
      kind: 'later', testid: 'dig-start', label: `${many(toGo, 'rock')} to a lantern`, note: 'Back to the bench', onClick: on.close,
    }));
  if (!ready) foot.appendChild(el('span', 'dg-fill', `<i style="transform:translateX(${((save.charge / v.needCharge) * 100 - 100).toFixed(1)}%)"></i>`));
  const perk = v.perk;
  if (!fresh) foot.appendChild(el('p', 'dg-perk', `<img class="ico" src="${hammerUrl(engine.state(), perk.hammer)}" alt=""><span>${
    perk.hammer === 'standard' ? 'Special hammers each help below' : perk.text}</span>`, 'dig-perk'));

  const tabs = p.el.querySelector<HTMLElement>('.page-tabs')!;
  tabs.hidden = fresh;
  camp.append(mouth, wayOf(ui, v, state, on, resting), tabs, body, foot);
  return p.el;
}
