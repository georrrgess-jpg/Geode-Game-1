/**
 * The upgrade sheet for Power, Fortune and Buddy, read in one glance: the thing itself on its stage, one line
 * from what it does now to what it will do, the next prize with the steps to it, and one button. Everything else
 * (odds, pay of a Perfect, limits, all prizes) is one card behind "Details", which stands over the same room, so
 * the sheet never grows. Buying brings the parts up to date in place and the thing on the stage answers.
 */
import { buddyModule } from '../buddy/cast';
import { buddyReady, drawBuddyModule } from '../buddy/draw';
import { masteryProgress } from '../buddy/mastery';
import { getBuddy } from '../buddy/roster';
import { getTier } from '../data/catalog';
import { UPGRADE_INFO } from '../data/rewards';
import {
  buddyChipMax, chiselInterval, FORTUNE_STAR_PLACE, GRADE_MULT, HAMMER_LOOK_LEVELS, hammerVisual, heavyMult, LUCK_MAX,
  MILESTONE_EVERY, MILESTONE_GEMS, niceCoins, nextMilestone, POWER_CAPS, POWER_SURGE_EVERY, POWER_SURGE_MULT, priceTo, RARITY_MULT, rarityOdds,
} from '../game/balance';
import { RADIANT_ODDS, RADIANT_PAY, radiantOpen } from '../game/radiant';
import { drawBuddy } from '../render/buddyArt';
import { drawGeodePreview } from '../render/geodeRenderer';
import { BANDS_AT, dressMallet, RUNE_AT, setEarlyPower } from '../render/hammerDesigns';
import { setHammerForce } from '../render/hammerElement';
import { FOOT, ROOM } from '../render/hammerSheets';
import { sprite } from '../render/sprites';
import { ANSWER_TIME, hopAt, liftAt, paintHeat, paintLanding, paintSeam, swingAt } from '../render/upgradeAnswer';
import { formatNum, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { Rarity, UpgradeKind } from '../shared/types';
import { drawStageHammer, wornSkin } from '../vault/skinArt';
import { glow, pedestalBase, spriteImg } from './art';
import { animate, centreIn, el, pop, reducedMotion, setClass, setText } from './dom';
import type { SheetContext, SheetFactory } from './drawers';
import { drawStand, drawStanding, setUp, STAND_LOW } from './hammerStand';
import { buddyIcon, coinIcon, gemIcon, hammerIcon, starIcon, toIcon } from './icons';
import { button as kitButton, stateLine } from './kit';
import { malletPicture } from './mallet';
import { atLimit, coinsPerCrack, growsAt, percentText, secondsText, UPGRADE_LOOK, upgradeLevel } from './text';
import './upgrade.css';
import { GEMS_HOME, gainText, holdToBuy, leadForm, leadPicture, payCoins, payGems, rollHtml, worthText } from './upgradeShow';

type Paint = CanvasRenderingContext2D;

/** From this Power on, one press may also buy every level up to the next surge. */
const BULK_FROM = 60;
const BULK_STEP_MS = 90;
/** Buys closer together than this count as one: the thing on the stage answers them together. */
const TOGETHER_S = 0.9;
/** Where the rug lies in the picture of the room, as a share of its height. */
const RUG = 0.71;
const RARITIES: Rarity[] = ['COMMON', 'RARE', 'EPIC', 'MYTHIC'];
/** From the top of the preview rock to the foot of its pedestal, and from its middle down, in radii. */
const ROCK_TALL = 1.95;
const ROCK_FOOT = 1.23;
const SURGE = `+${Math.round((POWER_SURGE_MULT - 1) * 100)}% coins`;
const RADIANT_HUE = '#FF9FE4';

// ====================================================================== the stage
/** The hammer room, painted once: it holds still. */
function roomPicture(ctx: SheetContext): HTMLCanvasElement {
  const canvas = el('canvas', 'uw-room');
  let seen = 0;
  // the loop only asks whether it is due; the picture itself is painted when the room arrives or the sheet changes size
  const paint = (c: Paint, w: number, h: number): void => {
    const room = sprite(ROOM.room);
    if (!room) return;
    const floor = h * 0.83;
    const k = Math.max(w / room.naturalWidth, floor / (room.naturalHeight * RUG), (h - floor) / (room.naturalHeight * (1 - RUG)));
    c.drawImage(room, w / 2 - (room.naturalWidth * k) / 2, floor - room.naturalHeight * k * RUG, room.naturalWidth * k, room.naturalHeight * k);
    const lamp = sprite(ROOM.lamp);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.9;
    if (lamp) c.drawImage(lamp, w / 2 - h * 0.85, h * 0.42 - h * 0.85, h * 1.7, h * 1.7);
  };
  const look = (): void => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const ready = !!sprite(ROOM.room) && !!sprite(ROOM.lamp);
    const key = ready ? w * 10_000 + h : 0;
    if (w < 2 || h < 2 || !key) return void window.setTimeout(() => canvas.isConnected && look(), 60);
    if (key === seen) return;
    seen = key;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const c = canvas.getContext('2d');
    if (!c) return;
    c.scale(dpr, dpr);
    paint(c, w, h);
  };
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(look) : null;
  watch?.observe(canvas);
  ctx.onDrop(() => watch?.disconnect());
  return canvas;
}

