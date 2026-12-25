/**
 * Upgrade details for Power, Fortune and Buddy: the thing itself on the workbench, what it does now
 * against next level, the short track to the next prize, what comes after, and one big button.
 * Buying updates everything in place, so the animation is never cut off. Styles: upgrade.css.
 */
import { BUDDY_FORMS, UPGRADE_INFO } from '../data/rewards';
import {
  buddyChipMax, buddyCount, buddyForm, buddyFullBonus, chiselInterval, GRADE_MULT, HAMMER_LOOK_LEVELS,
  hammerLookForLevel, heavyMult, LUCK_MAX, MILESTONE_EVERY, MILESTONE_GEMS, niceCoins, POWER_CAPS, POWER_STEP,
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
import { burst, centreIn, el, flyIcons, holdRepeat, pop, reducedMotion, setClass, setText } from './dom';
import type { SheetContext, SheetFactory } from './drawers';
import { checkIcon, coinIcon, gemIcon, lockIcon, toIcon, trophyIcon } from './icons';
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
    `They pay ${RARITY_MULT.RARE}×, ${RARITY_MULT.EPIC}× and ${RARITY_MULT.MYTHIC}×. ` +
    'Some rocks hide a rarer crystal than they show. The odds stay the same.',
  chisel:
    `Buddies chip the waiting rock: ${buddyChipMax(1)} to ${buddyChipMax(BUDDY_CAP)} chips, worth ` +
    `${bonusText(buddyFullBonus(1))} to ${bonusText(buddyFullBonus(BUDDY_CAP))} more pay on that rock. ` +
    'Only your hit opens it, and nothing is earned while you are away.',
};

// ---------- the workbench ----------

/** The next new look (a hammer or a buddy form) after `level`, if there is one. */
function nextForm(kind: UpgradeKind, level: number): { level: number; name: string } | undefined {
  if (kind === 'hammer') return HAMMER_LOOK_LEVELS.find((l) => l.level > level);
  if (kind === 'chisel') return BUDDY_FORMS.find((f) => f.level > level);
  return undefined;
}

function formName(kind: UpgradeKind, level: number): string {
  if (kind === 'hammer') return [...HAMMER_LOOK_LEVELS].reverse().find((l) => level >= l.level)?.name ?? HAMMER_LOOK_LEVELS[0]!.name;
  return BUDDY_FORMS[buddyForm(level)]!.name;
}

/** The upgrade in the flesh. The pictures read the level as they draw, so buying changes them at once. */
function stage(ctx: SheetContext, kind: UpgradeKind): { node: HTMLElement; sync(): void } {
  const { engine } = ctx;
  const look = UPGRADE_LOOK[kind];
  const node = el('div', `uw-stage is-${kind}`);
  node.style.setProperty('--hue', look.hue);
  node.style.setProperty('--deep', look.deep);
  const plate = el('div', 'uw-plate', '<small>Level</small><b></b>');
  const seal = el('i', 'uw-seal', 'MAX');

  if (kind === 'luck') {
    const row = el('div', 'uw-geodes');
    for (const r of RARITIES) {
      const cell = el('div', 'uw-geode');
      cell.style.setProperty('--rar', RARITY_COLOR[r]);
      cell.append(
        ctx.canvas('uw-geode-art', (c, time, w, h) => {
          const tier = engine.state().selectedTier;
          drawGeodePreview(c, tier, w / 2, h / 2 + 2, Math.min(w, h) * 0.42, 1, time, { rarity: r, locked: false });
        }),
        el('b', '', RARITY_LABEL[r]),
        el('span', 'uw-pay', `${coinIcon()}×${RARITY_MULT[r]}`),
      );
      row.appendChild(cell);
    }
    node.append(row, plate, seal);
  } else {
    const paint = kind === 'hammer'
      ? (c: CanvasRenderingContext2D, time: number, w: number, h: number): void => {
        const size = Math.min(w * 0.52, h * 0.88);
        spotlight(c, w, w / 2, h * 0.88, size * 0.85, look.hue, time);
        pedestalBase(c, w / 2, h * 0.88, size * 0.42);
        drawHammerPreview(c, hammerLookForLevel(upgradeLevel(engine, kind)), w / 2, h * 0.88 - size * 0.52 + Math.sin(time * 2) * 3, size, time);
      }
      : (c: CanvasRenderingContext2D, time: number, w: number, h: number): void => {
        const size = Math.min(w * 0.46, h * 0.76);
        rays(c, w / 2, h / 2, size, 12, time * 0.25, look.hue, 0.45);
        glow(c, w / 2, h / 2, size * 0.8, look.hue, 0.6);
        pedestalBase(c, w / 2, h * 0.86, size * 0.55);
        drawBuddyPreview(c, BUDDY_FORMS[buddyForm(upgradeLevel(engine, kind))]!.form, w / 2, h * 0.86 - size / 2, size, time);
        for (let i = 0; i < 5; i++) {
          const a = time * 0.8 + i * 1.26;
          sparkle(c, w / 2 + Math.cos(a) * size * 0.8, h / 2 + Math.sin(a) * size * 0.34, 3 + 3 * Math.abs(Math.sin(time * 3 + i)), '#FFF8DC');
        }
      };
    const art = ctx.canvas('uw-art', paint);
    // the next look waits in the corner
    const goal = el('div', 'uw-goal', '<small></small>');
    goal.prepend(ctx.canvas('uw-goal-art', (c, time, w, h) => {
      const next = nextForm(kind, upgradeLevel(engine, kind));
      if (!next) return;
      if (kind === 'hammer') {
        drawHammerPreview(c, HAMMER_LOOK_LEVELS.find((l) => l.level === next.level)!.visual, w / 2, h / 2, Math.min(w, h) * 0.95, time);
      } else drawBuddyPreview(c, BUDDY_FORMS.find((f) => f.level === next.level)!.form, w / 2, h / 2, Math.min(w, h) * 0.92, time);
    }));
    const caption = el('div', 'uw-caption', '<b></b><small></small>');
    node.append(art, plate, goal, seal, caption);
  }

  return {
    node,
    sync() {
      const level = upgradeLevel(engine, kind);
      setText(plate.querySelector('b')!, String(level));
      if (kind === 'luck') return;
      const next = nextForm(kind, level);
      const goal = node.querySelector<HTMLElement>('.uw-goal')!;
      goal.hidden = !next;
      if (next) goal.querySelector('small')!.textContent = `New at ${next.level}`;
      node.querySelector('.uw-caption b')!.textContent = formName(kind, level);
      node.querySelector('.uw-caption small')!.textContent =
        kind === 'chisel' && level === 0 ? `Joins at Buddy 1`
          : next ? `Next: ${next.name}` : kind === 'hammer' ? 'The finest hammer there is' : 'Fully grown';
    },
  };
}

