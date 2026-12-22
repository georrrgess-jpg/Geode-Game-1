/** The reward sequences: opening a geode chest, the seven-day gift calendar and claimed level rewards. */
import { dailyRewards, rewardLabel } from '../data/rewards';
import { drawHammerPreview } from '../render/hammerRenderer';
import type { Reward } from '../shared/types';
import { glow, paintChest, rays, sparkle, spriteImg } from './art';
import { animate, burst, button, centreIn, el, flyIcons, reducedMotion, type UiContext } from './dom';
import { checkIcon, closeIcon, coinIcon, gemIcon, giftIcon, trophyIcon } from './icons';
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

const CARD_STEP = 0.24;
/** The chest builds up for this long before it bursts by itself; the lid cracks part way. */
const AJAR_AT = 0.75;
const OPEN_AT = 1.5;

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
    n.appendChild(el('i', 'rw-beams'));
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

  const rewardArt = (x: Reward, tier: number): HTMLElement => {
    if (x.kind === 'hammer') {
      const c = el('canvas', 'rw-card-art');
      stops.push(ui.art.add(c, (ctx, time, w, h) => drawHammerPreview(ctx, x.hammer!, w / 2, h / 2, Math.min(w, h), time)));
      return c;
    }
    if (x.kind === 'chest') return spriteImg('chest/closed', 'rw-card-art', rewardTile(x, tier).icon);
    return el('span', 'rw-card-art', rewardTile(x, tier).icon);
  };

  /** Reward cards that flip in one after another. Returns when the last one has landed (ms). */
  const deal = (row: HTMLElement, rewards: Reward[]): number => {
    const tier = engine.state().selectedTier;
    rewards.forEach((x, i) => {
      const tile = rewardTile(x, tier);
      const card = el('div', `rw-card is-${x.kind}`);
      card.style.setProperty('--hue', tile.hue);
      card.style.animationDelay = `${i * CARD_STEP}s`;
      card.append(rewardArt(x, tier), el('b', '', tile.label));
      row.appendChild(card);
      later(i * CARD_STEP * 1000 + 200, () => {
        sound.ui('reward');
        const at = centreIn(ui.root, card);
        burst(fxLayer, at.x, at.y, [tile.hue, '#FFF4DC', '#FFD23F'], 10, 46);
      });
    });
    return rewards.length * CARD_STEP * 1000 + 250;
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

  const rewardsStage = (
    n: HTMLElement, rewards: Reward[], actions: HTMLElement, testid: string,
  ): void => {
    const row = el('div', 'rw-cards');
    n.querySelector('.rw-col')!.insertBefore(row, actions);
    const done = deal(row, rewards);
    later(done, () => {
      const ok = button('btn btn-green btn-big can-buy', 'Collect', testid, () => collect(rewards, row));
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
    col.append(el('div', 'rw-ribbon', 'Geode Chest'), stage, hint, actions);
    n.appendChild(col);
    let age = 0;
    let openedAt = -1;
    stops.push(ui.art.add(stage, (ctx, _time, w, h, a) => {
      age = a;
      const opened = openedAt >= 0;
      paintChest(ctx, w, h, {
        age: a,
        since: opened ? a - openedAt : -1,
        shake: opened ? null : 0.15 + 0.85 * Math.min(1, a / OPEN_AT),
        ajar: !opened && a >= AJAR_AT,
        fountain: true,
        room: 0.8,
      });
    }));
    sound.ui('chestShake');
    const open = (): void => {
      if (openedAt >= 0 || node !== n) return;
      holding = true;
      const rewards = engine.openChest();
      if (!rewards) {
        close();
        return;
      }
      openedAt = age;
      n.classList.add('is-open');
      sound.ui('chestOpen');
      hint.remove();
      const at = centreIn(ui.root, stage);
      burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#FF8A4C', '#2FE6C8'], 34, 140);
      later(140, () => burst(fxLayer, at.x, at.y - 30, ['#FF6AD5', '#B78CFF', '#FFFFFF'], 22, 100));
      later(520, () => rewardsStage(n, rewards, actions, 'chest-claim'));
    };
    stage.addEventListener('click', open);
    later(AJAR_AT * 1000, () => n.classList.add('is-ajar'));
    later(OPEN_AT * 1000, open);
  };

  const granted = (title: string, rewards: Reward[]): void => {
    holding = true;
    const n = shell('granted-modal is-open', 'reveal', title);
    const col = el('div', 'rw-col');
    const stage = el('canvas', 'rw-stage is-small');
    const actions = el('div', 'rw-actions');
    const emblem = el('div', 'rw-emblem');
    emblem.append(stage, spriteImg('icon/trophy', 'rw-trophy', trophyIcon()));
    col.append(el('div', 'rw-ribbon', title), emblem, actions);
    n.appendChild(col);
    stops.push(ui.art.add(stage, (ctx, time, w, h, age) => {
      const cx = w / 2;
      const cy = h / 2;
      const R = Math.min(w, h) * 0.5;
      const turn = reducedMotion() ? 0 : time;
      rays(ctx, cx, cy, R * Math.min(1, age * 3), 14, turn * 0.3, '#FFE28A', 0.85);
      rays(ctx, cx, cy, R * 0.82 * Math.min(1, age * 2), 9, -turn * 0.5, '#FF8AD8', 0.55);
      glow(ctx, cx, cy, R * 0.8, '#FFD23F', 0.85);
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
    rewardsStage(n, rewards, actions, 'reveal-continue');
  };

  const daily = (): void => {
    const info = engine.daily();
    const n = shell('daily-modal', 'daily-modal', 'Daily gift');
    const col = el('div', 'rw-col');
    const panel = el('div', 'rw-daily');
    const x = button('icon-btn rw-close', closeIcon(), 'daily-close', close);
    x.setAttribute('aria-label', 'Close');
    const head = el('div', 'rw-daily-head');
    head.append(
      spriteImg('icon/gift', 'rw-gift', giftIcon()),
      el('div', '', '<h2>Daily Gift</h2><p>A new present each day you visit. Missed days never reset it.</p>'),
    );
    panel.append(head, x);
    const grid = el('ol', 'rw-week');
    const tier = engine.state().selectedTier;
    for (let day = 1; day <= 7; day++) {
      const got = day < info.day || (day === info.day && !info.claimable);
      const today = day === info.day && info.claimable;
      const li = el('li', `rw-day${got ? ' is-got' : ''}${today ? ' is-today' : ''}${day === 7 ? ' is-grand' : ''}`);
      const rewards = dailyRewards(day, tier);
      const pics = el('span', 'rw-day-icons');
      for (const r of rewards) {
        const icon = rewardTile(r, tier).icon;
        pics.appendChild(r.kind === 'chest' ? spriteImg('chest/closed', 'rw-day-chest', icon) : el('span', 'rw-day-ico', icon));
      }
      li.append(
        el('small', '', today ? 'Today' : `Day ${day}`),
        pics,
        el('b', '', rewards.map((r) => rewardTile(r, tier).short).join(' + ')),
        el('i', 'rw-stamp', checkIcon()),
      );
      li.setAttribute('aria-label', `Day ${day}: ${rewards.map(rewardLabel).join(' and ')}${got ? ', claimed' : ''}`);
      grid.appendChild(li);
    }
    panel.appendChild(grid);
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
        n.classList.add('is-open');
        const today = grid.querySelector<HTMLElement>('.is-today') ?? grid;
        today.classList.add('is-got', 'just-got');
        sound.ui('chestOpen');
        const at = centreIn(ui.root, today);
        burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#C98BFF', '#2FE6C8'], 34, 120);
        later(750, () => collect(rewards, today));
      },
    );
    claim.disabled = !info.claimable;
    panel.appendChild(claim);
    col.appendChild(panel);
    n.appendChild(col);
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