interface Stage {
  node: HTMLElement;
  /** Whatever stands on it got better. */
  answer(big: boolean): void;
  /** The gems of a full row park beside it and go up into a purse that shows for that moment. */
  prize(from: { x: number; y: number }): void;
  sync(): void;
}

function stage(ctx: SheetContext, kind: UpgradeKind): Stage {
  const { engine } = ctx;
  const node = el('div', `uw-stage is-${kind}`);
  const pill = el('b', 'uw-level');
  pill.dataset.testid = 'detail-level';
  /** Seconds into the answer, by the clock of the art loop, and until the next one starts. */
  let since = 99;
  let wait = -1;
  let owed = false;
  let last = 0;
  let big = false;
  /** What the odds and the level take of Fortune's stage. */
  let oddsRoom = 55;
  let pillEnd = 0;
  let pillFoot = 0;

  const paintHammer = (c: Paint, time: number, w: number, h: number): void => {
    const { equippedHammer, hammerLevel } = engine.state();
    const visual = hammerVisual(hammerLevel, equippedHammer);
    const skin = wornSkin();
    const tall = Math.min(h * 0.86, w * 0.8) / (0.9 + STAND_LOW * 0.7);
    const notch = h - 9 - tall * STAND_LOW * 0.86;
    const cx = w / 2;
    drawStand(c, cx, notch, tall);
    const up = liftAt(since) * (h / 200);
    const s = tall / 160;
    if (skin) {
      setHammerForce(hammerLevel);
      // a skin is wider than the plain hammers, so it is held a little smaller, its foot in the notch
      const length = (tall - 16) * 0.45; // (the tallest wear mountains and wings)
      drawStageHammer(c, visual, { x: cx, y: notch - length * 0.24 - up, angle: 0, length, squash: 1, electric: 0 }, time);
    } else {
      // the mallet wears its bands, which are drawn for the view from the front: it stands still
      const plain = visual === 'wood';
      const sway = plain || since < ANSWER_TIME ? 0 : Math.sin(time * 1.1) * 7;
      setEarlyPower(hammerLevel);
      if (!drawStanding(c, visual, cx, notch - up, tall, sway)) {
        drawStageHammer(c, visual, { x: cx, y: notch - tall * 0.08 - up, angle: 0, length: tall * 0.62, squash: 1, electric: 0 }, time);
      } else if (plain) {
        c.save();
        c.translate(cx, notch - up - tall * (FOOT - 54 / 160));
        c.scale(s, s);
        dressMallet(c, time, hammerLevel);
        c.restore();
      }
    }
    paintHeat(c, since, cx, notch - up - tall * (skin ? 0.56 : FOOT - 54 / 160), 0, s, big);
  };

  const paintRock = (c: Paint, time: number, w: number, h: number): void => {
    // it stands in the room above the odds, clear of them and of the level in the corner
    const floor = h - oddsRoom - 6;
    const under = pillFoot + 4;
    let r = Math.min(h * 0.36, w * 0.26, (floor - 5) / ROCK_TALL);
    let cx = w / 2;
    if (cx - r * 1.05 < pillEnd + 6 && floor - r * ROCK_TALL < under) {
      const low = (floor - under) / ROCK_TALL;
      if (low > r * 0.72) r = low;
      else cx = Math.min(w - r * 1.1, pillEnd + 6 + r * 1.05);
    }
    const y = floor - r * ROCK_FOOT;
    glow(c, cx, y, r * 1.7, '#3FCB7C', 0.34);
    pedestalBase(c, cx, y + r * 0.76, r * 0.8);
    drawGeodePreview(c, engine.state().selectedTier, cx, y, r, 1, time, { rarity: 'RARE' });
    paintSeam(c, since, cx, y, r * 0.86, big);
  };

  const paintBuddy = (c: Paint, time: number, w: number, h: number): void => {
    const size = Math.min(h * 0.68, w * 0.44);
    const foot = h * 0.88;
    const { lead } = engine.view();
    glow(c, w / 2, foot - size * 0.5, size * 0.95, '#48B4F5', 0.34);
    paintLanding(c, since, w / 2, foot, size, big);
    c.save();
    c.translate(w / 2, foot - hopAt(since) * (h / 160));
    const module = lead ? buddyModule(lead) : undefined;
    if (module && buddyReady(module)) {
      c.scale(size / 100, size / 100);
      const blow = swingAt(since);
      drawBuddyModule(c, module, blow !== null && blow < 0.3 ? 'hit' : 'idle', 'idle', 1, time);
    } else {
      drawBuddy(c, {
        x: 0, y: 0, size, form: leadForm(engine), slot: 0, time, charge: 0, strikeAge: swingAt(since), pokeAge: null, cheerAge: null,
      });
    }
    c.restore();
  };

  const paint = kind === 'hammer' ? paintHammer : kind === 'luck' ? paintRock : paintBuddy;
  const art = ctx.canvas('uw-art', (c, time, w, h) => {
    since = Math.min(99, since + Math.min(0.1, Math.max(0, time - last)));
    if (wait >= 0) {
      wait -= Math.max(0, time - last);
      if (wait < 0) {
        since = 0;
        big = owed;
        owed = false;
      }
    }
    last = time;
    paint(c, time, w, h);
  }, 3);
  const odds = kind === 'luck' ? el('div', 'uw-odds') : null;
  const purse = el('span', 'uw-gems', `${gemIcon()}<b></b>`);
  const [purseIcon, purseText] = [purse.firstElementChild!, purse.lastElementChild!];
  let purseTimer = 0;
  node.append(roomPicture(ctx), art, pill, purse, ...(odds ? [odds] : []));
  // the rock makes room for the odds and the level: measured when they change, never while it is painted
  if (odds && typeof ResizeObserver === 'function') {
    const watch = new ResizeObserver(() => {
      if (!node.clientHeight) return;
      oddsRoom = node.clientHeight - odds.offsetTop;
      pillEnd = pill.offsetLeft + pill.offsetWidth;
      pillFoot = pill.offsetTop + pill.offsetHeight;
    });
    for (const n of [node, odds, pill]) watch.observe(n);
    ctx.onDrop(() => watch.disconnect());
  }
  ctx.onDrop(() => window.clearTimeout(purseTimer));

  let bars: HTMLElement[] = [];
  let numbers: HTMLElement[] = [];
  return {
    node,
    answer(isBig) {
      // quick buys are answered together (upgradeAnswer.ts does the same on the bench)
      if (wait < 0) wait = Math.max(0.24, TOGETHER_S - since);
      owed ||= isBig;
    },
    prize(from) {
      const { gems } = engine.state();
      const still = reducedMotion();
      if (still || !purse.classList.contains('is-on')) setText(purseText, formatNum(still ? gems : gems - MILESTONE_GEMS));
      purse.classList.add('is-on');
      window.clearTimeout(purseTimer);
      purseTimer = window.setTimeout(() => {
        setText(purseText, formatNum(engine.state().gems));
        purseTimer = window.setTimeout(() => purse.classList.remove('is-on'), 900);
      }, GEMS_HOME);
      // they hang low at its right side, off the thing itself and off every number
      const a = ctx.root.getBoundingClientRect();
      const b = node.getBoundingClientRect();
      const foot = odds ? node.clientHeight - odds.offsetTop + 24 : 42;
      payGems(ctx.fx, from, centreIn(ctx.root, purseIcon), purseIcon, { x: b.right - a.left - 68, y: b.bottom - a.top - foot });
    },
    sync() {
      const level = upgradeLevel(engine, kind);
      const { cap } = engine.upgradeLimit(kind);
      setText(pill, level === 0 ? 'New' : level > cap ? `Level ${level}, highest` : `Level ${level}`);
      if (!odds) return;
      const parts = oddsNow(ctx);
      if (bars.length !== parts.length) {
        odds.innerHTML = `<span class="uw-odds-bar">${parts.map((p) => `<i style="background:${p.hue}"></i>`).join('')}</span>` +
          `<span class="uw-odds-row">${parts.map((p, i) => `<b style="--rar:${p.hue}" title="${p.name}"${i ? '' : ' hidden'}></b>`).join('')}</span>`;
        bars = [...odds.querySelectorAll<HTMLElement>('i')];
        numbers = [...odds.querySelectorAll<HTMLElement>('b')];
      }
      parts.forEach((p, i) => {
        // wide enough to be seen, however rare
        bars[i]!.style.flexGrow = String(Math.max(0.018, p.share));
        const was = numbers[i]!.textContent;
        if (setText(numbers[i]!, percentText(p.share)) && was) pop(numbers[i]!, 1.25, 300);
      });
    },
  };
}