// ---------- now against next ----------

interface Stat {
  label: string;
  now: string;
  /** Null when this level changes nothing. */
  next: string | null;
  hue?: string;
}

function stats(ctx: SheetContext, kind: UpgradeKind): Stat[] {
  const { engine } = ctx;
  const level = upgradeLevel(engine, kind);
  const max = atLimit(engine, kind);
  const row = (label: string, now: string, next: string, hue?: string): Stat => ({ label, now, next: max || now === next ? null : next, hue });
  if (kind === 'hammer') {
    const good = coinsPerCrack(engine, level);
    const next = coinsPerCrack(engine, level + 1);
    // Heavy Blow pays more for a well-aimed hit
    const heavy = engine.state().skills.heavy ?? 0;
    const perfect = GRADE_MULT.PERFECT * heavyMult(heavy, 'PERFECT');
    const jackpot = GRADE_MULT.JACKPOT * heavyMult(heavy, 'JACKPOT');
    return [
      row('Good hit pays', formatNum(good), formatNum(next)),
      row('Perfect hit', formatNum(niceCoins(good * perfect)), formatNum(niceCoins(next * perfect))),
      row('Jackpot', formatNum(niceCoins(good * jackpot)), formatNum(niceCoins(next * jackpot))),
    ];
  }
  if (kind === 'luck') {
    const hammer = engine.state().equippedHammer;
    const now = rarityOdds(level, hammer);
    const next = rarityOdds(level + 1, hammer);
    return [
      row('Rare or better', percentText(1 - now.COMMON), percentText(1 - next.COMMON)),
      ...(['RARE', 'EPIC', 'MYTHIC'] as Rarity[]).map((r) =>
        row(`${RARITY_LABEL[r]} geodes`, percentText(now[r]), percentText(next[r]), RARITY_COLOR[r])),
    ];
  }
  const off = level === 0;
  const trainer = engine.state().skills.trainer ?? 0;
  return [
    row('Full chip bonus', off ? 'Off' : bonusText(buddyFullBonus(level)), bonusText(buddyFullBonus(level + 1))),
    row('Chips on a rock', String(buddyChipMax(level)), String(buddyChipMax(level + 1))),
    row('A chip every', off ? 'Off' : secondsText(chiselInterval(level, trainer)), secondsText(chiselInterval(level + 1, trainer))),
    row('Buddies', String(buddyCount(level)), String(buddyCount(level + 1))),
  ];
}

