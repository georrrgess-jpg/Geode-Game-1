/**
 * The Hammer Forge: a showroom. One hammer on a great lit stage with its strengths as bars and its
 * mastery track, and every hammer in the armoury below.
 */
import { getHammer, HAMMERS } from '../data/catalog';
import {
  FEVER_EVERY, FEVER_EVERY_CRUSHER, GUARD_COOLDOWN, HAMMER_LOOK_LEVELS, HAMMER_MASTERY_AT, HAMMER_MASTERY_BONUS,
  hammerCoinMult, hammerLookForLevel, LUCKY_ODDS_BONUS,
} from '../game/balance';
import { drawHammerPreview } from '../render/hammerRenderer';
import { formatNum } from '../shared/theme';
import type { EquippedHammer, HammerId, HammerVisual, MasteryInfo } from '../shared/types';
import { clamp01, easeOut, glow, pedestalBase, rays, sparkle, spotlight } from './art';
import { button, el, pop, reducedMotion } from './dom';
import type { SheetFactory } from './drawers';
import { checkIcon, gemIcon, hammersIcon, lockIcon, masteryStarIcon, toIcon, trophyIcon } from './icons';
import { badge, bar, divider } from './kit';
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
  const low = h < 115; // a small phone: the stage is only as tall as the hammer
  const floor = h * (low ? 0.9 : 0.86);
  const size = Math.min((h - (low ? 28 : 44)) * 0.94, w * 0.66); // the name plate keeps the top of the stage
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