/** The chance of each kind of rock at this Fortune, and what it pays. */
function oddsNow(ctx: SheetContext): Array<{ name: string; hue: string; share: number; pay: number }> {
  const state = ctx.engine.state();
  const odds = rarityOdds(state.luckLevel, state.equippedHammer, state.fortuneStar);
  const list: Array<{ name: string; hue: string; share: number; pay: number }> = RARITIES.map((r) => ({ name: RARITY_LABEL[r], hue: RARITY_COLOR[r] as string, share: odds[r], pay: RARITY_MULT[r] }));
  if (radiantOpen(state)) {
    list.push({ name: 'Radiant', hue: RADIANT_HUE, share: RARITIES.reduce((n, r) => n + odds[r] * RADIANT_ODDS[r], 0), pay: RADIANT_PAY });
  }
  return list;
}

// ====================================================================== the next prize
interface Prize {
  key: string;
  picture(): HTMLElement;
  /** Something not seen yet: only its outline shows. */
  dark: boolean;
  words: string;
  far: string;
  /** Steps on the way there: how many there are, how many are done, and which bring gems. */
  steps: number;
  done: number;
  gemAt(i: number): boolean;
}

const icon = (html: string): HTMLElement => el('span', 'uw-pic-ico', html);
const levelsLeft = (n: number): string => (n === 1 ? '1 level to go' : `${n} levels to go`);