function board(ctx: SheetContext, kind: UpgradeKind): { node: HTMLElement; sync(): void } {
  const { engine } = ctx;
  const node = el('div', 'uw-board');
  return {
    node,
    sync() {
      const level = upgradeLevel(engine, kind);
      const max = atLimit(engine, kind);
      const arrow = `<i class="uw-arrow">${toIcon()}</i>`;
      node.innerHTML =
        `<div class="uw-board-head"><span>Now · Lv ${level}</span><span>${max ? 'Maxed out' : `Next · Lv ${level + 1}`}</span></div>` +
        stats(ctx, kind)
          .map((s, i) =>
            `<div class="uw-stat${i === 0 ? ' is-lead' : ''}${s.next === null ? ' is-same' : ''}"${s.hue ? ` style="--rar:${s.hue}"` : ''}>` +
              `<small>${s.hue ? '<u></u>' : ''}${s.label}</small><span>${s.now}</span>${arrow}<b>${max ? 'MAX' : s.next ?? s.now}</b></div>`)
          .join('') +
        // the whole spread at a glance: this level, then the next
        (kind === 'luck'
          ? `<div class="uw-odds">${oddsBar(level, engine.state().equippedHammer)}${max ? '' : oddsBar(level + 1, engine.state().equippedHammer)}</div>`
          : '');
    },
  };
}

// ---------- the road to the next prize ----------

interface Mark {
  level: number;
  text: string;
}

/** Every level that brings something, from the last one reached onwards. */
function marks(level: number, kind: UpgradeKind): Mark[] {
  const out: Mark[] = [];
  if (kind === 'chisel') {
    for (let l = 1; l <= BUDDY_CAP; l++) {
      const form = BUDDY_FORMS.find((f) => f.level === l);
      const count = l > 1 && buddyCount(l) > buddyCount(l - 1);
      const chips = l > 1 && buddyChipMax(l) > buddyChipMax(l - 1);
      const bits = [form ? form.name : '', count ? `${buddyCount(l)} buddies` : '', chips ? `${buddyChipMax(l)} chips` : '']
        .filter(Boolean);
      if (l % MILESTONE_EVERY === 0) bits.push(`${MILESTONE_GEMS} gems`);
      if (bits.length) out.push({ level: l, text: bits.join(', ') });
    }
    return out;
  }
  const cap = upgradeCap(kind);
  const lastMark = Math.floor(cap / MILESTONE_EVERY) * MILESTONE_EVERY;
  const reached = Math.floor(level / MILESTONE_EVERY) * MILESTONE_EVERY;
  const start = Math.max(MILESTONE_EVERY, Math.min(reached, lastMark - MILESTONE_EVERY * 2));
  for (let l = start; out.length < 6 && l <= cap; l += MILESTONE_EVERY) {
    const form = kind === 'hammer' ? HAMMER_LOOK_LEVELS.find((x) => x.level === l) : undefined;
    const surge = kind === 'hammer' && l % POWER_SURGE_EVERY === 0;
    const bits = [form?.name ?? '', surge ? `Pay ×${POWER_SURGE_MULT}` : '', `${MILESTONE_GEMS} gems`].filter(Boolean);
    out.push({ level: l, text: bits.join(', ') });
  }
  // Fortune's cap falls between milestones: it is its own last mark
  if (out[out.length - 1]?.level === lastMark && lastMark < cap) out.push({ level: cap, text: 'Fully lucky' });
  return out;
}

function track(ctx: SheetContext, kind: UpgradeKind): { node: HTMLElement; sync(bought: boolean): void } {
  const { engine } = ctx;
  const node = el('div', 'uw-road');
  const short = el('div', 'uw-track');
  const later = el('div', 'uw-later');
  node.append(short, later);
  return {
    node,
    sync(bought) {
      const level = upgradeLevel(engine, kind);
      const all = marks(level, kind);
      const at = all.findIndex((m) => m.level > level);
      const next = at < 0 ? undefined : all[at];
      if (!next) {
        short.innerHTML = `<div class="uw-track-head">${trophyIcon()}<span><small>Every prize collected</small><b>Nothing left to unlock</b></span></div>`;
        later.replaceChildren();
        return;
      }
      const from = at > 0 ? all[at - 1]!.level : 0;
      let cells = '';
      for (let l = from + 1; l <= next.level; l++) {
        const done = l <= level;
        cells += `<i class="${done ? 'is-done' : ''}${l === level && bought ? ' just-filled' : ''}${l === level + 1 ? ' is-next' : ''}` +
          `${l === next.level ? ' is-prize' : ''}">${l === next.level ? gemIcon() : ''}<span>${l}</span></i>`;
      }
      const left = next.level - level;
      short.innerHTML =
        `<div class="uw-track-head">${gemIcon()}<span><small>${left} ${left === 1 ? 'level' : 'levels'} to Lv ${next.level}</small><b>${next.text}</b></span></div>` +
        `<div class="uw-cells">${cells}</div>`;
      const rest = all.slice(at + 1, at + 4);
      later.replaceChildren();
      if (!rest.length) return;
      later.appendChild(divider('After that'));
      const list = el('ol');
      for (const m of rest) list.appendChild(el('li', '', `<b>${m.level}</b><span>${m.text}</span>`));
      later.appendChild(list);
    },
  };
}

