/**
 * The hammer room, on one page without scrolling: the hammer on its stand, turned by a finger; its name and what it does
 * in two lines; all ten hammers in their rack; one button. A pick changes only text and one niche: every node stays.
 */
import { ALL_HAMMERS, getHammer } from '../data/catalog';
import {
  DRILL_CHEST_STEP, EMBER_FEVER_BONUS, FEVER_EVERY_CRUSHER, GUARD_COOLDOWN, HAMMER_LOOK_LEVELS,
  HAMMER_MASTERY_AT, HAMMER_MASTERY_BONUS, hammerCoinMult, hammerLookForLevel, LUCKY_ODDS_BONUS,
} from '../game/balance';
import { freeHammerLevel } from '../data/rewards';
import { FORGE_BONUS, FORGE_COST, forgeStep, GEM_BOOST, nextForge } from '../game/forging';
import { PERK_PIPS } from '../game/hammerPerks';
import { drawHammerPreview } from '../render/hammerRenderer';
import { ROOM } from '../render/hammerSheets';
import { GRID, SPRITE_BOUNDS } from '../render/spriteBounds';
import { sprite } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { EquippedHammer, HammerId, HammerVisual } from '../shared/types';
import { goldRockIcon, clamp01, easeOut, glow, sparkle, spriteImg } from './art';
import { animate, button as press, el, pop, reducedMotion, setClass, setText } from './dom';
import type { SheetFactory } from './drawers';
import {
  allHere, createStandArt, crownOf, drawParts, drawStand, drawStanding, FRAME_TALL, roomReady, onItsWay, STAND_LOW, stillBox, TURN_LEAST, TURN_MOST, turns,
} from './hammerStand';
import {
  checkIcon, chestIcon, cloverIcon, coinIcon, crossIcon, gemIcon, hammersIcon, skillIcon, starIcon, shieldIcon,
} from './icons';
import { button, stateLine } from './kit';
import { coinsPerCrack } from './text';
import './shop.css';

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

/** The picture of a sheet is 512 high and shown at about 250: more pixels than this would add nothing. */
const STAGE_DPR = 2;
/** A finger turns it this many degrees a pixel; let go, it swings back in this long. */
const PER_PX = 0.45;
const BACK_S = 0.42;
/** A swipe: this far, in less than this. Slower than that it is a turn. */
const SWIPE_PX = 60;
const SWIPE_MS = 400;
/** Degrees it turns by itself. With forged parts less: those were rendered from the front only. */
const SWAY = 6;
const SWAY_FORGED = 2;
/** A still leans this much, in radians, for a degree a sheet would turn. */
const LEAN = 0.0022;
/** The old hammer leaves, the new one lands. */
const OUT_S = 0.12;
const IN_S = 0.22;
const STRIKE_S = 0.3;
/** It drops this far, and never comes closer to the upper edge than this. */
const DROP_PX = 20;
const EDGE_PX = 3;
/** The page comes up whole; for pictures that do not arrive it does not wait longer than this. */
const WHOLE_MS = 1500;
/** Two motes of dust a second, each in the light this long. */
const DUST = 10;
const DUST_S = 5;

interface StageBox { cx: number; notch: number; tall: number; mid: number; floor: number }
function stageBox(w: number, h: number): StageBox {
  const under = Math.max(4, h * 0.025);
  const over = Math.max(12, h * 0.07);
  const tall = Math.max(1, Math.min((h - under - over) / (FRAME_TALL + STAND_LOW), w * 0.98));
  // where there is height to spare the hammer keeps to the middle
  const base = h - under - Math.max(0, h - under - over - tall * (FRAME_TALL + STAND_LOW)) * 0.4;
  const notch = base - tall * STAND_LOW;
  return { cx: w / 2, notch, tall, mid: notch - tall * 0.6, floor: base - tall * STAND_LOW * 0.42 };
}

/** Where the rug lies in the picture of the room, as a share of its height. */
const RUG = 0.71;

/** The room and its lamp: painted once for each size. */
function paintRoom(c: CanvasRenderingContext2D, w: number, h: number): void {
  const { cx, tall, mid, floor } = stageBox(w, h);
  const room = sprite(ROOM.room);
  if (!room) return;
  // cropped from the sides and above, never at the stand
  const k = Math.max(w / room.naturalWidth, floor / (room.naturalHeight * RUG), (h - floor) / (room.naturalHeight * (1 - RUG)));
  c.drawImage(room, cx - (room.naturalWidth * k) / 2, floor - room.naturalHeight * k * RUG, room.naturalWidth * k, room.naturalHeight * k);
  const lamp = sprite(ROOM.lamp);
  if (!lamp) return;
  const wide = tall * 1.6;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.drawImage(lamp, cx - wide / 2, mid - wide / 2, wide, wide);
  c.restore();
}

