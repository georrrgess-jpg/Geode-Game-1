/**
 * The Hammer Forge: a showroom. One hammer on a great lit stage with its element about it, the whole
 * armoury in one glance below, then its strengths and mastery.
 */
import { ALL_HAMMERS, getHammer } from '../data/catalog';
import {
  DRILL_CHEST_STEP, EMBER_FEVER_BONUS, FEVER_EVERY, FEVER_EVERY_CRUSHER, GUARD_COOLDOWN, HAMMER_LOOK_LEVELS,
  HAMMER_MASTERY_AT, HAMMER_MASTERY_BONUS, hammerCoinMult, hammerLookForLevel, LUCKY_ODDS_BONUS, STARFALL_GOLDEN_MULT,
} from '../game/balance';
import { drawHammerPreview } from '../render/hammerRenderer';
import { sprite } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { EquippedHammer, HammerId, HammerVisual, MasteryInfo } from '../shared/types';
import { clamp01, easeOut, glow, pedestalBase, rays, sparkle, spotlight } from './art';
import { button, el, pop, reducedMotion } from './dom';
import type { SheetFactory } from './drawers';
import { paintElement } from './forge';
import { checkIcon, gemIcon, hammersIcon, lockIcon, masteryStarIcon, toIcon } from './icons';
import { badge, bar, divider } from './kit';
import { coinsPerCrack } from './text';
import './shop.css';

const LOOK_ACCENT: Record<string, string> = {
  wood: '#E9AE6A', iron: '#A9C2E8', brass: '#F2B84B', gold: '#FFD23F', plasma: '#C86BFF',
};
const SHORT: Record<HammerId, string> = {
  magnet: 'Magnet', guard: 'Guard', fever: 'Fever', prism: 'Prism', lucky: 'Lucky', cosmic: 'Cosmic',
  drill: 'Drill', ember: 'Ember', starfall: 'Starfall',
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
  const floor = h * (low ? 0.9 : 0.86);
  const size = Math.max(1, Math.min((h - (low ? 36 : 68)) * 0.98, w * 0.66)); // the name plate keeps the top of the stage
  return { cx: w / 2, floor, size, mid: floor - size * 0.5, plinth: Math.min(w * 0.24, size * 0.44) };
}

/** Everything on the stage that holds still. */
function paintRoom(c: CanvasRenderingContext2D, accent: string, grade: number, w: number, h: number): void {
  const { cx, floor, size, mid, plinth } = stageLayout(w, h);
  rays(c, cx, mid, Math.max(w, h) * 0.66, 16, 0.2, accent, 0.18 + grade * 0.04);
  if (grade >= 3) rays(c, cx, mid, Math.max(w, h) * 0.5, 9, 0, '#FFF1B0', 0.24);
  spotlight(c, w, cx, floor, Math.min(w * 0.36, h * 0.7), accent, 0);
  pedestalBase(c, cx, floor, plinth);
  glow(c, cx, mid, size * 0.62, accent, 0.6);
}

