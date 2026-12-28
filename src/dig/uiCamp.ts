/** The camp at the mouth of the mine: lanterns, gear, the way down with its prizes, the relic collection. */
import { formatNum } from '../shared/theme';
import { spriteHtml } from '../ui/art';
import { button, el, pop, type UiContext } from '../ui/dom';
import { checkIcon, closeIcon, coinIcon, gemIcon, lanternIcon, lockIcon } from '../ui/icons';
import { stateLine } from '../ui/kit';
import { BOSS_KEY_FLOOR, BOSS_KEYS_A_DAY } from '../vault/types';
import { bossFor, DIG_PERKS } from './data';
import { BOSS_ART, digImg, digUrl, gearArt, haulHtml, hammerUrl, oreIcon, relicImg } from './uiArt';
import type { DigView, RelicId } from './types';

export type CampTab = 'gear' | 'depths' | 'relics';

export interface CampState {
  tab: CampTab;
  relic: RelicId | null;
  from: number; // the floor the cart stops at
}

export interface CampHooks {
  close(): void;
  start(): void;
  redraw(): void;
  sparks(node: Element, color: string): void;
}

const HAMMER_AT: Record<number, 'drill' | 'ember' | 'starfall'> = { 5: 'drill', 10: 'ember', 15: 'starfall' };

