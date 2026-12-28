/**
 * A new player meets the interface one piece at a time: first the rock, CRACK and Power, then each
 * further button as the player reaches what it is for. Nothing looks unfinished meanwhile: the keys of the
 * dock lie under wooden lids with their picture carved in, the cards that are there share the row, and the
 * stage has the height of the bars that are not. What has been shown is kept in the save (as tip
 * ids), so a reload hides nothing again. A save from before this has none of it and shows everything.
 */
import { getTier, MAX_TIER } from '../data/catalog';
import { DIG_UNLOCK_CRACKS } from '../dig/data';
import { TUTORIAL_DONE } from '../game/balance';
import { NEW_GAME, SHOW_ALL } from '../game/firstGoals';
import type { Engine, SoundSystem } from '../shared/types';
import { animate, burst, centreIn } from '../ui/dom';
import {
  buddyIcon, chestIcon, cloverIcon, crystalsIcon, goalsIcon, hammersIcon, lanternIcon, mapIcon, skillsIcon,
} from '../ui/icons';
import { RANK, urgent, type UrgentEntry } from '../ui/objective';

export interface Staging {
  /** `inPlay`: no menu or pop-up covers the bench. `free`: and nothing is happening on it. */
  update(dt: number, inPlay: boolean, free: boolean): void;
  /** The lesson reached its last step: the goal bar is part of it. True when it arrives just now. */
  show(id: PieceId): boolean;
  /** The player chose to skip the lesson: hand over the whole game. */
  showAll(): void;
  reset(): void;
}

export type PieceId = 'goals' | 'crystals' | 'skills' | 'fortune' | 'buddy' | 'dig' | 'chest' | 'map' | 'vault';

interface Piece {
  id: PieceId;
  /** The nodes that slot in, the first one named by the announcement. */
  nodes: string;
  icon(): string;
  text(): string;
  /** Where a tap on the announcement leads. */
  opens: string;
  due(): boolean;
  /** Something is waiting behind it: it cannot stay hidden. */
  now?(): boolean;
  /** The bar has something better to say than its line. */
  quiet?(): boolean;
}

const MARK = NEW_GAME;
const ALL = SHOW_ALL;
const seenId = (id: PieceId): string => `v7-show-${id}`;

/** Cracks and minutes at which pieces arrive. */
const GOALS_AT = 6;
const MAP_AT = 9;
const CRYSTALS_AT = 18;
const FORTUNE_AT = 25;
const CHEST_AT = 60;
/** Two points to spend. */
const SKILLS_LEVEL = 3;
const VAULT_MINUTES = 5;
/** Seconds of play between two arrivals, and how long the bar speaks of one. */
const REST = 9;
/** The same once the first two minutes are over: one new thing, then time to play with it. */
const CALM_AFTER = 2;
const CALM_REST = 90;
const NEWS_SECONDS = 6;
/** While a piece lands the shell carries `data-arriving`, so that no card opens on top of it. */
const LANDING_MS = 1500;

