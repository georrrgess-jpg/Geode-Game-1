/** Upgrade details: what it does, what you get next, and the next big unlock. */
import { BUDDY_FORMS, UPGRADE_INFO } from '../data/rewards';
import {
  buddyChipMax, buddyCount, buddyForm, buddyFullBonus, chiselInterval, GRADE_MULT, HAMMER_LOOK_LEVELS,
  hammerLookForLevel, heavyMult, LUCK_MAX, MILESTONE_EVERY, MILESTONE_GEMS, niceCoins, nextMilestone, POWER_CAPS, POWER_STEP,
  POWER_SURGE_EVERY, POWER_SURGE_MULT, RARITY_MULT,
  rarePercent, rarityOdds, upgradeCap,
} from '../game/balance';
import { drawBuddyPreview } from '../render/buddyArt';
import { drawGeodePreview } from '../render/geodeRenderer';
import { drawHammerPreview } from '../render/hammerRenderer';
import { formatNum, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { Rarity, UpgradeKind } from '../shared/types';
import './upgrade.css';
import { glow, pedestalBase, rays, sparkle, spotlight } from './art';
import { centreIn, el, floatLabel, holdRepeat, pop, setClass } from './dom';
import type { SheetContext, SheetFactory } from './drawers';
import { checkIcon, coinIcon, gemIcon, lockIcon, trophyIcon } from './icons';
import { bar as kitBar, divider } from './kit';
import { atLimit, bonusText, coinsPerCrack, levelOfMax, oddsBar, percentText, secondsText, UPGRADE_LOOK, upgradeLevel, upgradeText } from './text';

const RARITIES: Rarity[] = ['COMMON', 'RARE', 'EPIC', 'MYTHIC'];

const BUDDY_CAP = upgradeCap('chisel');
const EVOLVE_AT = HAMMER_LOOK_LEVELS.slice(1).map((l) => l.level);

const EXPLAIN: Record<UpgradeKind, string> = {
  hammer:
    `Each level adds ${Math.round(POWER_STEP * 100)}% of this place's base pay, and every ${POWER_SURGE_EVERY}th level ` +
    `multiplies all of it by ${POWER_SURGE_MULT}. The hammer evolves at Power ${EVOLVE_AT.join(', ')}.`,
  luck:
    `Each level adds more Rare, Epic and Mythic geodes, from ${rarePercent(1)}% up to ${rarePercent(LUCK_MAX)}%. ` +
    `They pay ${RARITY_MULT.RARE}×, ${RARITY_MULT.EPIC}× and ${RARITY_MULT.MYTHIC}×.`,
  chisel:
    `Buddies chip the waiting rock: ${buddyChipMax(1)} to ${buddyChipMax(BUDDY_CAP)} chips, worth ` +
    `${bonusText(buddyFullBonus(1))} to ${bonusText(buddyFullBonus(BUDDY_CAP))} more pay on that rock. ` +
    'Only your hit opens it, and nothing is earned while you are away.',
};

/** The buddy rule in one picture: chips on a rock add up to bonus pay. */
function chipDemo(level: number): HTMLElement {
  const at = Math.max(1, level);
  const max = buddyChipMax(at);
  return el(
    'div', 'chip-demo',
    `<span class="chip-row">${'<i class="up-chip on"></i>'.repeat(max)}</span>` +
      `<b>${max} chips = ${bonusText(buddyFullBonus(at))} pay</b>`,
  );
}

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
      cell.append(
        ctx.canvas('rarity-art', (c, time, w, h) => {
          const opts = { rarity: r, locked: false };
          drawGeodePreview(c, s.selectedTier, w / 2, h / 2 + 2, Math.min(w, h) * 0.42, 1, time, opts);
        }),
        el('b', '', RARITY_LABEL[r]),
        el('span', 'rarity-pay', `${coinIcon()}×${RARITY_MULT[r]}`),
        el('small', '', atLimit(engine, kind) ? percentText(odds[r]) : `${percentText(odds[r]).slice(0, -1)}→${percentText(after[r])}`),
      );
      row.appendChild(cell);
    }
    // the whole spread at a glance: this level, then the next
    const line = (at: number, label: string): string =>
      `<div class="odds-line"><span><b>${label}</b><small>${percentText(1 - rarityOdds(at, s.equippedHammer).COMMON)} rare or better</small></span>${oddsBar(at, s.equippedHammer)}</div>`;
    box.appendChild(el('div', 'odds-full', line(level, `Now · Lv ${level}`) + (atLimit(engine, kind) ? '' : line(level + 1, `Next · Lv ${level + 1}`))));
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
    const form = BUDDY_FORMS[buddyForm(level)]!;
    title = form.name;
    sub = level === 0 ? 'Joins at Buddy 1' : BUDDY_FORMS.some((f) => f.level > level) ? 'On your bench now' : 'Fully grown';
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
  if (kind === 'chisel') {
    const next = level === 0 ? undefined : BUDDY_FORMS.find((f) => f.level > level);
    if (next) {
      const card = el('div', 'up-next', `<span><em>Next form</em><b>${next.name}</b><small>at Buddy ${next.level}</small></span>`);
      card.prepend(ctx.canvas('up-next-art', (c, time, w, h) => drawBuddyPreview(c, next.form, w / 2, h / 2, Math.min(w, h) * 0.92, time)));
      box.appendChild(card);
    }
    box.appendChild(chipDemo(level));
  }
  return box;
}