/** "Where is the ceiling?": the road to the current maximum, and what lifts it. */
function capCard(ctx: SheetContext, kind: UpgradeKind): { node: HTMLElement; sync(): void } {
  const { engine } = ctx;
  const node = el('div', 'uw-cap', `<div class="uw-cap-top"><small>Level</small><b></b><span></span></div>`);
  const meter = kitBar(0, { tone: 'gold', large: true });
  const note = el('p', 'uw-cap-note');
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
  const box = el('div', 'uw-ladder');
  box.appendChild(divider('Maximum by artisan level'));
  const grid = el('ol');
  const here = [...POWER_CAPS].reverse().find((c) => at >= c.level);
  const next = POWER_CAPS.find((c) => c.level > at);
  for (const c of POWER_CAPS) {
    const state = c === here ? 'is-here' : c === next ? 'is-next' : c.level < at ? 'is-past' : '';
    const tag = c === here ? 'You' : c === next ? 'Next' : '';
    grid.appendChild(el(
      'li', state,
      `<small>Artisan ${c.level}</small>${Number.isFinite(c.cap) ? `<b>${c.cap + powerCredit}</b>` : '<b class="is-words">No limit</b>'}` +
        `${tag ? `<em>${tag}</em>` : ''}${c.level < at && c !== here ? checkIcon() : ''}`,
    ));
  }
  box.appendChild(grid);
  return box;
}

/** Restarts a CSS animation class. */
function replay(node: Element, cls: string): void {
  node.classList.remove(cls);
  void (node as HTMLElement).offsetWidth;
  node.classList.add(cls);
}