function nextPrize(ctx: SheetContext, kind: UpgradeKind): Prize | null {
  const { engine } = ctx;
  const s = engine.state();
  const level = upgradeLevel(engine, kind);
  const gemAt = (from: number) => (i: number): boolean => (from + i + 1) % MILESTONE_EVERY === 0;

  if (kind === 'hammer') {
    const plain = s.equippedHammer === 'standard' && !wornSkin();
    if (level < RUNE_AT) {
      const at = level < BANDS_AT ? BANDS_AT : RUNE_AT;
      const from = level < BANDS_AT ? 0 : BANDS_AT;
      return {
        key: `dress${at}`, picture: () => malletPicture(at, 'uw-pic-img'), dark: true, steps: at - from, done: level - from, gemAt: gemAt(from),
        words: `Level ${at}: ${at === BANDS_AT ? 'copper bands' : 'a glowing rune'}`, far: levelsLeft(at - level),
      };
    }
    const at = (Math.floor(level / POWER_SURGE_EVERY) + 1) * POWER_SURGE_EVERY;
    const look = HAMMER_LOOK_LEVELS.find((l) => l.level === at);
    const visual = look?.visual ?? hammerVisual(level, s.equippedHammer);
    return {
      key: `surge${at}${visual}${plain}`, picture: () => spriteImg(`hammer/${visual}`, 'uw-pic-img', hammerIcon()), dark: !!look, steps: POWER_SURGE_EVERY,
      done: level - (at - POWER_SURGE_EVERY), gemAt: gemAt(at - POWER_SURGE_EVERY),
      words: `Level ${at}: ${look ? `new hammer, ${SURGE.split(' ')[0]}` : SURGE}`, far: levelsLeft(at - level),
    };
  }

  if (kind === 'luck') {
    if (level >= LUCK_MAX) {
      const { open, stars, max, step } = engine.fortuneStars();
      if (stars >= max) return null;
      return {
        key: open ? 'stars' : 'star', picture: () => icon(starIcon()), dark: false, steps: max, done: stars, gemAt: () => false,
        words: open ? `Star ${stars + 1} of ${max}: Mythic +${Math.round(step * 100)}%` : 'Fortune stars',
        far: open ? 'More Mythic rocks, for good' : `Open at ${getTier(FORTUNE_STAR_PLACE).place}`,
      };
    }
    const at = Math.min(LUCK_MAX, nextMilestone(level));
    const from = Math.floor(level / MILESTONE_EVERY) * MILESTONE_EVERY;
    const last = at === LUCK_MAX && at % MILESTONE_EVERY !== 0;
    return {
      key: `luck${last}`, picture: () => icon(last ? starIcon() : gemIcon()), dark: false, steps: at - from, done: level - from, gemAt: gemAt(from),
      words: `Level ${at}: ${last ? 'Fortune stars' : `${MILESTONE_GEMS} gems`}`, far: levelsLeft(at - level),
    };
  }

  if (atLimit(engine, kind)) {
    const { lead } = engine.view();
    const have = (lead && s.buddies.owned[lead]?.rocks) || 0;
    const m = masteryProgress(have);
    return {
      key: `lead${lead}`, picture: () => spriteImg(leadPicture(engine), 'uw-pic-img', buddyIcon()), dark: false, steps: 5, done: m.step, gemAt: () => false,
      words: `Mastery ${m.step} of 5`,
      far: m.next === null ? `${lead ? getBuddy(lead).name : 'Buddy'} is mastered` : `${formatNum(m.have)} of ${formatNum(m.next)} rocks together`,
    };
  }
  // whichever comes first: a chip more, or the gems of every fifth level. Who comes along is decided by eggs, not here.
  let at = level + 1;
  const brings = (l: number): string => (l === 1 ? (engine.view().lead ? 'starts chipping' : 'Pip joins you') : buddyChipMax(l) > buddyChipMax(l - 1) ? 'one more chip' : l % MILESTONE_EVERY === 0 ? `${MILESTONE_GEMS} gems` : '');
  while (!brings(at)) at++;
  let from = at - 1;
  while (from > 0 && !brings(from)) from--;
  const word = brings(at);
  return {
    key: `buddy${at}${engine.view().lead}`, picture: () => (word.endsWith('gems') ? icon(gemIcon()) : spriteImg(leadPicture(engine), 'uw-pic-img', buddyIcon())),
    dark: at === 1 && !engine.view().lead, steps: at - from, done: level - from, gemAt: gemAt(from), words: `Level ${at}: ${word}`, far: levelsLeft(at - level),
  };
}

