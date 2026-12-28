/**
 * The ways to a Titan: a line on the objective bar and one on each place of the Map. Nothing here ever
 * opens by itself.
 */
import { setTrophies } from '../render/fxTrophy';
import { spriteUrl } from '../render/sprites';
import type { Engine } from '../shared/types';
import { animate, button, el, type UiContext } from '../ui/dom';
import { chestIcon, coinIcon, keyIcon } from '../ui/icons';
import { RANK, urgent, type UrgentEntry } from '../ui/objective';
import { rewardTile } from '../ui/text';
import { voice } from '../ui/voice';
import { rankPrize } from './data';
import { RANK_NAMES } from './model';
import type { TitanEntry, TitanRank } from './types';
import { createTitanScreen, rankPips } from './ui';
import { lookOf } from './uiFight';

/** Titans join the game with the second place. */
const OPENS_AT = 2;
/** The bar mentions a sleeping Titan from this many cracks before it wakes. */
const STIRS = 30;
/** After place, before goals; once it has been tried it lets everything else go first. */
const AWAKE = RANK.place + 5;
const TRIED = RANK.hammer + 5;
const ASLEEP = RANK.hammer + 10;
/** The restless Titan of the day is spoken of from this place on, after everything else that is new. */
const RESTLESS_FROM = 3;
const STIRRED = RANK.goal - 1;

/** Eyes of each trophy picture, for the dark shape shown before the first win. */
const EYES: Record<number, ReadonlyArray<readonly [x: number, y: number]>> = {
  1: [[38.2, 51.7], [61.5, 52]], 2: [[36.2, 39.7], [64.2, 39.7]], 3: [[39.5, 37.5], [60.6, 37.5]], 4: [[36, 43.5], [63.6, 43.5]],
  5: [[41, 42.7], [60.2, 42.7]], 6: [[39.6, 44.8], [59.4, 44.8]], 7: [[39, 45.8], [61.5, 45.7]], 8: [[34.6, 43.8], [58.6, 43.8]],
};

