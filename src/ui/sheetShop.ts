/**
 * The Hammer Forge: a showroom. One hammer on a great lit stage with its element about it, the whole
 * armoury in one glance below, then its strengths and mastery.
 */
import { ALL_HAMMERS, getHammer } from '../data/catalog';
import {
  DRILL_CHEST_STEP, EMBER_FEVER_BONUS, FEVER_EVERY_CRUSHER, GUARD_COOLDOWN, HAMMER_LOOK_LEVELS,
  HAMMER_MASTERY_AT, HAMMER_MASTERY_BONUS, hammerCoinMult, hammerLookForLevel, LUCKY_ODDS_BONUS, STARFALL_GOLDEN_MULT,
} from '../game/balance';
import { PERK_PIPS, PERKS } from '../game/hammerPerks';
import { drawHammerPreview } from '../render/hammerRenderer';
import { ROOM } from '../render/hammerSheets';
import { sprite } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { EquippedHammer, HammerId, HammerVisual, MasteryInfo } from '../shared/types';
import { clamp01, easeOut, glow, sparkle, spriteImg } from './art';
import { button, el, reducedMotion } from './dom';
import type { SheetFactory } from './drawers';
import { paintElement } from './forge';
import { drawStand, drawStanding, roomReady, setUp, STAND_LOW, TURN_LEAST, TURN_MOST, turns } from './hammerStand';
import { checkIcon, gemIcon, hammersIcon, lockIcon, masteryStarIcon, toIcon } from './icons';
import { badge, bar, stateLine } from './kit';
import { coinsPerCrack } from './text';
import './shop.css';

const LOOK_ACCENT: Record<string, string> = {
  wood: '#E9AE6A', iron: '#A9C2E8', brass: '#F2B84B', gold: '#FFD23F', plasma: '#C86BFF',
};
const SHORT: Record<HammerId, string> = {
  magnet: 'Magnet', guard: 'Guard', fever: 'Fever', prism: 'Prism', lucky: 'Lucky', cosmic: 'Cosmic',
  drill: 'Drill', ember: 'Ember', starfall: 'Starfall',
};

/** What the perk brings, as a picture in the middle of its pips. */
const PERK_ICON: Record<HammerId, string> = {
  magnet: 'icon/coin', guard: 'icon/skills', fever: 'icon/fever', prism: 'icon/gem', lucky: 'icon/fortune',
  cosmic: 'icon/star', drill: 'icon/chest', ember: 'icon/fever', starfall: 'icon/star',
};

/*
 * The showroom is painted in two layers to stay cheap on phones: the lit room and the stand once into a still
 * canvas, and above it only the hammer and its element.
 */
const STAGE_DPR = 2;
/** A finger moves it this many degrees a pixel; let go, it swings back in this long. */
const PER_PX = 0.45;
const BACK_S = 0.42;
/** A swipe: this far, in less than this. Slower than that it is a turn. */
const SWIPE_PX = 44;
const SWIPE_MS = 260;

function stageLayout(w: number, h: number): { cx: number; notch: number; tall: number; mid: number } {
  // the name plate stands before the foot of the stand
  const base = h - (h < 175 ? 24 : 54);
  const tall = Math.max(1, Math.min((base - 6) / (0.92 + STAND_LOW), w * 0.95));
  const notch = base - tall * STAND_LOW;
  return { cx: w / 2, notch, tall, mid: notch - tall * 0.62 };
}

/** Where the rug lies in the picture of the room, as a share of its height. */
const RUG = 0.71;