const IDS: EquippedHammer[] = ['standard', ...HAMMERS.map((h) => h.id)];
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
      : HAMMERS.findIndex((h) => h.id === id);
  const lookName = (): string => HAMMER_LOOK_LEVELS.find((l) => l.visual === visualOf('standard'))?.name ?? 'Hammer';
  const owns = (id: EquippedHammer): boolean => id === 'standard' || engine.state().ownedHammers.includes(id);
  const collected = (): number => HAMMERS.filter((h) => owns(h.id)).length;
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

  const showcase = (): HTMLElement => {
    const s = engine.state();
    const id = selected;
    const owned = owns(id);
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
    const stage = el('div', `fg-stage${owned ? '' : ' is-unowned'}`);
    stage.appendChild(ctx.canvas('fg-art', (c, time, w, h, age) => paintShowcase(c, visual, accent, grade, time, w, h, age)));
    stage.appendChild(el('div', 'fg-banner', `<h3>${name}</h3><small>${kind}</small>`));
    const m = mastery(id);
    if (m && m.level > 0) stage.appendChild(el('span', 'fg-rank', `${masteryStarIcon()}<b>${m.level}</b>`));
    if (!owned) stage.appendChild(el('span', 'fg-shut', lockIcon()));
    for (const d of [-1, 1]) {
      const arrow = button(`fg-arrow ${d < 0 ? 'is-prev' : 'is-next'}`, toIcon(), undefined, () => {
        select(IDS[(IDS.indexOf(selected) + d + IDS.length) % IDS.length]!);
      });
      arrow.setAttribute('aria-label', d < 0 ? 'Previous hammer' : 'Next hammer');
      stage.appendChild(arrow);
    }

    const foot = el('div', 'fg-foot', `<div class="fg-text"><p class="fg-perk">${perk}</p></div>`);
    const text = foot.querySelector('.fg-text')!;
    let action: HTMLButtonElement;
    if (equipped) {
      action = button('btn btn-slate fg-btn', `${checkIcon()}<span>Equipped</span>`, 'hammer-action', () => {
        sound.ui('tap');
        pop(stage, 1.03);
      });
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
        el('div', 'fg-save', can
          ? '<small>You can afford it!</small>'
          : `<small>${formatNum(cost - s.gems)} more gems to go</small>`),
      );
      text.querySelector('.fg-save')!.prepend(bar(s.gems / cost, { tone: 'violet' }).node);
    }
    foot.appendChild(action);
    box.append(stage, foot);
    return box;
  };

  /** What this hammer is good at, against the others. */
  const specs = (): HTMLElement => {
    const id = selected;
    const bonus = mastery(id)?.bonus ?? 0;
    const coins = hammerCoinMult(id) * (1 + bonus) - 1;
    const rows: Array<[label: string, value: string, ratio: number, boosted: boolean]> = [
      ['Coins', coins > 0.001 ? `+${Math.round(coins * 100)}%` : 'Base', 0.34 + coins * 0.8, coins > 0.001],
      ['Jackpot zone', id === 'prism' ? '+35%' : 'Base', id === 'prism' ? 1 : 0.34, id === 'prism'],
      ['Perfect zone', id === 'cosmic' ? '+20%' : 'Base', id === 'cosmic' ? 1 : 0.34, id === 'cosmic'],
      ['Rare luck', id === 'lucky' ? `+${Math.round((LUCKY_ODDS_BONUS - 1) * 100)}%` : 'Base', id === 'lucky' ? 1 : 0.34, id === 'lucky'],
      ['Gold Fever', `every ${id === 'fever' ? FEVER_EVERY_CRUSHER : FEVER_EVERY}`, id === 'fever' ? 1 : 0.34, id === 'fever'],
      ['Streak save', id === 'guard' ? `per ${GUARD_COOLDOWN}s` : 'None', id === 'guard' ? 1 : 0, id === 'guard'],
    ];
    const box = el('section', 'fg-specs');
    for (const [label, value, ratio, boosted] of rows) {
      const cell = el('div', `fg-spec${boosted ? ' is-up' : ''}`, `<span><small>${label}</small><b>${value}</b></span>`);
      cell.appendChild(bar(ratio, { tone: boosted ? 'gold' : 'xp' }).node);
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
      ? 'Buy it, then crack geodes with it to earn its stars'
      : m.need === null
        ? `Mastered with ${formatNum(m.cracks)} cracks`
        : `<b>${formatNum(m.need - m.cracks)}</b> more cracks with it for star ${m.level + 1}`));
    return box;
  };

  const rack = (): HTMLElement => {
    const s = engine.state();
    const wrap = el('section', 'fg-armoury');
    wrap.appendChild(divider('Armoury'));
    const grid = el('div', 'fg-rack');
    IDS.forEach((id, i) => {
      const owned = owns(id);
      const equipped = s.equippedHammer === id;
      const visual = visualOf(id);
      const accent = accentOf(id);
      const cost = id === 'standard' ? 0 : getHammer(id).gemCost;
      const can = !owned && s.gems >= cost;
      const name = id === 'standard' ? 'Trusty' : SHORT[id];
      const level = mastery(id)?.level ?? 0;
      const tag = owned
        ? `<span class="fg-pips" aria-label="${level} of ${HAMMER_MASTERY_AT.length} mastery stars">${
          HAMMER_MASTERY_AT.map((_, k) => `<i class="${k < level ? 'is-on' : ''}"></i>`).join('')}</span>`
        : `<span class="fg-tag">${gemIcon()}${formatNum(cost)}</span>` +
          `<span class="fg-near"><i style="width:${Math.min(100, (s.gems / cost) * 100)}%"></i></span>`;
      const card = button(
        `fg-card${selected === id ? ' is-selected' : ''}${equipped ? ' is-equipped' : ''}${owned ? ' is-owned' : ''}${can ? ' is-can' : ''}`,
        `<b>${name}</b>${tag}`,
        `hammer-card-${id}`,
        () => select(id),
      );
      card.style.setProperty('--accent', accent);
      card.setAttribute('aria-pressed', String(selected === id));
      card.prepend(
        ctx.canvas('fg-card-art', (c, time, w, h) => {
          glow(c, w / 2, h / 2, Math.min(w, h) * 0.58, accent, owned ? 0.75 : 0.35);
          drawHammerPreview(c, visual, w / 2, h / 2, Math.min(w, h) * 1.04, time + i * 0.7);
        }),
      );
      if (equipped) card.appendChild(el('span', 'fg-flag', `${checkIcon()}In use`));
      if (!owned && !can) card.appendChild(el('span', 'fg-lock', lockIcon()));
      grid.appendChild(card);
    });
    grid.appendChild(el(
      'div', 'fg-count',
      `${trophyIcon()}<b>${collected()}/${HAMMERS.length}</b><small>special hammers</small>`,
    ));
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
      return [selected, s.gems, s.ownedHammers.join(), s.equippedHammer, s.hammerLevel,
        IDS.map((id) => mastery(id)?.level ?? 0).join(), mastery(selected)?.cracks].join('|');
    },
    render(root) {
      root.classList.add('is-split', 'fg-body');
      const scroller = el('div', 'scroller fg-scroll');
      scroller.dataset.scroll = '';
      const mine = track();
      scroller.append(specs(), ...(mine ? [mine] : []), rack(), ...(selected === 'standard' ? [evolution()] : []),
        el('p', 'fg-note', `${gemIcon()}<span>Earn gems from goals, chests, levels and full crystal shelves</span>`));
      root.append(showcase(), scroller);
    },
  };
};
