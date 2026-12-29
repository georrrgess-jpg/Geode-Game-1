/** The Vault's page: a chamber with the great door in it, and a desk with the keys, one green button and a few facts. */
import { getCrystal, getTier } from '../data/catalog';
import { button as kitButton, meter } from '../ui/kit';
import { loadPack, spriteUrl } from '../render/sprites';
import { animate, button, el, reducedMotion, setClass, type UiContext } from '../ui/dom';
import { skinById, SKINS } from './catalog';
import { BOLTS, DOOR, DOOR_PACK, type DoorPartName } from './doorParts';
import { createCapsuleBadge } from './capsuleBadge';
import { art, dustImg, gemSvg, img, keyImg, rarityClass, skinPic } from './uiArt';
import { whenStills } from './skinArt';
import { CRAFT_COST, KEY_WAYS, PITY, SKIN_RARITY, type VaultView } from './types';

export interface OpenPage {
  node: HTMLElement;
  paint(v: VaultView): void;
}

/** The tray has a bed for as many keys as Open 10 takes; what goes beyond them a number says. */
const BEDS = 10;

const pct = (chance: number): string => `${+(chance * 100).toFixed(1)}%`;

/** The keys in their tray; an empty bed keeps the shape of the key that will lie in it. */
function tray(keys: number): string {
  const beds = Array.from({ length: BEDS }, (_, i) => keyImg(i < keys ? 'ico' : 'ico is-bed')).join('');
  return `<span class="vd-beds">${beds}</span>${keys > BEDS ? `<b>${keys}</b>` : ''}${keys ? '' : '<p>No key yet</p>'}`;
}

/** The door, layer on layer (doorParts.ts), light behind it and light that wanders over it. */
function buildDoor(): HTMLElement {
  const door = el('div', 'vd');
  const part = (name: DoorPartName, cls = ''): HTMLImageElement => {
    const { art: file, wide } = DOOR[name];
    const pic = img(art(file), `vd-${name} ${cls}`);
    pic.dataset.art = file;
    pic.style.width = `${wide * 100}%`;
    return pic;
  };
  const bolts = Array.from({ length: BOLTS.count }, (_, i) => {
    const pic = part('bolt');
    pic.style.transform = `translate(-50%, -50%) rotate(${BOLTS.first + i * BOLTS.step}deg) translateX(${(BOLTS.out / DOOR.bolt.wide) * 100}%)`;
    return pic;
  });
  door.append(el('i', 'vd-halo'), el('i', 'vd-light'), part('hoard'), part('leaf'), el('i', 'vd-gap'), ...bolts, part('rim'), part('jamb'), el('i', 'vd-seam'),
    part('ringa', 'is-turning'), part('core'), part('ringb', 'is-turning'), part('wheel'), part('keyhole'), el('i', 'vd-gleam'),
    ...Array.from({ length: 6 }, () => el('i', 'vd-spark')));
  return door;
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
  ui: UiContext, hooks: { open(count: 1 | 10, from: HTMLElement): void; say(text: string): void; place(tier: number): void; ask(title: string, body: HTMLElement, testid: string): void },
): OpenPage {
  const { engine } = ui;
  const node = el('div', 'vp vp-open', '', 'vault-page-open');

  // the chamber: the wall, the door in it, the portal in front. The three drift against each other
  const room = el('div', 'vd-room');
  room.setAttribute('aria-hidden', 'true');
  const layer = (file: string, cls: string): HTMLImageElement => {
    const pic = img(art(file), cls);
    pic.dataset.art = file;
    return pic;
  };
  room.append(layer('room9_back', 'vd-backwall'), el('i', 'vd-shade'), el('i', 'vd-archwall'), buildDoor(), layer('room9_front', 'vd-frontwall'), ...Array.from({ length: 7 }, () => el('i', 'vd-dust')), el('i', 'vd-dusk'));
  const stage = el('div', 'vd-stage');
  /** Left of the door: the seat of the buddy capsule. */
  const seat = el('div', 'vd-seat', '', 'vault-seat');
  const capsule = createCapsuleBadge(ui);
  seat.append(capsule.node);
  // its line of words has no room beside the door: a tap says it
  capsule.node.addEventListener('click', () => {
    if (!engine.wardrobe.capsule().ready) hooks.say(`Buddy capsule: ${capsule.node.querySelector('small')!.textContent!}`);
  });
  const looks = button('vd-skins', '<span class="vd-medal"><img alt=""></span><b>Your skins</b>', 'vault-skins-btn', () => {
    // they are looked at, crafted and put on in the hammer room (hud.ts listens)
    ui.root.dispatchEvent(new CustomEvent('go-skins'));
  });
  const look = looks.querySelector('img')!;
  stage.append(seat, looks);

  const desk = el('div', 'vd-desk');
  // their packs are on the way: each picture takes its place when it is there
  // and all of one pack at once: unpacked first, then shown together over a room and a door painted in their tones (vault.css)
  const show = async (pics: HTMLImageElement[], cls: string): Promise<void> => {
    const here = pics.filter((pic) => art(pic.dataset.art!));
    if (!here.length) return;
    for (const pic of here) if (!pic.getAttribute('src')) pic.src = art(pic.dataset.art!);
    await Promise.allSettled(here.map((pic) => pic.decode()));
    // (from now on never one by one: a page that opens again shows them in its first frame)
    for (const pic of here) pic.decoding = 'sync';
    setClass(room, cls, true);
    // (the wall fades in; the door is there whole, or its layers would show through each other)
    if (cls === 'is-built' && node.offsetParent && !reducedMotion()) for (const pic of here) animate(pic, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
  };
  for (const pack of ['vault-room9', 'vault-desk9', DOOR_PACK]) {
    void loadPack(pack).then(() => {
      if (pack === 'vault-room9') void show([...room.querySelectorAll<HTMLImageElement>(':scope > img')], 'is-built');
      if (pack === DOOR_PACK) void show([...room.querySelectorAll<HTMLImageElement>('.vd > img')], 'is-hung');
      for (const name of ['panel', 'tray', 'medal']) if (art(`desk9_${name}`)) node.style.setProperty(`--${name}`, `url(${art(`desk9_${name}`)})`);
    });
  }

  const rail = el('div', 'vd-rack', '', 'vault-rack');
  rail.setAttribute('role', 'img');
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
    button('kb kb-quiet', 'Odds and guarantees', 'vault-odds-btn', () => hooks.ask('Odds and guarantees', oddsBody(engine.vault.view()), 'vault-odds-card')),
    button('kb kb-quiet', 'How to get keys', 'vault-keys-btn', () => hooks.ask('How to get keys', keysBody(engine.vault.view()), 'vault-keys-card')),
  );
  desk.append(rail, opens, sure, facts, quiet);
  node.append(room, stage, desk);

  let hung = -1;
  return {
    node,
    paint(v) {
      if (hung !== v.keys) {
        hung = v.keys;
        rail.innerHTML = tray(v.keys);
        // awake while there is a key to turn in it, at rest without
        node.classList.toggle('is-awake', v.keys > 0);
        rail.setAttribute('aria-label', `${v.keys} ${v.keys === 1 ? 'key' : 'keys'}`);
      }
      capsule.paint();
      const shown = v.worn ?? Object.keys(v.owned)[0];
      if (look.dataset.skin !== (shown ?? '')) {
        look.dataset.skin = shown ?? '';
        const place = (): void => void (look.src = skinPic(shown ?? ''));
        place();
        void whenStills().then(place);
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
