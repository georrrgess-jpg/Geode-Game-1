/**
 * A new player meets the interface one piece at a time: first the rock, CRACK and Power, then each
 * further button as the player reaches what it is for. Nothing looks unfinished meanwhile: the keys of the
 * dock lie under wooden lids with their picture carved in, the cards that are there share the row, and the
 * stage has the height of the bars that are not. What has been shown is kept in the save (as tip
 * ids), so a reload hides nothing again. A save from before this has none of it and shows everything.
 */
import { getCrystal, getTier, HAMMERS, MAX_TIER } from '../data/catalog';
import { TUTORIAL_DONE } from '../game/balance';
import { LADDER, NEW_GAME, onBoard, SHOW_ALL } from '../game/firstGoals';
import type { Engine, SoundSystem } from '../shared/types';
import { animate, burst, centreIn } from '../ui/dom';
import {
  buddyIcon, chestIcon, cloverIcon, crystalsIcon, giftIcon, goalsIcon, hammersIcon, keyIcon, lanternIcon, mapIcon, skillsIcon, trophyIcon,
} from '../ui/icons';
import { RANK, urgent, type UrgentEntry } from '../ui/objective';

export interface Staging {
  /** `inPlay`: no menu or pop-up covers the bench. `free`: and nothing is happening on it. */
  update(dt: number, inPlay: boolean, free: boolean): void;
  /** The lesson reached its last step: the goal bar is part of it. True when it arrives just now. */
  show(id: PieceId): boolean;
  /** The player chose to skip the lesson: hand over the whole game. */
  showAll(): void;
  /** A piece has only just come: other explanations wait. */
  settling(): boolean;
  reset(): void;
}

export type PieceId =
  | 'goals' | 'map' | 'crystals' | 'fortune' | 'levels' | 'buddy' | 'chest' | 'gift' | 'skills' | 'vault' | 'hammers' | 'dig';

