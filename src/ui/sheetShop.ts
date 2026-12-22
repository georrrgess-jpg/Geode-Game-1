/** The Hammer Shop: a spotlit showcase for one hammer, and every hammer on the rack below. */
import { getHammer, HAMMERS } from '../data/catalog';
import { HAMMER_LOOK_LEVELS, hammerLookForLevel } from '../game/balance';
import { drawHammerPreview } from '../render/hammerRenderer';
import { formatNum } from '../shared/theme';
import type { EquippedHammer, HammerVisual } from '../shared/types';
import { clamp01, easeOut, glow, pedestalBase, sparkle, spotlight } from './art';
import { button, el, reducedMotion } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, gemIcon, hammersIcon } from './icons';
import { coinsPerCrack } from './text';

const LOOK_ACCENT: Record<string, string> = {
  wood: '#E9AE6A', iron: '#A9C2E8', brass: '#F2B84B', gold: '#FFD23F', plasma: '#C86BFF',
};
const SHORT: Record<string, string> = {
  magnet: 'Magnet', guard: 'Guard', fever: 'Fever', prism: 'Prism', lucky: 'Lucky', cosmic: 'Cosmic',
};

/** Spotlight, plinth and a hammer that lifts and slams down every few seconds. */
function paintShowcase(
  c: CanvasRenderingContext2D, visual: HammerVisual, accent: string, time: number, w: number, h: number, age: number,
): void {
  const cx = w / 2;
  const floor = h * 0.86;
  const size = Math.min(h * 0.82, w * 0.62);
  spotlight(c, w, cx, floor, Math.min(w * 0.36, h * 0.7), accent, time);
  pedestalBase(c, cx, floor, Math.min(w * 0.26, size * 0.55));

  const cycle = reducedMotion() ? 0 : (age % 3.4) - 2.5; // < 0: hovering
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
  glow(c, cx, floor - size * 0.5, size * 0.6, accent, 0.5);
  c.save();
  c.translate(cx + size * 0.06, floor - size * 0.5 + lift);
  // swing about the grip, low and to the right
  c.translate(size * 0.24, size * 0.3);
  c.rotate(angle);
  c.translate(-size * 0.24, -size * 0.3);
  const s = 0.6 + 0.4 * enter;
  c.scale(s, s);
  drawHammerPreview(c, visual, 0, 0, size, time);
  c.restore();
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

  const showcase = (): HTMLElement => {
    const s = engine.state();
    const id = selected;
    const owned = id === 'standard' || s.ownedHammers.includes(id);
    const equipped = s.equippedHammer === id;
    const visual = visualOf(id);
    const look = HAMMER_LOOK_LEVELS.find((l) => l.visual === visual);
    const accent = id === 'standard' ? LOOK_ACCENT[visual] ?? '#FFD23F' : getHammer(id).accent;
    const name = id === 'standard' ? look?.name ?? 'Hammer' : getHammer(id).name;
    const perk =
      id === 'standard'
        ? `Power ${s.hammerLevel}: ${formatNum(coinsPerCrack(engine, s.hammerLevel))} coins a crack`
        : getHammer(id).perk;

    const box = el('div', 'showcase');
    box.style.setProperty('--accent', accent);
    box.appendChild(ctx.canvas('showcase-art', (c, time, w, h, age) => paintShowcase(c, visual, accent, time, w, h, age)));
    const foot = el('div', 'showcase-foot', `<div class="showcase-text"><h3>${name}</h3><p>${perk}</p></div>`);
    let action: HTMLButtonElement;
    if (equipped) {
      action = button('btn btn-slate showcase-btn', `${checkIcon()}<span>Equipped</span>`, 'hammer-action', () => sound.ui('tap'));
    } else if (owned) {
      action = button('btn btn-green showcase-btn', '<span>Equip</span>', 'hammer-action', () => {
        if (!engine.equipHammer(id)) return;
        sound.ui('tap');
        ctx.refresh();
        const card = ctx.find(`hammer-card-${id}`);
        if (card) ctx.sparkle(card, ['#7CF29C', '#FFF4DC', '#FFD23F']);
      });
    } else {
      const cost = getHammer(id).gemCost;
      const can = s.gems >= cost;
      action = button(
        `btn ${can ? 'btn-violet can-buy' : 'btn-slate'} showcase-btn`,
        `<span>Buy</span>${gemIcon()}<span>${formatNum(cost)}</span>`,
        'hammer-action',
        () => {
          if (engine.state().gems < cost || !engine.purchaseSpecialHammer(id)) {
            ctx.denied(action);
            return;
          }
          ctx.refresh();
        },
      );
      if (!can) foot.querySelector('.showcase-text')!.appendChild(el('small', '', `${formatNum(cost - s.gems)} more gems needed`));
    }
    foot.appendChild(action);
    box.appendChild(foot);
    return box;
  };

  const rack = (): HTMLElement => {
    const s = engine.state();
    const grid = el('div', 'rack');
    const ids: EquippedHammer[] = ['standard', ...HAMMERS.map((h) => h.id)];
    ids.forEach((id, i) => {
      const owned = id === 'standard' || s.ownedHammers.includes(id);
      const equipped = s.equippedHammer === id;
      const visual = visualOf(id);
      const accent = id === 'standard' ? LOOK_ACCENT[visual] ?? '#FFD23F' : getHammer(id).accent;
      const name = id === 'standard' ? 'Trusty' : SHORT[id]!;
      const tag = equipped
        ? `<span class="rack-tag on">${checkIcon()}In use</span>`
        : owned ? '<span class="rack-tag">Owned</span>'
          : `<span class="rack-tag price">${gemIcon()}${formatNum(getHammer(id as Exclude<EquippedHammer, 'standard'>).gemCost)}</span>`;
      const card = button(
        `rack-card${selected === id ? ' is-selected' : ''}${equipped ? ' is-equipped' : ''}${owned ? ' is-owned' : ''}`,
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
        ctx.canvas('rack-art', (c, time, w, h) => {
          glow(c, w / 2, h / 2, Math.min(w, h) * 0.55, accent, 0.45);
          drawHammerPreview(c, visual, w / 2, h / 2, Math.min(w, h) * 1.02, time + i * 0.7);
        }),
      );
      grid.appendChild(card);
    });
    return grid;
  };

  const evolution = (): HTMLElement => {
    const level = engine.state().hammerLevel;
    const now = HAMMER_LOOK_LEVELS.findIndex((l) => l.visual === hammerLookForLevel(level));
    const box = el('div', 'evo', '<h4>Your trusty hammer grows with Power</h4>');
    const list = el('ol', 'evo-track');
    HAMMER_LOOK_LEVELS.forEach((step, i) => {
      const li = el('li', `evo-step${i <= now ? ' is-reached' : ''}${i === now ? ' is-now' : ''}`);
      li.appendChild(
        ctx.canvas('evo-art', (c, time, w, h) => drawHammerPreview(c, step.visual, w / 2, h / 2, Math.min(w, h) * 1.05, time + i)),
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
      root.classList.add('is-split', 'shop-body');
      const scroller = el('div', 'scroller');
      scroller.dataset.scroll = '';
      scroller.append(rack(), evolution());
      root.append(showcase(), scroller);
    },
  };
};
