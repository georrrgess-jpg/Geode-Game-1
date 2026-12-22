/**
 * Onboarding spotlight, first-time tips and the idle nudge. Owned by the OPENING agent.
 *
 * Six steps, advanced by real actions; the step lives in the save, so a reload resumes
 * it and Settings can replay it by setting it back to 0. Every action step also has a
 * timed or counted way out, so the player can never be stuck. After that each system
 * explains itself the first time it matters, and a player who pauses to wonder is shown
 * the best thing to do next.
 */
import './tutorial.css';
import { HAMMERS } from '../data/catalog';
import { TRAITS } from '../data/traits';
import {
  buddyChipMax, buddyFullBonus, FEVER_EVERY, FEVER_EVERY_CRUSHER, FEVER_PAYOUT,
  GOLDEN_MULT, HAMMER_LOOK_EVERY, HAMMER_MASTERY_BONUS, CRYSTAL_STAR_BONUS, MEGA_EVERY, MEGA_GEMS, MEGA_HITS, RARITY_MULT, RECUT_FAIL_MULT, RECUT_WIN_MULT,
  TUTORIAL_DONE,
} from '../game/balance';
import { OFFER_REVEAL_SECONDS } from '../game/engine';
import { computeStage, type Stage } from '../shared/layout';
import type { Engine, GameEvent, Rarity, RenderView, RockTrait, SoundSystem } from '../shared/types';
import { createNudge } from './nudge';
import { createSpotlight, type Box, type SpotScene } from './spotlight';
import { createTraitLabel } from './traitLabel';

export interface Tutorial {
  update(dt: number, view: RenderView): void;
  handle(e: GameEvent): void;
}

const STEPS = 6;
const STRIKE = 0;
const UPGRADE = 1;
const STREAK = 2;
const RARITY = 3;
const LEVEL = 4;
const GOALS = 5;

/** Seconds on an action step before a Next button offers a way past it. */
const PATIENCE = 22;

/** Sheets and pop-ups: the tutorial steps aside while any of these is open. */
const OVERLAYS = ['drawer', 'reveal', 'offline-modal', 'chest-modal', 'daily-modal', 'level-road', 'dig-screen', 'vault-screen', 'vault-intro']
  .map((t) => `[data-testid="${t}"]`)
  .join(',');

const TITLES = ['Swing the hammer', 'Power up', 'Build a streak', 'Rare shells', 'Your level', 'What to do next'];

const RECUT_TIP_AFTER = 1.6;

/** Seconds without a touch before the game points at the best next move. */
const IDLE_NUDGE = 9;

const percent = (part: number): number => Math.round(part * 100);

const RARE_LINE: Record<Exclude<Rarity, 'COMMON'>, string> = {
  RARE: 'Blue seams mean Rare: it pays 2x. Crack it open!',
  EPIC: 'Violet crystals mean Epic: it pays 5x. Crack it open!',
  MYTHIC: 'Gold and rainbow light mean Mythic: 10x! Crack it!',
};

type TipId =
  | 'recut' | 'fever' | 'mega' | 'golden' | 'buddy' | 'chest'
  | 'goal' | 'road' | 'map' | 'hammers' | 'hire' | 'fortune' | 'shelf'
  | 'skills' | 'mastery' | 'stars' | `trait-${RockTrait}`;

const TRAIT_IDS = Object.keys(TRAITS) as RockTrait[];
/** Tips about the rock in front of you: they cannot wait their turn. */
const URGENT: ReadonlySet<TipId> = new Set<TipId>(['recut', 'fever', 'mega', 'golden', ...TRAIT_IDS.map((t) => `trait-${t}` as const)]);
/** Tips that point at a control and let the game carry on. */
const OPEN_TIPS: ReadonlySet<TipId> = new Set<TipId>([
  'chest', 'goal', 'road', 'map', 'hammers', 'hire', 'fortune', 'shelf', 'skills', 'mastery', 'stars',
]);
/** Quiet time after one tip before the next one about the menus. */
const TIP_REST = 14;
/** Cracks of plain play between a tip (or a pop-up) and the next tip that can wait. */
const TIP_CRACKS = 6;
/** Shell height (px) under which cards are slimmed (tutorial.css uses the same limit). */
const SHORT = 620;
/** Tips needed to play what is on screen right now: they never wait for the gap. */
const ESSENTIAL: ReadonlySet<TipId> = new Set<TipId>(['recut', 'mega']);
const POPUPS = '[data-testid="reveal"], [data-testid="chest-modal"], [data-testid="daily-modal"]';

