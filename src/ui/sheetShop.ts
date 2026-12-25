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
import { sprite } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { EquippedHammer, HammerId, HammerVisual, MasteryInfo } from '../shared/types';
import { clamp01, easeOut, glow, rays, sparkle, spotlight, spriteImg } from './art';
import { button, el, pop, reducedMotion } from './dom';
import type { SheetFactory } from './drawers';
import { paintElement } from './forge';
import { checkIcon, gemIcon, hammersIcon, lockIcon, masteryStarIcon, toIcon } from './icons';
import { badge, bar } from './kit';
import { coinsPerCrack } from './text';
import './shop.css';

const LOOK_ACCENT: Record<string, string> = {
  wood: '#E9AE6A', iron: '#A9C2E8', brass: '#F2B84B', gold: '#FFD23F', plasma: '#C86BFF',
};
const SHORT: Record<HammerId, string> = {
  magnet: 'Magnet', guard: 'Guard', fever: 'Fever', prism: 'Prism', lucky: 'Lucky', cosmic: 'Cosmic',
  drill: 'Drill', ember: 'Ember', starfall: 'Starfall',
};

/** What each hammer is made of, and the picture that stands for it. */
const ELEMENT: Record<HammerId, [name: string, icon: string]> = {
  magnet: ['Magnet force', 'icon/trait-volatile'], guard: ['Guard light', 'icon/skills'], fever: ['Forge fire', 'icon/fever'],
  prism: ['Rainbow glass', 'icon/crystals'], lucky: ['Good luck', 'icon/fortune'], cosmic: ['Outer space', 'icon/star'],
  drill: ['Deep stone', 'icon/trait-armored'], ember: ['Living embers', 'icon/skill-fever'], starfall: ['Starlight', 'icon/skill-combo'],
};
/** What the perk brings, as a picture in the middle of its pips. */
const PERK_ICON: Record<HammerId, string> = {
  magnet: 'icon/coin', guard: 'icon/skills', fever: 'icon/fever', prism: 'icon/gem', lucky: 'icon/fortune',
  cosmic: 'icon/star', drill: 'icon/chest', ember: 'icon/fever', starfall: 'icon/star',
};

/*
 * The showroom is painted in two layers to stay cheap on phones: the lit room (rays, spotlight,
 * plinth, halo) once into a still canvas, and above it only what moves. The hammer and every
 * thumbnail are cached as bitmaps.
 */
const STAGE_DPR = 1.5;
/** How often the hammer's own lights and effects are redrawn; between times its bitmap is moved. */
const HAMMER_FPS = 15;

function stageLayout(w: number, h: number): { cx: number; floor: number; size: number; mid: number; plinth: number } {
  const low = h < 175; // a small phone: the stage is only as tall as the hammer
  const floor = h - (low ? 56 : 82); // the anvil and the name plate keep the foot of the stage
  const size = Math.max(1, Math.min((floor - (low ? 0 : 12)) * 1.04, w * 0.66));
  return { cx: w / 2, floor, size, mid: floor - size * 0.5, plinth: Math.min(w * 0.22, size * 0.4) };
}