export function createStaging(root: HTMLElement, engine: Engine, sound: SoundSystem): Staging {
  const has = (id: string): boolean => engine.state().tips.includes(id);
  const minutes = (): number => {
    let n = 0;
    while (n < VAULT_MINUTES && has(`v7-min-${n + 1}`)) n++;
    return n;
  };

  /** The next place can be paid for. */
  const canTravel = (): boolean => {
    const cost = engine.costs().nextTier;
    return cost !== null && engine.state().coins >= cost;
  };

  // In the order in which they come when several are due (docs/DESIGN_V8.md, "Progression spine").
  const pieces: Piece[] = [
    {
      id: 'goals', nodes: '.topbar .objective, .nav-goals', icon: goalsIcon, text: () => 'Goals pay coins and gems', opens: 'nav-goals',
      due: () => engine.state().totalCracks >= GOALS_AT,
      // the goal bar is its own announcement
      quiet: () => true,
    },
    {
      id: 'map', nodes: '.nav-map, .banner', icon: mapIcon, opens: 'nav-map',
      text: () => `Next stop: ${getTier(Math.min(MAX_TIER, engine.state().unlockedTier + 1)).place}`,
      due: () => engine.state().totalCracks >= MAP_AT,
      now: () => engine.state().unlockedTier > 1 || canTravel(),
      quiet: canTravel,
    },
    {
      id: 'crystals', nodes: '.nav-shelf', icon: crystalsIcon, text: () => 'See the crystals you found', opens: 'shelf-btn',
      due: () => engine.state().totalCracks >= CRYSTALS_AT,
    },
    {
      id: 'fortune', nodes: '.up-luck', icon: cloverIcon, text: () => 'Fortune finds rarer geodes', opens: 'upgrade-info-luck',
      due: () => engine.state().totalCracks >= FORTUNE_AT, now: () => engine.state().luckLevel > 1,
    },
    {
      id: 'buddy', nodes: '.up-chisel', icon: buddyIcon, text: () => 'More Buddy, more chips', opens: 'upgrade-info-chisel',
      // it comes with the first buddy, out of his egg
      due: () => engine.state().buddies.lead !== null, now: () => engine.state().chiselLevel > 0,
    },
    {
      id: 'chest', nodes: '.chest-btn', icon: chestIcon, text: () => `A chest every ${engine.chest().need} cracks`, opens: 'chest-btn',
      due: () => engine.state().totalCracks >= CHEST_AT,
    },
    {
      id: 'skills', nodes: '.nav-skills', icon: skillsIcon, text: () => 'Skills: spend your first points', opens: 'nav-skills',
      due: () => engine.state().artisanLevel >= SKILLS_LEVEL,
    },
    {
      id: 'dig', nodes: '.dg-entry', icon: lanternIcon, text: () => 'The Deep Dig is open', opens: 'dig-btn',
      due: () => engine.state().totalCracks >= DIG_UNLOCK_CRACKS,
    },
    {
      id: 'vault', nodes: '.vault-btn, .nav-shop', icon: hammersIcon, text: () => 'New hammers and hammer skins', opens: 'vault-btn',
      due: () => minutes() >= VAULT_MINUTES && engine.state().unlockedTier > 1, now: () => has('vault-intro'),
    },
  ];

  let staged = false;
  let since = Infinity; // seconds of play since the last arrival
  let playing = 0; // seconds of the minute now running
  let news: { piece: Piece; left: number } | null = null;
  let landing = 0; // timer of the piece now landing

  const isShown = (p: Piece): boolean => has(seenId(p.id)) || has(ALL);

  const paint = (): void => {
    root.classList.toggle('is-staged', staged);
    for (const p of pieces) root.classList.toggle(`show-${p.id}`, staged && isShown(p));
  };

  const begin = (): void => {
    const s = engine.state();
    // a save with nothing in it yet starts the new way; any other keeps what it had
    if (!s.tips.length && s.tutorial === 0 && s.totalCracks === 0 && s.lifetimeCoins === 0 && s.artisanLevel === 1) engine.markTip(MARK);
    staged = has(MARK) && pieces.some((p) => !isShown(p));
    since = Infinity;
    playing = 0;
    news = null;
    paint();
  };

  /** It drops into its place with a stamp of light. */
  const arrive = (p: Piece): void => {
    const nodes = [...root.querySelectorAll<HTMLElement>(p.nodes)];
    const layer = root.querySelector<HTMLElement>('.layer-fx');
    nodes.forEach((node, i) => {
      // a bar across the whole screen has no room to grow
      const big = node.offsetWidth > root.clientWidth / 2 ? 0.02 : 0.7;
      animate(node, [
        { scale: String(1 + big), opacity: 0, offset: 0 },
        { scale: String(1 + big * 0.8), opacity: 1, offset: 0.25 },
        { scale: '0.92', opacity: 1, offset: 0.52, easing: 'ease-out' },
        { scale: String(1 + Math.min(0.06, big)), opacity: 1, offset: 0.72 },
        { scale: '1', opacity: 1, offset: 1 },
      ], { duration: 1000, delay: i * 140, easing: 'cubic-bezier(0.5, 0, 0.8, 0.5)', fill: 'backwards' });
      if (layer && node.getClientRects().length) {
        const at = centreIn(root, node);
        window.setTimeout(() => burst(layer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#2FE6C8'], 14, 58), 500 + i * 140);
      }
    });
    root.setAttribute('data-arriving', p.id);
    window.clearTimeout(landing);
    landing = window.setTimeout(() => root.removeAttribute('data-arriving'), LANDING_MS);
    sound.ui('open');
    window.setTimeout(() => sound.ui('reward'), 500);
  };

  const reveal = (p: Piece): void => {
    if (isShown(p)) return;
    engine.markTip(seenId(p.id));
    paint();
    arrive(p);
    since = 0;
    news = p.quiet?.() ? null : { piece: p, left: NEWS_SECONDS };
  };

  urgent((): UrgentEntry | null => {
    if (!news) return null;
    const { piece } = news;
    return {
      id: `new-${piece.id}`, rank: RANK.news, icon: () => piece.icon(), label: 'New', text: piece.text(),
      go: () => {
        news = null;
        root.querySelector<HTMLElement>(`[data-testid="${piece.opens}"]`)?.click();
      },
    };
  });

  begin();

  return {
    update(dt, inPlay, free) {
      if (news && (news.left -= dt) <= 0) news = null;
      // no time counts and nothing arrives behind a menu
      if (!inPlay || !staged || engine.state().tutorial < TUTORIAL_DONE) return;
      since += dt;
      playing += dt;
      const n = minutes();
      if (playing >= 60 && n < VAULT_MINUTES) {
        playing -= 60;
        engine.markTip(`v7-min-${n + 1}`);
      }
      // the last arrival has been read first, and later on nothing hurries any more
      const calm = minutes() >= CALM_AFTER;
      const read = since >= (calm ? CALM_REST : NEWS_SECONDS);
      const hurry = read && pieces.find((p) => !isShown(p) && p.now?.());
      if (hurry) return reveal(hurry);
      if (!free || since < (calm ? CALM_REST : REST)) return;
      const next = pieces.find((p) => !isShown(p) && p.due());
      if (next) reveal(next);
      else if (pieces.every(isShown)) {
        staged = false;
        paint();
      }
    },
    show(id) {
      const p = pieces.find((x) => x.id === id)!;
      if (!staged || isShown(p)) return false;
      reveal(p);
      return true;
    },
    showAll() {
      if (!staged) return;
      engine.markTip(ALL);
      staged = false;
      news = null;
      paint();
    },
    reset: begin,
  };
}