/** Everything on the stage that holds still: the hammer room, its lamp and the stand. */
function paintRoom(c: CanvasRenderingContext2D, accent: string, w: number, h: number): void {
  const { cx, notch, tall, mid } = stageLayout(w, h);
  const floor = notch + tall * STAND_LOW * 0.8;
  const room = sprite(ROOM.room);
  if (room) {
    // cropped from the sides and above, never at the stand
    const k = Math.max(w / room.naturalWidth, floor / (room.naturalHeight * RUG), (h - floor) / (room.naturalHeight * (1 - RUG)));
    c.drawImage(room, cx - (room.naturalWidth * k) / 2, floor - room.naturalHeight * k * RUG, room.naturalWidth * k, room.naturalHeight * k);
  } else {
    const wall = c.createLinearGradient(0, 0, 0, h);
    wall.addColorStop(0, '#5a3218');
    wall.addColorStop(0.78, '#3a1d0d');
    wall.addColorStop(0.8, '#6b3d1e');
    wall.addColorStop(1, '#3a1d0d');
    c.fillStyle = wall;
    c.fillRect(0, 0, w, h);
  }
  c.save();
  c.globalCompositeOperation = 'lighter';
  const lamp = sprite(ROOM.lamp);
  const wide = tall * 1.5;
  c.globalAlpha = 0.85;
  if (lamp) c.drawImage(lamp, cx - wide / 2, mid - wide / 2, wide, wide);
  c.restore();
  glow(c, cx, mid, tall * 0.62, accent, 0.3);
  drawStand(c, cx, notch, tall);
}

/** The finger on the hammer, kept from one picture to the next. */
interface Turn {
  held: boolean;
  degrees: number;
  /** When the finger let go, and at what angle. */
  from: number;
  freed: number;
}

/** The hammer on its stand: it lands, sways a little in the light, and follows the finger. */
function paintShowcase(
  c: CanvasRenderingContext2D, visual: HammerVisual, turn: Turn, accent: string, time: number, w: number, h: number, age: number,
  /** Just bought or taken in hand: it is struck on the stand. */
  eager: boolean,
): void {
  const { cx, notch, tall, mid } = stageLayout(w, h);
  const calm = reducedMotion();
  // picked: it drops the last 24 px. Struck: it is lifted and comes down hard
  const land = eager ? 0.3 : 0.2;
  const k = calm ? 1 : clamp01(age / land);
  const lift = eager ? Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.8) * 34 * (k < 1 ? 1 : 0) : 24 * (1 - k * k);
  const hit = calm ? -1 : age - land;
  const ring = hit > 0 && hit < 0.4 ? Math.exp(-hit * 14) * Math.sin(hit * 60) : 0;

  const back = clamp01((time - turn.freed) / BACK_S);
  const spring = turn.held ? turn.degrees : turn.from * (1 - easeOut(back));
  const sway = calm ? 0 : Math.sin(time * 1.25) * 6 * (turn.held ? 0 : back);
  const degrees = spring + sway;
  c.save();
  c.translate(cx, notch - lift);
  if (turns(visual)) c.rotate(ring * 0.02);
  // a still cannot turn: it leans a very little, on its foot
  else c.rotate(ring * 0.02 + degrees * 0.0022);
  c.scale(1, 1 - ring * 0.03);
  if (!drawStanding(c, visual, 0, 0, tall, degrees)) drawHammerPreview(c, visual, 0, -tall * 0.5, tall * 0.8, 0);
  c.restore();
  paintElement(c, visual, cx, mid, Math.max(tall * 0.5, 40), calm ? 0 : time, 8);
  if (hit < 0 || hit > 0.45) return;
  const p = hit / 0.45;
  c.save();
  c.globalAlpha = 1 - p;
  c.strokeStyle = '#FFF4DC';
  c.lineWidth = (eager ? 4 : 2) * (1 - p) + 0.5;
  c.beginPath();
  c.ellipse(cx, notch, tall * (0.1 + p * (eager ? 0.4 : 0.22)), tall * (0.025 + p * (eager ? 0.09 : 0.05)), 0, 0, Math.PI * 2);
  c.stroke();
  if (eager) {
    for (let i = 0; i < 11; i++) {
      const a = Math.PI + (i / 10) * Math.PI;
      const d = tall * (0.1 + p * 0.36);
      sparkle(c, cx + Math.cos(a) * d, notch + Math.sin(a) * d * 0.7 + p * p * 30, 8 * (1 - p), i % 2 ? '#FFFFFF' : accent);
    }
  }
  c.restore();
}

/** Finished still pictures, kept between redraws of the sheet. */
const stills = new Map<string, HTMLCanvasElement>();

