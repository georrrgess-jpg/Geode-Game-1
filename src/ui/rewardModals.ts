/** The reward sequences: opening a geode chest, the seven-day gift calendar and claimed level rewards. */
import { dailyRewards, rewardLabel } from '../data/rewards';
import { rewardCoins } from '../game/balance';
import { preloadSprites } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { Reward } from '../shared/types';
import { spriteImg } from './art';
import { animate, burst, button as press, centreIn, el, flyIcons, reducedMotion, type UiContext } from './dom';
import { rewardFrame, type RewardFrame } from './frame';
import { checkIcon, coinIcon, crossIcon, gemIcon } from './icons';
import { button, stateLine } from './kit';
import { type Grand, grandeur, type Light, worthOf } from './prizeStage';
import {
  CHEST_AJAR, CHEST_DROP, CHEST_KNOCKS, CHEST_OPEN, GIFT_WIND, paintChestScene, paintGiftScene, paintHonourScene, STAMP_AT,
  type Zone,
} from './rewardScene';
import { mergeRewards, powerCredit, rankAt, rankSprite, unlocksAt } from './sheetRoad';
import { rewardTile } from './text';
import './rewards.css';

export interface RewardModals {
  readonly active: boolean;
  /** True while a sequence is still holding back the coin and gem counters. */
  readonly holding: boolean;
  chest(): void;
  daily(): void;
  /** Show rewards that were just granted (a level reward). */
  granted(title: string, rewards: Reward[]): void;
  close(): void;
}

export interface WalletTargets {
  coins(): Element;
  gems(): Element;
}

/** Seconds between one prize leaping out and the next. */
const CARD_STEP = 0.3;
/** A tap that hurries must not also collect: the button takes taps from anywhere only after this. */
const ANYWHERE_MS = 420;
/** A great prize is called out on the plaque itself. */
const CHEERS = ['', '', 'Great prize!', 'Superb prize!'] as const;
/** What is left of a sequence plays out in this long once the player taps. */
const HURRY_MS = 260;
/** Seconds from the lid going to the first prize leaping out. */
const LEAP_AT = 0.45;
/** The scenes are soft, large pictures: this is sharp enough and much cheaper than full density. */
const SCENE_DPR = 1.25;

interface Purse {
  coins: number;
  gems: number;
}

/** One moment of a sequence that is still to come. */
interface Beat {
  at: number;
  id: number;
  fn: () => void;
}

interface Wallet {
  node: HTMLElement;
  /** Send what was won from the prize tiles into the counters. */
  take(tiles: HTMLElement[], rewards: Reward[]): void;
}

