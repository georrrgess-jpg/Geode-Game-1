/** The camp at the mouth of the mine: lanterns, gear, depth milestones, the relic collection. */
import { formatNum } from '../shared/theme';
import { spriteUrl } from '../render/sprites';
import { burst, button, centreIn, el, pop, type UiContext } from '../ui/dom';
import { checkIcon, closeIcon, gemIcon, lanternIcon, lockIcon } from '../ui/icons';
import { digImg, gearArt, hammerUrl, oreIcon, relicImg } from './uiArt';
import type { DigView, GearId, RelicId } from './types';

export type CampTab = 'gear' | 'depths' | 'relics';

export interface CampState {
  tab: CampTab;
  relic: RelicId | null;
}

const HAMMER_AT: Record<number, string> = { 5: 'drill', 10: 'ember', 15: 'starfall' };

export function renderCamp(
  ui: UiContext, v: DigView, state: CampState, on: { close(): void; start(): void; redraw(): void },
): HTMLElement {
  const { engine, sound } = ui;
  const save = v.save;
  const node = el('div', 'dg-camp');

  const head = el('div', 'dg-head');
  const close = button('dg-x', closeIcon(), 'dig-close', on.close);
  close.setAttribute('aria-label', 'Leave the Deep Dig');
  head.append(
    close,
    el('h2', 'dg-title', 'Deep Dig'),
    el('span', 'dg-ore', `${oreIcon()}<b data-testid="dig-ore">${formatNum(save.ore)}</b>`),
  );

  const full = save.lanterns >= v.maxLanterns;
  const lamps = Array.from({ length: v.maxLanterns }, (_, i) =>
    `<span class="dg-lamp${i < save.lanterns ? ' on' : ''}">${lanternIcon()}</span>`).join('');
  const hero = el('div', 'dg-mouth', `
    <div class="dg-mouthart">${digImg('mouth', 'dg-mouthimg')}${save.bestFloor ? `<span class="dg-best"><small>Best</small><b>Floor ${save.bestFloor}</b></span>` : ''}</div>
    <div class="dg-lamps" role="img" aria-label="${save.lanterns} of ${v.maxLanterns} lanterns" data-testid="dig-lanterns">${lamps}</div>
    <div class="dg-charge"><i style="transform:scaleX(${full ? 1 : (save.charge / v.needCharge).toFixed(3)})"></i><span>${
      full ? 'Lanterns full' : `${v.needCharge - save.charge} cracks to the next lantern`}${
      save.bestFloor ? `<em> · best ${save.bestFloor}</em>` : ''}</span></div>`);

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

  if (state.tab === 'gear') {
    for (const g of v.gear) {
      const maxed = g.cost === null;
      const card = el('div', 'dg-gear');
      card.innerHTML = `<span class="dg-gearico">${gearArt(g.id)}</span>
        <span class="dg-gearbody"><b>${g.name}</b><small>${g.text}</small>
        ${g.repeatable ? `<span class="dg-level">Level ${g.level}</span>`
          : `<span class="dg-pips">${Array.from({ length: g.maxLevel }, (_, i) => `<i class="${i < g.level ? 'on' : ''}"></i>`).join('')}</span>`}</span>`;
      const buy = button(
        `btn ${maxed ? 'btn-slate' : 'btn-green'} dg-buy${!maxed && save.ore >= g.cost! ? ' can-buy' : ' is-short'}`,
        maxed ? 'MAX' : `${oreIcon()}<b>${formatNum(g.cost!)}</b>`, `dig-gear-${g.id}`, () => {
          if (maxed) return;
          if (!engine.dig.buyGear(g.id)) return sound.ui('denied');
          sound.ui('buy');
          on.redraw();
          const fresh = node.parentElement?.querySelector<HTMLElement>(`[data-gear="${g.id}"]`);
          if (fresh) flare(ui, fresh, g.id);
        });
      buy.setAttribute('aria-label', maxed ? `${g.name} is at its maximum` : `Upgrade ${g.name} for ${g.cost} ore`);
      card.dataset.gear = g.id;
      card.appendChild(buy);
      body.appendChild(card);
    }
    body.appendChild(el('p', 'dg-note', 'Ore comes from the floors you dig.'));
  } else if (state.tab === 'depths') {
    for (const m of v.milestones) {
      const hammer = HAMMER_AT[m.floor];
      const url = hammer ? spriteUrl(`hammer/${hammer}`) : undefined;
      body.appendChild(el('div', `dg-mile${m.paid ? ' is-paid' : ''}`, `
        <span class="dg-floorno"><small>Floor</small><b>${m.floor}</b></span>
        <span class="dg-mileart">${url ? `<img class="ico" src="${url}" alt="">` : gemIcon()}</span>
        <span class="dg-miletext">${m.label}</span>
        <span class="dg-milemark">${m.paid ? checkIcon() : lockIcon()}</span>`));
    }
    body.appendChild(el('p', 'dg-note', 'Boss rocks guard every fifth floor. The shaft changes after each one.'));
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
      const combo = v.combos?.find((c) => c.relics.includes(picked.id));
      info.innerHTML = `<b>${picked.name} <em class="is-${picked.rarity.toLowerCase()}">${picked.rarity}</em></b><small>${picked.text}</small>${
        combo ? `<small class="dg-combo">With ${v.relics.find((r) => r.id === combo.relics.find((x) => x !== picked.id))?.name}: ${combo.text}</small>` : ''}`;
    } else if (picked) info.innerHTML = '<b>???</b><small>Carry it once in a dig to learn what it does.</small>';
    else info.innerHTML = `<b>${seen.size} of ${v.relics.length} found</b><small>Tap a relic to read it.</small>`;
    body.append(info, grid);
    const set = v.collection;
    if (set) {
      body.appendChild(el('div', `dg-set${set.paid ? ' is-paid' : ''}`, `
        <span class="dg-mileart">${set.paid ? checkIcon() : gemIcon()}</span>
        <span class="dg-miletext"><b>${set.paid ? 'Collection complete' : `Find all ${set.total} relics (${set.found}/${set.total})`}</b><br>${set.label}</span>`, 'dig-collection'));
    }
  }

  const foot = el('div', 'dg-campfoot');
  const resting = v.phase !== 'idle' && v.phase !== 'over';
  const ready = resting || save.lanterns > 0;
  const go = button(
    `btn btn-big ${ready ? 'btn-gold can-buy' : 'btn-slate'} dg-go`,
    resting ? '<b>Continue the dig</b>' : ready
      ? `<b>Descend</b><small>${lanternIcon()} spend 1 lantern</small>`
      : `<b>No lanterns</b><small>Crack ${v.needCharge - save.charge} more rocks</small>`,
    'dig-start', () => {
      if (!ready) return sound.ui('denied');
      on.start();
    });
  const perk = v.perk;
  if (perk) {
    foot.appendChild(el('div', `dg-perk${perk.hammer === 'standard' ? ' is-none' : ''}`, `<img class="ico" src="${hammerUrl(engine.state(), perk.hammer)}" alt="">
      <span><b>${perk.name}</b> ${perk.text}</span>`, 'dig-perk'));
  }
  foot.appendChild(go);

  node.append(head, hero, tabs, body, foot);
  return node;
}

function flare(ui: UiContext, card: HTMLElement, id: GearId): void {
  const host = card.closest<HTMLElement>('.dg-screen');
  if (!host) return;
  const layer = host.querySelector<HTMLElement>('.dg-fx')!;
  const at = centreIn(layer, card);
  pop(card, 1.06, 360);
  burst(layer, at.x, at.y, id === 'lamp' ? ['#FFD23F', '#FFF4DC'] : ['#7CF29C', '#41F5E3', '#FFF4DC'], 22, 110);
  void ui;
}
