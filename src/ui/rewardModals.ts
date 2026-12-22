/** The reward sequences: opening a geode chest, the seven-day gift calendar and claimed level rewards. */
import { dailyRewards, rewardLabel } from '../data/rewards';
import { rewardCoins } from '../game/balance';
import { puffSprite, shaftSprite } from '../render/fxSprites';
import { drawSprite } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { Reward } from '../shared/types';
import { clamp01, coin, easeOut, easeOutBack, flash, glow, jewel, paintChest, rays, sparkle, spriteImg } from './art';
import { BACKDROP_DPR, lootCard, paintTheatre } from './celebrate';
import { animate, burst, button, centreIn, el, flyIcons, reducedMotion, type UiContext } from './dom';
import { checkIcon, closeIcon, coinIcon, gemIcon, trophyIcon } from './icons';
import './kit';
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

const CARD_STEP = 0.34;
/** The chest builds up for this long before it bursts by itself; the lid cracks part way. */
const AJAR_AT = 0.9;
const OPEN_AT = 1.6;
/** It drops in, lands, then heaves three times, each harder than the last. */
const DROP = 0.3;
const KNOCKS = [0.6, 0.9, 1.15] as const;
const HEAVE = 0.24;

/** Light forcing its way out of something about to burst: flickering shafts, longer as `c` rises. */
function leak(ctx: CanvasRenderingContext2D, x: number, y: number, reach: number, c: number, time: number, hue: string): void {
  const shaft = shaftSprite(hue);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.3 + 0.6 * c;
  const n = 3 + Math.floor(c * 9);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.05 + 0.9 * ((i * 0.618) % 1)) + (i % 5 === 4 ? Math.PI : 0) + Math.sin(time * 9 + i * 4) * 0.05;
    const long = reach * (0.25 + 0.75 * c) * (0.6 + 0.4 * Math.abs(Math.sin(time * 14 + i * 2.1)));
    const wide = long * (0.08 + 0.18 * Math.abs(Math.sin(i * 5.3)));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI / 2);
    ctx.drawImage(shaft, -wide / 2, -long, wide, long);
    ctx.restore();
  }
  ctx.restore();
}

/** A ring that fills as the moment comes. */
function chargeRing(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: number, time: number): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,240,190,0.16)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  const to = -Math.PI / 2 + Math.PI * 2 * c;
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, to);
  ctx.strokeStyle = 'rgba(255,190,50,0.35)';
  ctx.lineWidth = 17;
  ctx.stroke();
  ctx.strokeStyle = '#FFE680';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.restore();
  sparkle(ctx, x + Math.cos(to) * r, y + Math.sin(to) * r, 12 + Math.sin(time * 20) * 3, '#FFFFFF');
  // sparks drawn inward, faster and faster
  for (let i = 0; i < 18; i++) {
    const p = (time * (0.6 + c * 1.4) + i * 0.618) % 1;
    const a = i * 2.4 + time * 0.6;
    sparkle(ctx, x + Math.cos(a) * r * (1.25 - p), y + Math.sin(a) * r * (1.25 - p), 2 + 7 * p * c, i % 2 ? '#FFD23F' : '#FFF8DC');
  }
}

