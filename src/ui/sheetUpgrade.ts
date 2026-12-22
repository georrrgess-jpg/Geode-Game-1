/** Upgrade details: what it does, what you get next, and the next big unlock. */
import { BUDDY_FORMS, UPGRADE_INFO } from '../data/rewards';
import {
  buddyCount, chiselInterval, GRADE_MULT, HAMMER_LOOK_LEVELS, hammerLookForLevel, MILESTONE_EVERY,
  MILESTONE_GEMS, niceCoins, nextMilestone, offlineCapHours, RARITY_MULT, rarityOdds,
} from '../game/balance';
import { drawBuddyPreview } from '../render/buddyArt';
import { drawGeodePreview } from '../render/geodeRenderer';
import { drawHammerPreview } from '../render/hammerRenderer';
import { formatNum, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { Rarity, UpgradeKind } from '../shared/types';
import { glow, pedestalBase, rays, sparkle, spotlight } from './art';
import { el, holdRepeat, pop } from './dom';
import type { SheetContext, SheetFactory } from './drawers';
import { checkIcon, coinIcon, gemIcon, toIcon } from './icons';
import { coinsPerCrack, isMaxed, secondsText, UPGRADE_LOOK, upgradeLevel, upgradeText } from './text';

const RARITIES: Rarity[] = ['COMMON', 'RARE', 'EPIC', 'MYTHIC'];

const EXPLAIN: Record<UpgradeKind, string> = {
  hammer: 'A stronger hammer. Every geode you crack pays more coins, and Perfect hits pay three times as much.',
  luck: 'More Rare, Epic and Mythic geodes. You can spot them by their shell before you strike.',
  chisel: 'A little helper that cracks geodes by itself, even while you are away.',
};

function hero(ctx: SheetContext, kind: UpgradeKind): HTMLElement {
  const { engine } = ctx;
  const s = engine.state();
  const level = upgradeLevel(engine, kind);
  const box = el('div', `up-hero up-${kind}`);
  const look = UPGRADE_LOOK[kind];
  box.style.setProperty('--hue', look.hue);

  if (kind === 'luck') {
    const odds = rarityOdds(level, s.equippedHammer);
    const after = rarityOdds(level + 1, s.equippedHammer);
    const row = el('div', 'rarity-row');
    for (const r of RARITIES) {
      const cell = el('div', 'rarity-cell');
      cell.style.setProperty('--rar', RARITY_COLOR[r]);
      const fmt = (v: number): string => `${v >= 0.1 ? Math.round(v * 100) : (v * 100).toFixed(1)}%`;
      cell.append(
        ctx.canvas('rarity-art', (c, time, w, h) => {
          const opts = { rarity: r, locked: false };
          drawGeodePreview(c, s.selectedTier, w / 2, h / 2 + 2, Math.min(w, h) * 0.42, 1, time, opts);
        }),
        el('b', '', RARITY_LABEL[r]),
        el('span', 'rarity-pay', `${coinIcon()}×${RARITY_MULT[r]}`),
        el('small', '', r === 'COMMON' ? fmt(odds[r]) : `${fmt(odds[r]).slice(0, -1)}→${fmt(after[r])}`),
      );
      row.appendChild(cell);
    }
    box.appendChild(row);
    return box;
  }

  let title: string;
  let sub: string;
  let paint: (c: CanvasRenderingContext2D, time: number, w: number, h: number) => void;
  if (kind === 'hammer') {
    const next = HAMMER_LOOK_LEVELS.find((l) => l.level > level);
    const shown = next?.visual ?? hammerLookForLevel(level);
    title = next ? next.name : HAMMER_LOOK_LEVELS[HAMMER_LOOK_LEVELS.length - 1]!.name;
    sub = next ? `New hammer at Power ${next.level}` : 'The finest hammer there is';
    paint = (c, time, w, h) => {
      const size = Math.min(w * 0.5, h * 0.9);
      spotlight(c, w, w / 2, h * 0.86, size * 0.8, look.hue, time);
      pedestalBase(c, w / 2, h * 0.86, size * 0.42);
      drawHammerPreview(c, shown, w / 2, h * 0.86 - size * 0.52 + Math.sin(time * 2) * 3, size, time);
    };
  } else {
    const next = BUDDY_FORMS.find((f) => f.level > level);
    const form = next ?? BUDDY_FORMS[BUDDY_FORMS.length - 1]!;
    title = form.name;
    sub = level === 0 ? 'Joins at Buddy 1' : next ? `New form at Buddy ${next.level}` : 'Fully grown';
    paint = (c, time, w, h) => {
      const size = Math.min(w * 0.45, h * 0.74);
      rays(c, w / 2, h / 2, size, 12, time * 0.25, look.hue, 0.45);
      glow(c, w / 2, h / 2, size * 0.8, look.hue, 0.6);
      pedestalBase(c, w / 2, h * 0.84, size * 0.55);
      drawBuddyPreview(c, form.form, w / 2, h * 0.84 - size / 2, size, time);
      for (let i = 0; i < 5; i++) {
        const a = time * 0.8 + i * 1.26;
        sparkle(c, w / 2 + Math.cos(a) * size * 0.8, h / 2 + Math.sin(a) * size * 0.34, 3 + 3 * Math.abs(Math.sin(time * 3 + i)), '#FFF8DC');
      }
    };
  }
  box.append(ctx.canvas('up-art', paint), el('div', 'up-caption', `<b>${title}</b><small>${sub}</small>`));
  return box;
}

function statRows(ctx: SheetContext, kind: UpgradeKind): Array<[string, string, string | null]> {
  const { engine } = ctx;
  const level = upgradeLevel(engine, kind);
  if (kind === 'hammer') {
    const good = coinsPerCrack(engine, level);
    const next = coinsPerCrack(engine, level + 1);
    return [
      ['Good hit pays', formatNum(good), formatNum(next)],
      ['Perfect hit pays', formatNum(niceCoins(good * GRADE_MULT.PERFECT)), formatNum(niceCoins(next * GRADE_MULT.PERFECT))],
      ['Jackpot pays', formatNum(niceCoins(good * GRADE_MULT.JACKPOT)), formatNum(niceCoins(next * GRADE_MULT.JACKPOT))],
    ];
  }
  if (kind === 'luck') {
    const t = upgradeText(engine, kind);
    return [['Chance of rare or better', t.now, t.next]];
  }
  const max = isMaxed(kind, level);
  const interval = level > 0 ? secondsText(chiselInterval(level)) : 'Off';
  const hours = `${offlineCapHours(level)}h`;
  const step = (now: string, next: string): [string, string | null] => [now, max || now === next ? null : next];
  return [
    ['Cracks every', ...step(interval, secondsText(chiselInterval(level + 1)))],
    ['Earns while away', ...step(level > 0 ? `up to ${hours}` : 'Off', `up to ${offlineCapHours(level + 1)}h`)],
    ['Buddies on the bench', ...step(String(buddyCount(level)), String(buddyCount(level + 1)))],
  ];
}

/** The next few big moments for this upgrade. */
function milestones(ctx: SheetContext, kind: UpgradeKind): HTMLElement {
  const level = upgradeLevel(ctx.engine, kind);
  const marks: Array<{ level: number; text: string }> = [];
  if (kind === 'chisel') {
    for (const l of [1, 5, 8, 10, 15, 20]) {
      const form = BUDDY_FORMS.find((f) => f.level === l);
      const count = buddyCount(l) > buddyCount(l - 1) && l > 1;
      const bits = [count ? `${buddyCount(l)} buddies` : '', form ? form.name : ''].filter(Boolean);
      marks.push({ level: l, text: bits.join(', ') });
    }
  } else {
    const start = Math.max(MILESTONE_EVERY, nextMilestone(level) - MILESTONE_EVERY);
    for (let l = start; marks.length < 5; l += MILESTONE_EVERY) {
      const look = kind === 'hammer' ? HAMMER_LOOK_LEVELS.find((x) => x.level === l) : undefined;
      marks.push({ level: l, text: look ? `${look.name} and ${MILESTONE_GEMS} gems` : `${MILESTONE_GEMS} bonus gems` });
    }
  }
  const box = el('div', 'milestones', `<h4>Big unlocks</h4>`);
  const list = el('ol');
  const next = marks.find((m) => m.level > level);
  // keep it short: the last one reached and what is ahead
  const from = Math.max(0, marks.findIndex((m) => m.level > level) - 1);
  for (const m of marks.slice(next ? from : marks.length - 3, (next ? from : marks.length - 3) + 4)) {
    const done = level >= m.level;
    list.appendChild(
      el(
        'li', `mile${done ? ' is-done' : ''}${m === next ? ' is-next' : ''}`,
        `<span class="mile-lv">${m.level}</span><span class="mile-text">${m.text}</span><span class="mile-state">${done ? checkIcon() : gemIcon()}</span>`,
      ),
    );
  }
  box.appendChild(list);
  return box;
}

export const upgradeSheet: SheetFactory = (ctx) => {
  const { engine } = ctx;
  const kind: UpgradeKind = ctx.opts.upgrade ?? 'hammer';
  const look = UPGRADE_LOOK[kind];

  const purchase = (): boolean => {
    const level = upgradeLevel(engine, kind);
    const cost = engine.costs()[kind];
    const node = ctx.find('detail-buy');
    if (isMaxed(kind, level)) return false;
    if (engine.state().coins < cost) {
      if (node) ctx.denied(node);
      return false;
    }
    const ok = kind === 'hammer' ? engine.buyHammer() : kind === 'luck' ? engine.buyLuck() : engine.buyChisel();
    if (!ok) return false;
    const stats = node?.closest('.sheet')?.querySelector('.up-stats');
    if (stats) pop(stats, 1.04, 280);
    if (node) ctx.sparkle(node, look.burst);
    // Update in place so a held button survives.
    sync();
    return (level + 1) % MILESTONE_EVERY !== 0;
  };

  let sync: () => void = () => {};

  return {
    title: UPGRADE_INFO[kind].name,
    icon: look.icon(),
    wallet: () => `${coinIcon()}<span>${formatNum(engine.state().coins)}</span>`,
    signature() {
      // Levels and coins are refreshed in place; only a new form redraws the whole sheet.
      const level = upgradeLevel(engine, kind);
      return [kind, Math.floor(level / MILESTONE_EVERY), level > 0, engine.state().equippedHammer, engine.state().selectedTier].join('|');
    },
    render(root) {
      root.classList.add('is-split', 'up-body');
      const scroller = el('div', 'scroller');
      scroller.dataset.scroll = '';
      const heroBox = hero(ctx, kind);
      const intro = el('p', 'up-explain', EXPLAIN[kind]);
      const stats = el('dl', 'up-stats');
      const miles = el('div');
      scroller.append(heroBox, intro, stats, miles);

      const bar = el('div', 'up-buy');
      const info = el('div', 'up-buy-info');
      const buy = el('button', 'btn btn-big up-buy-btn', '', 'detail-buy');
      buy.type = 'button';
      buy.classList.add('pressable');
      buy.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        buy.classList.add('is-down');
      });
      for (const e of ['pointerup', 'pointerleave', 'pointercancel']) buy.addEventListener(e, () => buy.classList.remove('is-down'));
      holdRepeat(buy, purchase);
      bar.append(info, buy);
      root.append(scroller, bar);

      let shown = '';
      sync = () => {
        const level = upgradeLevel(engine, kind);
        const max = isMaxed(kind, level);
        const cost = engine.costs()[kind];
        const can = engine.state().coins >= cost;
        const key = `${level}|${can}|${cost}`;
        if (key === shown) return;
        shown = key;
        stats.innerHTML = statRows(ctx, kind)
          .map(([label, now, next]) => `<div><dt>${label}</dt><dd><span>${now}</span>${next ? `${toIcon('to')}<b>${next}</b>` : ''}</dd></div>`)
          .join('');
        miles.replaceChildren(milestones(ctx, kind));
        const t = upgradeText(engine, kind);
        info.innerHTML = `<b>${level === 0 ? 'Not yet hired' : `Level ${level}`}</b><small>${max ? 'All done' : t.gain}</small>`;
        buy.className = `btn btn-big up-buy-btn pressable ${max ? 'btn-slate' : can ? 'btn-green can-buy' : 'btn-slate'}`;
        buy.innerHTML = max ? 'MAX' : `<small>${level === 0 ? 'Hire' : 'Upgrade'}</small><span>${coinIcon()}${formatNum(cost)}</span>`;
        buy.disabled = max;
      };
      // Play is paused while the sheet is open, so coins and levels only change through this button.
      sync();
    },
  };
};