function statRows(ctx: SheetContext, kind: UpgradeKind): Array<[string, string, string | null]> {
  const { engine } = ctx;
  const level = upgradeLevel(engine, kind);
  if (kind === 'hammer') {
    const good = coinsPerCrack(engine, level);
    const next = coinsPerCrack(engine, level + 1);
    // Heavy Blow pays more for a well-aimed hit
    const heavy = engine.state().skills.heavy ?? 0;
    const perfect = GRADE_MULT.PERFECT * heavyMult(heavy, 'PERFECT');
    const jackpot = GRADE_MULT.JACKPOT * heavyMult(heavy, 'JACKPOT');
    return [
      ['Good hit pays', formatNum(good), formatNum(next)],
      ['Perfect hit pays', formatNum(niceCoins(good * perfect)), formatNum(niceCoins(next * perfect))],
      ['Jackpot pays', formatNum(niceCoins(good * jackpot)), formatNum(niceCoins(next * jackpot))],
    ];
  }
  if (kind === 'luck') {
    const t = upgradeText(engine, kind);
    return [['Chance of rare or better', t.now, t.next]];
  }
  const max = atLimit(engine, kind);
  const step = (now: string, next: string): [string, string | null] => [now, max || now === next ? null : next];
  const off = level === 0;
  const trainer = engine.state().skills.trainer ?? 0;
  return [
    ['Full chip bonus', ...step(off ? 'Off' : bonusText(buddyFullBonus(level)), bonusText(buddyFullBonus(level + 1)))],
    ['Chips on a rock', ...step(String(buddyChipMax(level)), String(buddyChipMax(level + 1)))],
    ['A chip every', ...step(off ? 'Off' : secondsText(chiselInterval(level, trainer)), secondsText(chiselInterval(level + 1, trainer)))],
    ['Buddies on the bench', ...step(String(buddyCount(level)), String(buddyCount(level + 1)))],
  ];
}