/** How the chest is thrown about at time `a`: lift (art units, up is negative), squash, tilt. */
function chestHeave(a: number): { lift: number; sx: number; sy: number; tilt: number } {
  if (a < DROP) {
    const k = a / DROP;
    // (the canvas has only so much room above the chest: it fades in as it starts to fall)
    return { lift: -(1 - k * k) * 62, sx: 1 - 0.1 * k, sy: 1 + 0.14 * k, tilt: 0 };
  }
  const settle = (t: number, force: number): number => (t < 0 || t > 0.3 ? 0 : force * Math.exp(-11 * t) * Math.cos(24 * t));
  let lift = 0;
  let tilt = 0;
  let squash = settle(a - DROP, 0.24);
  KNOCKS.forEach((at, i) => {
    const p = (a - at) / HEAVE;
    if (p > 0 && p < 1) {
      lift -= Math.sin(p * Math.PI) * (10 + i * 9);
      tilt += Math.sin(p * Math.PI * 2) * (0.06 + i * 0.03) * (i % 2 ? -1 : 1);
      squash -= Math.sin(p * Math.PI) * 0.07;
    }
    squash += settle(a - at - HEAVE, 0.11 + i * 0.045);
  });
  // a last breath in before it goes
  squash += 0.15 * clamp01((a - (OPEN_AT - 0.18)) / 0.18);
  return { lift, sx: 1 + squash, sy: 1 - squash, tilt };
}

/** Dust kicked out along the floor by a landing `t` seconds ago. */
function dust(ctx: CanvasRenderingContext2D, x: number, floor: number, s: number, t: number, force: number): void {
  if (t < 0 || t > 0.5) return;
  const k = t / 0.5;
  const puff = puffSprite('#E9D3A6');
  ctx.save();
  ctx.globalAlpha = (1 - k) * 0.85 * Math.min(1, force);
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1;
    const reach = (50 + ((i * 29) % 46) * force) * easeOut(k) + 34;
    const size = (22 + ((i * 17) % 16)) * (0.6 + k) * force * s;
    ctx.drawImage(puff, x + side * reach * s - size / 2, floor - size * 0.6 - ((i >> 1) % 4) * 4 * k * s, size, size * 0.75);
  }
  ctx.restore();
}

