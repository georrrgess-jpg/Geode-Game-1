/**
 * Buddies: who comes along, and what the next one needs. One page that never scrolls: the chosen buddy alive on his
 * stage, and under it one of three things at a time. All: what he does for you, everybody there is by rarity, and the egg
 * in the nest. Looks: every look there is, as collector cards, his own first. Mastery: its five steps.
 * A tap chooses, a second tap brings along; a tapped look is tried on at once, and Wear keeps it on, for free. Nobody is named by hand here: the list is the roster, and whoever has
 * no module yet is shown by his egg and promised to nobody.
 */
import { castIds, buddyModule, moduleOf } from '../buddy/cast';
import { drawCushion, warmHatch } from '../buddy/hatch';
import { BUDDY_SKINS, buddySkin, lookOf, wornLook, type BuddySkin } from '../buddy/skins';
import { CRACK_AT, EGG_ODDS, EPIC_SURE_AFTER, FEATS, featProgress, isReady, nestEgg, rocksToEgg } from '../buddy/eggs';
import { lender, MASTERY_AT, masteryProgress, perkAmount, perkShare, perkText } from '../buddy/mastery';
import { buddyPortrait, createFigure, eggPicture, fitFigure, HUE, partsReady, perkIcon, RARITY_WORD, wearHue, type Figure } from '../buddy/portrait';
import { BUDDIES, getBuddy, HATCHABLE, OLD_FORMS, type BuddyDef, type BuddyId, type BuddyRarity } from '../buddy/roster';
import { borrow, TRICK_FROM } from '../buddy/stage';
import { TITANS } from '../titan/data';
import { preloadSprites, spriteUrl } from '../render/sprites';
import { formatNum } from '../shared/theme';
import { SKIN_FEATS } from '../vault/capsule';
import { warmCapsule } from '../vault/capsuleShow';
import { seeCapsule, seeDebut, seeHatchAgain } from './celebrate';
import { animate, button, el, pop, reducedMotion, setClass, setText } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, buddyIcon, crackIcon, lockIcon, replayIcon, starIcon, trophyIcon } from './icons';
import { button as action, stateLine, tabs } from './kit';
import { img, rarityClass, art } from '../vault/uiArt';
import './armory.css';
import './buddies.css';

/** What each step brings, as the end of "Next: ...". */
const GIFTS = ['a first skill', 'a trick', 'an outfit', 'the full skill', 'a golden glow'] as const;
/** The same in a word or two, under its step. */
const SHORT = ['Skill', 'Trick', 'Outfit', 'Full skill', 'Golden'] as const;
/** "2 of 9 Titans": what a deed counts. */
const COUNTS = { furnace: '', deep15: 'floors', prism3: 'rows', titans3: 'Titans' } as const;
/** Where its Titan stands. */
const FURNACE_PLACE = 6;

/** Whoever can be in an egg today: he has a module, or an old form that stands in for one. */
const canHatch = (id: BuddyId): boolean => castIds().has(id) || OLD_FORMS.some((f) => f.id === id);

/** The odds as they are now: a rarity nobody can come from yet leaves its part to the others. */
export function oddsNow(kind: 'workshop' | 'place', can: (id: BuddyId) => boolean = canHatch): Array<{ rarity: BuddyRarity; percent: number }> {
  const open = (['COMMON', 'RARE', 'EPIC'] as const).filter((r) => EGG_ODDS[kind][r] > 0 && HATCHABLE.some((b) => b.rarity === r && can(b.id)));
  const all = open.reduce((sum, r) => sum + EGG_ODDS[kind][r], 0);
  return open.map((rarity) => ({ rarity, percent: Math.round((EGG_ODDS[kind][rarity] / all) * 100) }));
}

/** What the page says about how somebody still missing is met. */
export function wayTo(def: BuddyDef, can: (id: BuddyId) => boolean = canHatch): string {
  if (!can(def.id)) return 'Not in any egg yet';
  return def.feat ? FEATS[def.feat].line : 'Hatches from eggs';
}

type Part = 'all' | 'looks' | 'mastery';