export function createTutorial(root: HTMLElement, engine: Engine, sound: SoundSystem): Tutorial {
  let step = -1;
  let age = 0; // seconds the current step has been on screen
  let cracks = 0; // player cracks during this step
  let misses = 0;
  let readOnlyRarity = false; // step 4 fell back to explaining instead of waiting
  let sawRare = false; // a coloured shell was already cracked during an earlier step
  let finishing = 0; // seconds left of the graduation banner
  let settle = 0.6; // short wait after start-up or a closing sheet
  let praise: { text: string; left: number; low: boolean } | null = null;
  let tip: { id: TipId; age: number; boxes: Box[] } | null = null;
  let tipRest = 0;
  let quietFrom = -Infinity; // cracks made when a tip or a pop-up last had the screen
  let paused = false;
  let idle = 0; // seconds since the player last touched anything
  let offered = 0; // seconds a sell-or-re-cut choice has been waiting

  const nudge = createNudge(root);
  const traitLabel = createTraitLabel(root);
  const spot = createSpotlight(root, () => next(), () => skip());

  const setPause = (on: boolean): void => {
    if (on === paused) return;
    paused = on;
    engine.setPaused(on, 'tutorial');
  };

  const hide = (): void => {
    spot.hide();
    setPause(false);
  };

  // ---------- finding things on screen ----------
  const find = (testid: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-testid="${testid}"]`);

  const boxOf = (node: Element | null): Box | null => {
    if (!node) return null;
    const b = node.getBoundingClientRect();
    if (b.width < 2 || b.height < 2 || getComputedStyle(node).visibility === 'hidden') return null;
    const o = root.getBoundingClientRect();
    return { x: b.left - o.left, y: b.top - o.top, w: b.width, h: b.height, r: 0 };
  };

  /** A lit hole around a control, following its own rounding. */
  const holeOn = (testid: string, pad = 5): Box | null => {
    let node: Element | null = find(testid);
    if (!node) return null;
    // Numbers sit inside their pill: light the whole pill.
    if (testid === 'coins' || testid === 'gems') node = node.closest('.pill') ?? node;
    // An upgrade is bought with the button on its card: light the whole card.
    if (testid.startsWith('upgrade-')) node = node.closest('.upcard') ?? node;
    const b = boxOf(node);
    if (!b) return null;
    const radius = parseFloat(getComputedStyle(node).borderTopLeftRadius) || 12;
    const h = b.h + pad * 2;
    return { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h, r: Math.min(radius + pad, h / 2, (b.w + pad * 2) / 2) };
  };

  const stageNow = (): Stage => {
    const width = root.clientWidth;
    const height = root.clientHeight;
    const top = root.querySelector<HTMLElement>('.topbar')?.offsetHeight
      ?? (() => {
        const b = boxOf(find('artisan'));
        return b ? b.y + b.h + 8 : 62;
      })();
    const bottom = root.querySelector<HTMLElement>('.dock')?.offsetHeight
      ?? (() => {
        const b = boxOf(find('upgrade-hammer')) ?? boxOf(find('crack-btn'));
        return b ? height - b.y + 8 : 206;
      })();
    const none = { x: 0, y: 0 };
    return computeStage({ width, height, dpr: 1, safeTop: top, safeBottom: bottom, coinTarget: none, gemTarget: none });
  };

  const circle = (x: number, y: number, r: number): Box => ({ x: x - r, y: y - r, w: r * 2, h: r * 2, r });
  const geodeHole = (s: Stage, k = 1.22): Box => circle(s.geode.x, s.geode.y, s.geode.r * k);
  const meterHole = (s: Stage): Box => ({ x: s.bar.x - 9, y: s.bar.y - 9, w: s.bar.w + 18, h: s.bar.h + 18, r: (s.bar.h + 18) / 2 });

  const tapAt = (b: Box | null, fx = 0.5, fy = 0.5, from?: 'above' | 'below'): SpotScene['hand'] => {
    if (!b) return null;
    return { x: b.x + b.w * fx, y: b.y + b.h * fy, from: from ?? (b.y > root.clientHeight * 0.45 ? 'above' : 'below') };
  };
  const pointCrack = (crack: Box | null): SpotScene['hand'] => tapAt(crack, 0.79, 0.42, 'above');
  const present = (...boxes: Array<Box | null>): Box[] => boxes.filter((b): b is Box => b !== null);

  /** The rock, the hammer beside it and the meter below: one block that no card may sit on. */
  const playArea = (s: Stage): Box => {
    const x = Math.max(0, s.geode.x - s.geode.r * 1.1);
    const y = s.geode.y - s.geode.r * 1.15;
    return { x, y, w: s.w - x, h: s.bar.y + s.bar.h + 6 - y, r: 0 };
  };

  /** What a card should stay off whatever it is saying: the play area, CRACK and the upgrade headings. */
  const protect = (): Box[] => {
    const s = stageNow();
    const heads = [...root.querySelectorAll('.upcard .up-head')].map(boxOf);
    // while the game holds still, CRACK is free ground
    // listed twice: covering the play area costs more than covering any control
    return present(playArea(s), playArea(s), meterHole(s), paused ? null : holeOn('crack-btn', 0), ...heads);
  };
  const showClear = (scene: SpotScene, dt: number): void => {
    spot.show({ ...scene, keep: [...scene.keep, ...protect()] }, dt);
  };

  // ---------- moving through the steps ----------
  const goto = (to: number): void => {
    engine.setTutorial(to > GOALS ? TUTORIAL_DONE : to);
  };

  const finish = (): void => {
    // The step is marked done once the banner has had its moment, so whatever the game
    // opens next (the daily gift) does not land on top of it.
    finishing = 1.7;
    hide();
    praise = null;
    const banner = document.createElement('div');
    banner.className = 'tut-ready';
    banner.setAttribute('role', 'status');
    banner.innerHTML = `<b>You're ready!</b><small>Happy cracking</small>${'<i></i>'.repeat(14)}`;
    banner.querySelectorAll('i').forEach((bit, i) => {
      const a = (i / 14) * Math.PI * 2;
      bit.style.setProperty('--dx', `${Math.cos(a) * (120 + (i % 3) * 26)}px`);
      bit.style.setProperty('--dy', `${Math.sin(a) * (70 + (i % 4) * 16)}px`);
    });
    // it celebrates from the news band, not over the rock
    const { news } = stageNow();
    banner.style.left = `${news.x + news.w / 2}px`;
    banner.style.top = `${news.y + news.h / 2}px`;
    root.appendChild(banner);
    sound.ui('reward');
    setTimeout(() => banner.remove(), 2100);
  };

  const advance = (text?: string, low = true): void => {
    if (step < 0 || step > GOALS || engine.state().tutorial !== step) return;
    sound.ui('step');
    if (step === GOALS) {
      if (finishing <= 0) finish();
      return;
    }
    praise = text ? { text, left: 1.35, low } : null;
    goto(step + 1);
  };

  function next(): void {
    if (tip) return closeTip();
    advance();
  }

  function skip(): void {
    praise = null;
    finishing = 0;
    goto(TUTORIAL_DONE);
    hide();
    sound.ui('close');
  }

  /** A tip is over: the next one waits its turn. */
  function endTip(): void {
    tip = null;
    tipRest = TIP_REST;
    quietFrom = engine.state().totalCracks;
  }

  function closeTip(): void {
    endTip();
    sound.ui('tap');
    hide();
  }

  const touched = (): void => {
    idle = 0;
    nudge.hide();
  };
  window.addEventListener('pointerdown', touched, true);
  window.addEventListener('keydown', touched, true);

  // Using the control a tip points at closes the tip first, so the press goes through.
  window.addEventListener('pointerdown', (ev) => {
    // The card's own buttons answer for themselves.
    if (!tip || tip.age < 0.4 || (ev.target instanceof Element && ev.target.closest('.tut'))) return;
    const o = root.getBoundingClientRect();
    const x = ev.clientX - o.left;
    const y = ev.clientY - o.top;
    // Open tips do not hold the game, so carrying on playing closes them once they have been read.
    const read = OPEN_TIPS.has(tip.id) && tip.age > 2.5;
    if (read || tip.boxes.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)) closeTip();
  }, true);
  window.addEventListener('keydown', (ev) => {
    if (tip && ev.key === 'Escape') closeTip();
  });

  // ---------- the six steps ----------
  const base = (key: string, text: string, extra: Partial<SpotScene>): SpotScene => ({
    key, title: TITLES[step], text, holes: [], hand: null, dim: true, step, steps: STEPS, next: null, skip: true,
    tone: 'say', keep: [], ...extra,
  });

  /** An action step offers Next once the player has clearly had long enough. */
  const patience = (): string | null => (age > PATIENCE ? 'Next' : null);

  const stepScene = (v: RenderView): SpotScene | 'wait' => {
    const s = engine.state();
    const stage = stageNow();
    const ready = v.phase === 'IDLE' || v.phase === 'FEVER';
    const crack = holeOn('crack-btn', 7);

    switch (step) {
      case STRIKE: {
        if (cracks >= 4) {
          advance();
          return 'wait';
        }
        const text = misses === 0
          ? 'Tap CRACK when the red pointer is in the green.'
          : misses === 1
            ? 'So close! Wait for the pointer to reach the green, then tap.'
            : 'Watch it slide, and tap as it crosses the middle.';
        return base('strike', text, {
          holes: present(meterHole(stage), geodeHole(stage), crack), hand: pointCrack(crack), next: patience(),
        });
      }
      case UPGRADE: {
        const cost = engine.costs().hammer;
        const affordable = s.coins >= cost;
        if ((affordable && cracks >= 8) || cracks >= 16) {
          advance();
          return 'wait';
        }
        const card = holeOn('upgrade-hammer', 6);
        const price = boxOf(find('upgrade-hammer'));
        // Point from underneath when there is room, leaving the card's words in view.
        const side = price && root.clientHeight - (price.y + price.h) > 74 ? 'below' : 'above';
        if (affordable && card) {
          return base('buy', 'Spend your coins: tap POWER and every crack pays more.', {
            holes: present(card, holeOn('coins', 4)), hand: tapAt(price, 0.62, 0.66, side), next: patience(),
          });
        }
        // A replay by someone who knows Power already: just say it.
        if (s.hammerLevel > 1) {
          if (!ready && !paused) return 'wait';
          return base('buy-told', 'POWER makes every crack pay more coins.', { holes: present(card), next: 'Next' });
        }
        const have = Math.floor(s.coins);
        return base('earn', `Coins are your pay. Crack until you have ${cost} for POWER (${have}/${cost}).`, {
          holes: present(meterHole(stage), geodeHole(stage), crack), hand: pointCrack(crack), next: patience(),
        });
      }
      case STREAK: {
        if (cracks >= 6) {
          advance();
          return 'wait';
        }
        const badge = v.streak > 0 ? holeOn('streak', 4) : null;
        return base('streak', 'Green means Perfect. Perfects in a row build a streak that pays more.', {
          holes: present(meterHole(stage), crack, badge), hand: pointCrack(crack), next: patience(),
          keep: [geodeHole(stage, 1)],
        });
      }
      case RARITY: {
        const rarity = v.geode.rarity;
        if (!readOnlyRarity && rarity !== 'COMMON') {
          return base(`rare-${v.geode.id}`, RARE_LINE[rarity], {
            holes: present(geodeHole(stage, 1.18), crack), hand: pointCrack(crack), next: patience(),
          });
        }
        if (readOnlyRarity || sawRare || cracks >= 5 || age > 40) {
          if (!ready && !paused) return 'wait';
          readOnlyRarity = true;
          return base('rare-told', `The shell shows the prize: blue is Rare (${RARITY_MULT.RARE}x), violet Epic (${RARITY_MULT.EPIC}x), gold Mythic (${RARITY_MULT.MYTHIC}x).`, {
            holes: [geodeHole(stage, 1.18)], next: 'Next',
          });
        }
        return base('rare-wait', 'Keep cracking. A shinier shell is on its way.', {
          dim: false, keep: [geodeHole(stage, 1.25), meterHole(stage)],
        });
      }
      case LEVEL: {
        if (!ready && !paused) return 'wait';
        const badge = holeOn('artisan', 6);
        return base('level', 'Cracking earns XP. Every level brings a reward: tap your badge to see them.', {
          holes: present(badge), hand: tapAt(badge, 0.6, 0.86, 'below'), next: 'Next',
        });
      }
      default: {
        if (!ready && !paused) return 'wait';
        const goal = holeOn('goal-pill', 5);
        const chest = holeOn('chest-btn', 5);
        return base('goals', `This bar always shows your next goal. Every ${engine.chest().need} cracks also fill a prize chest!`, {
          holes: present(goal, chest), hand: tapAt(goal, 0.3, 0.5), next: 'Start cracking', skip: false,
        });
      }
    }
  };

  /** Steps that only explain something hold the game still. */
  const isReadOnly = (scene: SpotScene): boolean =>
    scene.key === 'buy-told' || scene.key === 'rare-told' || scene.key === 'level' || scene.key === 'goals';

  // ---------- one-time tips ----------
  const nextHammerCost = (owned: readonly string[]): number =>
    Math.min(...HAMMERS.filter((h) => !owned.includes(h.id)).map((h) => h.gemCost));

  const tipWanted = (v: RenderView, resting: boolean): TipId | null => {
    const s = engine.state();
    const seen = s.tips ?? [];
    const ready = v.phase === 'IDLE' || v.phase === 'FEVER';
    const calm = v.phase === 'IDLE' && !v.recutOffer;
    const test: Array<[TipId, () => boolean]> = [
      // the find gets its fanfare first
      ['recut', () => offered > RECUT_TIP_AFTER && find('recut-go') !== null],
      ['fever', () => v.feverActive],
      ['mega', () => ready && v.geode.isMega && v.geode.hitsDone === 0],
      ['golden', () => ready && v.geode.isGolden],
      // a special rock is introduced once it has landed and can be looked at
      ...TRAIT_IDS.map((t): [TipId, () => boolean] => [
        `trait-${t}`, () => ready && v.geode.trait === t && v.geode.hitsDone === 0 && v.time - v.geode.spawnedAt > 0.7,
      ]),
      ['buddy', () => ready && s.chiselLevel > 0],
      ['chest', () => ready && s.chestsReady > 0],
      ['goal', () => calm && engine.goals().some((g) => g.done)],
      ['road', () => calm && engine.levelRoad().claimable.length > 0],
      ['skills', () => calm && engine.skills().points > 0 && engine.skills().spent === 0],
      ['mastery', () => calm && engine.hammerMastery(s.equippedHammer).level > 0],
      // bronze comes with the find itself: explain stars at the first silver
      ['stars', () => calm && Object.keys(s.discovered).some((id) => engine.crystalStars(id) >= 2)],
      ['map', () => {
        const next = engine.costs().nextTier;
        return calm && next !== null && s.coins >= next;
      }],
      ['hammers', () => calm && s.gems >= nextHammerCost(s.ownedHammers)],
      ['hire', () => calm && s.chiselLevel === 0 && s.coins >= engine.costs().chisel],
      ['fortune', () => calm && s.luckLevel === 1 && s.coins >= engine.costs().luck],
      ['shelf', () => calm && s.totalCracks >= 14 && Object.keys(s.discovered).length >= 4],
    ];
    const spaced = s.totalCracks - quietFrom >= TIP_CRACKS;
    const due = (id: TipId): boolean => ESSENTIAL.has(id) || (spaced && (!resting || URGENT.has(id)));
    return test.find(([id, on]) => due(id) && !seen.includes(id) && on())?.[0] ?? null;
  };

  const tipScene = (id: TipId, v: RenderView): SpotScene | null => {
    const stage = stageNow();
    const crack = holeOn('crack-btn', 7);
    const open = OPEN_TIPS.has(id);
    const say = (title: string, text: string, extra: Partial<SpotScene>): SpotScene =>
      base(`tip-${id}`, text, {
        title, step: null, skip: false, next: 'Got it', dim: !open,
        // the game carries on behind an open tip, so its card stays off the play controls
        keep: open ? present(crack, meterHole(stage)) : [],
        ...extra,
        // on a short phone the lit ring does the pointing: a hand would take the card's only room
        ...(open && root.clientHeight <= SHORT ? { hand: null } : null),
      });
    /** A tip that points at one control. */
    const point = (testid: string, title: string, text: string): SpotScene | null => {
      const hole = holeOn(testid, 5);
      return hole ? say(title, text, { holes: [hole], hand: tapAt(hole, 0.6, 0.6) }) : null;
    };
    switch (id) {
      case 'recut': {
        if (!v.recutOffer || (v.split && v.split.t < OFFER_REVEAL_SECONDS)) return null;
        const sell = holeOn('recut-sell', 5);
        const go = holeOn('recut-go', 5);
        if (!sell || !go) return null;
        return say('Re-Cut', `Epic and Mythic only: sell now, or win the dial for ${RECUT_WIN_MULT}x coins. Miss and get ${percent(RECUT_FAIL_MULT)}%.`, { holes: [sell, go] });
      }
      case 'fever': {
        if (!v.feverActive) return null;
        const every = engine.state().equippedHammer === 'fever' ? FEVER_EVERY_CRUSHER : FEVER_EVERY;
        return say('Gold Fever!', `Every ${every} cracks: ${FEVER_PAYOUT}x coins for ${Math.round(v.feverDuration)} seconds. Tap fast!`, {
          holes: present(crack), hand: pointCrack(crack),
        });
      }
      case 'mega':
        if (!v.geode.isMega) return null;
        return say('Mega Geode', `Every ${MEGA_EVERY}th rock is huge. Land ${MEGA_HITS} hits to burst it: big coins and ${MEGA_GEMS} gems.`, { holes: present(geodeHole(stage, 1.18), crack), hand: pointCrack(crack) });
      case 'golden':
        if (!v.geode.isGolden) return null;
        return say('Golden Geode!', `A lucky find: it pays ${GOLDEN_MULT}x coins. Aim for the middle!`, { holes: present(geodeHole(stage, 1.18), crack), hand: pointCrack(crack) });
      case 'buddy': {
        const b = stage.chisel;
        const level = engine.state().chiselLevel;
        return say('Meet your buddy', `He chips the waiting rock: ${buddyChipMax(level)} chips pay +${percent(buddyFullBonus(level))}% coins. Only your hit opens it!`, {
          holes: [circle(b.x, b.y - b.size * 0.5, Math.max(30, b.size * 0.85))],
        });
      }
      case 'chest':
        if (engine.state().chestsReady <= 0) return null;
        return point('chest-btn', 'Chest ready!', `${engine.chest().need} cracks filled it. Tap the chest to win three prizes.`);
      case 'goal':
        if (!engine.goals().some((g) => g.done)) return null;
        return point('goal-pill', 'Goal complete!', 'Tap Claim on the goal bar to take your prize. A new goal takes its place.');
      case 'road':
        if (engine.levelRoad().claimable.length === 0) return null;
        return point('artisan', 'Level reward', 'A reward waits on your Level Road. Tap your level badge to claim it.');
      case 'map':
        return point('nav-map', 'A new place!', 'You can afford the next dig site. Open the Map: its rocks pay far more.');
      case 'hammers':
        return point('shop-btn', 'Special hammers', `You can afford one: each changes how you play. Your own also evolves every ${HAMMER_LOOK_EVERY} Power levels.`);
      case 'hire':
        if (engine.state().chiselLevel > 0) return null;
        return point('upgrade-chisel', 'Hire a buddy', `He chips waiting rocks for up to +${percent(buddyFullBonus(1))}% coins. He never opens them: that is your job.`);
      case 'fortune':
        if (engine.state().luckLevel > 1) return null;
        return point('upgrade-luck', 'Fortune', 'Makes Rare, Epic and Mythic geodes turn up more often.');
      case 'shelf':
        return point('shelf-btn', 'Crystal Shelf', 'Every find lands here. Complete a set of six for a lasting coin boost.');
      case 'skills':
        if (engine.skills().points <= 0) return null;
        return point('nav-skills', 'Skill point!', 'Each artisan level gives a point. Spend it on a skill: aim, fortune or workshop.');
      case 'mastery':
        return point('shop-btn', 'Hammer mastery', `Cracking trains your hammer. Each mastery level adds +${percent(HAMMER_MASTERY_BONUS)}% coins while you hold it.`);
      case 'stars':
        return point('shelf-btn', 'Crystal stars', `Find a crystal 5 and 25 times for silver and gold stars. Every star adds +${CRYSTAL_STAR_BONUS * 100}% coins.`);
      case 'trait-studded':
      case 'trait-volatile':
      case 'trait-armored':
      case 'trait-twin': {
        const trait = id.slice(6) as RockTrait;
        if (v.geode.trait !== trait) return null;
        const def = TRAITS[trait];
        return say(`${def.name} rock`, def.tip, { holes: present(geodeHole(stage, 1.18), crack), hand: pointCrack(crack) });
      }
    }
  };

  // ---------- "what now?" ----------
  const nudgeTarget = (): [testid: string, label: string] => {
    const s = engine.state();
    const costs = engine.costs();
    if (s.chestsReady > 0) return ['chest-btn', 'Open your chest!'];
    if (engine.goals().some((g) => g.done)) return ['goal-pill', 'Claim your prize!'];
    if (engine.levelRoad().claimable.length > 0) return ['artisan', 'Level reward!'];
    if (costs.nextTier !== null && s.coins >= costs.nextTier) return ['nav-map', 'New place!'];
    const upgrades: Array<[string, number]> = [['upgrade-hammer', costs.hammer], ['upgrade-luck', costs.luck]];
    const can = upgrades
      .filter(([id, cost]) => {
        const kind = id === 'upgrade-hammer' ? 'hammer' : 'luck';
        const level = kind === 'hammer' ? s.hammerLevel : s.luckLevel;
        return s.coins >= cost && level < engine.upgradeLimit(kind).cap;
      })
      .sort((a, b) => a[1] - b[1])[0];
    if (engine.skills().points > 0) return ['nav-skills', 'Skill point!'];
    if (can) return [can[0], 'Upgrade ready!'];
    return ['crack-btn', 'Tap when it is green!'];
  };

  const runNudge = (dt: number, v: RenderView): void => {
    idle += dt;
    if (idle < IDLE_NUDGE || v.phase !== 'IDLE' || v.recutOffer) return nudge.hide();
    const [testid, label] = nudgeTarget();
    const box = holeOn(testid, 0);
    if (!box) return nudge.hide();
    nudge.show(box, label, testid === 'goal-pill', testid === 'crack-btn' ? null : holeOn('crack-btn', 0));
  };

  const blocked = (v: RenderView): boolean =>
    v.phase === 'OFFLINE_CLAIM'
    || (root.hasAttribute('data-reveal-pending') && !v.recutOffer)
    || [...root.querySelectorAll(OVERLAYS)].some((n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden');

  const update = (dt: number, v: RenderView): void => {
    traitLabel.update(v, blocked(v) || finishing > 0 ? null : stageNow);
    const s = engine.state();
    const now = s.tutorial ?? TUTORIAL_DONE;
    const running = now < TUTORIAL_DONE;
    root.classList.toggle('tut-on', running);
    if (now !== step) {
      // fresh out of the lesson: let the player play before the first tip
      if (!running && step >= 0 && step < TUTORIAL_DONE) quietFrom = s.totalCracks;
      step = now;
      age = cracks = misses = 0;
      readOnlyRarity = false;
      setPause(false);
      if (running) tip = null;
    }
    if (running) nudge.hide();
    if (!running || now === STRIKE) sawRare = false;
    if (running && now > GOALS) return goto(TUTORIAL_DONE);
    tipRest = Math.max(0, tipRest - dt);
    offered = v.recutOffer && !(v.split && v.split.t < OFFER_REVEAL_SECONDS) ? offered + dt : 0;

    if (finishing > 0) {
      finishing -= dt;
      if (finishing <= 0 && step === GOALS) goto(TUTORIAL_DONE);
      return;
    }

    if (blocked(v)) {
      if (root.querySelector(POPUPS)) quietFrom = s.totalCracks;
      // Opening the thing being explained counts as understanding it.
      if (step === LEVEL && find('level-road')) goto(GOALS);
      if (step === GOALS && (find('chest-modal') || root.querySelector('[data-drawer="goals"]'))) {
        finishing = 0;
        goto(TUTORIAL_DONE);
      }
      settle = 0.3;
      idle = 0;
      hide();
      nudge.hide();
      return;
    }
    if (settle > 0) {
      settle -= dt;
      return;
    }

    if (praise) {
      praise.left -= dt;
      const busy = v.phase === 'SWINGING' || v.phase === 'SPLITTING';
      if (praise.left <= 0 && (!busy || praise.left < -1.5)) praise = null;
      else {
        const stage = stageNow();
        setPause(false);
        showClear({
          key: `praise-${step}`, text: praise.text, holes: [], hand: null, dim: false, step, steps: STEPS,
          next: null, skip: false, tone: 'praise', keep: [geodeHole(stage, 1.3), meterHole(stage)],
          // praise for a strike waits under the meter, clear of the grade and the split
          at: praise.low ? stage.bar.y + stage.bar.h + 70 : undefined,
        }, dt);
        return;
      }
    }

    if (running) {
      age += dt;
      const scene = stepScene(v);
      if (scene === 'wait') return hide();
      setPause(isReadOnly(scene));
      showClear(scene, dt);
      return;
    }

    if (!tip) {
      const id = tipWanted(v, tipRest > 0);
      if (!id) {
        hide();
        return runNudge(dt, v);
      }
      tip = { id, age: 0, boxes: [] };
      engine.markTip(id);
      sound.ui('open');
    }
    nudge.hide();
    idle = 0;
    tip.age += dt;
    const scene = tipScene(tip.id, v);
    // Fever is a rush and pointers can wait: those tips leave on their own.
    const spent = (tip.id === 'fever' && tip.age > 4.5) || (OPEN_TIPS.has(tip.id) && tip.age > 9);
    if (!scene || spent) {
      endTip();
      return hide();
    }
    tip.boxes = scene.holes;
    // Open tips ask for a real action, so the game keeps running behind them.
    setPause(!OPEN_TIPS.has(tip.id));
    showClear(scene, dt);
  };

  return {
    update,
    handle(e: GameEvent) {
      if (e.type === 'reset') {
        praise = null;
        tip = null;
        quietFrom = -Infinity;
        finishing = 0;
        step = -1;
        idle = 0;
        nudge.hide();
        return hide();
      }
      // Events can outrun the frame loop, so read the step from the save.
      if (engine.state().tutorial !== step || step < 0 || step > GOALS) return;
      if (e.type === 'impact' && !e.isAuto) {
        if (step === STRIKE) {
          if (e.grade === 'MISS') misses++;
          else advance(e.grade === 'GOOD' ? 'Nice crack! The green middle pays even more.' : 'Perfect strike! Great timing.');
        } else if (step === STREAK && (e.grade === 'PERFECT' || e.grade === 'JACKPOT')) {
          advance('Perfect! Keep them coming to grow your streak.');
        }
      } else if (e.type === 'split' && !e.result.isAuto) {
        cracks++;
        if (step < RARITY && e.result.rarity !== 'COMMON') sawRare = true;
        if (step === RARITY && e.result.rarity !== 'COMMON') advance('Beautiful! Rarer shells pay far more.');
      } else if (e.type === 'upgrade' && step === UPGRADE) {
        advance('Powered up! Every crack pays more now.', false);
      } else if (e.type === 'fever-start') {
        praise = null;
      }
    },
  };
}