/** A hammer portrait redrawn a few times a second into its own canvas. */
function hammerSprite(visual: HammerVisual): (time: number, size: number, dpr: number) => HTMLCanvasElement {
  const c = document.createElement('canvas');
  let drawn = -1;
  return (time, size, dpr) => {
    const px = Math.max(1, Math.round(size * 1.3 * dpr));
    const frame = Math.floor(time * HAMMER_FPS);
    if (c.width !== px || frame !== drawn) {
      if (c.width !== px) c.width = c.height = px;
      drawn = frame;
      const g = c.getContext('2d');
      if (g) {
        g.setTransform(dpr, 0, 0, dpr, px / 2, px / 2);
        g.clearRect(-px, -px, px * 2, px * 2);
        drawHammerPreview(g, visual, 0, 0, size, time);
      }
    }
    return c;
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
    sparkle(c, cx + Math.cos(a) * plinth * 1.45, floor + Math.sin(a) * plinth * 0.3, front ? 3.6 : 2.2, front ? '#FFF4C8' : accent);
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
  c.drawImage(img, -side / 2, -side / 2, side, side);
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
      c.fillStyle = `rgba(20, 8, 52, ${dim})`;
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
    stage.appendChild(el('div', 'fg-banner', `<h3>${name}</h3><p><em class="fg-state">${
      equipped ? checkIcon() : owned ? '' : lockIcon()}${state}</em><small>${kind}</small></p>`));
    const m = mastery(id);
    if (m && owned) {
      stage.appendChild(el('span', 'fg-rank', Array.from({ length: m.max },
        (_, i) => `<i class="${i < m.level ? 'is-on' : ''}">${masteryStarIcon()}</i>`).join('')));
    }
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
      action = button('btn btn-slate fg-btn', `<small>${lockIcon()}Floor</small><span class="fg-cost">${floor}</span>`, 'hammer-action', () => {
        ctx.denied(action);
      });
      toGo(bestFloor() / floor, `Deep Dig floor ${floor} (best ${bestFloor()})`, 'gold');
    } else {
      const hammer = id as HammerId;
      const cost = def!.gemCost;
      const can = s.gems >= cost;
      action = button(
        `btn ${can ? 'btn-violet can-buy' : 'btn-slate'} fg-btn`,
        `<small>${can ? 'Buy' : 'Price'}</small><span class="fg-cost">${gemIcon()}${formatNum(cost)}</span>`,
        'hammer-action',
        () => buy(hammer, action),
      );
      toGo(s.gems / cost, can ? 'You can afford it!' : `${formatNum(cost - s.gems)} more gems to go`, 'violet');
    }
    foot.appendChild(action);
    box.append(stage, foot);
    return box;
  };

  /** What this hammer is good at. Its strengths are lit and come first. */
  const specs = (): HTMLElement => {
    const id = selected;
    const bonus = mastery(id)?.bonus ?? 0;
    const coins = hammerCoinMult(id) * (1 + bonus) - 1;
    type Row = [label: string, value: string, ratio: number, boosted: boolean];
    const flag = (on: boolean, label: string, up: string, base = 'Base'): Row => [label, on ? up : base, on ? 1 : 0.34, on];
    const rows: Row[] = [
      ['Coins', coins > 0.001 ? `+${Math.round(coins * 100)}%` : 'Base', 0.34 + coins * 0.8, coins > 0.001],
      flag(id === 'cosmic', 'Perfect zone', '+20%'),
      flag(id === 'prism', 'Jackpot zone', '+35%'),
      flag(id === 'lucky', 'Rare luck', `+${Math.round((LUCKY_ODDS_BONUS - 1) * 100)}%`),
      ['Gold Fever', `every ${id === 'fever' ? FEVER_EVERY_CRUSHER : FEVER_EVERY}`, id === 'fever' ? 1 : 0.34, id === 'fever'],
    ];
    const extra: Array<[EquippedHammer, Row]> = [
      ['guard', ['Streak save', `per ${GUARD_COOLDOWN}s`, 1, true]],
      ['drill', ['Chests', `${DRILL_CHEST_STEP} sooner`, 1, true]],
      ['ember', ['Fever time', `+${EMBER_FEVER_BONUS}s`, 1, true]],
      ['starfall', ['Golden rocks', `×${STARFALL_GOLDEN_MULT}`, 1, true]],
    ];
    for (const [owner, row] of extra) if (owner === id) rows.push(row);
    const box = el('section', 'fg-specs');
    for (const [label, value, ratio, boosted] of rows.sort((a, b) => Number(b[3]) - Number(a[3])).slice(0, 6)) {
      const cell = el('div', `fg-spec${boosted ? ' is-up' : ''}`, `<span><small>${label}</small><b>${value}</b></span>`);
      cell.appendChild(bar(ratio, { tone: boosted ? 'gold' : 'xp' }).node);
      box.appendChild(cell);
    }
    while (box.children.length < 6) {
      const cell = el('div', 'fg-spec', '<span><small>Streak save</small><b>None</b></span>');
      cell.appendChild(bar(0, { tone: 'xp' }).node);
      box.appendChild(cell);
    }
    return box;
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

  const rack = (): HTMLElement => {
    const s = engine.state();
    const wrap = el('section', 'fg-armoury');
    wrap.appendChild(divider(`Armoury ${collected()}/${ALL_HAMMERS.length}`));
    const grid = el('div', 'fg-rack');
    IDS.forEach((id) => {
      const def = id === 'standard' ? null : getHammer(id);
      const owned = owns(id);
      const equipped = s.equippedHammer === id;
      const visual = visualOf(id);
      const accent = accentOf(id);
      const floor = def?.digFloor;
      const cost = def?.gemCost ?? 0;
      const can = !owned && s.gems >= cost;
      const name = def ? SHORT[def.id] : 'Trusty';
      const level = mastery(id)?.level ?? 0;
      const tag = owned
        ? `<span class="fg-pips" aria-label="${level} of ${HAMMER_MASTERY_AT.length} mastery stars">${
          HAMMER_MASTERY_AT.map((_, k) => `<i class="${k < level ? 'is-on' : ''}"></i>`).join('')}</span>`
        : floor
          ? `<span class="fg-tag is-dig">Floor ${floor}</span>`
          : `<span class="fg-tag">${gemIcon()}${formatNum(cost)}</span>`;
      const card = button(
        `fg-card${selected === id ? ' is-selected' : ''}${equipped ? ' is-equipped' : ''}${owned ? ' is-owned' : ' is-locked'}${can ? ' is-can' : ''}${floor ? ' is-dig' : ''}`,
        `<b>${name}</b>${tag}`,
        `hammer-card-${id}`,
        () => select(id),
      );
      card.style.setProperty('--accent', accent);
      card.setAttribute('aria-pressed', String(selected === id));
      card.prepend(thumbnail('fg-card-art', visual, accent, 1.08, owned ? 0.75 : 0.3, owned || can ? 0 : 0.34));
      if (equipped) card.appendChild(el('span', 'fg-flag', checkIcon()));
      if (!owned && !can) card.appendChild(el('span', 'fg-lock', lockIcon()));
      grid.appendChild(card);
    });
    wrap.appendChild(grid);
    return wrap;
  };

  const evolution = (): HTMLElement => {
    const level = engine.state().hammerLevel;
    const now = HAMMER_LOOK_LEVELS.findIndex((l) => l.visual === hammerLookForLevel(level));
    const next = HAMMER_LOOK_LEVELS[now + 1];
    const box = el('section', 'fg-evo');
    const from = HAMMER_LOOK_LEVELS[now]!.level;
    box.appendChild(divider('Evolution'));
    box.appendChild(el('p', '', next ? `<b>${next.name}</b> arrives at Power ${next.level}` : 'Your trusty hammer is fully evolved'));
    box.appendChild(bar(next ? clamp01((level - from) / (next.level - from)) : 1, { tone: 'gold' }).node);
    const list = el('ol', 'fg-track');
    HAMMER_LOOK_LEVELS.forEach((step, i) => {
      const li = el('li', `fg-step${i <= now ? ' is-reached' : ''}${i === now ? ' is-now' : ''}`);
      li.style.setProperty('--accent', LOOK_ACCENT[step.visual] ?? '#FFD23F');
      li.appendChild(thumbnail('fg-step-art', step.visual, LOOK_ACCENT[step.visual] ?? '#FFD23F', 1.08, 0, 0));
      li.appendChild(el('span', '', `Lv ${step.level}`));
      li.title = step.name;
      list.appendChild(li);
    });
    box.appendChild(list);
    return box;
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
      scroller.append(rack(), specs(), ...(mine ? [mine] : []), ...(selected === 'standard' ? [evolution()] : []),
        el('p', 'fg-note', `${gemIcon()}<span>Earn gems from goals, chests, levels and full crystal shelves</span>`));
      root.append(showcase(), scroller);
    },
  };
};