/** Everything on the stage that holds still: a forge alcove in a brick wall, a lamp and an anvil. */
function paintRoom(c: CanvasRenderingContext2D, accent: string, grade: number, w: number, h: number): void {
  const { cx, floor, size, mid, plinth } = stageLayout(w, h);
  // the brick wall of the smithy
  c.fillStyle = '#241008';
  c.fillRect(0, 0, w, h);
  const bh = 19;
  for (let row = 0; row * bh < h; row++) {
    for (let x = (row % 2) * -24 - 6; x < w; x += 48) {
      const tone = ((row * 7 + Math.round(x / 48) * 13) % 5 + 5) % 5;
      c.fillStyle = ['#6e3219', '#7b3a1d', '#642c17', '#84401f', '#713318'][tone]!;
      c.fillRect(x + 1.5, row * bh + 1.5, 45, bh - 3);
      c.fillStyle = 'rgba(255,200,140,0.14)';
      c.fillRect(x + 1.5, row * bh + 1.5, 45, 2);
    }
  }
  // the arched alcove, lined with velvet in the hammer's own colour
  const aw = Math.min(w * 0.86, h * 1.5);
  const arch = (grow: number): void => {
    const half = aw / 2 + grow;
    const spring = Math.min(h * 0.42, half);
    c.beginPath();
    c.moveTo(cx - half, h + 4);
    c.lineTo(cx - half, spring);
    c.ellipse(cx, spring, half, spring - 8 + grow, 0, Math.PI, Math.PI * 2);
    c.lineTo(cx + half, h + 4);
    c.closePath();
  };
  arch(11);
  c.fillStyle = '#B57A22';
  c.fill();
  arch(7);
  c.fillStyle = '#FFE39A';
  c.fill();
  arch(4);
  c.fillStyle = '#2A1206';
  c.fill();
  arch(0);
  c.fillStyle = '#0A2A30';
  c.fill();
  c.save();
  c.clip();
  glow(c, cx, mid, Math.max(size * 0.95, aw * 0.45), accent, 0.62);
  rays(c, cx, mid, Math.max(w, h) * 0.66, 16, 0.2, accent, 0.14 + grade * 0.035);
  if (grade >= 3) rays(c, cx, mid, Math.max(w, h) * 0.5, 9, 0, '#FFF1B0', 0.22);
  spotlight(c, w, cx, floor, Math.min(w * 0.3, h * 0.6), '#FFE2A0', 0);
  // forge light rising from below
  glow(c, cx, h + 14, w * 0.5, '#FF8A2A', 0.75);
  c.restore();

  // the anvil the hammer rests on
  const u = plinth * 2.3;
  const top = floor - 5;
  const shape: Array<[number, number]> = [
    [-0.56, 3], [-0.34, 0], [0.46, 0], [0.46, 11], [0.24, 15], [0.13, 27], [0.3, 38], [0.3, 46],
    [-0.3, 46], [-0.3, 38], [-0.13, 27], [-0.22, 15], [-0.34, 13],
  ];
  c.beginPath();
  for (const [x, y] of shape) c.lineTo(cx + x * u, top + y);
  c.closePath();
  const iron = c.createLinearGradient(0, top, 0, top + 46);
  iron.addColorStop(0, '#AFC4CC');
  iron.addColorStop(0.2, '#5C737E');
  iron.addColorStop(1, '#1D2B33');
  c.fillStyle = iron;
  c.lineJoin = 'round';
  c.strokeStyle = '#120A06';
  c.lineWidth = 3;
  c.stroke();
  c.fill();
  c.fillStyle = 'rgba(240,252,255,0.8)';
  c.fillRect(cx - u * 0.33, top + 1.5, u * 0.77, 2);
}