export function renderCamp(ui: UiContext, v: DigView, state: CampState, on: CampHooks): HTMLElement {
  const { engine, sound } = ui;
  const save = v.save;
  const node = el('div', 'dg-camp');

  const head = el('div', 'dg-head');
  const close = button('dg-x', closeIcon(), 'dig-close', on.close);
  close.setAttribute('aria-label', 'Leave the Deep Dig');
  head.append(
    close,
    el('h2', 'dg-title', 'Deep Dig'),
    el('span', 'dg-ore', `${oreIcon()}<span><b data-testid="dig-ore">${formatNum(save.ore)}</b><small>ore</small></span>`),
  );

  const full = save.lanterns >= v.maxLanterns;
  const lamps = Array.from({ length: v.maxLanterns }, (_, i) =>
    `<span class="dg-lamp${i < save.lanterns ? ' on' : ''}">${lanternIcon()}</span>`).join('');
  const hero = el('div', 'dg-mouth', `
    <div class="dg-mouthart">${digImg('mouth', 'dg-mouthimg')}${save.bestFloor ? `<span class="dg-best"><small>Deepest</small><b>Floor ${save.bestFloor}</b></span>` : ''}</div>
    <div class="dg-lanternbox">
      <div class="dg-lamps" role="img" aria-label="${save.lanterns} of ${v.maxLanterns} lanterns" data-testid="dig-lanterns">${lamps}</div>
      <div class="dg-charge"><i style="transform:scaleX(${full ? 1 : (save.charge / v.needCharge).toFixed(3)})"></i><span>${
        full ? 'Lanterns full: go dig!' : `${v.needCharge - save.charge} rocks to the next lantern`}</span></div>
    </div>`);

  const tabs = el('div', 'dg-tabs');
  tabs.setAttribute('role', 'tablist');
  const canBuy = v.gear.some((g) => g.cost !== null && save.ore >= g.cost);
  for (const [key, label] of [['gear', 'Gear'], ['depths', 'Depths'], ['relics', 'Relics']] as const) {
    const b = button(`dg-tab${state.tab === key ? ' is-on' : ''}`, `${label}${key === 'gear' && canBuy ? '<i class="dot"></i>' : ''}`,
      `dig-tab-${key}`, () => {
        state.tab = key;
        sound.ui('tap');
        on.redraw();
      });
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(state.tab === key));
    tabs.appendChild(b);
  }

  const body = el('div', `dg-body is-${state.tab}`);
  body.dataset.scroll = '';

  if (save.returned) {
    const back = el('div', 'dg-returned', `<span><b>The Deep Dig was rebuilt.</b><small>Your old dig was banked for you:</small>
      <span class="dg-sum">${haulHtml(save.returned) || 'nothing to carry'}</span></span>`, 'dig-returned');
    back.appendChild(button('btn btn-green btn-sm', '<b>Nice</b>', 'dig-returned-ok', () => {
      sound.ui('claim');
      engine.dig.seenReturn();
      on.redraw();
    }));
    body.appendChild(back);
  }

  if (state.tab === 'gear') {
    for (const g of v.gear) {
      const maxed = g.cost === null;
      const short = !maxed && save.ore < g.cost!;
      const card = el('div', 'dg-gear');
      card.innerHTML = `<span class="dg-gearico">${gearArt(g.id)}</span>
        <span class="dg-gearbody"><b>${g.name}</b><small>${g.text}</small>
        ${g.repeatable ? `<span class="dg-level">Level ${g.level}</span>`
          : `<span class="dg-pips">${Array.from({ length: g.maxLevel }, (_, i) => `<i class="${i < g.level ? 'on' : ''}"></i>`).join('')}</span>`}</span>`;
      card.dataset.gear = g.id;
      if (maxed) {
        const done = stateLine('Full');
        done.classList.add('dg-full');
        done.dataset.testid = `dig-gear-${g.id}`;
        done.setAttribute('aria-label', `${g.name} is at its maximum`);
        card.appendChild(done);
        body.appendChild(card);
        continue;
      }
      const buy = button(
        `btn ${short ? 'btn-wait' : 'btn-green can-buy'} dg-buy`,
        `${oreIcon()}<b>${formatNum(g.cost!)}</b>`, `dig-gear-${g.id}`, () => {
          if (!engine.dig.buyGear(g.id)) return sound.ui('denied');
          sound.ui('buy');
          on.redraw();
          const fresh = document.querySelector<HTMLElement>(`.dg-screen [data-gear="${g.id}"]`);
          if (fresh) {
            pop(fresh, 1.05, 360);
            on.sparks(fresh, g.id === 'lamp' ? '#ffd23f' : '#7cf0a0');
          }
        });
      if (short) buy.style.setProperty('--p', (save.ore / g.cost!).toFixed(3));
      buy.setAttribute('aria-label', `Upgrade ${g.name} for ${g.cost} ore`);
      card.appendChild(buy);
      body.appendChild(card);
    }
    body.appendChild(el('p', 'dg-note', 'Ore comes from the ore blocks and bosses below.'));
  } else if (state.tab === 'depths') {
    const way = el('div', 'dg-way');
    const next = v.milestones.find((m) => !m.paid);
    for (const m of v.milestones) {
      const hammer = HAMMER_AT[m.floor];
      const boss = bossFor(m.floor)!;
      way.appendChild(el('div', `dg-mile${m.paid ? ' is-paid' : ''}${m === next ? ' is-next' : ''}`, `
        <span class="dg-floorno"><small>Floor</small><b>${m.floor}</b></span>
        <span class="dg-mileart">${hammer ? spriteHtml(`hammer/${hammer}`, 'ico', gemIcon()) : gemIcon()}</span>
        <span class="dg-miletext"><b>${hammer ? `${hammer[0]!.toUpperCase()}${hammer.slice(1)} hammer` : 'Treasure'}</b>
          <small>${hammer ? DIG_PERKS[hammer].text : m.label}</small></span>
        <span class="dg-mileboss" title="${boss.name}"><img src="${digUrl(BOSS_ART[boss.id])}" alt="${boss.name}"></span>
        <span class="dg-milemark">${m.paid ? checkIcon() : lockIcon()}</span>`));
    }
    body.appendChild(way);
    body.appendChild(el('p', 'dg-note', `A boss waits on every fifth floor. Your first ${BOSS_KEYS_A_DAY} each day pay a vault key, and from floor ${BOSS_KEY_FLOOR} down every one does.`));
  } else {
    const seen = new Set(save.relicsSeen);
    const grid = el('div', 'dg-grid');
    for (const r of v.relics) {
      const known = seen.has(r.id);
      const b = button(`dg-slot is-${r.rarity.toLowerCase()}${known ? '' : ' is-unknown'}${state.relic === r.id ? ' is-on' : ''}`,
        `${relicImg(r.id)}${known ? '' : '<em>?</em>'}`, undefined, () => {
          state.relic = r.id;
          sound.ui('tap');
          on.redraw();
        });
      b.setAttribute('aria-label', known ? r.name : 'Undiscovered relic');
      grid.appendChild(b);
    }
    const picked = v.relics.find((r) => r.id === state.relic);
    const info = el('div', 'dg-relicinfo');
    if (picked && seen.has(picked.id)) {
      const combo = v.combos.find((c) => c.relics.includes(picked.id));
      info.innerHTML = `<b>${picked.name} <em class="is-${picked.rarity.toLowerCase()}">${picked.rarity}</em></b><small>${picked.text}</small>${
        combo ? `<small class="dg-combo">With ${v.relics.find((r) => r.id === combo.relics.find((x) => x !== picked.id))?.name}: ${combo.text}</small>` : ''}`;
    } else if (picked) info.innerHTML = '<b>???</b><small>Open relic chests below to find it.</small>';
    else info.innerHTML = `<b>${seen.size} of ${v.relics.length} relics found</b><small>Relics come from chests below and last one dig. Tap one to read it.</small>`;
    body.append(info, grid);
    const set = v.collection;
    body.appendChild(el('div', `dg-set${set.paid ? ' is-paid' : ''}`, `
      <span class="dg-mileart">${set.paid ? checkIcon() : coinIcon()}</span>
      <span class="dg-miletext"><b>${set.paid ? 'Collection complete' : `Find all ${set.total} (${set.found}/${set.total})`}</b><small>${set.label}</small></span>`, 'dig-collection'));
  }

  const foot = el('div', 'dg-campfoot');
  const resting = v.phase !== 'idle' && v.phase !== 'over';
  const ready = resting || save.lanterns > 0;
  const go = button(
    `btn btn-big ${ready ? 'btn-gold can-buy' : 'btn-wait'} dg-go`,
    resting ? `<b>Continue the dig</b><small>Floor ${save.run!.floor} · ${save.run!.swings} swings left</small>` : ready
      ? `<b>${state.from > 1 ? `Ride to floor ${state.from}` : 'Descend'}</b><small>${lanternIcon()} 1 lantern · ${v.startSwings} swings</small>`
      : `<b>No lanterns</b><small>Crack ${v.needCharge - save.charge} more rocks</small>`,
    'dig-start', () => {
      if (!ready) return sound.ui('denied');
      on.start();
    });
  if (!ready) go.style.setProperty('--p', (save.charge / v.needCharge).toFixed(3));
  // the mine cart: every beaten boss leaves a stop to start from
  if (!v.carts.includes(state.from)) state.from = 1;
  if (v.carts.length && !resting && ready) {
    const line = el('div', 'dg-carts', '<i></i>', 'dig-carts');
    line.setAttribute('role', 'group');
    line.setAttribute('aria-label', 'Start from');
    for (const floor of [1, ...v.carts]) {
      const relics = Math.floor((floor - 1) / 5);
      const b = button(`dg-stop${state.from === floor ? ' is-on' : ''}`, `<b>Floor ${floor}</b><small>${
        relics ? `+${relics} ${relics === 1 ? 'relic' : 'relics'}` : 'The top'}</small>`, `dig-cart-${floor}`, () => {
        state.from = floor;
        sound.ui('step');
        on.redraw();
      });
      b.setAttribute('aria-pressed', String(state.from === floor));
      line.appendChild(b);
    }
    foot.appendChild(line);
  }
  const perk = v.perk;
  foot.appendChild(el('div', `dg-perk${perk.hammer === 'standard' ? ' is-none' : ''}`, `<img class="ico" src="${hammerUrl(engine.state(), perk.hammer)}" alt="">
    <span><b>${perk.name}</b> ${perk.text}</span>`, 'dig-perk'));
  foot.appendChild(go);

  node.append(head, hero, tabs, body, foot);
  return node;
}