// ====================================================================== details
const rowHtml = (label: string, value: string, hue = ''): string =>
  `<li${hue ? ` style="--rar:${hue}" class="has-hue"` : ''}><span>${label}</span><b>${value}</b></li>`;

function detailsHtml(ctx: SheetContext, kind: UpgradeKind): string {
  const { engine } = ctx;
  const s = engine.state();
  const level = upgradeLevel(engine, kind);
  const list = (title: string, rows: string[]): string => `<h3>${title}</h3><ul>${rows.join('')}</ul>`;
  if (kind === 'hammer') {
    // Heavy Blow pays more for a well-aimed hit
    const heavy = s.skills.heavy ?? 0;
    const pay = (grade: 'GOOD' | 'PERFECT' | 'JACKPOT'): string => {
      const good = coinsPerCrack(engine, level);
      return `${coinIcon()}${formatNum(grade === 'GOOD' ? good : niceCoins(good * GRADE_MULT[grade] * heavyMult(heavy, grade)))}`;
    };
    const { artisanLevel, powerCredit } = s;
    const caps = POWER_CAPS.filter((c, i) => c.level > artisanLevel || (POWER_CAPS[i + 1]?.level ?? Infinity) > artisanLevel).slice(0, 4);
    return list('What a hit pays', [rowHtml('Good', pay('GOOD')), rowHtml('Perfect', pay('PERFECT')), rowHtml('Jackpot', pay('JACKPOT'))]) +
      list('Prizes', [
        rowHtml(`Every ${MILESTONE_EVERY} levels`, `${gemIcon()}${MILESTONE_GEMS}`), rowHtml(`Every ${POWER_SURGE_EVERY} levels`, SURGE),
        rowHtml('A new hammer at', HAMMER_LOOK_LEVELS.slice(1).map((l) => l.level).join(', ')),
      ]) +
      list('Highest Power', caps.map((c) => rowHtml(c.level > artisanLevel ? `From your level ${c.level}` : 'Now', Number.isFinite(c.cap) ? String(c.cap + powerCredit) : 'No limit')));
  }
  if (kind === 'luck') {
    const hidden = radiantOpen(s) ? '<p>Any rock can hold a Radiant crystal. It pays double.</p>' : '';
    return list('Chance and pay', oddsNow(ctx).map((o) => rowHtml(o.name, `${percentText(o.share)}<em>pays ×${o.pay}</em>`, o.hue))) +
      list('Prizes', [
        rowHtml(`Every ${MILESTONE_EVERY} levels`, `${gemIcon()}${MILESTONE_GEMS}`), rowHtml(`At level ${LUCK_MAX}`, 'Fortune stars'),
      ]) + `${hidden}<p>Some rocks hide a rarer crystal than they show.</p>`;
  }
  const trainer = s.skills.trainer ?? 0;
  return list('Your buddy', [
    rowHtml('Chips on a rock', String(buddyChipMax(level))), rowHtml('A chip every', level ? secondsText(chiselInterval(level, trainer)) : 'Off'),
  ]) + list('Prizes', [rowHtml(`Every ${MILESTONE_EVERY} levels`, `${gemIcon()}${MILESTONE_GEMS}`), rowHtml('More chips at', '5, 10, 15')]) +
    '<p>Buddies chip the waiting rock. Only your hit opens it.</p>';
}