/** A slanted band of light, painted once, that is swept over the hammer. */
let sheenBand: HTMLCanvasElement | null = null;
function sheen(): HTMLCanvasElement {
  if (sheenBand) return sheenBand;
  sheenBand = document.createElement('canvas');
  sheenBand.width = 64;
  sheenBand.height = 4;
  const g = sheenBand.getContext('2d');
  if (g) {
    const light = g.createLinearGradient(0, 0, 64, 0);
    light.addColorStop(0, 'rgba(255,255,255,0)');
    light.addColorStop(0.42, 'rgba(255,250,225,0.32)');
    light.addColorStop(0.55, 'rgba(255,255,255,0.85)');
    light.addColorStop(0.64, 'rgba(255,250,225,0.32)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = light;
    g.fillRect(0, 0, 64, 4);
  }
  return sheenBand;
}

/** How far the hammer is turned from the front, in radians: slowly to one side and back. */
const turnAt = (time: number): number => (reducedMotion() ? 0 : Math.sin(time * 1.05) * 0.78);

interface Portrait { front: HTMLCanvasElement; side: HTMLCanvasElement }

/** A hammer portrait and its dark side, redrawn a few times a second into their own canvases. */
function hammerSprite(visual: HammerVisual): (time: number, size: number, dpr: number) => Portrait {
  const c = document.createElement('canvas');
  const side = document.createElement('canvas');
  const both: Portrait = { front: c, side };
  let drawn = -1;
  return (time, size, dpr) => {
    const px = Math.max(1, Math.round(size * 1.3 * dpr));
    const frame = Math.floor(time * HAMMER_FPS);
    if (c.width !== px || frame !== drawn) {
      if (c.width !== px) c.width = c.height = side.width = side.height = px;
      drawn = frame;
      const g = c.getContext('2d');
      if (g) {
        g.setTransform(dpr, 0, 0, dpr, px / 2, px / 2);
        g.clearRect(-px, -px, px * 2, px * 2);
        drawHammerPreview(g, visual, 0, 0, size, time);
        const d = side.getContext('2d');
        if (d) {
          // the thickness seen when it turns
          d.globalCompositeOperation = 'copy';
          d.drawImage(c, 0, 0);
          d.globalCompositeOperation = 'source-atop';
          d.fillStyle = 'rgba(28, 12, 4, 0.72)';
          d.fillRect(0, 0, px, px);
        }
        // the lamp runs over it as it turns
        g.globalCompositeOperation = 'source-atop';
        g.rotate(-0.45);
        const at = Math.sin(turnAt(time) * 1.6) * size * 0.75;
        g.globalAlpha = 0.75;
        g.drawImage(sheen(), at - size * 0.17, -size, size * 0.34, size * 2);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
      }
    }
    return both;
  };
}

/** The hammer lifting and slamming down every few seconds, its element and the rune ring. */
function paintShowcase(
  c: CanvasRenderingContext2D, visual: HammerVisual, portrait: ReturnType<typeof hammerSprite>, accent: string,
  grade: number, time: number, w: number, h: number, age: number,
  /** Just equipped: the slam comes at once. */
  eager: boolean,
): void {
  const { cx, floor, size, mid, plinth } = stageLayout(w, h);
  const calm = reducedMotion();
  // a turning ring of runes round the plinth
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + (calm ? 0 : time * 0.35);
    const front = Math.sin(a) > 0;
    sparkle(c, cx + Math.cos(a) * plinth * 1.55, floor + 4 + Math.sin(a) * plinth * 0.24, front ? 3.6 : 2.2, front ? '#FFF4C8' : accent);
  }

  const cycle = calm ? 0 : ((age + (eager ? 2.4 : 0)) % 3.4) - 2.5; // < 0: hovering
  let angle = Math.sin(time * 1.4) * 0.07;
  let lift = Math.sin(time * 2) * size * 0.02;
  let hit = -1;
  if (cycle >= 0) {
    if (cycle < 0.3) {
      const k = easeOut(cycle / 0.3);
      angle += k * 0.75;
      lift -= k * size * 0.07;
    } else if (cycle < 0.42) {
      const k = (cycle - 0.3) / 0.12;
      angle += 0.75 - k * k * 1.6;
      lift += -size * 0.07 + k * size * 0.15;
    } else {
      hit = cycle - 0.42;
      const k = clamp01(hit / 0.45);
      angle += -0.85 * (1 - easeOut(k));
      lift += size * 0.08 * (1 - easeOut(k));
    }
  }
  c.save();
  c.translate(cx + size * 0.06, floor - size * 0.47 + lift);
  // swing about the grip, low and to the right
  c.translate(size * 0.24, size * 0.3);
  c.rotate(angle);
  c.translate(-size * 0.24, -size * 0.3);
  const s = 0.6 + 0.4 * easeOut(age / 0.35);
  const img = portrait(time, size, Math.min(STAGE_DPR, window.devicePixelRatio || 1));
  const side = size * 1.3 * s;
  // it turns in the light until it swings
  const turn = cycle >= 0 ? 0 : turnAt(time) * Math.min(clamp01(-cycle / 0.35), clamp01((cycle + 2.5) / 0.5));
  const wide = side * Math.cos(turn);
  const deep = Math.sin(turn) * size * 0.075;
  if (Math.abs(deep) > 0.4) {
    c.drawImage(img.side, -wide / 2 + deep, -side / 2, wide, side);
    c.drawImage(img.side, -wide / 2 + deep * 0.5, -side / 2, wide, side);
  }
  c.drawImage(img.front, -wide / 2, -side / 2, wide, side);
  c.restore();
  paintElement(c, visual, cx, mid, Math.max(size * 0.72, 40), calm ? 0 : time, 8 + Math.min(10, grade * 2));
  if (hit >= 0 && hit < 0.4) {
    const k = hit / 0.4;
    c.save();
    c.globalAlpha = 1 - k;
    c.strokeStyle = '#FFF4DC';
    c.lineWidth = 4 * (1 - k) + 1;
    c.beginPath();
    c.ellipse(cx - size * 0.16, floor - 4, size * (0.12 + k * 0.45), size * (0.04 + k * 0.12), 0, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      const d = size * (0.1 + k * 0.42);
      sparkle(c, cx - size * 0.16 + Math.cos(a) * d, floor - 6 + Math.sin(a) * d * 0.75, 7 * (1 - k), i % 2 ? '#FFFFFF' : accent);
    }
    c.restore();
  }
}

/** Finished still pictures, kept between redraws of the sheet. */
const stills = new Map<string, HTMLCanvasElement>();

/**
 * A canvas painted once, as soon as it has a size and the art it needs has decoded. It is not on
 * the animation loop.
 */
