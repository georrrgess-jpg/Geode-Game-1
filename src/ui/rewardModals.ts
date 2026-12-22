/** The reward sequences: opening a geode chest, the seven-day gift calendar and claimed level rewards. */
import { dailyRewards, rewardLabel } from '../data/rewards';
import { drawHammerPreview } from '../render/hammerRenderer';
import type { Reward } from '../shared/types';
import { glow, paintChest, rays, sparkle } from './art';
import { animate, burst, button, centreIn, el, flyIcons, reducedMotion, type UiContext } from './dom';
import { checkIcon, closeIcon, coinIcon, gemIcon, trophyIcon } from './icons';
import { rewardTile } from './text';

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
    const n = el('div', `reward-modal ${cls}`, '', testid);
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
      const c = el('canvas', 'rcard-art');
      stops.push(ui.art.add(c, (ctx, time, w, h) => drawHammerPreview(ctx, x.hammer!, w / 2, h / 2, Math.min(w, h), time)));
      return c;
    }
    return el('span', 'rcard-art', rewardTile(x, tier).icon);
  };

  /** Reward cards that flip in one after another. Returns when the last one has landed (ms). */
  const deal = (row: HTMLElement, rewards: Reward[]): number => {
    const tier = engine.state().selectedTier;
    rewards.forEach((x, i) => {
      const tile = rewardTile(x, tier);
      const card = el('div', 'rcard');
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
    const row = el('div', 'rcards');
    n.querySelector('.reward-col')!.insertBefore(row, actions);
    const done = deal(row, rewards);
    later(done, () => {
      const ok = button('btn btn-green btn-big', 'Collect', testid, () => collect(rewards, row));
      actions.appendChild(ok);
      animate(ok, [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)' }], { duration: 300 });
      ok.focus({ preventScroll: true });
    });
  };

  const chest = (): void => {
    if (engine.chest().ready <= 0) return;
    const n = shell('chest-modal', 'chest-modal', 'Geode chest');
    const col = el('div', 'reward-col');
    const stage = el('canvas', 'reward-stage');
    const actions = el('div', 'reward-actions');
    const hint = el('p', 'reward-hint', 'Tap the chest to open it');
    col.append(el('div', 'ribbon', 'Geode Chest'), stage, hint, actions);
    n.appendChild(col);
    let age = 0;
    let openedAt = -1;
    stops.push(ui.art.add(stage, (ctx, _time, w, h, a) => {
      age = a;
      paintChest(ctx, w, h, {
        age: a, since: openedAt < 0 ? -1 : a - openedAt, shake: openedAt < 0 ? Math.min(1, a / 1.1) : null,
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
      burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#FF8A4C', '#2FE6C8'], 30, 120);
      later(320, () => rewardsStage(n, rewards, actions, 'chest-claim'));
    };
    stage.addEventListener('click', open);
    later(1150, open);
  };

  const granted = (title: string, rewards: Reward[]): void => {
    holding = true;
    const n = shell('granted-modal', 'reveal', title);
    const col = el('div', 'reward-col');
    const stage = el('canvas', 'reward-stage is-small');
    const actions = el('div', 'reward-actions');
    const emblem = el('div', 'reward-emblem');
    emblem.append(stage, el('span', 'reward-trophy', trophyIcon()));
    col.append(el('div', 'ribbon', title), emblem, actions);
    n.appendChild(col);
    stops.push(ui.art.add(stage, (ctx, time, w, h, age) => {
      const cx = w / 2;
      const cy = h / 2;
      const R = Math.min(w, h) * 0.5;
      rays(ctx, cx, cy, R * Math.min(1, age * 3), 14, reducedMotion() ? 0 : time * 0.3, '#FFE28A', 0.75);
      glow(ctx, cx, cy, R * 0.8, '#FFD23F', 0.8);
      for (let i = 0; i < 9; i++) {
        const a = time * 0.8 + (i / 9) * Math.PI * 2;
        sparkle(ctx, cx + Math.cos(a) * R * 0.66, cy + Math.sin(a) * R * 0.66, 5 + 4 * Math.abs(Math.sin(time * 3 + i)), '#FFF8DC');
      }
    }));
    sound.ui('chestOpen');
    rewardsStage(n, rewards, actions, 'reveal-continue');
  };

  const daily = (): void => {
    const info = engine.daily();
    const n = shell('daily-modal', 'daily-modal', 'Daily gift');
    const col = el('div', 'reward-col');
    const panel = el('div', 'daily-panel');
    const x = button('icon-btn daily-close', closeIcon(), 'daily-close', close);
    x.setAttribute('aria-label', 'Close');
    panel.append(el('h2', '', 'Daily Gift'), el('p', '', 'A new present each day you visit. Missed days never reset it.'), x);
    const grid = el('ol', 'week');
    const tier = engine.state().selectedTier;
    for (let day = 1; day <= 7; day++) {
      const got = day < info.day || (day === info.day && !info.claimable);
      const today = day === info.day && info.claimable;
      const li = el('li', `day${got ? ' is-got' : ''}${today ? ' is-today' : ''}${day === 7 ? ' is-grand' : ''}`);
      const rewards = dailyRewards(day, tier);
      li.innerHTML =
        `<small>Day ${day}</small><span class="day-icons">${rewards.map((r) => rewardTile(r, tier).icon).join('')}</span>` +
        `<b>${rewards.map((r) => rewardTile(r, tier).short).join(' + ')}</b><i class="stamp">${checkIcon()}</i>`;
      li.setAttribute('aria-label', `Day ${day}: ${rewards.map(rewardLabel).join(' and ')}${got ? ', claimed' : ''}`);
      grid.appendChild(li);
    }
    panel.appendChild(grid);
    const claim = button('btn btn-gold btn-big daily-claim', info.claimable ? 'Claim today' : 'Come back tomorrow', 'daily-claim', () => {
      if (claim.disabled) return;
      holding = true;
      const rewards = engine.claimDaily();
      if (!rewards) {
        holding = false;
        close();
        return;
      }
      claim.disabled = true;
      const today = grid.querySelector<HTMLElement>('.is-today') ?? grid;
      today.classList.add('is-got', 'just-got');
      sound.ui('chestOpen');
      const at = centreIn(ui.root, today);
      burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#C98BFF', '#2FE6C8'], 26, 90);
      later(750, () => collect(rewards, today));
    });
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
