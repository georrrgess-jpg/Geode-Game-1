/** The tab "Open": the round door alive, the keys on their rack, one green button, and the facts behind two quiet ones. */
import { getCrystal, getTier } from '../data/catalog';
import { button as kitButton, meter } from '../ui/kit';
import { loadPack, spriteUrl } from '../render/sprites';
import { button, el, type UiContext } from '../ui/dom';
import { skinById, SKINS } from './catalog';
import { art, dustImg, gemSvg, img, keyImg, rarityClass } from './uiArt';
import { CRAFT_COST, KEY_WAYS, PITY, SKIN_RARITY, type VaultView } from './types';

export interface OpenPage {
  node: HTMLElement;
  paint(v: VaultView): void;
}

/** As many keys hang on the rack; above that a number says it. */
const RACK = 10;

const pct = (chance: number): string => `${+(chance * 100).toFixed(1)}%`;

/** The keys on their rail. */
function rack(keys: number): string {
  if (!keys) return '<p>No key yet</p>';
  if (keys > RACK) return `${keyImg()}<b>${keys} keys</b>`;
  return keyImg().repeat(keys);
}

const guarantees = (v: VaultView): Array<[keyof typeof PITY, number]> =>
  ([['EPIC', v.pity.epic], ['LEGENDARY', v.pity.legendary], ['CELESTIAL', v.pity.celestial], ['PRIMORDIAL', v.pity.primordial]] as Array<[keyof typeof PITY, number]>)
    .filter(([r]) => v.odds.some((o) => o.rarity === r));

export function oddsBody(v: VaultView): HTMLElement {
  const node = el('div', 'vq');
  const odds = el('ul', 'vq-odds', '', 'vault-odds');
  for (const { rarity: r, chance } of v.odds) {
    odds.appendChild(el('li', '', `${gemSvg(r)}<span>${SKIN_RARITY[r].label}</span><b>${pct(chance)}</b>`));
  }
  const pity = el('ul', 'vq-pity', '', 'vault-pity');
  for (const [r, n] of guarantees(v)) {
    const label = `${SKIN_RARITY[r].label}${r === 'PRIMORDIAL' ? '' : ' or better'}`;
    pity.appendChild(el('li', rarityClass(r), `<span>${label}</span><b>${n === 1 ? 'next open' : `within ${n} opens`}</b><i><u style="transform:scaleX(${(PITY[r] - n) / PITY[r]})"></u></i>`));
  }
  node.append(el('h3', '', 'Each open'), odds);
  if (v.odds.some((o) => o.rarity === 'PRIMORDIAL')) node.append(el('p', '', 'Primordial: 0.1% each open, about 1 in 400 with guarantees.'));
  node.append(el('h3', '', 'Guaranteed'), pity,
    el('p', '', 'A skin you already have pays gilding dust and counts toward its next star. Dust crafts skins you are missing.'));
  return node;
}

export function keysBody(v: VaultView): HTMLElement {
  const node = el('div', 'vq');
  const list = el('ul', 'vq-ways');
  for (const { keys, text } of KEY_WAYS) list.appendChild(el('li', '', `<b>${keyImg()}${keys}</b><span>${text}</span>`));
  node.append(meter(v.crackMeter.have, v.crackMeter.need, 'rocks to the next key').el, list, el('p', '', 'Keys come from playing, and from nothing else.'));
  return node;
}