function still(
  cls: string, key: string, needs: string, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void,
): HTMLCanvasElement {
  const canvas = el('canvas', cls);
  let tries = 0;
  const draw = (): void => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const ready = w > 1 && h > 1 && (!needs || sprite(needs));
    if (!ready) {
      if (tries++ < 90) requestAnimationFrame(draw);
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
  return still(cls, `${visual}|${accent}|${scale}|${halo}|${dim}`, `hammer/${visual}`, (c, w, h) => {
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
  /** 0..5: how grand this hammer is, for the light show. */
  const gradeOf = (id: EquippedHammer): number =>
    id === 'standard'
      ? HAMMER_LOOK_LEVELS.findIndex((l) => l.visual === visualOf(id))
      : ALL_HAMMERS.findIndex((h) => h.id === id);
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
  const swipe = (node: HTMLElement): void => {
    let from: number | null = null;
    node.addEventListener('pointerdown', (ev) => (from = ev.clientX));
    node.addEventListener('pointerup', (ev) => {
      if (from !== null && Math.abs(ev.clientX - from) > 44) step(ev.clientX < from ? 1 : -1);
      from = null;
    });
  };

  const showcase = (): HTMLElement => {
    const s = engine.state();
    const id = selected;
    const def = id === 'standard' ? null : getHammer(id);
    const owned = owns(id);
    const equipped = s.equippedHammer === id;
    const visual = visualOf(id);
    const accent = accentOf(id);
    const grade = gradeOf(id);
    const name = def ? def.name : lookName();
    const kind = !def ? 'Your trusty hammer' : def.digFloor ? 'Deep Dig hammer' : 'Gem hammer';
    const state = equipped ? 'Equipped' : owned ? 'Owned' : 'Locked';
    const perk = def ? def.perk : `Power ${s.hammerLevel}: ${formatNum(coinsPerCrack(engine, s.hammerLevel))} coins a crack`;

    const box = el('div', `fg-showcase is-${state.toLowerCase()}`);
    box.style.setProperty('--accent', accent);
    const stage = el('div', 'fg-stage');
    const slam = eager;
    eager = false;
    stage.appendChild(still('fg-room', `room|${accent}|${grade}`, '', (c, w, h) => paintRoom(c, accent, grade, w, h)));
    const portrait = hammerSprite(visual);
    stage.appendChild(ctx.canvas(
      'fg-art', (c, time, w, h, age) => paintShowcase(c, visual, portrait, accent, grade, time, w, h, age, slam), STAGE_DPR,
    ));
    const m = mastery(id);
    const starRow = m && owned
      ? `<span class="fg-rank">${Array.from({ length: m.max },
        (_, i) => `<i class="${i < m.level ? 'is-on' : ''}">${masteryStarIcon()}</i>`).join('')}</span>`
      : '';
    stage.appendChild(el('div', 'fg-top', `<em class="fg-state">${
      equipped ? checkIcon() : owned ? '' : lockIcon()}${state}</em>${
      strengths().map(([label, value]) => `<span class="fg-chip"><b>${value}</b><small>${label}</small></span>`).join('')}`));
    if (def) {
      const [element, icon] = ELEMENT[def.id];
      const chip = el('span', 'fg-element', `<b>${element}</b>`);
      chip.prepend(spriteImg(icon, 'fg-element-art'));
      stage.appendChild(chip);
    }
    stage.appendChild(el('div', 'fg-banner', `<h3>${name}</h3><p><small>${kind}</small>${starRow}</p>`));
    for (const d of [-1, 1]) {
      const arrow = button(`fg-arrow ${d < 0 ? 'is-prev' : 'is-next'}`, toIcon(), undefined, () => step(d));
      arrow.setAttribute('aria-label', d < 0 ? 'Previous hammer' : 'Next hammer');
      stage.appendChild(arrow);
    }
    swipe(stage);

    const foot = el('div', 'fg-foot', `<div class="fg-text"><p class="fg-perk">${perk}</p></div>`);
    const text = foot.querySelector('.fg-text')!;
    const toGo = (ratio: number, note: string, tone: 'violet' | 'gold'): void => {
      const save = el('div', 'fg-save', `<small>${note}</small>`);
      save.prepend(bar(ratio, { tone }).node);
      text.appendChild(save);
    };
    let action: HTMLButtonElement;
    if (equipped) {
      action = button('btn btn-slate fg-btn', `${checkIcon()}<span>Equipped</span>`, 'hammer-action', () => {
        sound.ui('tap');
        pop(stage, 1.03);
      });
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
        `btn ${can ? 'btn-violet can-buy' : 'btn-wait'} fg-btn`,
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