interface Piece {
  id: PieceId;
  /** The nodes that slot in, the first one named by the announcement. */
  nodes: string;
  icon(): string;
  /** Two words over the text; "New" without them. */
  label?: string;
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
/** The Vault and the hammers once came together under the Vault's name: what `v7-show-vault` stands for is both. */
const seenId = (id: PieceId): string => `v7-show-${id === 'vault' ? 'keys' : id}`;

/** The next place is named after this many upgrades, or this many rocks for whoever saves up. */
const MAP_UPGRADES = 2;
const MAP_AT = 18;
const CRYSTAL_KINDS = 3;
const RARES_SEEN = 2;
/** The purse has met a few prices of Power by then. */
const FORTUNE_AT = 25;
const LEVELS_AT = 3;
/** The chest comes for the tenth goal, or this late for somebody who has left Pip in his egg. */
const CHEST_AT = 60;
const CHEST_LATE = 110;
/** Place 2 brings these. Whoever is slow on the road there gets them on the way, so that no quarter of an hour is empty. */
const GIFT_LATE = 130;
const SKILL_POINTS = 2;
const SKILLS_LATE = 108;
const VAULT_ROCKS = 25;
const VAULT_LATE = 165;
/** The hammers come with place 2, or as soon as the gems pay for the first of them: from then on gems are for something. */
const FIRST_HAMMER = Math.min(...HAMMERS.map((h) => h.gemCost).filter((cost) => cost > 0));
/** Five minutes at place 3. */
const DIG_ROCKS = 85;

/** Minutes a game has run, counted (as tips) up to where it calms down. */
const CALM_AFTER = 2;
/** Seconds between two arrivals: at first, and once the first two minutes are over: one new thing, then time to play with it. */
const REST = 30;
const CALM_REST = 108;
/** How long the bar speaks of one. */
const NEWS_SECONDS = 6;
/** While a piece lands the shell carries `data-arriving`, so that no card opens on top of it. */
const LANDING_MS = 1500;
/** Tips about menus leave a new piece this long to itself. */
const FRESH = 25;

export function createStaging(root: HTMLElement, engine: Engine, sound: SoundSystem): Staging {
  const has = (id: string): boolean => engine.state().tips.includes(id);
  const minutes = (): number => {
    let n = 0;
    while (n < CALM_AFTER && has(`v7-min-${n + 1}`)) n++;
    return n;
  };

  /** The next place can be paid for. */
  const canTravel = (): boolean => {
    const cost = engine.costs().nextTier;
    return cost !== null && engine.state().coins >= cost;
  };

  const place = (): number => engine.state().unlockedTier;
  const rocksAt = (tier: number): number => engine.state().tierCracks[tier - 1] ?? 0;
  const finds = (): Array<[string, number]> => Object.entries(engine.state().discovered).filter(([, n]) => n > 0);
  const raresSeen = (): number => finds().reduce((n, [id, k]) => n + (getCrystal(id).rarity === 'COMMON' ? 0 : k), 0);
  const nextPlace = (): ReturnType<typeof getTier> => getTier(Math.min(MAX_TIER, place() + 1));

  // The ladder: in the order in which they come when several are due (docs/DESIGN_V8.md, "Progression spine").
  const pieces: Piece[] = [
    {
      id: 'goals', nodes: '.topbar .objective, .nav-goals', icon: goalsIcon, text: () => 'Goals pay coins and gems', opens: 'nav-goals',
      due: () => engine.state().totalCracks >= 1,
      // the goal bar is its own announcement
      quiet: () => true,
    },
    {
      id: 'map', nodes: '.nav-map, .banner, .topbar .next-strip', icon: mapIcon, opens: 'nav-map', label: 'Next place',
      text: () => `${nextPlace().place}: ${nextPlace().crystalIds.length} new crystals`,
      due: () => engine.state().hammerLevel + engine.state().luckLevel - 2 >= MAP_UPGRADES || engine.state().totalCracks >= MAP_AT,
      now: () => place() > 1 || canTravel(),
      quiet: canTravel,
    },
    {
      id: 'crystals', nodes: '.nav-shelf', icon: crystalsIcon, text: () => 'See the crystals you found', opens: 'shelf-btn',
      due: () => finds().length >= CRYSTAL_KINDS,
    },
    {
      id: 'fortune', nodes: '.up-luck', icon: cloverIcon, text: () => 'Fortune finds more Rare rocks', opens: 'upgrade-info-luck',
      due: () => raresSeen() >= RARES_SEEN && engine.state().totalCracks >= FORTUNE_AT, now: () => engine.state().luckLevel > 1,
    },
    {
      // the badge has been there all along: now it says what it is for, and opens its road once by itself
      id: 'levels', nodes: '.artisan', icon: trophyIcon, text: () => 'Every level brings a prize', opens: 'artisan',
      due: () => engine.state().artisanLevel >= LEVELS_AT, quiet: () => true,
    },
    {
      id: 'buddy', nodes: '.up-chisel', icon: buddyIcon, text: () => 'More Buddy, more chips', opens: 'upgrade-info-chisel',
      // it comes with the first buddy, out of his egg
      due: () => engine.state().buddies.lead !== null, now: () => engine.state().chiselLevel > 0,
    },
    {
      id: 'chest', nodes: '.chest-btn', icon: chestIcon, text: () => `A chest every ${engine.chest().need} cracks`, opens: 'chest-btn',
      due: () => {
        const { totalCracks, chestsReady, buddies } = engine.state();
        return chestsReady > 0 && totalCracks >= (buddies.lead ? CHEST_AT : CHEST_LATE);
      },
    },
    {
      id: 'gift', nodes: '.nav-goals', icon: giftIcon, text: () => 'A gift for you, every day', opens: 'nav-goals',
      due: () => engine.daily().claimable && (place() > 1 || engine.state().totalCracks >= GIFT_LATE),
      // the gift itself opens a moment later
      quiet: () => true,
    },
    {
      id: 'skills', nodes: '.nav-skills', icon: skillsIcon, text: () => 'Skills: spend your first points', opens: 'nav-skills',
      due: () => engine.skills().points >= SKILL_POINTS && (place() > 1 || engine.state().totalCracks >= SKILLS_LATE),
    },
    {
      id: 'vault', nodes: '.vault-btn', icon: keyIcon, text: () => 'Keys win you hammer skins', opens: 'vault-btn',
      due: () => place() > 2 || rocksAt(2) >= VAULT_ROCKS || (engine.state().vault.keys > 0 && engine.state().totalCracks >= VAULT_LATE), now: () => has('vault-intro'),
    },
    {
      id: 'hammers', nodes: '.nav-shop, .gem-pill', icon: hammersIcon, text: () => 'Gems buy new hammers', opens: 'shop-btn',
      due: () => place() > 1 || engine.state().gems >= FIRST_HAMMER,
      now: () => engine.state().ownedHammers.length > 1,
    },
    {
      id: 'dig', nodes: '.dg-entry', icon: lanternIcon, text: () => 'A lantern! The Deep Dig is open', opens: 'dig-btn',
      due: () => engine.state().dig.lanterns > 0 && (place() > 3 || (place() > 2 && rocksAt(3) >= DIG_ROCKS)),
      now: () => engine.state().dig.runs > 0 || engine.state().dig.run !== null,
    },
  ];

  let staged = false;
  let since = Infinity; // seconds of play since the last arrival
  let playing = 0; // seconds of the minute now running
  let news: { piece: Piece; left: number } | null = null;
  let openRoad = false; // the badge is about to open its road by itself
  let landing = 0; // timer of the piece now landing

  const isShown = (p: Piece): boolean => onBoard(engine.state(), p.id);

  const paint = (): void => {
    root.classList.toggle('is-staged', staged);
    for (const p of pieces) root.classList.toggle(`show-${p.id}`, staged && isShown(p));
  };

  const begin = (): void => {
    const s = engine.state();
    // a save with nothing in it yet starts the new way; any other keeps what it had
    if (!s.tips.length && s.tutorial === 0 && s.totalCracks === 0 && s.lifetimeCoins === 0 && s.artisanLevel === 1) {
      engine.markTip(MARK);
      engine.markTip(LADDER);
    }
    staged = has(MARK) && pieces.some((p) => !isShown(p));
    since = Infinity;
    playing = 0;
    news = null;
    openRoad = false;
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
    openRoad = p.id === 'levels';
  };

  urgent((): UrgentEntry | null => {
    if (!news) return null;
    const { piece } = news;
    return {
      id: `new-${piece.id}`, rank: RANK.news, icon: () => piece.icon(), label: piece.label ?? 'New', text: piece.text(),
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
      if (!staged) return;
      // the clock of the game runs in the lesson and behind menus too: the player lives through it all the same
      since += dt;
      const n = minutes();
      if (n < CALM_AFTER && (playing += dt) >= 60) {
        playing -= 60;
        engine.markTip(`v7-min-${n + 1}`);
      }
      // nothing arrives behind a menu or in the lesson
      if (!inPlay || engine.state().tutorial < TUTORIAL_DONE) return;
      if (openRoad && free && since * 1000 > LANDING_MS + 500) {
        openRoad = false;
        if (engine.levelRoad().claimable.length > 0) root.querySelector<HTMLElement>('[data-testid="artisan"]')?.click();
        return;
      }
      // the last arrival has been read first, and later on nothing hurries any more
      const calm = minutes() >= CALM_AFTER;
      const hurry = since >= (calm ? CALM_REST : NEWS_SECONDS) && pieces.find((p) => !isShown(p) && p.now?.());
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
    settling: () => staged && since < FRESH,
    reset: begin,
  };
}