/** A ring of light racing out across the floor. */
function floorRing(ctx: CanvasRenderingContext2D, x: number, floor: number, s: number, t: number): void {
  if (t < 0 || t > 0.55) return;
  const k = t / 0.55;
  const r = (50 + 190 * easeOut(k)) * s;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 1 - k;
  ctx.beginPath();
  ctx.ellipse(x, floor, r, r * 0.22, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#FFC23D';
  ctx.lineWidth = 16 * (1 - k) + 2;
  ctx.stroke();
  ctx.strokeStyle = '#FFF6D0';
  ctx.lineWidth = 5 * (1 - k) + 1;
  ctx.stroke();
  ctx.restore();
}

export function createRewardModals(layer: HTMLElement, fxLayer: HTMLElement, ui: UiContext, wallet: WalletTargets): RewardModals {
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
    ui.lock('reward', true);
    return n;
  };

  /**
   * The theatre behind a sequence, aimed at `on`. `size` is the radius of what stands there, as a
   * share of the target's height. Returns a way to set off the shockwave.
   */
  const backdrop = (n: HTMLElement, on: HTMLElement, hue: string, size: number): (() => void) => {
    const bg = el('canvas', 'rw-bg');
    n.prepend(bg);
    let now = 0;
    let burstAt: number | undefined;
    let x = 0;
    let y = 0;
    let h = 0;
    stops.push(ui.art.add(bg, (ctx, time, w, height, age) => {
      now = age;
      // the target moves while cards arrive under it, so follow it
      const c = centreIn(n, on);
      const ease = h ? 0.2 : 1;
      x += (c.x - x) * ease;
      y += (c.y - y) * ease;
      h += (on.offsetHeight - h) * ease;
      paintTheatre(ctx, w, height, { x, y, r: h * size, hue, time, age, burstAt });
    }, BACKDROP_DPR));
    return () => {
      burstAt = now;
    };
  };

  /** Coins and gems count up as their card lands. */
  const countUp = (node: HTMLElement, to: number, delay: number): void => {
    if (reducedMotion() || !(to > 1)) return;
    const final = node.textContent ?? '';
    node.textContent = '0';
    later(delay, () => {
      const from = performance.now();
      let frame = 0;
      const step = (): void => {
        const k = Math.min(1, (performance.now() - from) / 620);
        node.textContent = k < 1 ? formatNum(Math.floor(to * (1 - Math.pow(1 - k, 3)))) : final;
        if (k < 1) frame = requestAnimationFrame(step);
      };
      step();
      stops.push(() => cancelAnimationFrame(frame));
    });
  };

  /**
   * Put the prizes in `list` as cards: they fly out of `from`, land face down and turn over one by
   * one. Returns when the last has turned (ms).
   */
  const deal = (list: HTMLElement, rewards: Reward[], from: Element | null, start: number): number => {
    const tier = engine.state().selectedTier;
    const gap = Math.min(CARD_STEP, 1.6 / Math.max(1, rewards.length));
    const cards = rewards.map((x, i) => {
      const at = start + i * gap;
      const card = lootCard(x, tier, at, ui, stops);
      list.appendChild(card.node);
      if (x.kind === 'coins') countUp(card.figure, rewardCoins(x.amount, tier), at * 1000 + 620);
      else if (x.kind === 'gems') countUp(card.figure, x.amount, at * 1000 + 620);
      later(at * 1000 + 560, () => {
        sound.ui('reward');
        const c = centreIn(ui.root, card.node);
        burst(fxLayer, c.x, c.y, [rewardTile(x, tier).hue, '#FFF4DC', '#FFD23F'], 16, 76);
      });
      return card.node;
    });
    if (from) {
      const origin = centreIn(ui.root, from);
      for (const c of cards) {
        // measured from the layout box, so the flight's own scale does not matter
        const r = centreIn(ui.root, c);
        c.style.setProperty('--fx', `${origin.x - r.x}px`);
        c.style.setProperty('--fy', `${origin.y - r.y}px`);
      }
    }
    return (start + rewards.length * gap) * 1000 + 560;
  };

  /** A list of prize cards: broad banners, or a grid once there are many. */
  const lootList = (count: number): HTMLElement => {
    const list = el('div', `loot-list${count > 3 ? ' is-grid' : ''}${count > 6 ? ' is-many' : ''}`);
    list.style.setProperty('--n', String(count > 6 ? 4 : count === 4 ? 2 : 3));
    return list;
  };

  /** Coins and gems leap from the cards into the wallet, then the modal leaves. */
  const collect = (rewards: Reward[], from: Element): void => {
    holding = false;
    sound.ui('claim');
    const at = centreIn(ui.root, from);
    if (rewards.some((x) => x.kind === 'coins')) flyIcons(fxLayer, at, centreIn(ui.root, wallet.coins()), coinIcon(), 9);
    if (rewards.some((x) => x.kind === 'gems')) flyIcons(fxLayer, at, centreIn(ui.root, wallet.gems()), gemIcon(), 7);
    close();
  };

  const offer = (actions: HTMLElement, rewards: Reward[], from: Element, testid: string, after: number): void => {
    later(after, () => {
      const ok = button('btn btn-green btn-big can-buy', rewards.length > 3 ? 'Collect all' : 'Collect', testid, () => collect(rewards, from));
      actions.appendChild(ok);
      animate(ok, [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)' }], { duration: 300 });
      ok.focus({ preventScroll: true });
    });
  };

  const chest = (): void => {
    if (engine.chest().ready <= 0) return;
    const n = shell('chest-modal', 'chest-modal', 'Geode chest');
    const col = el('div', 'rw-col');
    const stage = el('canvas', 'rw-stage');
    const actions = el('div', 'rw-actions');
    const hint = el('p', 'rw-hint', 'Tap the chest to open it');
    const title = el('div', 'rw-ribbon', '<i></i><span>Geode Chest</span>');
    col.append(title, stage, hint, actions);
    const pillar = el('i', 'rw-pillar');
    n.append(pillar, col);
    const shockwave = backdrop(n, stage, '#FFB83D', 0.3);
    let age = 0;
    let openedAt = -1;
    stops.push(ui.art.add(stage, (ctx, _time, w, h, a) => {
      age = a;
      const opened = openedAt >= 0;
      const since = opened ? a - openedAt : -1;
      const calm = reducedMotion();
      const room = 0.9;
      const s = Math.min(w / 190, h / 160) * room;
      const x = w / 2;
      const y = h / 2 - 4 * s;
      const floor = h / 2 + 68 * s;
      const c = opened ? 1 : clamp01(a / OPEN_AT);
      ctx.save();
      if (!opened) {
        chargeRing(ctx, x, h / 2 + 4 * s, Math.min(w * 0.46, h * 0.47), c, a);
        // (no further than the canvas reaches, or the shafts end on a hard edge)
        leak(ctx, x, y, Math.min(w, h) * 0.5, 0.25 * c + 0.75 * c * c, a, '#FFBE32');
      }
      if (!calm) {
        // it falls in, heaves and lands; once open it leaps and settles
        const move = opened
          ? { lift: -Math.sin(Math.min(1, since / 0.34) * Math.PI) * 30, sx: 1, sy: 1, tilt: 0 }
          : chestHeave(a);
        if (!opened) floorRing(ctx, x, floor, s, a - DROP);
        if (!opened) ctx.globalAlpha = clamp01(a / (DROP * 0.6));
        ctx.translate(x + (opened ? 0 : Math.sin(a * 73) * c * c * 5), floor + move.lift * s);
        ctx.rotate(move.tilt);
        ctx.scale(move.sx, move.sy);
        ctx.translate(-x, -floor);
      }
      paintChest(ctx, w, h, {
        age: a,
        since,
        shake: opened ? null : a < DROP ? 0 : 0.15 + 0.6 * c * c,
        ajar: !opened && a >= AJAR_AT,
        fountain: true,
        room,
      });
      ctx.restore();
      if (!calm) {
        if (opened) {
          floorRing(ctx, x, floor, s, since);
          dust(ctx, x, floor, s, since - 0.34, 1.3);
        } else {
          dust(ctx, x, floor, s, a - DROP, 1.2);
          KNOCKS.forEach((at, i) => dust(ctx, x, floor, s, a - at - HEAVE, 0.6 + i * 0.2));
        }
      }
      if (!opened) {
        // the seam blazes
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(x, y);
        ctx.scale(1, 0.13);
        glow(ctx, 0, 0, (30 + 90 * c) * s, '#FFF1A8', c * c);
        ctx.restore();
      }
    }));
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
      openedAt = age;
      n.classList.add('is-open');
      shockwave();
      sound.ui('chestOpen');
      hint.remove();
      const list = lootList(rewards.length);
      col.insertBefore(list, stage);
      const done = deal(list, rewards, stage, 0.4);
      const at = centreIn(ui.root, stage);
      const mouth = centreIn(n, stage);
      pillar.style.left = `${mouth.x}px`;
      pillar.style.height = `${mouth.y}px`;
      burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#FF8A4C', '#2FE6C8'], 46, 190);
      later(140, () => burst(fxLayer, at.x, at.y - 30, ['#FF6AD5', '#B78CFF', '#FFFFFF'], 30, 130));
      offer(actions, rewards, list, 'chest-claim', done);
    };
    stage.addEventListener('click', open);
    later(DROP * 1000, () => sound.ui('chestShake'));
    later(AJAR_AT * 1000, () => {
      n.classList.add('is-ajar');
      sound.ui('chestShake');
    });
    later(OPEN_AT * 1000, open);
  };

  const granted = (title: string, got: Reward[]): void => {
    holding = true;
    const rewards = mergeRewards(got);
    const n = shell('granted-modal is-open', 'reveal', title);
    const col = el('div', 'rw-col');
    const stage = el('canvas', 'rw-stage is-small');
    const actions = el('div', 'rw-actions');
    const emblem = el('div', 'rw-emblem');
    emblem.append(stage, spriteImg('icon/trophy', 'rw-trophy', trophyIcon()));
    const list = lootList(rewards.length);
    if (rewards.length > 3) n.classList.add('is-crowded');
    col.append(el('div', 'rw-ribbon', `<i></i><span>${title}</span>`), emblem, list, actions);
    n.appendChild(col);
    backdrop(n, emblem, '#2FBFA8', 0.34)();
    stops.push(ui.art.add(stage, (ctx, time, w, h, age) => {
      const cx = w / 2;
      const cy = h / 2;
      const R = Math.min(w, h) * 0.5;
      const turn = reducedMotion() ? 0 : time;
      rays(ctx, cx, cy, R * Math.min(1, age * 3), 14, turn * 0.3, '#FFE28A', 0.75);
      glow(ctx, cx, cy, R * 0.82, '#FFD23F', 0.8);
      for (let i = 0; i < 11; i++) {
        const a = turn * 0.8 + (i / 11) * Math.PI * 2;
        sparkle(ctx, cx + Math.cos(a) * R * 0.74, cy + Math.sin(a) * R * 0.74, 5 + 5 * Math.abs(Math.sin(time * 3 + i)), '#FFF8DC');
      }
    }));
    sound.ui('chestOpen');
    later(60, () => {
      const at = centreIn(ui.root, stage);
      burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#FF6AD5', '#2FE6C8'], 30, 120);
    });
    offer(actions, rewards, list, 'reveal-continue', deal(list, rewards, emblem, 0.25));
  };

  const daily = (): void => {
    const info = engine.daily();
    const tier = engine.state().selectedTier;
    const n = shell('daily-modal', 'daily-modal', 'Daily gift');
    const col = el('div', 'rw-col');
    const x = button('icon-btn rw-close', closeIcon(), 'daily-close', close);
    x.setAttribute('aria-label', 'Close');
    const title = el('div', 'rw-ribbon', '<i></i><span>Daily Gift</span>');
    const sub = el('p', 'rw-sub', `<b>Day ${info.day} of 7</b><span>Missed days never reset it.</span>`);
    const stage = el('canvas', 'rw-gift');
    stage.setAttribute('aria-hidden', 'true');

    // the prize, face down until it is claimed
    const todays = dailyRewards(info.claimable ? info.day : (info.day % 7) + 1, tier);
    const prize = el('div', 'rw-prize');
    const list = lootList(todays.length);
    const cards = todays.map((r) => {
      const card = lootCard(r, tier, 0, ui, stops);
      card.node.classList.add(info.claimable ? 'is-facedown' : 'is-preview');
      list.appendChild(card.node);
      return { r, ...card };
    });
    if (!info.claimable) prize.appendChild(el('small', 'rw-next', 'Tomorrow'));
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
    stops.push(ui.art.add(stage, (ctx, _time, w, h, a) => {
      age = a;
      const calm = reducedMotion();
      const cx = w / 2;
      const cy = h * 0.53;
      const size = Math.min(w, h) * 0.78;
      const since = openedAt >= 0 ? a - openedAt : -1;
      if (since < 0) {
        const hop = calm || !info.claimable ? 0 : Math.max(0, Math.sin(a * 3.4));
        const rattle = info.claimable && !calm ? clamp01(Math.sin(a * 1.7) * 3 - 1.6) : 0;
        if (info.claimable) leak(ctx, cx, cy, size * 0.95, 0.45 + 0.3 * rattle, a, '#FFB040');
        glow(ctx, cx, cy, size * 0.66, '#FFB84D', info.claimable ? 0.8 : 0.35);
        ctx.save();
        ctx.translate(cx + Math.sin(a * 47) * rattle * 6, cy + size * 0.4 - hop * size * 0.07);
        ctx.rotate(Math.sin(a * 39) * rattle * 0.08);
        ctx.scale(1 + (1 - hop) * 0.04, 1 - (1 - hop) * 0.04);
        drawSprite(ctx, 'icon/gift', 0, -size * 0.4, size);
        ctx.restore();
      } else {
        const k = clamp01(since / 0.35);
        rays(ctx, cx, cy, size * 0.95 * easeOut(since / 0.4), 14, a * 0.7, '#FFE28A', 0.95);
        rays(ctx, cx, cy, size * 0.7 * easeOut(since / 0.5), 9, -a, '#6FF0D4', 0.6);
        glow(ctx, cx, cy, size * 0.7, '#FFD23F', 0.9);
        if (k < 1) {
          ctx.save();
          ctx.globalAlpha = 1 - k;
          drawSprite(ctx, 'icon/gift', cx, cy, size * (1 + k * 0.8));
          ctx.restore();
        }
        // what was inside, leaping up
        todays.forEach((r, i) => {
          const s = size * 0.62 * easeOutBack(clamp01((since - 0.1 - i * 0.12) / 0.4));
          if (s <= 0) return;
          const px = cx + (i - (todays.length - 1) / 2) * size * 0.56;
          const art = r.kind === 'coins' ? 'icon/coin' : r.kind === 'gems' ? 'icon/gem' : r.kind === 'chest' ? 'chest/closed'
            : r.kind === 'boost' ? 'icon/boost' : r.kind === 'power' ? 'icon/power' : 'icon/star';
          drawSprite(ctx, art, px, cy + Math.sin(a * 3 + i) * 5, s);
        });
        for (let i = 0; i < 30 && !calm; i++) {
          const t = since - (i % 8) * 0.03;
          if (t < 0 || t > 1.4) continue;
          const px = cx + (((i * 47) % 29) / 29 - 0.5) * size * 2.6 * t;
          const py = cy - (size * (0.9 + ((i * 31) % 100) / 120)) * t + size * 1.6 * t * t;
          if (i % 3 === 0) jewel(ctx, px, py, 8, ['#2FE6C8', '#FF6AD5', '#7DB4FF'][i % 9 / 3]!, t * 6 + i);
          else coin(ctx, px, py, 8, Math.abs(Math.cos(t * 14 + i)) * 0.8 + 0.2);
        }
        flash(ctx, cx, cy, size * 0.8, since);
      }
      for (let i = 0; i < 8; i++) {
        const p = (a * 0.6 + i * 0.27) % 1;
        const ang = i * 2.39;
        sparkle(ctx, cx + Math.cos(ang) * size * 0.62, cy + Math.sin(ang) * size * 0.48, Math.sin(p * Math.PI) * 9, '#FFFDF0');
      }
    }));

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
        shockwave();
        const today = week.querySelector<HTMLElement>('.is-today');
        today?.classList.add('is-got', 'just-got');
        sound.ui('chestOpen');
        const at = centreIn(ui.root, stage);
        burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#C98BFF', '#2FE6C8'], 40, 150);
        cards.forEach((c, i) => {
          c.node.style.setProperty('--d', `${0.2 + i * CARD_STEP}s`);
          c.node.classList.replace('is-facedown', 'is-turning');
          if (c.r.kind === 'coins') countUp(c.figure, rewardCoins(c.r.amount, tier), 250 + i * CARD_STEP * 1000);
          else if (c.r.kind === 'gems') countUp(c.figure, c.r.amount, 250 + i * CARD_STEP * 1000);
          later(420 + i * CARD_STEP * 1000, () => {
            sound.ui('reward');
            const p = centreIn(ui.root, c.node);
            burst(fxLayer, p.x, p.y, [rewardTile(c.r, tier).hue, '#FFF4DC'], 18, 90);
          });
        });
        later(1700, () => collect(rewards, list));
      },
    );
    claim.disabled = !info.claimable;
    col.append(title, sub, stage, prize, week, claim);
    n.append(col, x);
    const shockwave = backdrop(n, stage, '#F08A2A', 0.34);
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