export const upgradeSheet: SheetFactory = (ctx) => {
  const { engine } = ctx;
  const kind: UpgradeKind = ctx.opts.upgrade ?? 'hammer';
  const look = UPGRADE_LOOK[kind];
  let cheerTimer = 0;
  let sync: (bought?: boolean) => void = () => {};

  let lastBuy = -1e9;
  let combo = 0;

  /**
   * The level-up moment: the coins pour into the bench, then it goes off (beam, shock waves, shards,
   * the new level stamped over it). Quick buys build a combo; a level with a prize gets a banner too.
   */
  const celebrate = (level: number, prize: Mark | undefined): void => {
    const bench = ctx.root.querySelector<HTMLElement>('.sheet .uw-stage');
    if (!bench) return;
    const now = performance.now();
    combo = now - lastBuy < 1200 ? combo + 1 : 1;
    lastBuy = now;
    const count = combo;
    const calm = reducedMotion();
    const gain = upgradeText(engine, kind).bought;
    const art = bench.querySelector<HTMLElement>('.uw-art, .uw-geodes') ?? bench;
    const at = centreIn(ctx.root, art);
    const buy = ctx.find('detail-buy');
    if (!calm && buy) flyIcons(ctx.fx, centreIn(ctx.root, buy), at, coinIcon(), Math.min(11, 5 + count));

    const impact = (): void => {
      if (!bench.isConnected) return;
      replay(bench, 'is-bought');
      const table = ctx.root.querySelector('.sheet .uw-board');
      if (table) replay(table, 'is-flash');
      const body = bench.closest('.sheet-body');
      if (body) replay(body, 'is-surge');
      const button_ = ctx.find('detail-buy');
      if (button_) replay(button_, 'is-fired');
      bench.querySelector('.uw-boom')?.remove();
      const shards = calm ? '' : Array.from({ length: 16 }, (_, i) =>
        `<i class="uw-shard" style="--a:${i * 22.5 + (i % 3) * 7}deg;--d:${86 + (i % 4) * 30}px;--c:${look.burst[i % look.burst.length]}"></i>`).join('');
      const boom = el('div', 'uw-boom',
        `<i class="uw-beam"></i><i class="uw-wave"></i><i class="uw-wave is-late"></i>${shards}` +
          `<p class="uw-word"><small>${level === 1 && kind === 'chisel' ? 'Hired!' : 'Level up!'}</small><b>${level}</b>${
            count > 1 ? `<em>x${count} combo</em>` : ''}</p><strong class="uw-gain">${gain}</strong>`);
      boom.setAttribute('aria-live', 'polite');
      bench.appendChild(boom);
      window.setTimeout(() => boom.remove(), 1150);
      if (!calm) burst(ctx.fx, at.x, at.y, look.burst, Math.min(48, (prize ? 36 : 18) + count * 4), prize ? 190 : 130);
      if (!prize) return;
      ctx.sound.ui('celebrate');
      window.clearTimeout(cheerTimer);
      bench.querySelector('.uw-cheer')?.remove();
      const cheer = el('div', 'uw-cheer', `<i class="uw-rays"></i><em>Level ${level}!</em><b>${prize.text}</b>`);
      cheer.setAttribute('aria-live', 'polite');
      bench.appendChild(cheer);
      cheerTimer = window.setTimeout(() => cheer.remove(), 1700);
    };
    if (calm) impact();
    else window.setTimeout(impact, 200);
  };

  const purchase = (): boolean => {
    const level = upgradeLevel(engine, kind);
    const cost = engine.costs()[kind];
    const node = ctx.find('detail-buy');
    if (atLimit(engine, kind)) return false;
    if (engine.state().coins < cost) {
      if (node) ctx.denied(node);
      return false;
    }
    const prize = marks(level, kind).find((m) => m.level === level + 1);
    const ok = kind === 'hammer' ? engine.buyHammer() : kind === 'luck' ? engine.buyLuck() : engine.buyChisel();
    if (!ok) return false;
    if (node) ctx.sparkle(node, look.burst);
    // Update in place so a held button survives.
    sync(true);
    celebrate(level + 1, prize);
    if (atLimit(engine, kind)) return false;
    // a held button stops at every prize, so it can be seen
    return (level + 1) % MILESTONE_EVERY !== 0;
  };

  return {
    title: UPGRADE_INFO[kind].name,
    icon: look.icon(),
    wallet: () => `${coinIcon()}<span>${formatNum(engine.state().coins)}</span>`,
    signature() {
      // Levels and coins are refreshed in place.
      const s = engine.state();
      return [kind, s.equippedHammer, s.selectedTier, s.artisanLevel].join('|');
    },
    render(root) {
      root.classList.add('is-split', 'up-body');
      window.clearTimeout(cheerTimer);
      const scroller = el('div', 'scroller');
      scroller.dataset.scroll = '';
      const bench = stage(ctx, kind);
      const table = board(ctx, kind);
      const road = track(ctx, kind);
      const cap = capCard(ctx, kind);
      const intro = el('p', 'uw-explain', EXPLAIN[kind]);
      scroller.append(bench.node, table.node, road.node, cap.node);
      if (kind === 'hammer') scroller.append(capLadder(ctx));
      scroller.append(intro);

      const bar = el('div', 'uw-buy');
      const info = el('div', 'uw-buy-info');
      const buy = el('button', 'btn btn-big uw-buy-btn', '', 'detail-buy');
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
      sync = (bought = false) => {
        const level = upgradeLevel(engine, kind);
        const max = atLimit(engine, kind);
        const cost = engine.costs()[kind];
        const can = engine.state().coins >= cost;
        const key = `${level}|${can}|${cost}|${max}`;
        if (key === shown) return;
        shown = key;
        setClass(root, 'is-maxed', max);
        bench.sync();
        table.sync();
        road.sync(bought);
        cap.sync();
        const t = upgradeText(engine, kind);
        const limit = engine.upgradeLimit(kind);
        const lifts = limit.rankCap && limit.nextCapLevel !== null;
        info.innerHTML = `<b>${level === 0 ? 'Not yet hired' : `Level ${levelOfMax(engine, kind)}`}</b>` +
          `<small>${max ? (lifts ? `Artisan level ${limit.nextCapLevel} lifts it` : 'All done') : t.gain}</small>`;
        buy.className = `btn btn-big uw-buy-btn pressable ${max ? 'btn-gold is-maxed' : can ? 'btn-green can-buy' : 'btn-wait'}`;
        buy.style.setProperty('--p', (engine.state().coins / cost).toFixed(3));
        buy.innerHTML = max ? 'MAX' : `<small>${level === 0 ? 'Hire' : 'Upgrade'}</small><span>${coinIcon()}${formatNum(cost)}</span>`;
        buy.disabled = max;
        if (bought) pop(info, 1.08, 260);
      };
      // Play is paused while the sheet is open, so coins and levels only change through this button.
      sync();
    },
  };
};