// (the modals carry a purse of their own, so the HUD's counters are no longer flown to)
export function createRewardModals(layer: HTMLElement, fxLayer: HTMLElement, ui: UiContext, _targets: WalletTargets): RewardModals {
  const { engine, sound } = ui;
  let node: HTMLElement | null = null;
  let frame: RewardFrame | null = null;
  let stops: Array<() => void> = [];
  let beats: Beat[] = [];
  let holding = false;

  const arm = (beat: Beat, ms: number): void => {
    beat.at = performance.now() + ms;
    beat.id = window.setTimeout(() => {
      beats = beats.filter((b) => b !== beat);
      beat.fn();
    }, ms);
  };
  const later = (ms: number, fn: () => void): void => {
    const beat: Beat = { at: 0, id: 0, fn };
    beats.push(beat);
    arm(beat, ms);
  };
  const clearTimers = (): void => {
    beats.forEach((b) => window.clearTimeout(b.id));
    beats = [];
  };
  /** Nobody waits for a show: everything still to come plays, in order, in a quarter of a second. */
  const hurry = (): void => {
    const now = performance.now();
    const last = beats.reduce((m, b) => Math.max(m, b.at - now), 0);
    if (last <= HURRY_MS) return;
    for (const b of beats) {
      window.clearTimeout(b.id);
      arm(b, Math.max(0, b.at - now) * (HURRY_MS / last));
    }
  };

  const close = (): void => {
    if (!node) return;
    const leaving = frame;
    const old = stops;
    node = frame = null;
    stops = [];
    holding = false;
    clearTimers();
    void leaving?.close().then(() => old.forEach((f) => f()));
    ui.lock('reward', false);
  };

  /** The frame of a sequence, with the purse on top; the stage takes the picture row. */
  const shell = (cls: string, testid: string, title: string, purse: HTMLElement): { f: RewardFrame; stage: HTMLElement } => {
    close();
    const stage = el('div', 'rw-zone');
    const f = rewardFrame({ title, picture: stage, cls: `rw-modal ${cls}`, testid });
    f.head.prepend(purse);
    f.el.appendChild(el('i', 'rw-flash'));
    node = f.el;
    frame = f;
    layer.appendChild(f.el);
    later(260, () => f.el.classList.add('is-covering'));
    ui.lock('reward', true);
    return { f, stage };
  };

  /**
   * The painted stage that fills the modal. `on` is the empty box in the layout where the thing on
   * show stands; the picture follows it (eased, so a change of layout reads as a camera move).
   */
  const scene = (
    n: HTMLElement, on: HTMLElement,
    paint: (ctx: CanvasRenderingContext2D, w: number, h: number, zone: Zone, age: number) => void,
  ): void => {
    const canvas = el('canvas', 'rw-scene');
    canvas.setAttribute('aria-hidden', 'true');
    // every scene paints edge to edge: an opaque canvas is much cheaper to lay over the game
    canvas.getContext('2d', { alpha: false });
    n.prepend(canvas);
    let zone: Zone | null = null;
    stops.push(ui.art.add(canvas, (ctx, _time, w, h, age) => {
      const c = centreIn(n, on);
      const want = { x: c.x - on.offsetWidth / 2, y: c.y - on.offsetHeight / 2, w: on.offsetWidth, h: on.offsetHeight };
      if (!zone) zone = want;
      else {
        zone.x += (want.x - zone.x) * 0.16;
        zone.y += (want.y - zone.y) * 0.16;
        zone.w += (want.w - zone.w) * 0.16;
        zone.h += (want.h - zone.h) * 0.16;
      }
      paint(ctx, w, h, zone, age);
    }, SCENE_DPR));
  };

  /** Count a figure up to `to`; `end` is what it reads when it gets there. */
  const roll = (node: HTMLElement, from: number, to: number, ms: number, end = formatNum(to), sign = ''): void => {
    if (reducedMotion() || Math.abs(to - from) < 1) {
      node.textContent = end;
      return;
    }
    const start = performance.now();
    let frame = 0;
    const step = (): void => {
      const k = Math.min(1, (performance.now() - start) / ms);
      node.textContent = k < 1 ? sign + formatNum(Math.floor(from + (to - from) * (1 - Math.pow(1 - k, 3)))) : end;
      if (k < 1) frame = requestAnimationFrame(step);
    };
    step();
    stops.push(() => cancelAnimationFrame(frame));
  };

  /** The modal covers the HUD, so it carries its own purse for the prizes to fly into. */
  const wallet = (before: Purse): Wallet => {
    const box = el('div', 'rw-wallet');
    const chip = (icon: string, value: number): { node: HTMLElement; figure: HTMLElement } => {
      const node = el('span', 'rw-chip');
      const figure = el('b', '', formatNum(value));
      node.append(el('i', '', icon), figure);
      box.appendChild(node);
      return { node, figure };
    };
    const coins = chip(coinIcon(), before.coins);
    const gems = chip(gemIcon(), before.gems);
    const take = (tiles: HTMLElement[], rewards: Reward[]): void => {
      const now = engine.state();
      rewards.forEach((r, i) => {
        const tile = tiles[i];
        if (!tile) return;
        const from = centreIn(ui.root, tile);
        const to = r.kind === 'coins' ? coins : r.kind === 'gems' ? gems : null;
        if (to) flyIcons(fxLayer, from, centreIn(ui.root, to.node), r.kind === 'coins' ? coinIcon() : gemIcon(), 12);
        // the tile itself follows its contents out
        const at = centreIn(ui.root, to ? to.node : box);
        if (!reducedMotion()) {
          animate(tile, [
            { transform: 'none', opacity: 1 },
            { transform: 'translate(0, 10px) scale(1.12)', opacity: 1, offset: 0.25 },
            { transform: `translate(${at.x - from.x}px, ${at.y - from.y}px) scale(0.12)`, opacity: 0 },
          ], { duration: 460, delay: i * 50, easing: 'cubic-bezier(.5,0,.75,.6)', fill: 'forwards' });
        }
      });
      later(reducedMotion() ? 0 : 420, () => {
        sound.ui('reward');
        for (const [c, from, to] of [[coins, before.coins, now.coins], [gems, before.gems, now.gems]] as const) {
          if (to === from) continue;
          roll(c.figure, from, to, 480);
          animate(c.node, [{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 420 });
        }
      });
    };
    return { node: box, take };
  };

  /** A prize, shown as a jewelled tile. */
  const prizeTile = (r: Reward, tier: number): HTMLElement => {
    const t = rewardTile(r, tier);
    const tile = el('div', `rw-tile is-${r.kind} is-g${worthOf(r)}`);
    tile.style.setProperty('--hue', t.hue);
    tile.setAttribute('role', 'img');
    tile.setAttribute('aria-label', t.label);
    const art = el('span', 'rw-tile-art');
    art.appendChild(r.kind === 'chest' ? spriteImg('chest/closed', 'rw-tile-img', t.icon) : el('span', 'rw-tile-img', t.icon));
    const figure = r.kind === 'boost' || r.kind === 'fever' ? '2×' : r.kind === 'chest' ? `${r.amount}`
      : r.kind === 'power' || r.kind === 'fortune' || r.kind === 'buddy' ? `+${r.amount}` : r.kind === 'hammer' || r.kind === 'workshop' || r.kind === 'skin' || r.kind === 'egg' ? 'New'
        : r.kind === 'keys' ? `${r.amount}` : r.kind === 'forge' ? '+1' : t.short;
    const word = r.kind === 'boost' ? `${r.amount} cracks` : r.kind === 'chest' ? (r.amount === 1 ? 'chest' : 'chests')
      : r.kind === 'workshop' ? 'room' : r.kind === 'egg' && r.epic ? 'epic egg' : r.kind === 'forge' ? 'forge step' : r.kind;
    art.appendChild(el('i', 'rw-tile-burst'));
    tile.append(el('i', 'rw-tile-flare'), art, el('b', figure.length > 5 ? 'is-long' : '', figure), el('small', '', word));
    return tile;
  };

  /** The figure on a tile runs up from nothing as it lands. */
  const countUp = (tile: HTMLElement, r: Reward, tier: number): void => {
    const figure = tile.querySelector<HTMLElement>('b');
    const end = figure?.textContent ?? '';
    const sign = end.startsWith('+') ? '+' : '';
    const to = r.kind === 'coins' ? rewardCoins(r.amount, tier) : /^\+?\d+$/.test(end) ? Number(end.replace('+', '')) : 0;
    if (figure && to > 2) roll(figure, to * 0.1, to, 460, end, sign);
  };

  /** Put a row (or grid) of prize tiles into `list`. */
  const prizeList = (rewards: Reward[], tier: number): { list: HTMLElement; tiles: HTMLElement[] } => {
    const list = el('div', `rw-prizes${rewards.length > 3 ? ' is-many' : ''}${rewards.length > 12 ? ' is-huge' : ''}`);
    const tiles = rewards.map((r) => prizeTile(r, tier));
    list.append(...tiles);
    return { list, tiles };
  };

  /**
   * Each tile leaps out of `from`, arcs above its place and lands with weight: the light of the
   * stage goes over to its colour and its figure runs up. Returns when the last has landed (ms).
   */
  const leap = (
    tiles: HTMLElement[], rewards: Reward[], tier: number, from: () => { x: number; y: number }, start: number,
    landed: (hue: string) => void,
  ): number => {
    const gap = Math.min(CARD_STEP, 1.4 / Math.max(1, tiles.length));
    tiles.forEach((tile, i) => {
      const at = (start + i * gap) * 1000;
      if (!reducedMotion()) tile.style.opacity = '0';
      later(at, () => {
        tile.style.opacity = '';
        if (!reducedMotion()) {
          const o = from();
          const c = centreIn(ui.root, tile);
          const dx = o.x - c.x;
          const dy = o.y - c.y;
          animate(tile, [
            { transform: `translate(${dx}px, ${dy}px) scale(0.15) rotate(${(i % 2 ? 1 : -1) * 40}deg)`, opacity: 0.6 },
            { transform: `translate(${dx * 0.3}px, -38px) scale(1.18) rotate(${(i % 2 ? -1 : 1) * 6}deg)`, opacity: 1, offset: 0.55 },
            { transform: 'translate(0, 6px) scale(1.06, 0.92)', offset: 0.82 },
            { transform: 'none' },
          ], { duration: 480, easing: 'cubic-bezier(.3,.6,.4,1)' });
        }
        sound.ui('reward');
      });
      later(at + 300, () => {
        const c = centreIn(ui.root, tile);
        const hue = rewardTile(rewards[i]!, tier).hue;
        const great = worthOf(rewards[i]!);
        burst(fxLayer, c.x, c.y, [hue, '#FFF4DC', '#FFD23F'], 16 + great * 8, 88 + great * 22);
        tile.classList.add('is-landed');
        countUp(tile, rewards[i]!, tier);
        landed(hue);
      });
    });
    return (start + tiles.length * gap) * 1000 + 420;
  };

  /** The Collect button, once every prize is down. Then a tap anywhere counts as pressing it. */
  const collectButton = (n: HTMLElement, actions: HTMLElement, id: string, tiles: HTMLElement[], rewards: Reward[], bank: Wallet): void => {
    const ok = button({ kind: 'claim', label: rewards.length > 3 ? 'Collect all' : 'Collect', testid: id, onClick: () => {
      if (ok.disabled) return;
      ok.disabled = true;
      sound.ui('claim');
      n.classList.add('is-taken');
      bank.take(tiles, rewards);
      later(reducedMotion() ? 0 : 900, close);
    } });
    // its room was kept from the start, so nothing moves when it comes
    actions.replaceChildren(ok);
    animate(ok, [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'scale(1.03)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)' }], { duration: 240 });
    ok.focus({ preventScroll: true });
    const since = performance.now();
    n.addEventListener('click', () => {
      if (!ok.disabled && performance.now() - since > ANYWHERE_MS) ok.click();
    });
  };

  /** The plaque turns over and calls out a great prize; an everyday one keeps its title. */
  const cheer = (plaque: HTMLElement, grand: Grand): void => {
    const word = CHEERS[grand];
    if (!word) return;
    plaque.textContent = word;
    plaque.classList.add('is-cheer');
  };

  const turnLight = (light: Light, hue: string, age: number): void => {
    light.from = light.to;
    light.to = hue;
    light.at = age;
  };

  const chest = (): void => {
    if (engine.chest().ready <= 0) return;
    void preloadSprites('chest/', 'icon/coin', 'icon/gem');
    const purse = { coins: engine.state().coins, gems: engine.state().gems };
    const bank = wallet(purse);
    const { f, stage } = shell('chest-modal', 'chest-modal', 'Geode chest', bank.node);
    const n = f.el;
    const { actions } = f;
    const title = f.head.querySelector<HTMLElement>('.rf-title')!;
    const hint = el('p', 'rw-hint', 'Tap to open it');
    actions.appendChild(hint);
    let age = 0;
    let openedAt = -1;
    let grand: Grand = 0;
    const light: Light = { from: '#FFD24A', to: '#FFD24A', at: 0 };
    scene(n, stage, (ctx, w, h, zone, a) => {
      age = a;
      paintChestScene(ctx, w, h, zone, { age: a, since: openedAt >= 0 ? a - openedAt : -1, calm: reducedMotion(), grand, light });
    });
    const open = (): void => {
      if (node !== n) return;
      if (openedAt >= 0) {
        hurry();
        return;
      }
      holding = true;
      const got = engine.openChest();
      if (!got) {
        close();
        return;
      }
      // two lots of gems are one prize
      const rewards = mergeRewards(got);
      const tier = engine.state().selectedTier;
      openedAt = age;
      grand = grandeur(rewards);
      // the knocks still to come belong to a closed chest
      clearTimers();
      later(0, () => n.classList.add('is-covering'));
      n.classList.add('is-open', `is-grand-${grand}`);
      sound.ui('chestOpen');
      hint.textContent = '';
      const { list, tiles } = prizeList(rewards, tier);
      // the foot stays low while the chest bursts, and comes up with the first prize
      later(LEAP_AT * 1000, () => {
        const low = f.foot.offsetHeight;
        f.foot.insertBefore(list, actions);
        f.fit();
        animate(f.foot, [{ transform: `translateY(${f.foot.offsetHeight - low}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.3,1)' });
      });
      const mouth = (): { x: number; y: number } => {
        const c = centreIn(ui.root, stage);
        return { x: c.x, y: c.y };
      };
      const done = leap(tiles, rewards, tier, mouth, LEAP_AT, (hue) => turnLight(light, hue, age));
      const at = mouth();
      burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#FF8A4C', '#2FE6C8'], 46, 170 + grand * 30);
      later(140, () => burst(fxLayer, at.x, at.y - 40, ['#FF6AD5', '#B78CFF', '#FFFFFF'], 30, 140));
      later(520, () => cheer(title, grand));
      later(done, () => collectButton(n, actions, 'chest-claim', tiles, rewards, bank));
    };
    n.addEventListener('click', open);
    later(CHEST_DROP * 1000, () => sound.ui('chestShake'));
    later(CHEST_KNOCKS[1] * 1000, () => sound.ui('chestShake'));
    later(CHEST_AJAR * 1000, () => {
      n.classList.add('is-ajar');
      sound.ui('chestShake');
    });
    later(CHEST_OPEN * 1000, open);
  };

  const granted = (title: string, got: Reward[]): void => {
    holding = true;
    const rewards = mergeRewards(got);
    const tier = engine.state().selectedTier;
    void preloadSprites('icon/trophy', 'icon/star', 'icon/coin', 'icon/gem');
    const grand = grandeur(rewards);
    // one level: its number is struck on the badge, and what it opens is dealt as cards
    const level = Number(/^Level (\d+)/.exec(title)?.[1] ?? 0) || null;
    const opens = level ? unlocksAt(level, powerCredit(engine)) : [];
    // the rewards are already in the purse: show it as it was before them
    const now = engine.state();
    const before = {
      coins: Math.max(0, now.coins - rewards.reduce((s, r) => s + (r.kind === 'coins' ? rewardCoins(r.amount, tier) : 0), 0)),
      gems: Math.max(0, now.gems - rewards.reduce((s, r) => s + (r.kind === 'gems' ? r.amount : 0), 0)),
    };
    const bank = wallet(before);
    const { f, stage } = shell(`granted-modal is-open is-grand-${grand}`, 'reveal', title, bank.node);
    const n = f.el;
    const { actions } = f;
    const { list, tiles } = prizeList(rewards, tier);
    const cards = opens.map((u) => el('span', 'rw-unlock', `<i>${u.icon}</i><b>${u.text}</b>`));
    // what does not lie in the hand: an egg is in the nest, and a thing that is still being made comes by itself
    const eggs = got.filter((r) => r.kind === 'egg').length;
    const notes = [
      ...(eggs ? [eggs > 1 ? `${eggs} eggs are in your nest` : 'An egg is in your nest'] : []),
      ...got.flatMap((r) => (r.follows ? [`${r.follows} follows later, free`] : [])),
    ];
    f.foot.insertBefore(list, actions);
    if (cards.length) {
      const row = el('div', 'rw-unlocks');
      row.append(el('small', '', 'Now open'), ...cards);
      f.foot.insertBefore(row, actions);
    }
    if (notes.length) f.foot.insertBefore(el('p', 'rw-notes', notes.join('<br>')), actions);
    actions.appendChild(el('p', 'rw-hint'));
    f.fit();
    let age = 0;
    const rank = rankAt(level ?? engine.state().artisanLevel);
    const light: Light = { from: rank.hue, to: rank.hue, at: 0 };
    const badge = rankSprite(level ?? 1);
    void preloadSprites(badge);
    scene(n, stage, (ctx, w, h, zone, a) => {
      age = a;
      paintHonourScene(ctx, w, h, zone, { age: a, calm: reducedMotion(), level, badge, hue: rank.hue, grand, light });
    });
    sound.ui('chestShake');
    later(STAMP_AT * 1000, () => {
      n.classList.add('is-struck');
      sound.ui('chestOpen');
      const at = centreIn(ui.root, stage);
      burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#FF6AD5', '#2FE6C8'], 34, 130 + grand * 26);
    });
    const down = leap(tiles, rewards, tier, () => centreIn(ui.root, stage), STAMP_AT + 0.24, (hue) => turnLight(light, hue, age));
    const done = down + cards.length * 110;
    cards.forEach((c, i) => later(down - 160 + i * 110, () => {
      c.classList.add('is-in');
      sound.ui('tick');
    }));
    n.addEventListener('click', hurry);
    later(done, () => collectButton(n, actions, 'reveal-continue', tiles, rewards, bank));
  };

  const daily = (): void => {
    const info = engine.daily();
    const tier = engine.state().selectedTier;
    void preloadSprites('gift/', 'icon/coin', 'icon/gem');
    const purse = { coins: engine.state().coins, gems: engine.state().gems };
    const bank = wallet(purse);
    const { f, stage } = shell('daily-modal', 'daily-modal', 'Daily gift', bank.node);
    const n = f.el;
    const title = f.head.querySelector<HTMLElement>('.rf-title')!;
    const x = press('rw-close close-btn', `<span>${crossIcon()}</span>`, 'daily-close', close);
    x.setAttribute('aria-label', 'Close');
    const sub = el('p', 'rf-line rw-sub', `Day ${info.day} of 7. Missed days never reset it.`);

    // what is inside stays a secret until it is claimed
    const todays = dailyRewards(info.claimable ? info.day : (info.day % 7) + 1, tier);
    const prize = el('div', 'rw-prize');
    const { list, tiles } = prizeList(todays, tier);
    if (info.claimable) tiles.forEach((t) => t.classList.add('is-hidden'));
    else {
      prize.appendChild(el('small', 'rw-next', 'Tomorrow'));
      list.classList.add('is-preview');
    }
    prize.appendChild(list);

    // the week as a trail of seven stops
    const week = el('ol', 'rw-week');
    for (let day = 1; day <= 7; day++) {
      const got = day < info.day || (day === info.day && !info.claimable);
      const today = day === info.day && info.claimable;
      const li = el('li', `rw-day${got ? ' is-got' : ''}${today ? ' is-today' : ''}${day === 7 ? ' is-grand' : ''}`);
      const rewards = dailyRewards(day, tier);
      const main = rewards[rewards.length - 1]!;
      const tile = rewardTile(main, tier);
      const short = day === 7 ? 'Grand' : main.kind === 'power' ? `+${main.amount}` : main.kind === 'boost' ? '2×' : tile.short;
      const node_ = el('span', 'rw-node');
      node_.appendChild(main.kind === 'chest' ? spriteImg('chest/closed', 'rw-node-art', tile.icon) : el('span', 'rw-node-art', tile.icon));
      node_.appendChild(el('i', 'rw-stamp', checkIcon()));
      li.append(el('small', '', today ? 'Today' : `Day ${day}`), node_, el('b', '', short));
      li.setAttribute('aria-label', `Day ${day}: ${rewards.map(rewardLabel).join(' and ')}${got ? ', claimed' : ''}`);
      week.appendChild(li);
    }

    let age = 0;
    let openedAt = -1;
    const grand = grandeur(todays);
    const light: Light = { from: '#FFD24A', to: '#FFD24A', at: 0 };
    n.classList.add(`is-grand-${grand}`);

    const claim = button({
      kind: 'claim',
      label: 'Claim today',
      testid: 'daily-claim',
      onClick: () => {
        if (claim.disabled) return;
        holding = true;
        const rewards = engine.claimDaily();
        if (!rewards) {
          holding = false;
          close();
          return;
        }
        claim.disabled = true;
        claim.style.opacity = '0';
        openedAt = age;
        n.classList.add('is-open');
        sound.ui('chestShake');
        const wind = reducedMotion() ? 0 : GIFT_WIND * 1000;
        const mouth = (): { x: number; y: number } => {
          const c = centreIn(ui.root, stage);
          return { x: c.x, y: c.y };
        };
        later(wind, () => {
          n.classList.add('is-burst');
          sound.ui('chestOpen');
          const at = mouth();
          burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#FF6AD5', '#2FE6C8'], 44, 180);
          cheer(title, grand);
          week.querySelector<HTMLElement>('.is-today')?.classList.add('is-got', 'just-got');
          tiles.forEach((t) => t.classList.remove('is-hidden'));
          leap(tiles, todays, tier, mouth, 0.12, (hue) => turnLight(light, hue, age));
        });
        later(wind + 1900, () => {
          bank.take(tiles, rewards);
          later(900, close);
        });
        window.setTimeout(() => n.addEventListener('click', hurry), 0);
      },
    });
    f.actions.append(info.claimable ? claim : Object.assign(stateLine('Collected, next gift tomorrow'), { className: 'kit-state rw-done' }));
    f.foot.prepend(sub, prize, week);
    n.append(x);
    f.fit();
    scene(n, stage, (ctx, w, h, zone, a) => {
      age = a;
      paintGiftScene(ctx, w, h, zone, {
        age: a, since: openedAt >= 0 ? a - openedAt : -1, ready: info.claimable, calm: reducedMotion(), grand, light,
      });
    });
    sound.ui('open');
  };

  return {
    chest,
    daily,
    granted,
    close,
    get active() {
      return node !== null;
    },
    get holding() {
      return holding;
    },
  };
}
