/**
 * Upgrade details for Power, Fortune and Buddy: the thing itself on a lit stage, now against next on
 * two cards, a road of what comes at which level in pictures, and one big button.
 * Buying updates everything in place, so the animation is never cut off. Styles: upgrade.css.
 */
import { stepOf } from '../buddy/mastery';
import { getBuddy } from '../buddy/roster';
import { drawShowcase } from '../buddy/stage';
import { UPGRADE_INFO } from '../data/rewards';
import {
  buddyChipMax, buddyFullBonus, chiselInterval, GRADE_MULT, HAMMER_LOOK_LEVELS,
  hammerVisual, heavyMult, LUCK_MAX, MILESTONE_EVERY, MILESTONE_GEMS, niceCoins, POWER_CAPS, POWER_STEP,
  POWER_SURGE_EVERY, POWER_SURGE_MULT, RARITY_MULT,
  rarePercent, rarityOdds, upgradeCap,
} from '../game/balance';
import { drawBuddyPreview } from '../render/buddyArt';
import { drawGeodePreview } from '../render/geodeRenderer';
import { setHammerForce } from '../render/hammerElement';
import { formatNum, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { Rarity, UpgradeKind } from '../shared/types';
import { drawStageHammer, wornSkin } from '../vault/skinArt';
import './upgrade.css';
import { pedestalBase, sparkle, spriteImg } from './art';
import { burst, button, centreIn, el, flyIcons, holdRepeat, pop, reducedMotion, setClass, setText } from './dom';
import type { SheetContext, SheetFactory } from './drawers';
import { buddyIcon, checkIcon, cloverIcon, coinIcon, crackIcon, gemIcon, geodeIcon, hammerIcon, lockIcon, toIcon, trophyIcon } from './icons';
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

/** The next new look of the hammer after `level`, if there is one. Buddies come out of eggs, not with levels. */
function nextForm(kind: UpgradeKind, level: number): { level: number; name: string } | undefined {
  if (kind === 'hammer') return HAMMER_LOOK_LEVELS.find((l) => l.level > level);
  return undefined;
}

const formName = (level: number): string =>
  [...HAMMER_LOOK_LEVELS].reverse().find((l) => level >= l.level)?.name ?? HAMMER_LOOK_LEVELS[0]!.name;

/** The upgrade in the flesh. The pictures read the level as they draw, so buying changes them at once. */
function stage(ctx: SheetContext, kind: UpgradeKind): { node: HTMLElement; sync(): void } {
  const { engine } = ctx;
  const look = UPGRADE_LOOK[kind];
  // the light is CSS: the canvas only draws the thing itself
  const node = el('div', `uw-stage is-${kind}`, '<i class="uw-beams"></i><i class="uw-lamp"></i>');
  node.style.setProperty('--hue', look.hue);
  node.style.setProperty('--deep', look.deep);
  const plate = el('div', 'uw-plate', '<small>Level</small><b></b>');
  const seal = el('i', 'uw-seal', 'MAX');

  if (kind === 'luck') {
    const crest = el('div', 'uw-crest', cloverIcon());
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
    node.append(crest, row, plate, seal);
  } else {
    const paint = kind === 'hammer'
      ? (c: CanvasRenderingContext2D, time: number, w: number, h: number): void => {
        const size = Math.min(w * 0.56, h * 0.88);
        pedestalBase(c, w / 2, h * 0.87, size * 0.44);
        setHammerForce(upgradeLevel(engine, kind));
        // the very hammer on the bench: its shape, its element and its bands
        drawStageHammer(c, hammerVisual(upgradeLevel(engine, kind), engine.state().equippedHammer), {
          x: w / 2 + size * 0.2, y: h * 0.87 - size * 0.13 + Math.sin(time * 2) * 3, angle: -0.42, length: size * (wornSkin() ? 0.5 : 0.58), squash: 1, electric: 0,
        }, time);
      }
      : (c: CanvasRenderingContext2D, time: number, w: number, h: number): void => {
        // room over him for a raised tool, and beside him for the way to everybody
        const size = Math.min(w * 0.44, h * 0.72);
        pedestalBase(c, w / 2, h * 0.86, size * 0.52);
        const { buddies } = engine.state();
        const id = buddies.lead ?? 'pip';
        if (!drawShowcase(c, id, stepOf(buddies, id), w / 2, h * 0.86, size * 0.92, time, reducedMotion())) {
          drawBuddyPreview(c, engine.view().buddyForm, w / 2, h * 0.86 - size / 2, size, time);
        }
        for (let i = 0; i < 5; i++) {
          const a = time * 0.8 + i * 1.26;
          sparkle(c, w / 2 + Math.cos(a) * size * 0.8, h / 2 + Math.sin(a) * size * 0.34, 3 + 3 * Math.abs(Math.sin(time * 3 + i)), '#FFF8DC');
        }
      };
    node.append(ctx.canvas('uw-art', paint), plate, seal, el('div', 'uw-caption', '<b></b><small></small>'));
    // the way to everybody: who comes along, how the next one is met
    if (kind === 'chisel' && Object.keys(engine.state().buddies.owned).length) {
      node.append(button('uw-all', `<i>${buddyIcon()}</i><span>All buddies</span>`, 'all-buddies', () => ctx.open('buddies')));
    }
  }

  return {
    node,
    sync() {
      const level = upgradeLevel(engine, kind);
      setText(plate.querySelector('b')!, String(level));
      if (kind === 'luck') return;
      const next = nextForm(kind, level);
      // a special hammer or a skin has no level looks: every tenth level gives it a band instead
      const own = kind === 'hammer' && (!!wornSkin() || engine.state().equippedHammer !== 'standard');
      node.querySelector('.uw-caption b')!.textContent = own ? 'Your hammer' : kind === 'hammer' ? formName(level) : getBuddy(engine.state().buddies.lead ?? 'pip').name;
      node.querySelector('.uw-caption small')!.textContent =
        kind === 'chisel' ? (engine.state().buddies.lead ? `Mastery ${stepOf(engine.state().buddies, engine.state().buddies.lead!)} of 5` : 'Hatches from your first egg')
          : kind === 'hammer' && (own || !next) && !atLimit(engine, kind) ? `A new glowing band at level ${(Math.floor(level / 10) + 1) * 10}`
          : next && !own ? `Becomes ${next.name} at level ${next.level}` : 'The finest hammer there is';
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
  /** What one more level adds to the big number. */
  plus?: string;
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
      { ...row('A Good hit pays', formatNum(good), formatNum(next)), plus: next > good ? `+${formatNum(next - good)}` : '' },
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
  ];
}

/** Two cards, what it does now and what it will do, with the smaller numbers on a strip below. */
function board(ctx: SheetContext, kind: UpgradeKind): { node: HTMLElement; sync(): void } {
  const { engine } = ctx;
  const node = el('div', 'uw-board');
  const lead = kind === 'hammer' ? coinIcon() : kind === 'luck' ? geodeIcon() : buddyIcon();
  return {
    node,
    sync() {
      const level = upgradeLevel(engine, kind);
      const max = atLimit(engine, kind);
      const hammer = engine.state().equippedHammer;
      const [main, ...rest] = stats(ctx, kind);
      if (!main) return;
      const odds = (l: number): string => (kind === 'luck' ? oddsBar(l, hammer) : '');
      node.innerHTML =
        '<div class="uw-duel">' +
          `<div class="uw-side is-now"><small>Now, level ${level}</small><b>${lead}${main.now}</b><span>${main.label}</span>${odds(level)}</div>` +
          `<i class="uw-arrow">${max ? checkIcon() : toIcon()}</i>` +
          (max
            ? `<div class="uw-side is-next is-top"><small>Highest level</small><b>${trophyIcon()}MAX</b><span>Nothing left to add</span></div>`
            : `<div class="uw-side is-next"><small>Next, level ${level + 1}</small><b>${lead}${main.next ?? main.now}</b><span>${main.label}${main.plus ? `<em>${main.plus}</em>` : ''}</span>` +
              `${odds(level + 1)}</div>`) +
        '</div>' +
        `<div class="uw-lines">${rest.map((x) =>
          `<div class="uw-stat${x.next === null ? ' is-same' : ''}"${x.hue ? ` style="--rar:${x.hue}"` : ''}>` +
            `<small>${x.hue ? '<u></u>' : ''}${x.label}</small><span>${x.next === null ? '' : `<s>${x.now}</s>${toIcon()}`}<b>${x.next ?? x.now}</b></span></div>`).join('')}</div>`;
    },
  };
}

// ---------- the road to the next prize ----------

interface Mark {
  level: number;
  /** The whole prize in words, for the banner. */
  text: string;
  /** The one thing to say under the picture. */
  label: string;
  pic: HTMLElement;
  gems: boolean;
}

const picture = (icon: string): HTMLElement => el('span', 'uw-pic-ico', icon);

/** Everything a level brings, or nothing at all. */
function markAt(ctx: SheetContext, kind: UpgradeKind, l: number): Mark | null {
  const gems = l % MILESTONE_EVERY === 0;
  const gemText = `${MILESTONE_GEMS} gems`;
  if (kind === 'chisel') {
    const chips = l > 1 && buddyChipMax(l) > buddyChipMax(l - 1);
    const bits = [chips ? `${buddyChipMax(l)} chips` : '', gems ? gemText : ''].filter(Boolean);
    if (!bits.length) return null;
    const pic = picture(chips ? crackIcon() : gemIcon());
    return { level: l, text: bits.join(', '), label: bits[0]!, pic, gems };
  }
  if (kind === 'luck') {
    // Fortune's cap falls between milestones: it is its own last mark
    if (l !== 1 && !gems && l !== LUCK_MAX) return null;
    const { equippedHammer, selectedTier } = ctx.engine.state();
    const shell = l < 10 ? 'common' : l < 20 ? 'rare' : l < LUCK_MAX ? 'epic' : 'mythic';
    const label = `${rarePercent(l, equippedHammer)}% rare`;
    return {
      level: l, text: l === LUCK_MAX ? 'Fully lucky' : [label, gems ? gemText : ''].filter(Boolean).join(', '), label, gems,
      pic: spriteImg(`geode/${selectedTier}-${shell}`, 'uw-pic-img', geodeIcon()),
    };
  }
  if (l !== 1 && !gems) return null;
  const form = HAMMER_LOOK_LEVELS.find((x) => x.level === l);
  const surge = l > 1 && l % POWER_SURGE_EVERY === 0;
  const bits = [form?.name ?? '', surge ? `Pay ×${POWER_SURGE_MULT}` : '', gems ? gemText : ''].filter(Boolean);
  return {
    level: l, text: bits.join(', '), label: bits[0]!, gems,
    pic: form ? spriteImg(`hammer/${form.visual}`, 'uw-pic-img', hammerIcon()) : picture(surge ? hammerIcon() : gemIcon()),
  };
}

const ROAD_LENGTH = 9;

/** The marks around `level`: one behind the last reached, then as many as the road shows. */
function marksFrom(ctx: SheetContext, kind: UpgradeKind, level: number): Mark[] {
  const cap = upgradeCap(kind);
  const out: Mark[] = [];
  let behind = 0;
  for (let l = Math.min(level, cap); l >= 1 && behind < 2; l--) {
    const m = markAt(ctx, kind, l);
    if (!m) continue;
    out.unshift(m);
    behind++;
  }
  for (let l = level + 1; out.length < ROAD_LENGTH && l <= cap; l++) {
    const m = markAt(ctx, kind, l);
    if (m) out.push(m);
  }
  return out;
}

/** A picture road: every level that brings something, a bead where you stand, the way walked lit up. */
function track(ctx: SheetContext, kind: UpgradeKind): { node: HTMLElement; sync(bought: boolean): void } {
  const { engine } = ctx;
  const node = el('div', 'uw-road');
  const head = el('div', 'uw-road-head');
  const pan = el('div', 'uw-pan');
  const list = el('ol', 'uw-miles');
  pan.append(list);
  node.append(head, pan);
  let marks: Mark[] = [];

  const build = (level: number): void => {
    marks = marksFrom(ctx, kind, level);
    list.replaceChildren(el('i', 'uw-rail', '<i></i>'), ...marks.map((m) => {
      const mile = el('li', 'uw-mile', `<b>${m.level}</b><span>${m.label}</span>`);
      const pic = el('i', 'uw-pic');
      pic.append(m.pic);
      if (m.gems) pic.append(el('em', '', `${gemIcon()}${MILESTONE_GEMS}`));
      mile.prepend(pic);
      return mile;
    }), el('i', 'uw-bead', '<b></b>'));
    list.style.setProperty('--n', String(marks.length));
  };

  return {
    node,
    sync(bought) {
      const level = upgradeLevel(engine, kind);
      const last = marks[marks.length - 1];
      // a new stretch is laid only when the old one runs out, so a purchase never rebuilds the pictures
      if (!marks.length || (last && level >= (marks[marks.length - 3] ?? last).level && last.level < upgradeCap(kind))) build(level);
      const at = marks.findIndex((m) => m.level > level);
      const next = at < 0 ? undefined : marks[at];
      const from = at > 0 ? marks[at - 1]!.level : 0;
      // between two studs the bead keeps clear of both numbers
      const steps = next ? next.level - from - 2 : 0;
      const spot = !next ? marks.length - 1
        : level === from ? at - 1
          : at - 0.64 + 0.28 * (steps > 0 ? (level - from - 1) / steps : 0.5);
      list.style.setProperty('--at', Math.max(-0.36, spot).toFixed(3));
      const left = next ? next.level - level : 0;
      head.innerHTML = next
        ? `<b>${left === 1 ? 'One more level' : `${left} more levels`}</b><span>${next.text}</span>`
        : '<b>Every prize collected</b><span>Nothing left to unlock</span>';
      setText(list.querySelector('.uw-bead b')!, String(level));
      list.querySelectorAll<HTMLElement>('.uw-mile').forEach((mile, i) => {
        const m = marks[i]!;
        setClass(mile, 'is-past', m.level <= level);
        setClass(mile, 'is-next', m === next);
        if (bought && m.level === level) replay(mile, 'just-won');
      });
      // keep where you stand a third of the way in
      const show = (): void => {
        const pitch = list.clientWidth / Math.max(1, marks.length);
        pan.scrollTo({ left: Math.max(0, (spot + 0.5) * pitch - pan.clientWidth * 0.3), behavior: bought && !reducedMotion() ? 'smooth' : 'auto' });
      };
      if (pan.isConnected) show();
      else requestAnimationFrame(show);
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
  const celebrate = (level: number, prize: Mark | null): void => {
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
    const prize = markAt(ctx, kind, level + 1);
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
        buy.className = `btn btn-big uw-buy-btn pressable ${max ? 'btn-state' : can ? 'btn-green can-buy' : 'btn-wait'}`;
        buy.style.setProperty('--p', (engine.state().coins / cost).toFixed(3));
        buy.innerHTML = max ? `${checkIcon()}<span>${lifts ? 'Full for now' : 'Full'}</span>` : `<small>${level === 0 ? 'Hire' : 'Upgrade'}</small><span>${coinIcon()}${formatNum(cost)}</span>`;
        buy.disabled = max;
        if (bought) pop(info, 1.08, 260);
      };
      // Play is paused while the sheet is open, so coins and levels only change through this button.
      sync();
    },
  };
};