/** The Titan's portrait: a dark shape with lit eyes until it has been beaten once. */
export function titanFace(tier: number, beaten: boolean): string {
  const url = spriteUrl(`titan/trophy-${tier}`);
  const eyes = beaten ? '' : (EYES[tier] ?? EYES[2]!).map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`).join('');
  return `<span class="tt-face${beaten ? '' : ' is-dark'}${url ? '' : ' no-pic'}">${url ? `<span style="background-image:url('${url}')"></span>` : ''}${eyes}</span>`;
}

let openScreen: ((tier: number) => void) | null = null;
export const openTitan = (tier: number): void => openScreen?.(tier);
let openAll: (() => void) | null = null;
/** The page with all eight. */
export const openTitans = (): void => openAll?.();
/** Whether Titans are part of this game yet. */
export const titansMet = (engine: Engine): boolean => met(engine);

const met = (engine: Engine): boolean => engine.state().unlockedTier >= OPENS_AT;

function prizeWords(tier: number, rank: TitanRank): string {
  const p = rankPrize(tier, rank);
  const parts = p.rewards.map((r) => {
    if (r.kind === 'keys') return `${keyIcon()}${r.amount}`;
    if (r.kind === 'chest') return `${chestIcon()}${r.amount}`;
    const t = rewardTile(r, tier);
    return `${t.icon}${t.short}`;
  });
  if (p.coinBonus) parts.push(`${coinIcon()}+${Math.round(p.coinBonus * 100)}%`);
  if (p.trophy) parts.push('Trophy');
  return parts.map((x) => `<span>${x}</span>`).join('');
}

/** What the Map says about the Titan of an open place; null while Titans are still to come. */
export function titanLine(engine: Engine, tier: number): HTMLElement | null {
  if (!met(engine)) return null;
  const t = engine.titan.view().titans.find((x) => x.tier === tier);
  if (!t || t.state === 'hidden') return null;
  const box = el('div', `tt-map${t.trophy ? ' is-tamed' : ''}`, `
    ${titanFace(tier, t.rank > 0)}
    <span class="tt-map-words"><b>${t.def.name}</b>${rankPips(t.rank)}${
      t.nextRank ? `<small class="tt-map-prize">${prizeWords(tier, t.nextRank)}</small>` : ''}</span>`, `titan-line-${tier}`);
  if (t.fights) {
    const fresh = t.fights === t.nextRank;
    const go = button(`btn ${fresh ? 'btn-gold can-buy' : 'btn-slate'} tt-map-go`, fresh ? `Fight ${RANK_NAMES[t.fights]}` : 'Fight again', `titan-go-${tier}`, () => openTitan(tier));
    box.append(go);
  }
  if (t.nextRank && t.cracksToWake > 0) {
    box.append(el('small', 'tt-map-wait', `${t.rank ? RANK_NAMES[t.nextRank] : 'Wakes'} in ${t.cracksToWake} ${t.cracksToWake === 1 ? 'crack' : 'cracks'}`));
  }
  return box;
}

/** Redraw the Map's line when any of this changes. */
export const titanSign = (engine: Engine): string => engine.state().titan.medals.join();

export interface TitanUi {
  readonly open: boolean;
  hide(): void;
  escape(): void;
}

export function createTitanUi(ui: UiContext, layer: HTMLElement, hooks: { closeSheets(): void; ready(): boolean }): TitanUi {
  const { engine } = ui;
  const screen = createTitanScreen(layer, ui);
  /** Ranks already tried this visit, as tier * 10 + rank. */
  const tried = new Set<number>();
  const show = (tier: number): void => {
    if (!hooks.ready()) return;
    const t = engine.titan.view().titans.find((x) => x.tier === tier);
    if (!t?.fights) return;
    tried.add(tier * 10 + t.fights);
    hooks.closeSheets();
    screen.show(tier);
  };
  openScreen = show;
  openAll = () => {
    if (!met(engine) || !hooks.ready()) return;
    hooks.closeSheets();
    screen.showHall();
  };

  // today's restless one borrows the bar for a moment, once a visit
  urgent((): UrgentEntry | null => {
    if (engine.state().unlockedTier < RESTLESS_FROM) return null;
    const { restless, titans } = engine.titan.view();
    if (!restless || restless.done) return null;
    const { name } = titans[restless.tier - 1]!.def;
    return {
      id: `titan-restless-${restless.tier}`, rank: STIRRED, icon: () => titanFace(restless.tier, true), label: 'Restless today',
      text: name, act: 'Go', go: () => openAll?.(),
    };
  });

  const awake = (t: TitanEntry): boolean => t.nextRank !== null && t.fights === t.nextRank;
  urgent((): UrgentEntry | null => {
    if (!met(engine)) return null;
    const here = engine.state().selectedTier;
    const { titans } = engine.titan.view();
    let best: TitanEntry | null = null;
    for (const t of titans) {
      if (!awake(t)) continue;
      const old = tried.has(t.tier * 10 + t.nextRank!);
      // the one at this bench first, then the newest place; those not tried yet before the rest
      if (!best || (!old && tried.has(best.tier * 10 + best.nextRank!)) || (t.tier === here || best.tier !== here)) best = t;
    }
    if (best) {
      const t = best;
      return {
        id: `titan-${t.tier}-${t.nextRank}`, rank: tried.has(t.tier * 10 + t.nextRank!) ? TRIED : AWAKE,
        icon: () => titanFace(t.tier, t.rank > 0), label: `Titan ${RANK_NAMES[t.nextRank!]}`, text: `${t.def.name} is awake`, act: 'Fight',
        go: () => show(t.tier),
      };
    }
    const t = titans.find((x) => x.tier === here);
    if (!t || !t.nextRank || t.cracksToWake <= 0 || t.cracksToWake >= STIRS) return null;
    return {
      id: `titan-sleeps-${t.tier}`, rank: ASLEEP, icon: () => titanFace(t.tier, t.rank > 0), label: '',
      text: `Titan wakes in ${t.cracksToWake} ${t.cracksToWake === 1 ? 'crack' : 'cracks'}`, ratio: 1 - t.cracksToWake / STIRS,
      go: () => ui.root.querySelector<HTMLElement>('[data-testid="nav-map"]')?.click(),
    };
  });

  // ---- it wakes: a banner over the bench, which then sinks into the objective bar with its Fight button
  const wake = el('div', 'tt-wake', '<span class="tt-wake-face"></span><span class="tt-wake-words"><small></small><b></b></span>', 'titan-wake');
  wake.setAttribute('role', 'status');
  /** Takes the line about the last one that woke back. */
  let unsay: (() => void) | null = null;
  const announce = (tier: number, rank: TitanRank): void => {
    const t = engine.titan.view().titans.find((x) => x.tier === tier);
    if (!t) return;
    wake.style.setProperty('--hue', lookOf(tier).hue);
    wake.style.setProperty('--light', lookOf(tier).light);
    wake.querySelector('.tt-wake-face')!.innerHTML = titanFace(tier, t.rank > 0);
    wake.querySelector('b')!.textContent = t.def.name;
    wake.querySelector('small')!.textContent = `${RANK_NAMES[rank]} is awake`;
    // in the band of news, like every other line: the rock, the dishes and the needle stay in sight
    const band = ui.root.querySelector<HTMLElement>('.toasts');
    if (band) {
      const at = band.getBoundingClientRect();
      const from = layer.getBoundingClientRect();
      Object.assign(wake.style, { left: `${at.left - from.left}px`, top: `${at.top - from.top}px`, width: `${at.width}px`, height: `${at.height}px` });
    }
    layer.append(wake);
    ui.sound.ui('bossEnter');
    const bar = ui.root.querySelector('.objective')?.getBoundingClientRect();
    const own = wake.getBoundingClientRect();
    const up = bar ? bar.top + bar.height / 2 - own.top - own.height / 2 : -160;
    const run = animate(wake, [
      { transform: 'scale(0.6)', opacity: 0 },
      { transform: 'scale(1.04)', opacity: 1, offset: 0.09 },
      { transform: 'none', opacity: 1, offset: 0.12 },
      { transform: 'none', opacity: 1, offset: 0.86 },
      { transform: `translateY(${up}px) scale(0.5)`, opacity: 0 },
    ], { duration: 2600, easing: 'ease-out' });
    if (run) run.onfinish = () => wake.remove();
  };

  const sync = (): void => setTrophies(met(engine) ? engine.state().titan.medals : []);
  sync();
  engine.on((e) => {
    if (e.type === 'titan-result' || e.type === 'reset' || e.type === 'unlock-tier') sync();
    if (e.type === 'titan-woke' && met(engine)) {
      // one of the stage's lines: it waits until the crystal has had its moment and the bench is still
      unsay?.();
      unsay = voice.say({ kind: 'news', seconds: 2.6, show: () => announce(e.tier, e.rank), hide: () => wake.remove() });
    }
    if (e.type === 'reset') {
      tried.clear();
      unsay?.();
      unsay = null;
    }
  });

  // Tests and pictures: put a Titan within reach, then walk in.
  const debug = window.__GEODE_DEBUG__;
  const prepare = debug?.openTitan;
  if (debug && prepare) {
    Object.defineProperty(debug, 'openTitan', {
      enumerable: true, configurable: true,
      value: (tier: number, rank?: TitanRank) => {
        prepare(tier, rank);
        sync();
        screen.hide();
        show(tier);
      },
    });
    Object.defineProperty(debug, 'titanFight', { enumerable: true, configurable: true, get: () => screen.probe() });
  }
  return screen;
}