/**
 * A canvas painted once, as soon as it has a size and the art it needs has decoded. It is not on
 * the animation loop.
 */
function still(
  cls: string, key: string, ready: () => boolean, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void,
): HTMLCanvasElement {
  const canvas = el('canvas', cls);
  let tries = 0;
  const draw = (): void => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w < 2 || h < 2 || !ready()) {
      // a slow line may take a while over the pictures; the page has a colour of its own until then
      if (tries++ < 90) requestAnimationFrame(draw);
      else if (tries < 200 && canvas.isConnected) window.setTimeout(draw, 300);
      return;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const full = `${key}|${canvas.width}x${canvas.height}`;
    let picture = stills.get(full);
    if (!picture) {
      if (stills.size > 60) stills.clear();
      picture = document.createElement('canvas');
      picture.width = canvas.width;
      picture.height = canvas.height;
      const g = picture.getContext('2d');
      if (!g) return;
      g.scale(dpr, dpr);
      paint(g, w, h);
      stills.set(full, picture);
    }
    canvas.getContext('2d')?.drawImage(picture, 0, 0);
  };
  requestAnimationFrame(draw);
  return canvas;
}

/** A thumbnail for the armoury and the evolution track. A locked one is dimmed in the picture. */
function thumbnail(
  cls: string, visual: HammerVisual, accent: string, scale: number, halo: number, dim: number,
): HTMLCanvasElement {
  return still(cls, `${visual}|${accent}|${scale}|${halo}|${dim}`, () => !!sprite(`hammer/${visual}`), (c, w, h) => {
    if (halo) glow(c, w / 2, h / 2, Math.min(w, h) * 0.58, accent, halo);
    drawHammerPreview(c, visual, w / 2, h / 2, Math.min(w, h) * scale, 0.7);
    if (dim) {
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = `rgba(4, 30, 34, ${dim})`;
      c.fillRect(0, 0, w, h);
    }
  });
}

const IDS: EquippedHammer[] = ['standard', ...ALL_HAMMERS.map((h) => h.id)];
const short = (n: number): string => (n >= 1000 ? `${n / 1000}K` : String(n));