/** Everything that moves on the stage. */
interface Show {
  visual: HammerVisual;
  step: number;
  /** What it takes the place of, and to which side that leaves. */
  old: { visual: HammerVisual; step: number; side: number } | null;
  /** When it was picked, and whether it lands as a blow. */
  since: number;
  hard: boolean;
  held: boolean;
  degrees: number;
  /** When the finger let go, and at what angle. */
  from: number;
  freed: number;
}

function paintShow(c: CanvasRenderingContext2D, show: Show, accent: string, time: number, w: number, h: number): void {
  const { cx, notch, tall, floor } = stageBox(w, h);
  const calm = reducedMotion();
  const age = time - show.since;
  const start = show.old ? OUT_S * 0.6 : 0;
  const land = start + (show.hard ? STRIKE_S : IN_S);
  const hit = calm ? -1 : age - land;
  const ring = hit > 0 && hit < 0.4 ? Math.exp(-hit * 13) * Math.sin(hit * 58) : 0;

  // the shadow under the plinth, then the stand: it gives a little when it is struck
  c.save();
  c.translate(cx, floor);
  c.scale(1 + ring * 0.012, 1 - ring * 0.03);
  drawStand(c, 0, notch - floor, tall);
  c.restore();

  const put = (visual: HammerVisual, step: number, degrees: number): void => {
    // a still cannot turn: it leans a very little, on its foot
    if (!turns(visual)) c.rotate(degrees * LEAN);
    if (!drawStanding(c, visual, 0, 0, tall, degrees, step) && !onItsWay(visual)) drawHammerPreview(c, visual, 0, -tall * 0.5, tall * 0.8, 0);
  };
  if (show.old && age < OUT_S && !calm) {
    const k = clamp01(age / OUT_S);
    c.save();
    c.globalAlpha = 1 - k;
    c.translate(cx + show.old.side * 60 * k, notch);
    put(show.old.visual, show.old.step, 0);
    c.restore();
  }
  if (age >= start || calm) {
    const k = calm ? 1 : clamp01((age - start) / (land - start));
    const lift = k >= 1 ? 0 : show.hard ? Math.sin(Math.min(1, k * 1.3) * Math.PI * 0.77) * tall * 0.05 : DROP_PX * (1 - k * k);
    // a blow is seen by its swing: there is no room above for a high lift
    const cock = k < 1 && show.hard ? Math.sin(Math.min(1, k * 1.3) * Math.PI * 0.77) * -0.16 : 0;
    const back = clamp01((time - show.freed) / BACK_S);
    const spring = show.held ? show.degrees : show.from * (1 - easeOut(back));
    const sway = calm ? 0 : Math.sin(time * 1.257) * (show.step > 0 ? SWAY_FORGED : SWAY) * (show.held ? 0 : back);
    const degrees = spring + sway;
    // where the room above is short it comes in a little smaller and grows onto its foot, so its crown is never cut
    const crown = tall * crownOf(show.visual, show.step);
    const lean = Math.abs(cock + ring * 0.02) + (turns(show.visual) ? 0 : Math.abs(degrees) * LEAN);
    const give = 1 - ring * 0.03;
    const fit = Math.min(1, (notch - EDGE_PX - lift - Math.sin(lean) * tall * 0.36) / (crown * give));
    c.save();
    c.globalAlpha = calm || show.hard ? 1 : clamp01(k * 2.5);
    c.translate(cx, notch - lift);
    c.rotate(cock + ring * 0.02);
    c.scale((1 + ring * 0.015) * fit, give * fit);
    put(show.visual, show.step, degrees);
    c.restore();
  }

  if (!calm) {
    // dust in the lamp's light
    for (let i = 0; i < DUST; i++) {
      const p = (time / DUST_S + i / DUST) % 1;
      const seed = i * 2.399;
      const x = cx + Math.sin(seed * 7) * tall * 0.62 + Math.sin(time * 0.5 + seed) * 9;
      const y = Math.max(10, notch - tall * 0.95 + Math.sin(seed * 3) * 20) + tall * p * 0.75;
      glow(c, x, y, 2.5 + (i % 3), '#FFE9B8', Math.sin(p * Math.PI) * 0.55);
    }
  }
  if (hit < 0 || hit > 0.5) return;
  const p = hit / 0.5;
  // the stand rings, and dust puffs out from under the foot
  c.save();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      glow(c, cx + side * tall * (0.09 + p * (0.1 + i * 0.07)), notch + 4 - i * 5 * p, tall * (0.03 + p * 0.06), '#E8C9A0', (1 - p) * 0.3);
    }
  }
  c.globalAlpha = 1 - p;
  c.strokeStyle = '#FFF4DC';
  c.lineWidth = (show.hard ? 3.5 : 1.5) * (1 - p) + 0.5;
  c.beginPath();
  c.ellipse(cx, notch, tall * (0.1 + p * (show.hard ? 0.42 : 0.2)), tall * (0.025 + p * (show.hard ? 0.1 : 0.05)), 0, 0, Math.PI * 2);
  c.stroke();
  if (show.hard) {
    for (let i = 0; i < 11; i++) {
      const a = Math.PI + (i / 10) * Math.PI;
      const d = tall * (0.1 + p * 0.4);
      sparkle(c, cx + Math.cos(a) * d, notch + Math.sin(a) * d * 0.7 + p * p * 30, 8 * (1 - p), i % 2 ? '#FFFFFF' : accent);
    }
  }
  c.restore();
}