// ====================================================================== the sheet
export const upgradeSheet: SheetFactory = (ctx) => {
  const { engine } = ctx;
  const kind: UpgradeKind = ctx.opts.upgrade ?? 'hammer';
  const what = kind === 'hammer' ? 'coins a hit' : kind === 'luck' ? 'better rocks' : 'pay a rock';
  let sync: (from?: number) => void = () => {};
  let bench: Stage | null = null;
  let bulk = false;
  let run = 0;
  let lastBuy = -1e9;

  const starring = (): boolean => kind === 'luck' && atLimit(engine, kind) && engine.fortuneStars().open && engine.fortuneStars().cost !== null;
  /** The level one press leads to. */
  const goal = (): number => {
    const level = upgradeLevel(engine, kind);
    if (!bulk || kind !== 'hammer') return level + 1;
    return Math.min(engine.upgradeLimit(kind).cap, (Math.floor(level / POWER_SURGE_EVERY) + 1) * POWER_SURGE_EVERY);
  };
  const price = (): number => {
    if (starring()) return engine.fortuneStars().cost!;
    const level = upgradeLevel(engine, kind);
    return bulk && kind === 'hammer' ? priceTo(goal(), level, engine.state().powerCredit) : engine.costs()[kind];
  };

  // where one level does not move the number, the next great step is what the player buys, if the purse has it
  const levelNow = upgradeLevel(engine, kind);
  if (kind === 'hammer' && levelNow >= BULK_FROM && growsAt(engine, levelNow) > levelNow + 1) {
    bulk = true;
    if (engine.state().coins < price()) bulk = false;
  }

  /** One level. False ends a held button: too poor, at the top, or a prize worth looking at. */
  const buyOne = (): boolean => {
    const node = ctx.find('detail-buy');
    const level = upgradeLevel(engine, kind);
    const star = starring();
    if (atLimit(engine, kind) && !star) return false;
    if (engine.state().coins < (star ? engine.fortuneStars().cost! : engine.costs()[kind])) {
      if (node) ctx.denied(node);
      return false;
    }
    const ok = star ? engine.buyFortuneStar() : kind === 'hammer' ? engine.buyHammer() : kind === 'luck' ? engine.buyLuck() : engine.buyChisel();
    if (!ok) return false;
    const now = performance.now();
    const quick = now - lastBuy < 400;
    lastBuy = now;
    const wallet = ctx.page.el.querySelector('.wallet .ico');
    if (node && wallet) payCoins(ctx.fx, centreIn(ctx.root, wallet), centreIn(ctx.root, node), quick);
    const prize = !star && (level + 1) % MILESTONE_EVERY === 0;
    if (prize) {
      const gem = ctx.page.body.querySelector('.uw-steps .is-next-gem') ?? ctx.page.body.querySelector('.uw-next');
      // behind the open details there is nothing to see
      if (gem && !gem.closest('.is-behind')) bench?.prize(centreIn(ctx.root, gem));
    }
    sync(level);
    bench?.answer(prize);
    return !atLimit(engine, kind) && !prize;
  };

  const press = (): boolean => {
    if (run) return false;
    if (!bulk) return buyOne();
    const to = goal();
    if (engine.state().coins < price()) {
      const node = ctx.find('detail-buy');
      if (node) ctx.denied(node);
      return false;
    }
    const step = (): void => {
      run = 0;
      if (upgradeLevel(engine, kind) >= to || !ctx.page.el.isConnected) return sync(-1);
      buyOne();
      run = window.setTimeout(step, BULK_STEP_MS);
    };
    step();
    return false;
  };

  return {
    title: UPGRADE_INFO[kind].name,
    icon: UPGRADE_LOOK[kind].icon(),
    currency: 'coins',
    signature() {
      const s = engine.state();
      return [s.hammerLevel, s.luckLevel, s.chiselLevel, s.fortuneStar, s.equippedHammer, s.selectedTier, s.artisanLevel, engine.view().lead, Math.floor(s.coins)].join('|');
    },
    patch: () => sync(),
    render(root) {
      root.classList.add('uw-body');
      if (kind === 'hammer') ctx.onDrop(setUp(hammerVisual(engine.state().hammerLevel, engine.state().equippedHammer)));
      else ctx.onDrop(setUp('magnet')); // the room alone
      const show = (bench = stage(ctx, kind));
      const front = el('div', 'uw-front');
      const line = el('p', 'uw-line', `<span class="uw-now roll"></span>${toIcon('uw-to')}<span class="uw-then roll"></span><small></small>`);
      const [nowNode, thenNode] = [line.querySelector('.uw-now')!, line.querySelector('.uw-then')!];
      const unit = line.querySelector('small')!;
      const next = el('div', 'uw-next', '<i class="uw-pic"></i><div><b></b><small></small></div><span class="uw-steps"></span>');
      const nextPic = next.querySelector('.uw-pic')!;
      const steps = next.querySelector('.uw-steps')!;
      front.append(show.node, line, next);

      const back = el('div', 'uw-back');
      back.dataset.scroll = '';
      back.hidden = true;

      const foot = el('div', 'uw-foot');
      const buy = kitButton({ kind: 'go', label: 'Upgrade', price: '<i></i>', note: ' ', testid: 'detail-buy' });
      buy.classList.add('uw-buy-btn');
      holdToBuy(buy, press);
      const state = el('div', 'uw-state');
      const more = el('div', 'uw-more');
      const amount = el('div', 'uw-amount');
      amount.setAttribute('role', 'group');
      amount.setAttribute('aria-label', 'Levels a press buys');
      const picks = [false, true].map((many) => {
        const b = el('button', 'uw-pick', '', many ? 'bulk-surge' : 'bulk-one');
        b.type = 'button';
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          bulk = many;
          ctx.sound.ui('tap');
          sync(-1);
        });
        return b;
      });
      amount.append(...picks);
      const details = kitButton({ kind: 'quiet', label: 'Details', testid: 'detail-more', onClick: () => {
        const open = back.hidden;
        if (open) back.innerHTML = detailsHtml(ctx, kind);
        back.hidden = !open;
        setClass(front, 'is-behind', open);
        front.inert = open;
        back.scrollTop = 0;
        setText(details.querySelector('b')!, open ? 'Back' : 'Details');
        ctx.sound.ui(open ? 'open' : 'close');
        if (open) animate(back, [{ transform: 'translateY(20px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
      } });
      more.append(amount, details);
      // the way to everybody: who comes along, how the next one is met
      if (kind === 'chisel' && Object.keys(engine.state().buddies.owned).length) {
        more.append(kitButton({ kind: 'quiet', label: 'All buddies', testid: 'all-buddies', onClick: () => ctx.open('buddies') }));
      }
      foot.append(buy, state, more);
      root.append(front, back, foot);

      let prizeKey = '';
      let shown = '';
      /** `from`: the level the thing had until a moment ago, when it was bought right here. -1: only look again. */
      sync = (from) => {
        const level = upgradeLevel(engine, kind);
        const star = starring();
        const max = atLimit(engine, kind) && !star;
        const cost = price();
        const { coins, fortuneStar, equippedHammer, selectedTier } = engine.state();
        const can = coins >= cost;
        const key = [level, fortuneStar, cost, can, bulk, run, equippedHammer, selectedTier, engine.view().lead, wornSkin(), engine.upgradeLimit(kind).cap, can ? 0 : coins].join('|');
        if (key === shown) return;
        shown = key;
        const bought = from !== undefined && from >= 0 && from !== level;
        show.sync();

        // now and then
        const top = atLimit(engine, kind);
        const text = worthText(engine, kind, level);
        nowNode.innerHTML = rollHtml(bought ? worthText(engine, kind, from) : text, text);
        const to = bulk ? goal() : level + 1;
        // a level too small to move the number is told with the one that does (growsAt)
        const grows = kind === 'hammer' && !bulk && !top ? growsAt(engine, level) : to;
        const after = top ? '' : worthText(engine, kind, grows);
        thenNode.innerHTML = rollHtml(bought && after ? worthText(engine, kind, Math.min(to, from + 1)) : after, after);
        setClass(line, 'is-top', top);
        setClass(line, 'is-long', text.length + after.length > 13);
        const says = grows > to ? `at level ${grows}` : what;
        setText(unit, says);
        line.setAttribute('aria-label', top ? `${text} ${what}` : `${text} now, ${after} next, ${says}`);

        // the next prize and the way to it
        const prize = nextPrize(ctx, kind);
        next.hidden = !prize;
        if (prize) {
          if (prize.key !== prizeKey) {
            prizeKey = prize.key;
            nextPic.replaceChildren(prize.picture());
            setClass(nextPic, 'is-dark', prize.dark);
            if (bought) pop(nextPic, 1.15, 360);
          }
          setText(next.querySelector('b')!, prize.words);
          // Fortune has its odds to read: there the steps alone say how far it is
          setText(next.querySelector('small')!, kind === 'luck' && prize.key !== 'star' ? '' : prize.far);
          if (steps.childElementCount !== prize.steps) steps.innerHTML = '<i></i>'.repeat(prize.steps);
          let first = true;
          [...steps.children].forEach((n, i) => {
            const on = i < prize.done;
            const fresh = bought && on && !n.classList.contains('on');
            setClass(n, 'on', on);
            const gem = prize.gemAt(i);
            if (gem !== !!n.firstElementChild) n.innerHTML = gem ? gemIcon() : '';
            setClass(n, 'is-next-gem', gem && !on && first);
            if (gem && !on) first = false;
            if (fresh) animate(n, [{ transform: 'none' }, { transform: 'scaleY(1.9)', offset: 0.35 }, { transform: 'none' }], { duration: 260, delay: 100, easing: 'ease-out' });
          });
        }

        // the one button, or the plain words that stand where it was
        buy.hidden = max;
        state.hidden = !max;
        if (max) {
          const { nextCapLevel } = engine.upgradeLimit(kind);
          const words = nextCapLevel === null ? 'Highest level' : `Highest level until you are level ${nextCapLevel}`;
          if (state.textContent !== words) state.replaceChildren(stateLine(words));
        } else {
          setClass(buy, 'kb-go', can);
          setClass(buy, 'kb-later', !can);
          setText(buy.querySelector('b')!, star ? 'Add a star' : level === 0 && !engine.view().lead ? 'Hire Pip' : bulk ? `To level ${to}` : 'Upgrade');
          buy.querySelector('.kb-price')!.innerHTML = `${coinIcon()}${formatNum(cost)}`;
          const note = buy.querySelector('small')!;
          note.hidden = can;
          setText(note, can ? '' : `${formatNum(cost - coins)} short`);
          buy.setAttribute('aria-label', `${star ? 'Add a Fortune star' : `Upgrade ${UPGRADE_INFO[kind].name}`} for ${formatNum(cost)} coins, ${gainText(engine, kind, level, star ? level : to)}`);
        }
        const many = kind === 'hammer' && level >= BULK_FROM && !max;
        amount.hidden = !many;
        if (!many) bulk = false;
        else {
          const surgeAt = Math.min(engine.upgradeLimit(kind).cap, (Math.floor(level / POWER_SURGE_EVERY) + 1) * POWER_SURGE_EVERY);
          setText(picks[0]!, '1');
          setText(picks[1]!, `to ${surgeAt}`);
          picks.forEach((b, i) => {
            setClass(b, 'is-on', !!i === bulk);
            b.setAttribute('aria-pressed', String(!!i === bulk));
          });
        }
        if (!back.hidden) back.innerHTML = detailsHtml(ctx, kind);
      };
      sync();
    },
  };
};