export const shopSheet: SheetFactory = (ctx) => {
  const { engine, sound } = ctx;
  let selected: EquippedHammer = engine.state().equippedHammer;

  const visualOf = (id: EquippedHammer): HammerVisual =>
    id === 'standard' ? hammerLookForLevel(engine.state().hammerLevel) : id;
  const accentOf = (id: EquippedHammer): string =>
    id === 'standard' ? LOOK_ACCENT[visualOf(id)] ?? '#FFD23F' : getHammer(id).accent;
  const lookName = (): string => HAMMER_LOOK_LEVELS.find((l) => l.visual === visualOf('standard'))?.name ?? 'Hammer';
  const owns = (id: EquippedHammer): boolean => id === 'standard' || engine.state().ownedHammers.includes(id);
  const collected = (): number => ALL_HAMMERS.filter((h) => owns(h.id)).length;
  const bestFloor = (): number => engine.state().dig?.bestFloor ?? 0;
  let eager = false;
  const mastery = (id: EquippedHammer): MasteryInfo | null =>
    typeof engine.hammerMastery === 'function' ? engine.hammerMastery(id) : null;

  const select = (id: EquippedHammer): void => {
    if (selected === id) return;
    selected = id;
    sound.ui('tick');
    ctx.refresh();
  };

  const buy = (id: HammerId, node: HTMLElement): void => {
    if (engine.state().gems < getHammer(id).gemCost || !engine.purchaseSpecialHammer(id)) {
      ctx.denied(node);
      return;
    }
    eager = true; // the new hammer strikes the anvil at once
    ctx.refresh();
    const stage = ctx.root.querySelector('.fg-stage');
    if (stage) ctx.sparkle(stage, [getHammer(id).accent, '#FFF4DC', '#FFD23F']);
  };

  /** Swiping the stage walks through the armoury. */
  const step = (d: number): void => select(IDS[(IDS.indexOf(selected) + d + IDS.length) % IDS.length]!);
  /** A finger turns the hammer; a quick swipe goes to the next one. */
  const turn: Turn = { held: false, degrees: 0, from: 0, freed: -9 };
  let clock = 0;
  const handle = (node: HTMLElement): void => {
    let from: { x: number; t: number; degrees: number } | null = null;
    node.addEventListener('pointerdown', (ev) => {
      if ((ev.target as Element).closest('button')) return;
      from = { x: ev.clientX, t: ev.timeStamp, degrees: 0 };
      node.setPointerCapture?.(ev.pointerId);
      turn.held = true;
      turn.degrees = 0;
    });
    node.addEventListener('pointermove', (ev) => {
      if (from) turn.degrees = Math.max(TURN_LEAST, Math.min(TURN_MOST, (ev.clientX - from.x) * PER_PX));
    });
    const end = (ev: PointerEvent): void => {
      if (!from) return;
      const { x, t } = from;
      from = null;
      turn.held = false;
      turn.from = turn.degrees;
      turn.freed = clock;
      if (ev.type === 'pointerup' && Math.abs(ev.clientX - x) > SWIPE_PX && ev.timeStamp - t < SWIPE_MS) step(ev.clientX < x ? 1 : -1);
    };
    node.addEventListener('pointerup', end);
    node.addEventListener('pointercancel', end);
  };

  const showcase = (): HTMLElement => {
    const s = engine.state();
    const id = selected;
    const def = id === 'standard' ? null : getHammer(id);
    const owned = owns(id);
    const equipped = s.equippedHammer === id;
    const visual = visualOf(id);
    const accent = accentOf(id);
    const name = def ? def.name : lookName();
    const kind = !def ? 'Your trusty hammer' : def.digFloor ? 'Deep Dig hammer' : 'Gem hammer';
    const state = equipped ? 'equipped' : owned ? 'owned' : 'locked';
    const perk = def ? def.perk : `Power ${s.hammerLevel}: ${formatNum(coinsPerCrack(engine, s.hammerLevel))} coins a crack`;

    const box = el('div', `fg-showcase is-${state}`);
    box.style.setProperty('--accent', accent);
    const stage = el('div', 'fg-stage');
    const slam = eager;
    eager = false;
    ctx.onDrop(setUp(visual));
    // without the pictures the stand is drawn on a plain wall
    const bare = still('fg-room', `bare|${accent}`, () => !roomReady(), (c, w, h) => paintRoom(c, accent, w, h));
    stage.append(bare, still('fg-room', `room|${accent}`, roomReady, (c, w, h) => paintRoom(c, accent, w, h)));
    let born = -1;
    stage.appendChild(ctx.canvas('fg-art', (c, time, w, h) => {
      clock = time;
      if (born < 0) born = time;
      paintShowcase(c, visual, turn, accent, time, w, h, time - born, slam);
    }, STAGE_DPR));
    const m = mastery(id);
    const starRow = m && owned
      ? `<span class="fg-rank">${Array.from({ length: m.max },
        (_, i) => `<i class="${i < m.level ? 'is-on' : ''}">${masteryStarIcon()}</i>`).join('')}</span>`
      : '';
    stage.appendChild(el('div', 'fg-top',
      strengths().map(([label, value]) => `<span class="fg-chip"><b>${value}</b><small>${label}</small></span>`).join('')));
    stage.appendChild(el('div', 'fg-banner', `<h3>${name}</h3><p><small>${kind}</small>${starRow}</p>`));
    for (const d of [-1, 1]) {
      const arrow = button(`fg-arrow ${d < 0 ? 'is-prev' : 'is-next'}`, toIcon(), undefined, () => step(d));
      arrow.setAttribute('aria-label', d < 0 ? 'Previous hammer' : 'Next hammer');
      stage.appendChild(arrow);
    }
    handle(stage);

    const foot = el('div', 'fg-foot', `<div class="fg-text"><p class="fg-perk">${perk}</p></div>`);
    const text = foot.querySelector('.fg-text')!;
    const toGo = (ratio: number, note: string, tone: 'violet' | 'gold'): void => {
      const save = el('div', 'fg-save', `<small>${note}</small>`);
      save.prepend(bar(ratio, { tone }).node);
      text.appendChild(save);
    };
    let action: HTMLElement;
    if (equipped) {
      action = stateLine('In your hand');
      action.classList.add('fg-held');
      action.dataset.testid = 'hammer-action';
    } else if (owned) {
      action = button('btn btn-green fg-btn can-buy', '<span>Equip</span>', 'hammer-action', () => {
        eager = true;
        if (!engine.equipHammer(id)) return;
        sound.ui('tap');
        ctx.refresh();
        const card = ctx.find(`hammer-card-${id}`);
        if (card) ctx.sparkle(card, ['#7CF29C', '#FFF4DC', '#FFD23F']);
      });
    } else if (def!.digFloor) {
      const floor = def!.digFloor;
      action = button('btn btn-wait fg-btn', `<small>${lockIcon()}Floor</small><span class="fg-cost">${floor}</span>`, 'hammer-action', () => {
        ctx.denied(action);
      });
      action.style.setProperty('--p', String(bestFloor() / floor));
      toGo(bestFloor() / floor, `Deep Dig floor ${floor} (best ${bestFloor()})`, 'gold');
    } else {
      const hammer = id as HammerId;
      const cost = def!.gemCost;
      const can = s.gems >= cost;
      action = button(
        `btn ${can ? 'btn-green can-buy' : 'btn-wait'} fg-btn`,
        `<small>${can ? 'Buy' : 'Price'}</small><span class="fg-cost">${gemIcon()}${formatNum(cost)}</span>`,
        'hammer-action',
        () => buy(hammer, action),
      );
      action.style.setProperty('--p', String(s.gems / cost));
      toGo(s.gems / cost, can ? 'You can afford it!' : `${formatNum(cost - s.gems)} more gems to go`, 'violet');
    }
    foot.appendChild(action);
    const can = !owned && !!def && !def.digFloor && s.gems >= def.gemCost;
    if (can) box.classList.add('is-can');
    box.append(stage, power(id), foot);
    return box;
  };

  /** The perk: what the Perfects fill, and what goes off when it is full. */
  const power = (id: EquippedHammer): HTMLElement => {
    const row = el('div', 'fg-power');
    if (id === 'standard') {
      row.classList.add('is-none');
      row.append(spriteImg('icon/hammers', 'fg-power-art'), el('p', '', 'Special hammers charge a perk with your Perfects'));
      return row;
    }
    const perk = PERKS[id];
    const live = engine.view().perk;
    const pips = live && live.id === id ? live.pips : 0;
    const ready = pips >= PERK_PIPS;
    row.classList.toggle('is-ready', ready);
    const orb = el('span', 'fg-orb', Array.from({ length: PERK_PIPS },
      (_, i) => `<i class="${i < pips ? 'is-on' : ''}" style="--a:${i * (360 / PERK_PIPS)}deg;--i:${i}"></i>`).join(''));
    orb.prepend(spriteImg(PERK_ICON[id], 'fg-orb-art'));
    orb.setAttribute('aria-label', `${pips} of ${PERK_PIPS} charged`);
    row.append(orb, el('div', 'fg-power-text',
      `<p><b>${perk.name}</b><em>${ready ? 'Ready!' : pips > 0 ? `${pips} of ${PERK_PIPS}` : `Every ${PERK_PIPS} Perfects`}</em></p><small>${perk.line}</small>`));
    return row;
  };

  /** What is really better about this hammer, as badges for the stage. */
  const strengths = (): Array<[label: string, value: string]> => {
    const id = selected;
    const coins = hammerCoinMult(id) * (1 + (mastery(id)?.bonus ?? 0)) - 1;
    const rows: Array<[string, string]> = [];
    if (id === 'cosmic') rows.push(['Perfect zone', '+20%']);
    if (id === 'prism') rows.push(['Jackpot zone', '+35%']);
    if (id === 'lucky') rows.push(['Rare luck', `+${Math.round((LUCKY_ODDS_BONUS - 1) * 100)}%`]);
    if (id === 'fever') rows.push(['Gold Fever', `every ${FEVER_EVERY_CRUSHER}`]);
    if (id === 'guard') rows.push(['Streak save', `per ${GUARD_COOLDOWN}s`]);
    if (id === 'drill') rows.push(['Chests sooner', `${DRILL_CHEST_STEP}`]);
    if (id === 'ember') rows.push(['Fever time', `+${EMBER_FEVER_BONUS}s`]);
    if (id === 'starfall') rows.push(['Golden rocks', `×${STARFALL_GOLDEN_MULT}`]);
    if (coins > 0.001) rows.push(['Coins', `+${Math.round(coins * 100)}%`]);
    return rows.slice(0, 2);
  };

  /** Five stars earned by cracking with this hammer. */
  const track = (): HTMLElement | null => {
    const id = selected;
    const m = mastery(id);
    if (!m) return null;
    const box = el('section', 'fg-mastery');
    const head = el('div', 'fg-mastery-head', '<h4>Hammer mastery</h4>');
    head.appendChild(
      m.level > 0
        ? badge(`+${Math.round(m.bonus * 100)}% coins`, 'green')
        : badge(`+${Math.round(HAMMER_MASTERY_BONUS * 100)}% coins a star`, 'slate'),
    );
    const steps = HAMMER_MASTERY_AT.slice(0, m.max);
    const from = m.level > 0 ? steps[m.level - 1]! : 0;
    const part = m.need === null ? 0 : Math.max(0, Math.min(1, (m.cracks - from) / Math.max(1, m.need - from)));
    // the stars stand at 10, 30, 50, 70 and 90 per cent of the track
    const width = m.need === null ? 100 : m.level === 0 ? part * 10 : 10 + 20 * (m.level - 1) + 20 * part;
    const list = el('ol', 'fg-stars');
    list.style.setProperty('--fill', `${width}%`);
    steps.forEach((at, i) => {
      list.appendChild(el(
        'li', i < m.level ? 'is-won' : i === m.level ? 'is-next' : '',
        `<i>${masteryStarIcon()}</i><span>${short(at)}</span>`,
      ));
    });
    box.append(head, list, el('p', 'fg-mastery-text', !owns(id)
      ? 'Make it yours, then crack geodes with it to earn its stars'
      : m.need === null
        ? `Mastered with ${formatNum(m.cracks)} cracks`
        : `<b>${formatNum(m.need - m.cracks)}</b> more cracks with it for star ${m.level + 1}`));
    return box;
  };

  /** One hammer on its peg, with its brass name plate and what it takes to own it. */
  const hung = (id: EquippedHammer): HTMLElement => {
    const s = engine.state();
    const def = id === 'standard' ? null : getHammer(id);
    const owned = owns(id);
    const equipped = s.equippedHammer === id;
    const floor = def?.digFloor;
    const cost = def?.gemCost ?? 0;
    const can = !owned && !floor && s.gems >= cost;
    const near = !owned && !floor && s.gems >= cost * 0.6;
    const name = def ? SHORT[def.id] : 'Trusty';
    const level = mastery(id)?.level ?? 0;
    const tag = owned
      ? `<span class="fg-pips" aria-label="${level} of ${HAMMER_MASTERY_AT.length} mastery stars">${
        HAMMER_MASTERY_AT.map((_, k) => `<i class="${k < level ? 'is-on' : ''}"></i>`).join('')}</span>`
      : floor
        ? `<span class="fg-tag is-dig">Floor ${floor}</span>`
        : `<span class="fg-tag">${gemIcon()}${formatNum(cost)}</span>`;
    const card = button(
      `fg-card${selected === id ? ' is-selected' : ''}${equipped ? ' is-equipped' : ''}${owned ? ' is-owned' : ' is-locked'}${can ? ' is-can' : ''}${near ? ' is-near' : ''}${floor ? ' is-dig' : ''}`,
      `<b>${name}</b>${tag}`,
      `hammer-card-${id}`,
      () => select(id),
    );
    card.style.setProperty('--accent', accentOf(id));
    card.setAttribute('aria-pressed', String(selected === id));
    card.prepend(thumbnail('fg-card-art', visualOf(id), accentOf(id), 1.12, owned ? 0.7 : can ? 0.55 : 0, owned || can ? 0 : 0.15));
    if (equipped) card.appendChild(el('span', 'fg-flag', checkIcon()));
    if (!owned && !can) card.appendChild(el('span', 'fg-lock', lockIcon()));
    const slot = el('li', 'fg-slot');
    slot.appendChild(card);
    return slot;
  };

  const collection = (cls: string, title: string, note: string, ids: EquippedHammer[]): HTMLElement => {
    const box = el('section', `fg-wall ${cls}`);
    box.appendChild(el('header', '', `<h4>${title}</h4><span>${note}</span>`));
    const shelf = el('ul', 'fg-shelf');
    for (const id of ids) shelf.appendChild(hung(id));
    box.appendChild(shelf);
    return box;
  };

  /** The trusty hammer has a stand of its own, with the forms it grows into beside it. */
  const trusty = (): HTMLElement => {
    const level = engine.state().hammerLevel;
    const now = HAMMER_LOOK_LEVELS.findIndex((l) => l.visual === hammerLookForLevel(level));
    const next = HAMMER_LOOK_LEVELS[now + 1];
    const from = HAMMER_LOOK_LEVELS[now]!.level;
    const box = el('section', 'fg-wall is-trusty');
    box.appendChild(el('header', '', `<h4>Your trusty hammer</h4><span>Power ${level}</span>`));
    const stand = el('div', 'fg-stand');
    const shelf = el('ul', 'fg-shelf');
    shelf.appendChild(hung('standard'));
    const evo = el('div', 'fg-evo');
    evo.appendChild(el('p', '', next ? `<b>${next.name}</b> at Power ${next.level}` : 'Fully evolved'));
    evo.appendChild(bar(next ? clamp01((level - from) / (next.level - from)) : 1, { tone: 'gold' }).node);
    const list = el('ol', 'fg-track');
    HAMMER_LOOK_LEVELS.forEach((step, i) => {
      const li = el('li', `fg-step${i <= now ? ' is-reached' : ''}${i === now ? ' is-now' : ''}`);
      li.style.setProperty('--accent', LOOK_ACCENT[step.visual] ?? '#FFD23F');
      li.appendChild(thumbnail('fg-step-art', step.visual, LOOK_ACCENT[step.visual] ?? '#FFD23F', 1.08, 0, 0));
      li.appendChild(el('span', '', `${step.level}`));
      li.title = `${step.name}, Power ${step.level}`;
      list.appendChild(li);
    });
    evo.appendChild(list);
    stand.append(shelf, evo);
    box.appendChild(stand);
    return box;
  };

  const armoury = (): HTMLElement[] => {
    const gem = ALL_HAMMERS.filter((h) => !h.digFloor).map((h) => h.id);
    const dug = ALL_HAMMERS.filter((h) => h.digFloor).map((h) => h.id);
    const have = (ids: HammerId[]): string => `${ids.filter((id) => owns(id)).length} of ${ids.length}`;
    return [
      trusty(),
      collection('is-gem', 'Gem forge', have(gem), gem),
      collection('is-dug', 'Deep Dig relics', have(dug), dug),
    ];
  };

  return {
    title: 'Hammer Shop',
    icon: hammersIcon(),
    wallet: () => `${gemIcon()}<span>${formatNum(engine.state().gems)}</span>`,
    signature() {
      const s = engine.state();
      return [selected, s.gems, s.ownedHammers.join(), s.equippedHammer, s.hammerLevel, bestFloor(),
        IDS.map((id) => mastery(id)?.level ?? 0).join(), mastery(selected)?.cracks].join('|');
    },
    render(root) {
      root.classList.add('is-split', 'fg-body');
      const scroller = el('div', 'scroller fg-scroll');
      scroller.dataset.scroll = '';
      const mine = track();
      scroller.append(...armoury(), ...(mine ? [mine] : []),
        el('p', 'fg-note', `${gemIcon()}<span>${collected()} of ${ALL_HAMMERS.length} collected. Gems come from goals, chests, levels and full crystal shelves.</span>`));
      root.append(showcase(), scroller);
    },
  };
};
