/** The reward sequences: opening a geode chest, the seven-day gift calendar and claimed level rewards. */
import { dailyRewards, rewardLabel } from '../data/rewards';
import { rewardCoins } from '../game/balance';
import { preloadSprites } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { Reward } from '../shared/types';
import { spriteImg } from './art';
import { animate, burst, button, centreIn, el, flyIcons, reducedMotion, type UiContext } from './dom';
import { checkIcon, closeIcon, coinIcon, gemIcon } from './icons';
import './kit';
import {
  CHEST_AJAR, CHEST_DROP, CHEST_KNOCKS, CHEST_OPEN, GIFT_WIND, paintChestScene, paintGiftScene, paintHonourScene,
  type Zone,
} from './rewardScene';
import { mergeRewards } from './sheetRoad';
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
/** The scenes are soft, large pictures: this is sharp enough and much cheaper than full density. */
const SCENE_DPR = 1.25;

interface Purse {
  coins: number;
  gems: number;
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
  let stops: Array<() => void> = [];
  let timers: number[] = [];
  let holding = false;

  const later = (ms: number, fn: () => void): void => {
    timers.push(window.setTimeout(fn, ms));
  };
  const clearTimers = (): void => {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
  };

  const close = (): void => {
    if (!node) return;
    const leaving = node;
    const old = stops;
    node = null;
    stops = [];
    holding = false;
    clearTimers();
    leaving.removeAttribute('data-testid');
    leaving.querySelectorAll('[data-testid]').forEach((n) => n.removeAttribute('data-testid'));
    leaving.classList.add('leaving');
    window.setTimeout(() => {
      old.forEach((f) => f());
      leaving.remove();
    }, 200);
    ui.lock('reward', false);
  };