/** The next few big moments for this upgrade. */
function milestones(ctx: SheetContext, kind: UpgradeKind): HTMLElement {
  const level = upgradeLevel(ctx.engine, kind);
  const marks: Array<{ level: number; text: string }> = [];
  if (kind === 'chisel') {
    for (let l = 1; l <= BUDDY_CAP; l++) {
      const form = BUDDY_FORMS.find((f) => f.level === l);
      const count = l > 1 && buddyCount(l) > buddyCount(l - 1);
      const chips = l > 1 && buddyChipMax(l) > buddyChipMax(l - 1);
      const bits = [form ? form.name : '', count ? `${buddyCount(l)} buddies` : '', chips ? `${buddyChipMax(l)} chips` : ''].filter(Boolean);
      if (bits.length) marks.push({ level: l, text: bits.join(', ') });
    }
  } else {
    const cap = upgradeCap(kind);
    const lastMark = Math.floor(cap / MILESTONE_EVERY) * MILESTONE_EVERY;
    const start = Math.max(MILESTONE_EVERY, Math.min(nextMilestone(level) - MILESTONE_EVERY, lastMark - MILESTONE_EVERY * 2));
    for (let l = start; marks.length < 5 && l <= cap; l += MILESTONE_EVERY) {
      const look = kind === 'hammer' ? HAMMER_LOOK_LEVELS.find((x) => x.level === l) : undefined;
      const surge = kind === 'hammer' && l % POWER_SURGE_EVERY === 0;
      const prize = `${MILESTONE_GEMS} gems`;
      marks.push({ level: l, text: surge ? `${look ? `${look.name}, pay` : 'Pay'} ×${POWER_SURGE_MULT} and ${prize}` : `${MILESTONE_GEMS} bonus gems` });
    }
    // Fortune's cap falls between milestones: it is its own last mark
    if (marks[marks.length - 1]?.level === lastMark && lastMark < cap) marks.push({ level: cap, text: 'Fully lucky' });
  }
  const box = el('div', 'milestones');
  box.appendChild(divider('Big unlocks'));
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

/** "Where is the ceiling?": the road to the current maximum, and what lifts it. */
function capCard(ctx: SheetContext, kind: UpgradeKind): { node: HTMLElement; sync(): void } {
  const { engine } = ctx;
  const node = el('div', 'up-cap', `<div class="up-cap-top"><small>Level</small><b></b><span></span></div>`);
  const meter = kitBar(0, { tone: 'gold', large: true });
  const note = el('p', 'up-cap-note');
  node.append(meter.node, note);
  return {
    node,
    sync() {
      const level = upgradeLevel(engine, kind);
      const limit = engine.upgradeLimit(kind);
      const open = !Number.isFinite(limit.cap);
      const max = level >= limit.cap;
      node.querySelector('b')!.textContent = levelOfMax(engine, kind);
      const left = limit.cap - level;
      node.querySelector('span')!.textContent = open ? 'No maximum' : max ? 'MAX' : `${left} to max`;
      meter.set(open ? 1 : level / limit.cap);
      setClass(node, 'is-max', max);
      const lifted = limit.nextCapLevel === null ? undefined : POWER_CAPS.find((c) => c.level === limit.nextCapLevel);
      // (a save from before the limits keeps a head start on every one of them)
      const to = lifted && Number.isFinite(lifted.cap) ? `raises the maximum to ${lifted.cap + engine.state().powerCredit}` : 'removes the maximum';
      note.innerHTML = limit.rankCap && limit.nextCapLevel !== null
        ? `${lockIcon()}<span>Artisan level <b>${limit.nextCapLevel}</b> ${to}. You are level ${engine.state().artisanLevel}.</span>`
        : `${trophyIcon()}<span>${
          open ? 'Your rank has removed the limit: keep going.'
            : max ? 'Fully upgraded: there is nothing higher.'
              : `The top level is ${limit.cap}.`
        }</span>`;
    },
  };
}

/** Power only: every rank's maximum on one board, with where you stand. */
function capLadder(ctx: SheetContext): HTMLElement {
  const { artisanLevel: at, powerCredit } = ctx.engine.state();
  const box = el('div', 'up-ladder');
  box.appendChild(divider('Maximum by artisan level'));
  const grid = el('ol');
  const here = [...POWER_CAPS].reverse().find((c) => at >= c.level);
  const next = POWER_CAPS.find((c) => c.level > at);
  for (const c of POWER_CAPS) {
    const state = c === here ? 'is-here' : c === next ? 'is-next' : c.level < at ? 'is-past' : '';
    const tag = c === here ? 'You' : c === next ? 'Next' : '';
    grid.appendChild(el(
      'li', state,
      `<small>Artisan ${c.level}</small><b>${Number.isFinite(c.cap) ? c.cap + powerCredit : '&#8734;'}</b>` +
        `${tag ? `<em>${tag}</em>` : ''}${c.level < at && c !== here ? checkIcon() : ''}`,
    ));
  }
  box.appendChild(grid);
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
    if (atLimit(engine, kind)) return false;
    if (engine.state().coins < cost) {
      if (node) ctx.denied(node);
      return false;
    }
    const ok = kind === 'hammer' ? engine.buyHammer() : kind === 'luck' ? engine.buyLuck() : engine.buyChisel();
    if (!ok) return false;
    const sheet = node?.closest('.sheet');
    const stats = sheet?.querySelector('.up-table');
    if (stats) pop(stats, 1.05, 280);
    const cap = sheet?.querySelector('.up-cap');
    if (cap) pop(cap, 1.04, 300);
    if (node) ctx.sparkle(node, look.burst);
    const picture = sheet?.querySelector('.up-hero');
    if (picture) {
      pop(picture, 1.05, 320);
      ctx.sparkle(picture, look.burst);
      const at = centreIn(ctx.root, picture);
      floatLabel(ctx.fx, at.x, at.y, upgradeText(engine, kind).bought, 'gain');
    }
    // Update in place so a held button survives.
    sync();
    if (atLimit(engine, kind)) {
      ctx.sound.ui('celebrate');
      if (cap) ctx.sparkle(cap, ['#FFF4DC', '#FFD23F', '#FF9D0B']);
      return false;
    }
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
      const s = engine.state();
      return [kind, Math.floor(level / MILESTONE_EVERY), level > 0, s.equippedHammer, s.selectedTier, s.artisanLevel].join('|');
    },
    render(root) {
      root.classList.add('is-split', 'up-body');
      const scroller = el('div', 'scroller');
      scroller.dataset.scroll = '';
      const heroBox = hero(ctx, kind);
      heroBox.style.setProperty('--hue', look.hue);
      const plate = el('div', 'up-plate', '<small>Lv</small><b></b>');
      const seal = el('i', 'up-seal', 'MAX');
      heroBox.append(plate, seal);
      const cap = capCard(ctx, kind);
      const intro = el('p', 'up-explain', EXPLAIN[kind]);
      const table = el('div', 'up-table');
      const miles = el('div');
      scroller.append(heroBox, cap.node, table, miles);
      if (kind === 'hammer') scroller.append(capLadder(ctx));
      scroller.append(intro);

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
        const max = atLimit(engine, kind);
        const cost = engine.costs()[kind];
        const can = engine.state().coins >= cost;
        const key = `${level}|${can}|${cost}|${max}`;
        if (key === shown) return;
        shown = key;
        plate.querySelector('b')!.textContent = String(level);
        setClass(root, 'is-maxed', max);
        cap.sync();
        const rows = statRows(ctx, kind);
        table.innerHTML =
          `<div class="up-th"><span></span><span>Now</span><span>${max ? 'Next' : `Lv ${level + 1}`}</span></div>` +
          rows
            .map(([label, now, next]) => `<div><span>${label}</span><span>${now}</span><b${next && !max ? '' : ' class="is-same"'}>${max ? 'MAX' : next ?? now}</b></div>`)
            .join('');
        miles.replaceChildren(milestones(ctx, kind));
        const t = upgradeText(engine, kind);
        const limit = engine.upgradeLimit(kind);
        const lifts = limit.rankCap && limit.nextCapLevel !== null;
        info.innerHTML = `<b>${level === 0 ? 'Not yet hired' : `Level ${levelOfMax(engine, kind)}`}</b>` +
          `<small>${max ? (lifts ? `Artisan level ${limit.nextCapLevel} lifts it` : 'All done') : t.gain}</small>`;
        buy.className = `btn btn-big up-buy-btn pressable ${max ? 'btn-gold is-maxed' : can ? 'btn-green can-buy' : 'btn-slate'}`;
        buy.innerHTML = max ? 'MAX' : `<small>${level === 0 ? 'Hire' : 'Upgrade'}</small><span>${coinIcon()}${formatNum(cost)}</span>`;
        buy.disabled = max;
      };
      // Play is paused while the sheet is open, so coins and levels only change through this button.
      sync();
    },
  };
};