export function createOpenPage(
  ui: UiContext, hooks: { open(count: 1 | 10, from: HTMLElement): void; place(tier: number): void; ask(title: string, body: HTMLElement, testid: string): void },
): OpenPage {
  const { engine } = ui;
  const node = el('div', 'vp vp-open', '', 'vault-page-open');

  const door = el('div', 'vd');
  door.setAttribute('aria-hidden', 'true');
  const turn = el('div', 'vd-wheel');
  turn.append(img(art('wheel'), ''));
  const plate = img(art('roll_door') || art('dial'), 'vd-plate');
  // the round door travels with the opening's pictures; until they come its dial stands in
  if (!art('roll_door')) void loadPack('vault-roll').then(() => art('roll_door') && (plate.src = art('roll_door')));
  door.append(el('i', 'vd-light'), plate, el('i', 'vd-seam'), img(art('dial'), 'vd-dial'), turn, img(art('keyhole'), 'vd-hole'),
    el('i', 'vd-dust'), el('i', 'vd-dust'), el('i', 'vd-dust'));

  const rail = el('div', 'vd-rack', '', 'vault-rack');
  const sure = el('p', 'vd-sure', '', 'vault-sure');
  const opens = el('div', 'vd-opens');
  const one = kitButton({ kind: 'go', label: 'Open 1', price: `${keyImg()}<span>1 key</span>`, testid: 'vault-open-1', onClick: () => hooks.open(1, one) });
  const ten = kitButton({ kind: 'go', label: 'Open 10', price: `${keyImg()}<span>10 keys</span>`, testid: 'vault-open-10', onClick: () => hooks.open(10, ten) });
  opens.append(ten, one);

  const facts = el('div', 'vd-facts');
  const next = meter(0, 1, 'rocks to the next key');
  next.el.dataset.testid = 'vault-next-key';
  // it leads to the place where it is found
  const wanted = button('vd-wanted', '', 'vault-wanted', () => {
    const w = engine.vault.view().wanted;
    if (w && !w.done) hooks.place(getCrystal(w.crystalId).tier);
  });
  const goal = el('div', 'vd-goal', '', 'vault-goal');
  const saved = meter(0, 1, 'dust');
  goal.append(el('b'), saved.el);
  facts.append(next.el, wanted, goal);

  const quiet = el('div', 'vd-quiet');
  quiet.append(
    // ---- YOUR SKINS: the way to the hammer room, where they are looked at, crafted and put on (hud.ts listens)
    button('kb kb-quiet', 'Your skins', 'vault-skins-btn', () => ui.root.dispatchEvent(new CustomEvent('go-skins'))),
    button('kb kb-quiet', 'Odds and guarantees', 'vault-odds-btn', () => hooks.ask('Odds and guarantees', oddsBody(engine.vault.view()), 'vault-odds-card')),
    button('kb kb-quiet', 'How to get keys', 'vault-keys-btn', () => hooks.ask('How to get keys', keysBody(engine.vault.view()), 'vault-keys-card')),
  );
  node.append(door, rail, sure, opens, facts, quiet);

  let hung = -1;
  return {
    node,
    paint(v) {
      if (hung !== v.keys) {
        hung = v.keys;
        rail.innerHTML = rack(v.keys);
        rail.setAttribute('aria-label', `${v.keys} ${v.keys === 1 ? 'key' : 'keys'}`);
      }
      const epic = v.pity.epic;
      sure.innerHTML = `${gemSvg('EPIC')}<span>${epic === 1 ? 'Epic or better on the next open' : `Epic or better within ${epic} opens`}</span>`;
      // one green button: the ten once they can be opened. Slate is only for what is out of reach
      const face = v.keys >= 10 ? 'is-wood' : v.keys >= 1 ? 'kb-go' : 'kb-later';
      for (const c of ['kb-go', 'is-wood', 'kb-later']) one.classList.toggle(c, c === face);
      one.setAttribute('aria-disabled', String(v.keys < 1));
      // beside nine keys it would look like a near miss: it is there once it can be used
      ten.hidden = v.keys < 10;
      next.set(v.crackMeter.have, v.crackMeter.need);

      wanted.hidden = !v.wanted;
      if (v.wanted) {
        const crystal = getCrystal(v.wanted.crystalId);
        wanted.innerHTML = `<p><b></b><small></small></p><span>${v.wanted.done ? 'Found' : `${keyImg()}+${v.wanted.keys}`}</span>`;
        wanted.prepend(img(spriteUrl(`crystal/${crystal.id}`) ?? '', ''));
        wanted.querySelector('b')!.textContent = `Wanted: ${crystal.name}`;
        wanted.querySelector('small')!.textContent = v.wanted.done ? 'A new one is wanted tomorrow' : `Today in ${getTier(crystal.tier).place}`;
      }
      const pin = v.pinned && !v.owned[v.pinned] ? skinById(v.pinned) : undefined;
      goal.hidden = !pin;
      node.classList.toggle('has-goal', !!pin);
      if (pin) {
        goal.querySelector('b')!.innerHTML = `${dustImg()}<span></span>`;
        goal.querySelector('b span')!.textContent = `Saving for ${pin.name}`;
        saved.set(Math.min(v.dust, CRAFT_COST[pin.rarity]), CRAFT_COST[pin.rarity]);
      }
      node.classList.toggle('is-full', SKINS.every((s) => v.owned[s.id]));
    },
  };
}