  const shell = (cls: string, testid: string, label: string): HTMLElement => {
    close();
    const n = el('div', `rw-modal ${cls}`, '', testid);
    n.appendChild(el('i', 'rw-flash'));
    n.setAttribute('role', 'dialog');
    n.setAttribute('aria-modal', 'true');
    n.setAttribute('aria-label', label);
    n.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    node = n;
    layer.appendChild(n);
    later(260, () => n.classList.add('is-covering'));
    ui.lock('reward', true);
    return n;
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

  /** Count a figure up to `to`. */
  const roll = (node: HTMLElement, from: number, to: number, ms: number): void => {
    if (reducedMotion() || Math.abs(to - from) < 1) {
      node.textContent = formatNum(to);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const step = (): void => {
      const k = Math.min(1, (performance.now() - start) / ms);
      node.textContent = formatNum(Math.floor(from + (to - from) * (1 - Math.pow(1 - k, 3))));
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
    const tile = el('div', `rw-tile is-${r.kind}`);
    tile.style.setProperty('--hue', t.hue);
    tile.setAttribute('role', 'img');
    tile.setAttribute('aria-label', t.label);
    const art = el('span', 'rw-tile-art');
    art.appendChild(r.kind === 'chest' ? spriteImg('chest/closed', 'rw-tile-img', t.icon) : el('span', 'rw-tile-img', t.icon));
    const figure = r.kind === 'boost' || r.kind === 'fever' ? '2×' : r.kind === 'chest' ? `${r.amount}`
      : r.kind === 'power' || r.kind === 'fortune' || r.kind === 'buddy' ? `+${r.amount}` : r.kind === 'hammer' || r.kind === 'workshop' || r.kind === 'skin' ? 'New'
        : r.kind === 'keys' ? `${r.amount}` : t.short;
    const word = r.kind === 'boost' ? `${r.amount} cracks` : r.kind === 'chest' ? (r.amount === 1 ? 'chest' : 'chests')
      : r.kind === 'workshop' ? 'room' : r.kind;
    art.appendChild(el('i', 'rw-tile-burst'));
    tile.append(art, el('b', figure.length > 5 ? 'is-long' : '', figure), el('small', '', word));
    return tile;
  };

  /** Put a row (or grid) of prize tiles into `list`. */
  const prizeList = (rewards: Reward[], tier: number): { list: HTMLElement; tiles: HTMLElement[] } => {
    const list = el('div', `rw-prizes${rewards.length > 3 ? ' is-many' : ''}${rewards.length > 12 ? ' is-huge' : ''}`);
    const tiles = rewards.map((r) => prizeTile(r, tier));
    list.append(...tiles);
    return { list, tiles };
  };

  /**
   * Each tile leaps out of `from`, arcs above its place and lands. Returns when the last has
   * landed (ms).
   */
  const leap = (tiles: HTMLElement[], rewards: Reward[], tier: number, from: () => { x: number; y: number }, start: number): number => {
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
        burst(fxLayer, c.x, c.y, [rewardTile(rewards[i]!, tier).hue, '#FFF4DC', '#FFD23F'], 18, 92);
      });
    });
    return (start + tiles.length * gap) * 1000 + 420;
  };

  const chest = (): void => {
    if (engine.chest().ready <= 0) return;
    void preloadSprites('chest/', 'icon/coin', 'icon/gem');
    const n = shell('chest-modal', 'chest-modal', 'Geode chest');
    const col = el('div', 'rw-col');
    const stage = el('div', 'rw-zone');
    const actions = el('div', 'rw-actions');
    const hint = el('p', 'rw-hint', 'Tap to open it');
    const title = el('div', 'rw-ribbon', '<i></i><span>Geode Chest</span>');
    const purse = { coins: engine.state().coins, gems: engine.state().gems };
    const bank = wallet(purse);
    actions.appendChild(hint);
    col.append(bank.node, title, stage, actions);
    n.appendChild(col);
    let age = 0;
    let openedAt = -1;
    scene(n, stage, (ctx, w, h, zone, a) => {
      age = a;
      paintChestScene(ctx, w, h, zone, { age: a, since: openedAt >= 0 ? a - openedAt : -1, calm: reducedMotion() });
    });
    const open = (): void => {
      if (openedAt >= 0 || node !== n) return;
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
      n.classList.add('is-open');
      sound.ui('chestOpen');
      hint.remove();
      const { list, tiles } = prizeList(rewards, tier);
      col.insertBefore(list, stage);
      const mouth = (): { x: number; y: number } => {
        const c = centreIn(ui.root, stage);
        return { x: c.x, y: c.y };
      };
      const done = leap(tiles, rewards, tier, mouth, 0.55);
      const at = mouth();
      burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#FF8A4C', '#2FE6C8'], 46, 200);
      later(140, () => burst(fxLayer, at.x, at.y - 40, ['#FF6AD5', '#B78CFF', '#FFFFFF'], 30, 140));
      later(done, () => {
        const ok = button('btn btn-green btn-big can-buy', rewards.length > 3 ? 'Collect all' : 'Collect', 'chest-claim', () => {
          if (ok.disabled) return;
          ok.disabled = true;
          sound.ui('claim');
          bank.take(tiles, rewards);
          later(reducedMotion() ? 0 : 1000, close);
        });
        actions.appendChild(ok);
        animate(ok, [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)' }], { duration: 300 });
        ok.focus({ preventScroll: true });
      });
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
    const n = shell('granted-modal is-open', 'reveal', title);
    const col = el('div', 'rw-col');
    const stage = el('div', 'rw-zone');
    const actions = el('div', 'rw-actions');
    // the rewards are already in the purse: show it as it was before them
    const now = engine.state();
    const before = {
      coins: Math.max(0, now.coins - rewards.reduce((s, r) => s + (r.kind === 'coins' ? rewardCoins(r.amount, tier) : 0), 0)),
      gems: Math.max(0, now.gems - rewards.reduce((s, r) => s + (r.kind === 'gems' ? r.amount : 0), 0)),
    };
    if (rewards.length > 3) n.classList.add('is-crowded');
    const bank = wallet(before);
    const { list, tiles } = prizeList(rewards, tier);
    col.append(bank.node, el('div', 'rw-ribbon', `<i></i><span>${title}</span>`), stage, list, actions);
    n.appendChild(col);
    scene(n, stage, (ctx, w, h, zone, age) => paintHonourScene(ctx, w, h, zone, age, reducedMotion()));
    sound.ui('chestOpen');
    later(320, () => {
      const at = centreIn(ui.root, stage);
      burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#FF6AD5', '#2FE6C8'], 34, 140);
    });
    const done = leap(tiles, rewards, tier, () => centreIn(ui.root, stage), 0.6);
    later(done, () => {
      const ok = button('btn btn-green btn-big can-buy', rewards.length > 3 ? 'Collect all' : 'Collect', 'reveal-continue', () => {
        if (ok.disabled) return;
        ok.disabled = true;
        sound.ui('claim');
        bank.take(tiles, rewards);
        later(reducedMotion() ? 0 : 1000, close);
      });
      actions.appendChild(ok);
      animate(ok, [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)' }], { duration: 300 });
      ok.focus({ preventScroll: true });
    });
  };

  const daily = (): void => {
    const info = engine.daily();
    const tier = engine.state().selectedTier;
    void preloadSprites('gift/', 'icon/coin', 'icon/gem');
    const n = shell('daily-modal', 'daily-modal', 'Daily gift');
    const col = el('div', 'rw-col');
    const x = button('icon-btn rw-close', closeIcon(), 'daily-close', close);
    x.setAttribute('aria-label', 'Close');
    const title = el('div', 'rw-ribbon', '<i></i><span>Daily Gift</span>');
    const sub = el('p', 'rw-sub', `<b>Day ${info.day} of 7</b><span>Missed days never reset it.</span>`);
    const stage = el('div', 'rw-zone');
    const purse = { coins: engine.state().coins, gems: engine.state().gems };
    const bank = wallet(purse);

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

    const claim = button(
      `btn btn-big rw-claim ${info.claimable ? 'btn-gold can-buy' : 'btn-slate'}`,
      info.claimable ? 'Claim today' : 'Come back tomorrow',
      'daily-claim',
      () => {
        if (claim.disabled) return;
        holding = true;
        const rewards = engine.claimDaily();
        if (!rewards) {
          holding = false;
          close();
          return;
        }
        claim.disabled = true;
        claim.textContent = 'Collected';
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
          week.querySelector<HTMLElement>('.is-today')?.classList.add('is-got', 'just-got');
          tiles.forEach((t) => t.classList.remove('is-hidden'));
          leap(tiles, todays, tier, mouth, 0.12);
        });
        later(wind + 1900, () => {
          bank.take(tiles, rewards);
          later(1000, close);
        });
      },
    );
    claim.disabled = !info.claimable;
    col.append(bank.node, title, sub, stage, prize, week, claim);
    n.append(col, x);
    scene(n, stage, (ctx, w, h, zone, a) => {
      age = a;
      paintGiftScene(ctx, w, h, zone, {
        age: a, since: openedAt >= 0 ? a - openedAt : -1, ready: info.claimable, calm: reducedMotion(),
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
