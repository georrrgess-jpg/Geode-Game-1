/**
 * The hammer room: one page with two parts, Hammers and Skins, under one large stage that shows what the player will hold.
 * The stage is armoryStage.ts, the rack of hammers armoryRack.ts, the collection of skins vault/skinsPage.ts;
 * this file joins them: which part is up, what stands on the stage, and what is written on the brass plate under it.
 */
import { createRack } from './armoryRack';
import { createArmoryShow } from './armoryShow';
import { createArmoryStage, type ArmoryStage, type Held } from './armoryStage';
import { animate, button as press, el, reducedMotion, setClass } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, gemIcon, hammersIcon, playIcon } from './icons';
import { hammerVisual } from '../game/balance';
import { formatNum } from '../shared/theme';
import { skinById } from '../vault/catalog';
import { createSkinsPage } from '../vault/skinsPage';
import { starsOf } from '../vault/stars';
import { dustImg, rarityClass } from '../vault/uiArt';
import type { SkinRarity } from '../vault/types';
import './shop.css';
import './armory.css';

/** The light a skin stands in. */
const LIGHT: Record<SkinRarity, string> = {
  COMMON: '#FFD9A0', RARE: '#4FB4FF', EPIC: '#C46BFF', LEGENDARY: '#FFC23A', CELESTIAL: '#7FE6FF', PRIMORDIAL: '#FF5A3C',
};
const SAY_MS = 2800;

type Part = 'hammers' | 'skins';

