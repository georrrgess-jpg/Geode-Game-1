/** The Hammer Forge: a lit stage for one hammer, and every hammer in the armoury below. */
import { getHammer, HAMMERS } from '../data/catalog';
import { HAMMER_LOOK_LEVELS, hammerLookForLevel } from '../game/balance';
import { drawHammerPreview } from '../render/hammerRenderer';
import { formatNum } from '../shared/theme';
import type { EquippedHammer, HammerId, HammerVisual } from '../shared/types';
import { clamp01, easeOut, glow, pedestalBase, rays, sparkle, spotlight } from './art';
import { button, el, reducedMotion } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, gemIcon, hammersIcon, lockIcon } from './icons';
import { coinsPerCrack } from './text';
import './shop.css';

const LOOK_ACCENT: Record<string, string> = {
  wood: '#E9AE6A', iron: '#A9C2E8', brass: '#F2B84B', gold: '#FFD23F', plasma: '#C86BFF',
};
const SHORT: Record<HammerId, string> = {
  magnet: 'Magnet', guard: 'Guard', fever: 'Fever', prism: 'Prism', lucky: 'Lucky', cosmic: 'Cosmic',
};

/** Forge light, spotlight, plinth and a hammer that lifts and slams down every few seconds. */
function paintShowcase(
  c: CanvasRenderingContext2D, visual: HammerVisual, accent: string, grade: number,
  time: number, w: number, h: number, age: number,
): void {
  const cx = w / 2;
  const floor = h * 0.83;
  const size = Math.min(h * 0.72, w * 0.64);
  const calm = reducedMotion();
  const mid = floor - size * 0.5;
  rays(c, cx, mid, Math.max(w, h) * 0.66, 16, calm ? 0.2 : time * 0.12, accent, 0.18 + grade * 0.04);
  if (grade >= 3) rays(c, cx, mid, Math.max(w, h) * 0.5, 9, calm ? 0 : -time * 0.2, '#FFF1B0', 0.24);
  spotlight(c, w, cx, floor, Math.min(w * 0.36, h * 0.7), accent, time);
  pedestalBase(c, cx, floor, Math.min(w * 0.24, size * 0.44));

  const cycle = calm ? 0 : (age % 3.4) - 2.5; // < 0: hovering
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
  const enter = easeOut(age / 0.35);
  glow(c, cx, mid, size * 0.62, accent, 0.6);
  c.save();
  c.translate(cx + size * 0.06, floor - size * 0.47 + lift);
  // swing about the grip, low and to the right
  c.translate(size * 0.24, size * 0.3);
  c.rotate(angle);
  c.translate(-size * 0.24, -size * 0.3);
  const s = 0.6 + 0.4 * enter;
  c.scale(s, s);
  drawHammerPreview(c, visual, 0, 0, size, time);
  c.restore();
  for (let i = 0; i < 4 + grade * 2; i++) {
    const p = calm ? 0.5 : (time * 0.22 + i * 0.173) % 1;
    const x = cx + Math.sin(i * 2.4) * size * 0.62;
    sparkle(c, x, floor - p * size * 0.95, Math.sin(p * Math.PI) * (3 + (i % 3) * 2), i % 2 ? '#FFFFFF' : accent);
  }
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
      : HAMMERS.findIndex((h) => h.id === id);
  const lookName = (): string => HAMMER_LOOK_LEVELS.find((l) => l.visual === visualOf('standard'))?.name ?? 'Hammer';
  const collected = (): number => HAMMERS.filter((h) => engine.state().ownedHammers.includes(h.id)).length;

  const buy = (id: HammerId, node: HTMLElement): void => {
    if (engine.state().gems < getHammer(id).gemCost || !engine.purchaseSpecialHammer(id)) {
      ctx.denied(node);
      return;
    }
    ctx.refresh();
    const stage = ctx.root.querySelector('.fg-stage');
    if (stage) ctx.sparkle(stage, [getHammer(id).accent, '#FFF4DC', '#FFD23F']);
  };

  const showcase = (): HTMLElement => {
    const s = engine.state();
    const id = selected;
    const owned = id === 'standard' || s.ownedHammers.includes(id);
    const equipped = s.equippedHammer === id;
    const visual = visualOf(id);
    const accent = accentOf(id);
    const grade = gradeOf(id);
    const name = id === 'standard' ? lookName() : getHammer(id).name;
    const kind = id === 'standard' ? 'Your trusty hammer' : `Special hammer ${grade + 1} of ${HAMMERS.length}`;
    const perk =
      id === 'standard'
        ? `Power ${s.hammerLevel}: ${formatNum(coinsPerCrack(engine, s.hammerLevel))} coins a crack`
        : getHammer(id).perk;

    const box = el('div', 'fg-showcase');
    box.style.setProperty('--accent', accent);
    const stage = el('div', 'fg-stage');
    stage.appendChild(ctx.canvas('fg-art', (c, time, w, h, age) => paintShowcase(c, visual, accent, grade, time, w, h, age)));
    stage.appendChild(el('div', 'fg-banner', `<small>${kind}</small><h3>${name}</h3>`));
    const foot = el('div', 'fg-foot', `<div class="fg-text"><p class="fg-perk">${perk}</p></div>`);
    const text = foot.querySelector('.fg-text')!;
    let action: HTMLButtonElement;
    if (equipped) {
      action = button('btn btn-slate fg-btn', `${checkIcon()}<span>Equipped</span>`, 'hammer-action', () => sound.ui('tap'));
    } else if (owned) {
      action = button('btn btn-green fg-btn can-buy', '<span>Equip</span>', 'hammer-action', () => {
        if (!engine.equipHammer(id)) return;
        sound.ui('tap');
        ctx.refresh();
        const card = ctx.find(`hammer-card-${id}`);
        if (card) ctx.sparkle(card, ['#7CF29C', '#FFF4DC', '#FFD23F']);
      });
    } else {
      const hammer = id as HammerId;
      const cost = getHammer(hammer).gemCost;
      const can = s.gems >= cost;
      action = button(
        `btn ${can ? 'btn-violet can-buy' : 'btn-slate'} fg-btn`,
        `<small>${can ? 'Buy' : 'Price'}</small><span class="fg-cost">${gemIcon()}${formatNum(cost)}</span>`,
        'hammer-action',
        () => buy(hammer, action),
      );
      text.appendChild(
        el('div', 'fg-save', `<span class="fg-meter"><i style="width:${Math.min(100, (s.gems / cost) * 100)}%"></i></span>` +
          `<small>${can ? 'You can afford it!' : `${formatNum(cost - s.gems)} more gems to go`}</small>`),
      );
    }
    foot.appendChild(action);
    box.append(stage, foot);
    return box;
  };

  const rack = (): HTMLElement => {
    const s = engine.state();
    const wrap = el('section', 'fg-armoury');
    wrap.appendChild(el('h4', 'fg-title', `<span>Armoury</span><b>${collected()}/${HAMMERS.length} special</b>`));
    const grid = el('div', 'fg-rack');
    const ids: EquippedHammer[] = ['standard', ...HAMMERS.map((h) => h.id)];
    ids.forEach((id, i) => {
      const owned = id === 'standard' || s.ownedHammers.includes(id);
      const equipped = s.equippedHammer === id;
      const visual = visualOf(id);
      const accent = accentOf(id);
      const cost = id === 'standard' ? 0 : getHammer(id).gemCost;
      const can = !owned && s.gems >= cost;
      const name = id === 'standard' ? 'Trusty' : SHORT[id];
      const tag = equipped
        ? `<span class="fg-tag on">${checkIcon()}In use</span>`
        : owned
          ? '<span class="fg-tag">Owned</span>'
          : `<span class="fg-tag price">${gemIcon()}${formatNum(cost)}</span>` +
            `<span class="fg-near"><i style="width:${Math.min(100, (s.gems / cost) * 100)}%"></i></span>`;
      const card = button(
        `fg-card${selected === id ? ' is-selected' : ''}${equipped ? ' is-equipped' : ''}${owned ? ' is-owned' : ''}${can ? ' is-can' : ''}`,
        `<b>${name}</b>${tag}`,
        `hammer-card-${id}`,
        () => {
          if (selected === id) return;
          selected = id;
          sound.ui('tick');
          ctx.refresh();
        },
      );
      card.style.setProperty('--accent', accent);
      card.setAttribute('aria-pressed', String(selected === id));
      card.prepend(
        ctx.canvas('fg-card-art', (c, time, w, h) => {
          glow(c, w / 2, h / 2, Math.min(w, h) * 0.58, accent, owned ? 0.65 : 0.4);
          drawHammerPreview(c, visual, w / 2, h / 2, Math.min(w, h) * 1.04, time + i * 0.7);
        }),
      );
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
    box.innerHTML =
      '<h4 class="fg-title"><span>Hammer evolution</span></h4>' +
      `<p>${next ? `<b>${next.name}</b> arrives at Power ${next.level}` : 'Your trusty hammer is fully evolved'}</p>` +
      `<span class="fg-meter is-gold"><i style="width:${next ? clamp01((level - from) / (next.level - from)) * 100 : 100}%"></i></span>`;
    const list = el('ol', 'fg-track');
    HAMMER_LOOK_LEVELS.forEach((step, i) => {
      const li = el('li', `fg-step${i <= now ? ' is-reached' : ''}${i === now ? ' is-now' : ''}`);
      li.style.setProperty('--accent', LOOK_ACCENT[step.visual] ?? '#FFD23F');
      li.appendChild(
        ctx.canvas('fg-step-art', (c, time, w, h) => drawHammerPreview(c, step.visual, w / 2, h / 2, Math.min(w, h) * 1.08, time + i)),
      );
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
      return [selected, s.gems, s.ownedHammers.join(), s.equippedHammer, s.hammerLevel].join('|');
    },
    render(root) {
      root.classList.add('is-split', 'fg-body');
      const scroller = el('div', 'scroller fg-scroll');
      scroller.dataset.scroll = '';
      scroller.append(
        evolution(), rack(),
        el('p', 'fg-note', `${gemIcon()}<span>Earn gems from goals, chests, levels and full crystal shelves</span>`),
      );
      root.append(showcase(), scroller);
    },
  };
};