export const buddiesSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  const calm = reducedMotion();
  const save = () => engine.state().buddies;
  let chosen: BuddyId = save().lead ?? 'pip';
  let led = save().lead;
  /** A step of the mastery whose gift is being read, or null for the skill. */
  let reading: number | null = null;
  let odds = false;
  let part: Part = 'all';
  /** A look being tried on: a skin, null for his own, undefined for what he wears. */
  let trying: string | null | undefined;
  const looked = (): BuddySkin | undefined => (trying === undefined ? wornLook(chosen) : trying === null ? undefined : buddySkin(trying));
  let figure: Figure | null = null;
  let figureOf = '';
  let sync = (): void => undefined;
  /** Whose pictures the page keeps just now, and how to give them back. */
  let shown: string | null = null;
  let giveBack: Array<() => void> = [];
  const keepOnly = (id: string | null): void => {
    if (id === shown) return;
    const before = giveBack;
    shown = id;
    // a look around the grid should not leave everybody in a phone's memory
    // (with the picture of his old form, which stands in for him until his own has come)
    const form = OLD_FORMS.findIndex((f) => f.id === chosen);
    giveBack = id ? [`buddy/${id}_`, 'wardrobe/set_', ...(form < 0 ? [] : [`buddy/${form}-`])].map((g) => borrow(g, 8)) : [];
    for (const back of before) back();
    if (!id) return;
    void partsReady(chosen, looked()?.id ?? null);
    void preloadSprites('wardrobe/set_pedestal');
  };

  const choose = (id: BuddyId): void => {
    chosen = id;
    trying = undefined;
    reading = null;
    odds = false;
    engine.meet(id);
    sync();
  };

  const bring = (id: BuddyId, slot: 0 | 1 | 2, from: Element): void => {
    if (!engine.bring(id, slot)) return;
    figure?.greet();
    if (slot === 0) sound.ui('buddyCall');
    ctx.sparkle(from, [HUE[getBuddy(id).rarity][1], '#FFF0B4', '#FFC53F']);
    ctx.refresh();
  };

  const go = (def: BuddyDef): void => {
    const s = engine.state();
    switch (def.feat) {
      case 'furnace': return ctx.open('map', { tier: FURNACE_PLACE });
      case 'prism3': return ctx.open('shelf');
      case 'titans3': return ctx.open('map', { tier: Math.min(s.unlockedTier, TITANS.find((t) => (s.titan.medals[t.tier - 1] ?? 0) < 3)?.tier ?? 1) });
      case 'deep15': return void ctx.root.dispatchEvent(new CustomEvent('go-dig'));
      default:
    }
  };

  return {
    title: 'Buddies',
    icon: '',
    signature: () => {
      const b = save();
      const w = engine.wardrobe;
      return JSON.stringify([b.lead, b.helpers, b.owned, b.meter, b.eggs, chosen, w.owned, w.worn, w.fresh, w.capsule()]);
    },
    patch: () => sync(),
    away: () => {
      keepOnly(null);
      figure = null;
      figureOf = ''; // made anew at the next visit, with the gold edge a master lost meanwhile
    },
    render(root) {
      root.classList.add('bd-body');

      // ---------- the stage ----------
      const stage = el('div', 'bd-stage');
      const room = el('div', 'bd-room', '<img alt=""><img class="bd-pedestal" alt="">');
      const [wall, pedestal] = [...room.children] as [HTMLImageElement, HTMLImageElement];
      const hang = (): void => {
        for (const [img, name] of [[wall, 'room'], [pedestal, 'pedestal']] as const) {
          const url = spriteUrl(`wardrobe/set_${name}`);
          if (url && img.src !== url) img.src = url;
          img.hidden = !url;
        }
      };
      hang();
      void warmCapsule().then(hang);
      const rays = el('i', 'bd-rays');
      const flash = el('i', 'bd-flash');
      const light = el('i', 'bd-light');
      const shape = el('div', 'bd-shape');
      const blurb = el('p', 'bd-blurb');
      const plate = el('div', 'bd-name', '<b></b><span class="bd-plate"></span>', 'buddy-name');
      const again = button('bd-again', `${replayIcon()}<span>See it hatch</span>`, 'buddy-again', () => {
        const skin = part === 'looks' ? looked() : undefined;
        void warmHatch(chosen, skin?.id ?? null);
        if (skin) seeDebut(chosen, skin.id, true);
        else seeHatchAgain(chosen);
      });
      let was = 0;
      let size = 0;
      let below = 58;
      let over = 0;
      let sizedFor = '';
      let seat = '';
      const canvas = ctx.canvas('bd-canvas', (c, _t, w, h, age) => {
        const dt = Math.min(0.05, Math.max(0, age - was));
        was = age;
        if (!figure) return;
        if (sizedFor !== `${figureOf}|${w}|${h}`) {
          sizedFor = `${figureOf}|${w}|${h}`;
          // the canvas rises over the stage: his arms and his tricks may stand out of it, his head may not
          over = Math.max(0, -canvas.offsetTop);
          const low = h - over < 200;
          // his feet clear of his name, also where it takes two lines
          below = Math.max(low ? 46 : 54, plate.offsetHeight + (low ? 14 : 16));
          size = fitFigure(chosen, w - 26, h - over + Math.min(over, 40) - below - 2, 360, masteryProgress(save().owned[chosen]?.rocks ?? 0).step >= TRICK_FROM, looked()?.id ?? null);
        }
        const y = h - below;
        // (it never moves, so it is a picture of its own; without it he stands on his cushion)
        const wide = Math.round(Math.min(w * 0.66, Math.max(size, (h - over) * 0.6) * 1.2));
        if (pedestal.hidden) drawCushion(c, w / 2, y, size / 100);
        else if (seat !== `${wide}|${w}|${y}`) {
          seat = `${wide}|${w}|${y}`;
          Object.assign(pedestal.style, { width: `${wide}px`, left: `${(w - wide) / 2}px`, top: `${y - over - wide * 0.082}px`,
            height: `${Math.min(wide * 0.7, h - y + wide * 0.082)}px` }); // (its foot ends with the stage)
        }
        figure.draw(c, w / 2, y + 2, size, dt);
      });
      const spots = ([1, 2] as const).map((slot) => {
        const b = button(`bd-spot is-${slot === 1 ? 'left' : 'right'}`, '', `buddy-helper-${slot}`, () => {
          const s = save();
          const there = s.helpers[slot - 1];
          const free = !!s.owned[chosen] && s.lead !== chosen && !s.helpers.includes(chosen);
          if (free) bring(chosen, (there ? slot : s.helpers.length + 1) as 1 | 2, b);
          else if (there) {
            sound.ui('tap');
            choose(there);
          } else {
            ctx.denied(b);
            fact.querySelector('b')!.textContent = s.lead === chosen ? 'Choose a second buddy first' : 'Hatch this one first';
          }
        });
        return b;
      });
      const trickBtn = button('bd-act is-left', `${starIcon()}<span>Trick</span>`, 'look-trick', () => {
        sound.ui('buddyCall');
        figure?.trick();
      });
      const strikeBtn = button('bd-act is-right', `${crackIcon()}<span>Strike</span>`, 'look-strike', () => {
        sound.ui('tap');
        figure?.strike(looked()?.strike);
      });
      stage.append(room, light, rays, shape, canvas, flash, blurb, again, ...spots, trickBtn, strikeBtn, plate);
      const near = (ev: PointerEvent): void => {
        const box = stage.getBoundingClientRect();
        figure?.look((ev.clientX - box.left - box.width / 2) / (box.width * 0.45));
      };
      ctx.page.el.addEventListener('pointermove', near);
      ctx.onDrop(() => {
        ctx.page.el.removeEventListener('pointermove', near);
        keepOnly(null);
      });
      stage.addEventListener('pointerdown', (ev) => {
        near(ev);
        if ((ev.target as Element).closest('button') || !figure) return;
        figure.greet();
        sound.ui('buddyCall');
      });

      // ---------- mastery ----------
      const track = el('div', 'bd-track', '<span class="bd-rail"><i></i></span>', 'buddy-mastery');
      const rail = track.querySelector<HTMLElement>('.bd-rail > i')!;
      const steps = MASTERY_AT.map((_, i) => {
        const b = button('bd-step', '<i></i>', `buddy-step-${i + 1}`, () => {
          sound.ui('tap');
          reading = reading === i ? null : i;
          sync();
          pop(b, 1.12, 240);
        });
        const under = el('span', 'bd-gift', `<b>${SHORT[i]}</b>${formatNum(MASTERY_AT[i]!)}`);
        track.append(b, under);
        return b;
      });
      const count = el('p', 'bd-count');
      const fact = el('div', 'bd-fact', '<i></i><b></b><em></em>', 'buddy-perk');

      // ---------- everybody ----------
      const grid = el('div', 'bd-grid', '', 'buddy-grid');
      const cells = BUDDIES.map((def) => {
        const c = button('bd-cell', '', `buddy-${def.id}`, () => {
          const mine = save().owned[def.id];
          if (chosen === def.id && mine && save().lead !== def.id) return bring(def.id, 0, c);
          sound.ui('tap');
          choose(def.id);
          if (mine) figure?.greet();
        });
        wearHue(c, def.rarity);
        grid.append(c);
        return { def, c, drawn: '' };
      });
      const eggCell = button('bd-cell is-nest', '', 'buddy-eggs', () => {
        sound.ui('tap');
        odds = !odds;
        sync();
      });
      grid.append(eggCell);
      const table = el('div', 'bd-odds', '', 'buddy-odds');

      const eggLine = el('div', 'bd-next', '<b></b>', 'buddy-next-egg');
      const oddsBtn = button('bd-link', 'Odds', 'buddy-odds-btn', () => {
        const ready = save().eggs.some(isReady);
        if (ready) {
          ctx.close();
          engine.hatch();
          return;
        }
        sound.ui('tap');
        odds = !odds;
        sync();
      });
      eggLine.append(oddsBtn);
      const board = el('div', 'bd-board');
      board.append(grid, table);

      // ---------- the wardrobe ----------
      const capLine = el('div', 'bd-next is-looks', '<b></b><span></span>');
      const capBtn = button('bd-link is-go', 'Open', 'buddy-capsule', () => {
        sound.ui('open');
        seeCapsule(() => ctx.refresh());
      });
      capLine.append(capBtn);
      const rack = el('div', 'bd-rack', '', 'buddy-looks');
      rack.dataset.scroll = '';
      rack.tabIndex = -1;
      const shelf = el('div', 'bd-looks');
      rack.append(shelf);
      /** Whose looks come first: whoever was chosen when the part was opened, so that a tap never moves the cards. */
      let first: BuddyId | null = null;
      // light moves over the cards in view, and over no others
      const inView = new IntersectionObserver((seen) => {
        for (const one of seen) one.target.classList.toggle('is-near', one.isIntersecting);
      }, { root: rack });
      ctx.onDrop(() => inView.disconnect());
      interface LookCard { node: HTMLButtonElement; skin: BuddySkin | null; pic: HTMLElement; sub: HTMLElement; of: string }
      const lookCard = (skin: BuddySkin | null): LookCard => {
        const low = (skin?.rarity ?? 'COMMON').toLowerCase();
        const node = button(`ar-card bd-look ${rarityClass(skin?.rarity ?? 'COMMON')}`, '', `look-${skin?.id ?? 'own'}`, () => tryOn(skin, first ?? chosen));
        const face = el('span', 'ar-face');
        const back = el('span', 'ar-back', '<i class="ar-live"></i>');
        if (art(`frame-${low}-bg`)) back.prepend(img(art(`frame-${low}-bg`), 'ar-bg'));
        const pic = el('span', 'ar-pic');
        if (skin) pic.append(buddyPortrait(skin.buddy, 100, { look: skin.id }));
        const plate = el('span', 'ar-plate', '<b></b><small></small>');
        plate.firstElementChild!.textContent = skin?.name ?? 'Own look';
        face.append(back);
        if (art(`frame-${low}`)) face.append(img(art(`frame-${low}`), 'ar-frame'));
        face.append(pic, el('i', 'ar-sheen'), plate);
        node.append(face, el('span', 'ar-in', checkIcon()), el('i', 'bd-star', starIcon()));
        inView.observe(node);
        return { node, skin, pic, sub: plate.querySelector('small')!, of: '' };
      };
      let lookCards: LookCard[] = [];

      const all = el('div', 'bd-part is-all');
      all.append(board, eggLine);
      const mastery = el('div', 'bd-part is-mastery');
      mastery.append(track, count);
      const looks = el('div', 'bd-part is-looks');
      looks.append(capLine, rack);
      const parts: Record<Part, HTMLElement> = { all, looks, mastery };
      const lower = el('div', 'bd-lower');
      lower.append(fact, all, mastery, looks);
      const bar = tabs<Part>([
        { key: 'all', label: 'Buddies', testid: 'buddy-part-all' },
        { key: 'looks', label: 'Looks', testid: 'buddy-part-looks' },
        { key: 'mastery', label: 'Mastery', testid: 'buddy-part-mastery' },
      ], part, (key) => {
        if (part === key) return;
        sound.ui('tap');
        part = key;
        trying = undefined;
        reading = null;
        odds = false;
        if (key === 'looks') {
          first = null;
          rack.scrollTop = 0;
        }
        sync();
        if (!calm) animate(parts[key], [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
      });
      bar.classList.add('bd-tabs');
      const lookTab = bar.children[1]!;
      lookTab.append(el('em', 'bd-star', starIcon()));
      root.append(stage, bar, lower);

      /** One tap: that buddy stands there in that look at once and does his trick. Wearing it is the button below. */
      const tryOn = (skin: BuddySkin | null, of: BuddyId): void => {
        const id = (skin?.buddy as BuddyId | undefined) ?? of;
        sound.ui('tap');
        chosen = id;
        trying = skin?.id ?? null;
        reading = null;
        if (skin) engine.wardrobe.look(skin.id);
        sync();
        figure?.trick();
        if (!calm) animate(flash, [{ opacity: 0.6 }, { opacity: 0 }], { duration: 360, easing: 'ease-out' });
      };
      const wear = (id: string | null, from: Element): void => {
        if (!engine.wardrobe.wear(chosen, id)) return;
        trying = undefined;
        sound.ui('buddyCall');
        const rarity = looked()?.rarity ?? getBuddy(chosen).rarity;
        ctx.sparkle(from, [HUE[rarity][1], HUE[rarity][2], '#FFF0B4']);
        if (!calm) animate(flash, [{ opacity: 0.85 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
        ctx.refresh();
        sync();
        figure?.greet();
      };

      const RANK = ['PRIMORDIAL', 'CELESTIAL', 'LEGENDARY', 'EPIC'];
      const syncRack = (): void => {
        const w = engine.wardrobe;
        const b = save();
        if (first === null) {
          first = chosen;
          const his = (x: BuddySkin): number => (x.buddy === first ? 0 : 1);
          const order = [...BUDDY_SKINS].sort((x, y) => his(x) - his(y) || RANK.indexOf(x.rarity) - RANK.indexOf(y.rarity));
          const have = new Map(lookCards.map((c) => [c.skin?.id ?? '', c]));
          lookCards = [null, ...order].map((skin) => have.get(skin?.id ?? '') ?? lookCard(skin));
          lookCards[0]!.of = '';
          lookCards[0]!.pic.replaceChildren(buddyPortrait(first, 100, { look: null }));
          shelf.replaceChildren(...lookCards.map((c) => c.node));
          if (!calm) lookCards.slice(0, 6).forEach((c, i) => animate(c.node, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: i * 40, easing: 'cubic-bezier(.3,1.3,.5,1)', fill: 'backwards' }));
        }
        for (const c of lookCards) {
          const { skin, node } = c;
          const id = skin?.id ?? null;
          const who = (skin?.buddy as BuddyId | undefined) ?? first;
          const met = !!b.owned[who];
          const has = skin ? w.owned.includes(skin.id) : met;
          const worn = has && met && (wornLook(who)?.id ?? null) === id;
          const at = chosen === who && (looked()?.id ?? null) === id;
          const sig = [who, has, worn, at, met, !!id && w.fresh.includes(id)].join();
          if (c.of === sig) continue;
          c.of = sig;
          const feat = skin?.feat && SKIN_FEATS[skin.feat];
          const way = !skin ? 'Not met' : feat ? `${feat.need} ${feat.unit}` : 'Capsule';
          c.sub.innerHTML = has ? '' : lockIcon();
          c.sub.append(worn ? 'Worn' : has ? getBuddy(who).name.split(' ').find((x) => !/^the$/i.test(x))?.replace(/[^\p{L}'-]/gu, '') ?? '' : way);
          setClass(node, 'is-owned', has);
          setClass(node, 'is-locked', !has);
          setClass(node, 'is-worn', worn);
          setClass(node, 'is-selected', at);
          setClass(node, 'has-new', !!id && w.fresh.includes(id));
          node.setAttribute('aria-pressed', String(at));
          node.setAttribute('aria-label', `${skin ? `${skin.name}, a look for ${getBuddy(who).name}` : `${getBuddy(who).name}, own look`}, ${RARITY_WORD[skin?.rarity ?? getBuddy(who).rarity]}, ${worn ? 'worn' : has ? 'yours' : `not yours yet, ${way}`}`);
        }
        const c = w.capsule();
        const left = c.need - c.have;
        setText(capLine.querySelector('b')!, `${BUDDY_SKINS.filter((x) => w.owned.includes(x.id)).length} of ${BUDDY_SKINS.length}`);
        setText(capLine.querySelector('span')!, c.ready ? 'Your buddy capsule is full' : `Buddy capsule in ${left} Vault ${left === 1 ? 'open' : 'opens'}`);
        capBtn.hidden = !c.ready;
      };

      const foot = el('div', 'bd-foot');
      ctx.page.foot.replaceChildren(foot);
      /** The foot for a look that is not his yet; true when it has taken the foot. */
      const footOfLook = (): boolean => {
        if (part !== 'looks') return false;
        const skin = looked();
        const mine = !!save().owned[chosen];
        const id = skin?.id ?? null;
        if (!skin || engine.wardrobe.owned.includes(skin.id)) {
          if (!mine) return false;
          const worn = (wornLook(chosen)?.id ?? null) === id;
          const lead = save().lead === chosen;
          const sig = `wear|${chosen}|${id}|${worn}|${lead}`;
          if (sig === footSig) return true;
          footSig = sig;
          if (!worn) {
            const b = action({ kind: 'go', label: 'Wear', testid: 'look-wear', onClick: () => wear(id, b) });
            foot.replaceChildren(b);
          } else {
            foot.replaceChildren();
            if (skin) foot.append(action({ kind: 'later', label: 'Take off', testid: 'look-off', onClick: () => wear(null, foot) }));
            if (lead) foot.append(stateLine('Worn'));
            else {
              const b = action({ kind: 'go', label: 'Bring to the bench', testid: 'buddy-bring', onClick: () => bring(chosen, 0, b) });
              foot.append(b);
            }
          }
          return true;
        }
        const s = engine.state();
        const feat = skin.feat && SKIN_FEATS[skin.feat];
        const have = skin.feat ? engine.wardrobe.deed(skin.feat) : 0;
        const c = engine.wardrobe.capsule();
        const sig = `look|${skin.id}|${have}|${c.have}|${c.ready}`;
        if (sig === footSig) return true;
        footSig = sig;
        const way = el('p', 'bd-way', '<b></b><small></small>');
        way.querySelector('b')!.textContent = feat ? feat.line : 'Comes from the buddy capsule';
        way.querySelector('small')!.textContent = feat ? `${formatNum(have)} of ${formatNum(feat.need)} ${feat.unit}` : 'It fills when you open the Vault';
        foot.replaceChildren(way);
        if (feat) {
          foot.append(action({ kind: 'go', label: 'Go', testid: 'look-go', onClick: () => (skin.feat === 'crystals54' ? ctx.open('shelf') : ctx.open('map', { tier: s.unlockedTier })) }));
        }
        return true;
      };
      let footSig = '';
      let nestSig = '';

      const syncFoot = (def: BuddyDef, owned: boolean): void => {
        if (footOfLook()) return;
        const s = save();
        const state = engine.state();
        const laid = !!def.feat && s.feats.includes(def.feat);
        const can = canHatch(def.id);
        const p = def.feat ? featProgress(state, def.feat) : null;
        const sig = [def.id, owned, s.lead === def.id, laid, p?.have].join();
        if (sig === footSig) return;
        footSig = sig;
        foot.replaceChildren();
        if (owned && s.lead === def.id) foot.append(stateLine('At your bench'));
        else if (owned) {
          const b = action({ kind: 'go', label: 'Bring to the bench', testid: 'buddy-bring', onClick: () => bring(chosen, 0, b) });
          foot.append(b);
        } else if (laid) foot.append(el('p', 'bd-way', `<b>In your nest</b><small>Open rocks to warm the egg</small>`));
        else {
          const count = p && COUNTS[def.feat!] && can ? `${formatNum(p.have)} of ${formatNum(p.need)} ${COUNTS[def.feat!]}` : '';
          const more = !can ? 'Its egg is still to come' : def.feat ? count : 'A new one every 400 rocks';
          const way = el('p', 'bd-way', '<b></b><small></small>');
          way.querySelector('b')!.textContent = wayTo(def);
          way.querySelector('small')!.textContent = more;
          foot.append(way);
          const open = def.feat !== 'deep15' || engine.dig.view().unlocked;
          if (def.feat && can && open) foot.append(action({ kind: 'go', label: 'Go', testid: 'buddy-go', onClick: () => go(def) }));
        }
      };

      const syncEggs = (): void => {
        const s = save();
        const egg = nestEgg(s);
        const ready = !!egg && isReady(egg);
        const left = egg ? Math.max(1, egg.need - egg.rocks) : 0;
        const next = rocksToEgg(s);
        const rocks = (n: number): string => `${n} ${n === 1 ? 'rock' : 'rocks'}`;
        const more = s.eggs.length - 1;
        setText(eggLine.querySelector('b')!, ready ? 'Your egg is ready'
          : egg ? `Egg hatches in ${rocks(left)}${more > 0 ? `, ${more} more` : ''}` : `Next egg in ${rocks(next)}`);
        setText(oddsBtn, ready ? 'Hatch it' : odds ? 'Close' : 'Odds');
        setClass(oddsBtn, 'is-go', ready);
        setClass(board, 'is-odds', odds);
        table.inert = !odds;
        grid.inert = odds;
        const rarity = egg?.holds ? getBuddy(egg.holds).rarity : 'COMMON';
        const cracks = egg ? CRACK_AT.filter((at) => egg.rocks >= Math.round(at * egg.need)).length : 0;
        const sig = `${egg ? rarity : ''}|${s.eggs.length}|${cracks}`;
        if (sig !== nestSig) {
          nestSig = sig;
          eggCell.replaceChildren(eggPicture(rarity));
          eggCell.dataset.cracks = String(cracks);
          setClass(eggCell, 'is-empty', !egg);
          if (s.eggs.length > 1) eggCell.append(el('em', 'bd-many', String(s.eggs.length)));
          wearHue(eggCell, rarity);
        }
        eggCell.setAttribute('aria-label', `The nest: ${eggLine.querySelector('b')!.textContent}. Show the odds`);
        if (!odds) return;
        const row = (kind: 'workshop' | 'place'): string => oddsNow(kind).map(({ rarity: r, percent }) =>
          `<li style="--hue:${HUE[r][1]};--hue-dark:${HUE[r][0]}"><b>${percent}%</b>${RARITY_WORD[r]}</li>`).join('');
        table.innerHTML = `<h4>What is in an egg?</h4><ul>${row('workshop')}</ul>
          <p>From a full shelf or a finished place:</p><ul>${row('place')}</ul>
          <p>Epic for sure after ${EPIC_SURE_AFTER} eggs without (now ${s.sinceEpic}).<br>No repeats until a rarity is complete.</p>`;
      };

      sync = (): void => {
        const s = save();
        if (s.lead !== led) {
          led = s.lead;
          if (led) chosen = led;
          reading = null;
        }
        const def = getBuddy(chosen);
        const mine = s.owned[chosen];
        const rocks = mine?.rocks ?? 0;
        const p = masteryProgress(rocks);
        const w = engine.wardrobe;
        const skin = looked();
        const has = !skin || w.owned.includes(skin.id);
        // somebody missing stays a shape, but a look one owns, or one tried on somebody one has, is alive
        const alive = !!mine || (!!skin && has);
        const dressing = part === 'looks';
        wearHue(stage, skin?.rarity ?? def.rarity);
        setClass(stage, 'is-missing', !alive);
        setClass(stage, 'is-dressing', dressing);
        root.dataset.part = part;
        (Object.keys(parts) as Part[]).forEach((k, i) => {
          parts[k].inert = part !== k;
          setClass(parts[k], 'is-here', part === k);
          setClass(bar.children[i]!, 'is-active', part === k);
          bar.children[i]!.setAttribute('aria-selected', String(part === k));
        });
        const fresh = w.fresh.filter((id) => buddySkin(id)).length;
        setClass(lookTab, 'has-new', fresh > 0);
        if (dressing) syncRack();

        // who stands there
        keepOnly(alive ? skin?.id ?? chosen : null);
        const who = `${chosen}|${alive ? p.step : 'x'}|${skin?.id ?? ''}`;
        if (who !== figureOf) {
          const changed = figureOf !== '';
          figureOf = who;
          figure = alive ? createFigure(chosen, rocks, calm, skin?.id ?? null) : null;
          shape.replaceChildren(...(alive ? [] : [buddyPortrait(chosen, 200, { shade: true, look: skin?.id ?? null })]));
          if (changed) {
            animate(alive ? canvas : shape, [{ transform: 'translateY(16px) scale(0.94)', opacity: 0.2 }, { transform: 'none', opacity: 1 }],
              { duration: 240, easing: 'cubic-bezier(.3,1.3,.5,1)' });
          }
        }
        const name = dressing && skin ? skin.name : def.name;
        const rarity = dressing && skin ? skin.rarity : def.rarity;
        setText(plate.querySelector('b')!, name);
        setClass(plate, 'is-long', name.length > 16);
        setText(plate.querySelector('span')!, RARITY_WORD[rarity]);
        wearHue(plate, rarity);
        setText(blurb, !alive ? '' : dressing && skin ? skin.blurb : def.blurb);
        const scene = dressing && skin ? has : !!mine && !!buddyModule(chosen);
        again.hidden = !scene;
        setText(again.querySelector('span')!, dressing && skin ? 'See the unlock' : 'See it hatch');
        trickBtn.hidden = !dressing || !alive || !moduleOf(chosen, skin?.id ?? null)?.trick;
        strikeBtn.hidden = !dressing || !alive || !skin?.strike;
        if (dressing && skin && w.fresh.includes(skin.id)) w.look(skin.id);

        // helpers
        spots.forEach((b, i) => {
          const there = s.helpers[i];
          const free = !!mine && s.lead !== chosen && !s.helpers.includes(chosen);
          const sig = `${there ? lookOf(there) : ''}|${free}`;
          if (b.dataset.who === sig) return;
          b.dataset.who = sig;
          b.replaceChildren(there ? buddyPortrait(there, 46) : el('i', 'bd-plus', '+'), el('small', '', free && there ? 'Swap' : 'Helper'));
          setClass(b, 'is-taken', !!there);
          setClass(b, 'is-open', free);
          b.setAttribute('aria-label', free ? `${def.name} comes along as a helper${there ? ` instead of ${getBuddy(there).name}` : ''}`
            : there ? `Helper: ${getBuddy(there).name}` : 'Room for a helper');
        });

        // mastery
        const pics = [perkIcon(chosen), starIcon(), buddyIcon(), perkIcon(chosen), trophyIcon()];
        steps.forEach((b, i) => {
          const face = b.firstElementChild!;
          if (b.dataset.of !== `${chosen}`) {
            b.dataset.of = chosen;
            face.innerHTML = pics[i]!;
          }
          setClass(b, 'is-got', !!mine && p.step > i);
          setClass(b, 'is-next', !!mine && p.step === i);
          setClass(b, 'is-read', reading === i);
          b.setAttribute('aria-label', `Step ${i + 1}, ${formatNum(MASTERY_AT[i]!)} rocks: ${GIFTS[i]}${mine && p.step > i ? ', reached' : ''}`);
        });
        rail.style.transform = `translateX(${(mine ? ((p.step + (p.step < 5 ? p.ratio : 0)) / 5) * 100 : 0) - 100}%)`;
        setText(count, !mine ? 'Learns with every rock you open together'
          : p.next === null ? `Mastered, with ${formatNum(rocks)} rocks` : `${formatNum(p.have)} of ${formatNum(p.next)} rocks. Next: ${GIFTS[p.step as 0 | 1 | 2 | 3 | 4]}`);

        // what he does, or what the step you tapped gives
        const { kind, full, line } = def.perk;
        const at = (share: number): string => perkText(kind, perkAmount(kind, full, share));
        const [icon, words] = [fact.children[0]!, fact.children[1]!];
        if (fact.dataset.of !== `${chosen}|${reading}`) {
          fact.dataset.of = `${chosen}|${reading}`;
          icon.innerHTML = pics[reading ?? 0]!;
          if (reading !== null) animate(fact, [{ transform: 'scale(1.03)' }, { transform: 'none' }], { duration: 200 });
        }
        const lent = kind === 'borrow' ? lender(s) : null;
        const said: Array<[string, string]> = [
          [line, at(0.6)], [`Trick: ${def.trick}`, ''], ['Puts on a new outfit', ''], [line, at(1)], ['Glows golden, a true master', ''],
        ];
        const [text, amount] = reading !== null ? said[reading]!
          : [lent ? `${line}: ${getBuddy(lent).name}` : line, p.step > 0 && mine ? at(perkShare(p.step)) : at(1)];
        setText(words, text);
        setText(fact.children[2]!, reading !== null ? `${formatNum(MASTERY_AT[reading]!)} rocks${amount ? `: ${amount}` : ''}`
          : amount ? (mine && p.step >= 1 ? amount : /^\+/.test(amount) ? `up to ${amount}` : amount) : '');
        setClass(fact, 'is-asleep', reading === null && (!mine || p.step === 0));

        // everybody
        for (const cell of cells) {
          const { def: d, c } = cell;
          const have = s.owned[d.id];
          const step = have ? masteryProgress(have.rocks).step : 0;
          const waits = w.fresh.some((id) => buddySkin(id)?.buddy === d.id);
          const sig = `${!!have}|${step}|${have?.seen}|${lookOf(d.id)}|${waits}`;
          if (sig !== cell.drawn) {
            cell.drawn = sig;
            c.replaceChildren(buddyPortrait(d.id, 53, { shade: !have }));
            if (have) c.append(el('span', 'bd-pips', Array.from({ length: 5 }, (_, i) => `<i${i < step ? ' class="on"' : ''}></i>`).join('')));
            c.append(el('span', 'bd-tick', checkIcon()));
            if (have && !have.seen) c.append(el('em', 'bd-new', 'New'));
            else if (waits) c.append(el('i', 'bd-star', starIcon()));
          }
          setClass(c, 'is-owned', !!have);
          setClass(c, 'is-picked', d.id === chosen);
          setClass(c, 'is-lead', s.lead === d.id);
          setClass(c, 'is-helper', s.helpers.includes(d.id));
          c.setAttribute('aria-pressed', String(d.id === chosen));
          c.setAttribute('aria-label', `${d.name}, ${RARITY_WORD[d.rarity]}${have
            ? s.lead === d.id ? ', at your bench' : s.helpers.includes(d.id) ? ', helper' : '' : `, ${wayTo(d)}`}`);
        }
        syncEggs();
        syncFoot(def, !!mine);
      };
      // a new look waits to be seen: its wardrobe stands open
      const newest = engine.wardrobe.fresh.map((id) => buddySkin(id)).find((s) => s);
      if (newest && part === 'all') {
        chosen = newest.buddy;
        part = 'looks';
        trying = newest.id;
      }
      if (save().owned[chosen]) engine.meet(chosen);
      sync();
    },
  };
};