export const shopSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  let part: Part = 'hammers';
  let root: HTMLElement | null = null;
  let stage: ArmoryStage | null = null;
  /** The way the next one comes on, and whether as a blow. */
  let side = 1;
  let struck = false;
  /** The hammer in the hand shows its skin; this lifts it off, to look at the hammer itself. */
  let bare = false;
  const page = (): HTMLElement => root ?? el('div');

  const rack = createRack(ctx, page, {
    struck: () => (struck = true),
    picked: (to) => {
      side = to;
      bare = false;
    },
  });
  const show = createArmoryShow(ctx, page);
  const skins = createSkinsPage(ctx, {
    picked: (to) => {
      side = to;
      stage?.stop();
      sync();
    },
    worn: () => {
      struck = true;
      bare = false;
      ctx.refresh();
      sync();
      stamp();
    },
    craft: (id) => {
      stage?.stop();
      show.craft(id, () => {
        skins.select(id);
        ctx.refresh();
        sync();
      });
    },
    replay: (id) => {
      stage?.stop();
      show.replay(id);
    },
    say,
  });

  // ---------------------------------------------------------------- what stands on the stage
  const held = (): Held => {
    const s = engine.state();
    const inHand = s.equippedHammer === rack.selected;
    const id = part === 'skins' ? skins.chosen : inHand && !bare ? s.vault.worn : null;
    const skin = id ? skinById(id) : undefined;
    return {
      visual: part === 'skins' ? hammerVisual(s.hammerLevel, s.equippedHammer) : rack.visual(), step: part === 'skins' ? 0 : rack.forged(), skin: skin?.id ?? null,
      stars: skin ? starsOf(skin.id, s.vault.owned[skin.id] ?? 0) : 0,
      light: skin ? LIGHT[skin.rarity] : part === 'skins' ? LIGHT.COMMON : rack.accent(), rank: skin ? rarityClass(skin.rarity) : '',
    };
  };
  const same = (a: Held, b: Held): boolean => a.visual === b.visual && a.skin === b.skin && a.step === b.step && a.light === b.light && a.stars === b.stars;
  let up: Held = held();

  // ---------------------------------------------------------------- the nodes
  const tabs = el('div', 'page-tabs ar-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.style.setProperty('--n', '2');
  const mark = el('i', 'page-tabs-mark');
  const tab = (key: Part, label: string): HTMLButtonElement => {
    const b = press('page-tab', `<span>${label}</span>`, `armory-tab-${key}`, () => {
      if (part === key) return;
      sound.ui('tabTick');
      turn(key);
    });
    b.setAttribute('role', 'tab');
    return b;
  };
  const tabOf = { hammers: tab('hammers', 'Hammers'), skins: tab('skins', 'Skins') };
  tabs.append(tabOf.hammers, tabOf.skins, mark);

  const tryIt = press('ar-tool is-try', `<span>${playIcon()}</span><small>Try</small>`, 'vault-try', () => {
    if (!stage || stage.playing) return;
    sound.ui('press');
    void stage.tryIt(false);
  });
  const peel = press('ar-tool ar-peel', '<span></span><small></small>', 'armory-peel', () => {
    bare = !bare;
    sound.ui('tap');
    side = 1;
    sync();
  });
  const tools = el('div', 'ar-tools');
  tools.append(...skins.tools, tryIt);
  tools.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  const inUse = el('b', 'ar-stamp', `${checkIcon()}<span>In use</span>`);
  inUse.setAttribute('aria-hidden', 'true');
  const note = el('p', 'ar-say', '', 'vault-note');
  note.setAttribute('role', 'status');
  let noteTimer = 0;
  function say(text: string): void {
    note.textContent = text;
    window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => (note.textContent = ''), SAY_MS);
    animate(note, [{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 180 });
  }

  function stamp(): void {
    // not through animate(): without motion the stamp still fades in and out in its place
    inUse.animate(reducedMotion() ? [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }] : [
      { opacity: 0, transform: 'rotate(-7deg) scale(1.9)' }, { opacity: 0, transform: 'rotate(-7deg) scale(1.9)', offset: 0.26 },
      { opacity: 1, transform: 'rotate(-7deg) scale(0.93)', offset: 0.36 }, { opacity: 1, transform: 'rotate(-7deg)', offset: 0.42 },
      { opacity: 1, transform: 'rotate(-7deg)', offset: 0.86 }, { opacity: 0, transform: 'rotate(-7deg) translateY(-8px)' },
    ], { duration: 1600, easing: 'ease-out' });
  }

  // ---------------------------------------------------------------- the two parts
  let panels: HTMLElement | null = null;
  function turn(to: Part, quiet = false): void {
    const was = part;
    part = to;
    if (!root) return;
    root.dataset.part = to;
    for (const key of ['hammers', 'skins'] as const) {
      tabOf[key].classList.toggle('is-active', key === to);
      tabOf[key].setAttribute('aria-selected', String(key === to));
    }
    mark.style.transform = `translateX(${to === 'skins' ? 100 : 0}%)`;
    if (was !== to || quiet) {
      stage?.stop();
      rack.shut();
      side = to === 'skins' ? -1 : 1;
      if (to === 'skins') skins.enter();
    }
    if (!quiet) ctx.refresh();
    sync();
    if (!quiet && was !== to && panels) {
      animate(panels.querySelector(to === 'skins' ? '.ar-skins' : '.ar-rackside')!, [{ transform: `translateX(${to === 'skins' ? 26 : -26}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
    }
  }

  let ahead = '';
  function sync(): void {
    if (!root || !stage) return;
    rack.sync();
    skins.paint(engine.vault.view());
    const s = engine.state();
    const next = held();
    if (!same(up, next) || struck) stage.set(next, side, struck);
    struck = false;
    up = next;
    root.style.setProperty('--accent', next.light);
    const live = stage.node.querySelector('.hs-art')!;
    live.setAttribute('aria-label', `${next.skin ? skinById(next.skin)!.name : rack.name()} on its stand`);
    // the skin over the hammer in the hand can be lifted off, to see the hammer and what was forged on it
    const covers = part === 'hammers' && s.equippedHammer === rack.selected && !!s.vault.worn;
    peel.hidden = !covers;
    if (covers) {
      peel.firstElementChild!.innerHTML = hammersIcon();
      peel.lastElementChild!.textContent = bare ? 'Skin on' : 'Skin off';
    }
    const near = part === 'hammers' ? rack.near() : [];
    if (near.join() !== ahead) {
      ahead = near.join();
      const go = (): void => stage?.ahead(near);
      if (typeof requestIdleCallback === 'function') requestIdleCallback(go);
      else window.setTimeout(go, 300);
    }
  }

  return {
    title: 'Hammers',
    icon: hammersIcon(),
    // the currency of the part that is up: gems buy hammers, dust makes skins
    wallet: () => (part === 'skins' ? `${dustImg()}<span data-testid="vault-dust">${formatNum(engine.state().vault.dust)}</span>` : `${gemIcon()}<span>${formatNum(engine.state().gems)}</span>`),
    signature() {
      const v = engine.state().vault;
      return `${part}|${rack.signature()}|${v.worn}|${v.dust}|${v.opens}|${Object.keys(v.owned).length}|${v.pinned}|${v.favourites.length}`;
    },
    render(box) {
      root = box;
      box.classList.add('hs', 'ar');
      stage = createArmoryStage(ctx, up = held(), {
        whole: (on) => root && setClass(root, 'is-whole', on),
        swipe: (by) => (part === 'skins' ? skins.step(by) : rack.step(by)),
      });
      stage.node.append(peel, tools, inUse);
      const plate = el('div', 'hs-name ar-nameplate');
      const [mine, theirs] = [el('div', 'ar-side is-hammers'), el('div', 'ar-side is-skins')];
      mine.append(...rack.plate);
      theirs.append(skins.plate, skins.foot);
      plate.append(mine, theirs);
      panels = el('div', 'ar-panels');
      const left = el('div', 'ar-rackside');
      left.append(...rack.nodes);
      panels.append(left, skins.node);
      box.append(stage.node, plate, tabs, panels, note);
      // what was said belongs to the last tap: the next one takes it away, before it may say something itself
      box.addEventListener('click', () => {
        if (!note.textContent) return;
        window.clearTimeout(noteTimer);
        note.textContent = '';
      }, true);
      turn(part, true);
    },
    opening() {
      rack.shut();
      show.close();
      note.textContent = '';
    },
    // by the button it is the hammers; the Vault leads to the skins
    arrive(_kind, opts) {
      const to: Part = opts.part ?? 'hammers';
      if (to === 'skins') skins.select(engine.state().vault.worn);
      turn(to, true);
      ctx.refresh();
    },
    away() {
      stage?.stop();
      show.close();
    },
    patch() {
      sync();
    },
  };
};