/** Paints a canvas once for every size it gets, as soon as its pictures have arrived. */
function still(cls: string, ready: () => boolean, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void): { node: HTMLCanvasElement; again(): void } {
  const node = el('canvas', cls);
  let tries = 0;
  let timer = 0;
  const draw = (): void => {
    timer = 0;
    const w = node.clientWidth;
    const h = node.clientHeight;
    if (w < 2 || h < 2) return;
    if (!ready()) {
      if (tries++ < 150) timer = window.setTimeout(draw, tries < 40 ? 30 : 300);
      return;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    node.width = Math.round(w * dpr);
    node.height = Math.round(h * dpr);
    const g = node.getContext('2d');
    if (!g) return;
    g.scale(dpr, dpr);
    paint(g, w, h);
    node.classList.add('is-ready');
  };
  const again = (): void => {
    tries = 0;
    if (!timer) draw();
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(again).observe(node);
  else requestAnimationFrame(again);
  return { node, again };
}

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

export const shopSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  const state = (): ReturnType<typeof engine.state> => engine.state();
  let selected: EquippedHammer = state().equippedHammer;

  const visualOf = (id: EquippedHammer): HammerVisual => (id === 'standard' ? hammerLookForLevel(state().hammerLevel) : id);
  const accentOf = (id: EquippedHammer): string => (id === 'standard' ? LOOK_ACCENT[visualOf(id)] ?? '#FFD23F' : getHammer(id).accent);
  const lookAt = (): number => HAMMER_LOOK_LEVELS.findIndex((l) => l.visual === visualOf('standard'));
  const nameOf = (id: EquippedHammer): string => (id === 'standard' ? HAMMER_LOOK_LEVELS[lookAt()]?.name ?? 'Hammer' : getHammer(id).name);
  const owns = (id: EquippedHammer): boolean => id === 'standard' || state().ownedHammers.includes(id);

  // ---------------------------------------------------------------- the stage
  const art = createStandArt();
  const show: Show = {
    visual: visualOf(selected), step: forgeStep(state(), selected), old: null, since: -9, hard: false, held: false, degrees: 0, from: 0, freed: -9,
  };
  let clock = 0;
  let side = 1;
  let strike = false;
  let watching = 0;

  /** The room and the turntables are let go of soon after the page has left the screen, and fetched when it is back. */
  const wake = (stage: HTMLElement, whole: () => void): void => {
    if (watching) return;
    art.show(show.visual);
    // the room, the stand, the hammer and the rack are shown together, once all of them are here
    void Promise.race([allHere([show.visual]).catch(() => undefined), new Promise((go) => window.setTimeout(go, WHOLE_MS))]).then(whole);
    watching = window.setInterval(() => {
      if (stage.isConnected) return;
      window.clearInterval(watching);
      watching = 0;
      art.letGo();
    }, 1000);
  };

  const stageNode = (): HTMLElement => {
    const stage = el('div', 'hs-stage');
    const room = still('hs-room', roomReady, paintRoom);
    let first = true;
    let whole = false;
    const live = ctx.canvas('hs-art', (c, time, w, h) => {
      clock = time;
      if (!watching) {
        whole = false;
        if (parts) setClass(parts.root, 'is-whole', false);
        wake(stage, () => {
          whole = true;
          first = true;
          room.again();
          if (parts) setClass(parts.root, 'is-whole', true);
        });
      }
      if (!whole) return;
      if (first) {
        // it swings round to you as you come in: this one can be turned
        first = false;
        show.from = reducedMotion() ? 0 : TURN_LEAST * 0.9;
        show.freed = time + 0.15;
      }
      paintShow(c, show, accentOf(selected), time, w, h);
    }, STAGE_DPR);
    live.setAttribute('role', 'img');
    stage.append(room.node, el('i', 'hs-tint'), live);

    let from: { x: number; t: number } | null = null;
    stage.addEventListener('pointerdown', (ev) => {
      from = { x: ev.clientX, t: ev.timeStamp };
      stage.setPointerCapture?.(ev.pointerId);
      show.held = true;
      show.degrees = 0;
    });
    stage.addEventListener('pointermove', (ev) => {
      if (from) show.degrees = Math.max(TURN_LEAST, Math.min(TURN_MOST, (ev.clientX - from.x) * PER_PX));
    });
    const end = (ev: PointerEvent): void => {
      if (!from) return;
      const { x, t } = from;
      from = null;
      show.held = false;
      show.from = show.degrees;
      show.freed = clock;
      const dx = ev.clientX - x;
      if (ev.type !== 'pointerup' || Math.abs(dx) <= SWIPE_PX || ev.timeStamp - t >= SWIPE_MS) return;
      const d = dx < 0 ? 1 : -1;
      select(IDS[(IDS.indexOf(selected) + d + IDS.length) % IDS.length]!, -d);
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    return stage;
  };

  function select(id: EquippedHammer, leaves?: number): void {
    closeCard();
    if (selected === id) return;
    side = leaves ?? (IDS.indexOf(id) > IDS.indexOf(selected) ? -1 : 1);
    selected = id;
    sound.ui('tabTick');
    ctx.refresh();
  }

  // ---------------------------------------------------------------- what it does
  // (rounded down: a forge step must read as the 1% it is)
  const coinShare = (id: EquippedHammer): number =>
    Math.floor(1e-6 + (hammerCoinMult(id) * (1 + engine.hammerMastery(id).bonus) * (1 + FORGE_BONUS * forgeStep(state(), id)) - 1) * 100);

  const facts = (id: EquippedHammer): string[] => {
    const fact = (icon: string, text: string): string => `<span class="hs-fact">${icon}<b>${text}</b></span>`;
    if (id === 'standard') {
      // (its five forms stand below, as pictures)
      return [fact(coinIcon(), `${formatNum(coinsPerCrack(engine, state().hammerLevel))} coins a crack`), ''];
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
          kind: lacks > 0 ? 'later' : 'go', label: `Double coins, ${GEM_BOOST.rocks} rocks`, price: `${gemIcon()}${GEM_BOOST.cost}`,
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
        strike = true;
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
      strike = true;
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
    parts?.notches.focus({ preventScroll: true });
    const out = animate(node.lastElementChild as HTMLElement, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(24px)', opacity: 0 }], { duration: 140, easing: 'ease-in', fill: 'forwards' });
    if (out) out.onfinish = () => node.remove();
    else node.remove();
    node.style.pointerEvents = 'none';
  }
  function openCard(build: () => Card): void {
    if (!parts) return;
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
    parts.root.append(node);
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
    return { title: usedFor(id), nodes: [notchTrack(id), el('p', 'hs-forge-line', `Forging: each step adds a part and <b>+1% coins</b>`), row] };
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
    return { title: usedFor('standard'), nodes: [notchTrack('standard'), row] };
  };

  // ---------------------------------------------------------------- the page
  interface Parts { root: HTMLElement; tint: HTMLElement; live: HTMLElement; name: HTMLElement; words: HTMLElement; notches: HTMLButtonElement; free: HTMLButtonElement; facts: HTMLElement[]; act: HTMLElement }
  let parts: Parts | null = null;
  let painted = false;
  const last = { id: '' as string, notches: '', facts: '', act: '' };

  const sync = (): void => {
    if (!parts) return;
    const s = state();
    const id = selected;
    const visual = visualOf(id);
    const step = forgeStep(s, id);
    const owned = owns(id);
    const same = last.id === id;
    if (visual !== show.visual || strike) {
      show.old = visual !== show.visual ? { visual: show.visual, step: show.step, side } : null;
      show.since = clock;
      show.hard = strike;
      show.visual = visual;
      show.from = 0;
      art.show(visual);
    }
    strike = false;
    show.step = owned ? step : 0;
    if (last.id !== id) {
      last.id = id;
      parts.tint.style.setProperty('--accent', accentOf(id));
      if (painted) animate(parts.tint, [{ opacity: 0 }, {}], { duration: 220 });
      const at = IDS.indexOf(id);
      const near = [IDS[at + 1], IDS[at - 1]].filter((n): n is EquippedHammer => !!n).map(visualOf);
      if (typeof requestIdleCallback === 'function') requestIdleCallback(() => art.ahead(near));
      else window.setTimeout(() => art.ahead(near), 300);
    }
    setText(parts.name, nameOf(id));
    parts.live.setAttribute('aria-label', `${nameOf(id)} on its stand`);
    // the notches: forge steps of a special hammer, forms of the trusty one
    const marks = id === 'standard'
      ? `forms ${lookAt()}`
      : ROMAN.map((n, i) => `<i class="${i < step ? 'is-on' : ''}">${n}</i>`).join('');
    if (last.notches !== marks) {
      const lit = last.notches !== '' && same && painted;
      last.notches = marks;
      if (id === 'standard') {
        const now = lookAt();
        parts.notches.replaceChildren(...HAMMER_LOOK_LEVELS.map((look, i) => {
          const tile = el('span', `hs-form ${i <= now ? 'is-on' : i === now + 1 ? 'is-next' : ''} ${i === now ? 'is-now' : ''}`);
          tile.append(closeUp(look.visual, 'hs-peg'), ...(i === now + 1 ? [el('small', '', `Power ${look.level}`)] : []));
          return tile;
        }));
      } else parts.notches.innerHTML = marks;
      // its forms are pictures: they take the second line, and what it earns goes up beside the name
      setClass(parts.root, 'is-own', id === 'standard');
      if (id === 'standard') parts.words.append(parts.notches);
      else parts.name.after(parts.notches);
      if (lit) parts.notches.querySelectorAll('.is-on').forEach((n) => pop(n, 1.25, 260));
    }
    parts.notches.hidden = !owned;
    parts.notches.setAttribute('aria-label', id === 'standard' ? 'Its five forms' : `Forged ${step} of 3, and its notches`);
    // close to it the button below says the same
    const free = freeOf(id);
    parts.free.hidden = !free || free.left <= FREE_SOON;
    if (free) freeWords(free).forEach((text, i) => setText(parts!.free.children[i] as HTMLElement, text));
    const lines = facts(id);
    if (last.facts !== lines.join()) {
      last.facts = lines.join();
      lines.forEach((html, i) => (parts!.facts[i]!.innerHTML = html));
    }
    IDS.forEach(patchCell);
    const next = id === 'standard' ? null : nextForge(s, id);
    const key = [id, owned, s.equippedHammer === id, owned ? !!next && s.gems >= next.cost && next.step : s.gems, free?.left, engine.gemBoostsLeft() && [engine.gemBoostsLeft(), Math.min(GEM_BOOST.cost, s.gems)]].join();
    if (last.act !== key) {
      last.act = key;
      act(parts.act);
    }
    painted = true;
  };

  return {
    title: 'Hammers',
    icon: hammersIcon(),
    currency: 'gems',
    signature() {
      const s = state();
      return `${selected}|${s.gems}|${s.ownedHammers.length}|${s.equippedHammer}|${s.hammerLevel}|${forgeStep(s, selected)}|${engine.gemBoostsLeft()}|${engine.hammerMastery(selected).level}|${engine.dig.view().unlocked}|${freeOf(selected)?.left}`;
    },
    render(root) {
      root.classList.add('hs');
      cells.clear();
      last.id = last.notches = last.facts = last.act = '';
      painted = false;
      card = null;
      const stage = stageNode();
      const name = el('h3');
      const notches = press('hs-notches', '', 'hammer-notches', () => openCard(selected === 'standard' ? looksCard : forgeCard));
      const head = el('div', 'hs-name');
      const free = press('hs-free', '<b></b><small></small>', 'hammer-free', toRoad);
      free.hidden = true;
      head.append(name, notches, free);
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
      root.append(stage, head, words, rack, box);
      parts = { root, tint: stage.querySelector('.hs-tint')!, live: stage.querySelector('.hs-art')!, name, words, notches, free, facts: lines, act: box };
      sync();
    },
    // a small card left open is not what the next visit is about
    opening() {
      card?.remove();
      card = null;
    },
    patch() {
      sync();
    },
  };
};
