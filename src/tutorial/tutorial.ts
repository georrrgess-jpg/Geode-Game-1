/**
 * Onboarding spotlight, first-time tips and the idle nudge. Owned by the OPENING agent.
 *
 * Its steps are advanced by real actions; the step lives in the save, so a reload resumes
 * it and Settings can replay it by setting it back to 0. Every action step also has a
 * timed or counted way out, so the player can never be stuck. After that each system
 * explains itself the first time it matters, and a player who pauses to wonder is shown
 * the best thing to do next.
 */
import './tutorial.css';
import { MOLE_ODDS } from '../game/critter';
import { isReady as isReadyEgg } from '../buddy/eggs';
import { onBoard } from '../game/firstGoals';
import { formatNum } from '../shared/theme';
import { TRAITS } from '../data/traits';
import { themOf } from '../buddy/portrait';
import { BUDDIES, type BuddyId } from '../buddy/roster';
import {
  buddyFullBonus, FEVER_EVERY, FEVER_EVERY_CRUSHER,
  GOLDEN_MULT, HAMMER_MASTERY_BONUS, MEGA_GEMS, MEGA_HITS, RARITY_MULT, RECUT_WIN_MULT,
  SHELF_BONUS, TUTORIAL_DONE,
  tooDear,
} from '../game/balance';
import { getTier, HAMMERS } from '../data/catalog';
import { OFFER_REVEAL_SECONDS, TUTORIAL_RARITY_STEP } from '../game/engine';
import { computeStage, type Stage } from '../shared/layout';
import type { CrackResult, Engine, GameEvent, Rarity, RenderView, RockTrait, SoundSystem } from '../shared/types';
import { animate } from '../ui/dom';
import { voice } from '../ui/voice';
import { createNudge } from './nudge';
import { stageBox } from '../ui/stageBox';
import { createSpotlight, type Box, type SpotScene } from './spotlight';
import { createStaging } from './staging';
import { createTraitLabel } from './traitLabel';
import { ruleSounds } from '../render/fxPlaceRule';

export interface Tutorial {
  update(dt: number, view: RenderView): void;
  handle(e: GameEvent): void;
}

const STEPS = 5;
const STRIKE = 0;
const UPGRADE = 1;
const STREAK = 2;
const RARITY = TUTORIAL_RARITY_STEP;
/** Was a step of its own; the badge now explains itself at level 3 (staging.ts). The number stays, for saves. */
const LEVEL = 4;
const GOALS = 5;

/** Seconds on an action step before a Next button offers a way past it. */
const PATIENCE = 22;

/** Sheets and pop-ups: the tutorial steps aside while any of these is open. */
const OVERLAYS = ['drawer', 'reveal', 'offline-modal', 'chest-modal', 'daily-modal', 'level-road', 'dig-screen', 'titan-fight', 'vault-screen', 'vault-intro', 'vault-found']
  .map((t) => `[data-testid="${t}"]`)
  .join(',');

const TITLES = ['Swing the hammer', 'Power up', 'Build a streak', 'Rare shells', '', 'Your first goal'];

/** The bench has settled and the coins of the last crack are home before the lesson speaks over it. */
const COINS_HOME = 1.5;
const BENCH_QUIET = 0.45;
/** The prize flies into the wallet before the lesson closes. */
const PRIZE_FLIGHT = 1.1;
/** The lesson looks around this often, and at once when the rock or the phase changes. */
const LOOK_EVERY = 0.1;
/** Cracks after which the last step stops waiting for the claim. */
const CLAIM_CRACKS = 6;
/** Seconds a finished goal is pointed at before it pays by itself. */
const CLAIM_WAITS = 5;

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
  | 'mole' | 'pattern' | 'recut' | 'fever' | 'fever-near' | 'mega' | 'golden' | 'buddy' | 'chest'
  | 'road' | 'map' | 'hammers' | 'hire' | 'fortune' | 'shelf'
  | 'skills' | 'mastery' | 'stars' | `trait-${RockTrait}`;

const TRAIT_IDS = Object.keys(TRAITS) as RockTrait[];
/** Tips about the rock in front of you: they cannot wait their turn. */
const TRAIT_TIP = (t: RockTrait): TipId => `trait-${t}`;
const URGENT: ReadonlySet<TipId> = new Set<TipId>(['recut', 'fever', 'fever-near', 'mega', 'golden', 'pattern', ...TRAIT_IDS.map((t) => `trait-${t}` as const)]);
/** Whoever has opened so many rocks has met them all: the ribbon and the sign are enough. */
const KNOWS_TRAITS = 300;
/** What a special rock does: one line in the chip, on the narrowest phone too. */
const TRAIT_TIPS: Record<RockTrait, string> = {
  studded: 'A good hit keeps the gems.',
  volatile: 'A Perfect pays far more.',
  armored: 'Two hits. It pays more.',
  twin: 'Two crystals in one rock!',
};
/** The control each menu tip points at. */
const TIP_TARGET: Partial<Record<TipId, string>> = {
  'fever-near': 'fever-count', chest: 'chest-btn', road: 'artisan', map: 'nav-map', hammers: 'shop-btn', hire: 'goal-pill',
  fortune: 'upgrade-luck', shelf: 'shelf-btn', skills: 'nav-skills', mastery: 'shop-btn', stars: 'shelf-btn',
};
/** This many cracks before the first Gold Fever the count on CRACK is explained. */
const FEVER_NEAR = 5;
const feverNeed = (v: RenderView): number => (v.equippedHammer === 'fever' ? FEVER_EVERY_CRUSHER : FEVER_EVERY);
/** Quiet time after one tip before the next one about the menus. */
const TIP_REST = 14;
/** Cracks of plain play between a tip (or a pop-up) and the next tip that can wait. */
const TIP_CRACKS = 6;
/** Tips needed to play what is on screen right now: they never wait for the gap. */
const ESSENTIAL: ReadonlySet<TipId> = new Set<TipId>(['recut', 'mega', 'mole', 'fever-near']);
const POPUPS = '[data-testid="reveal"], [data-testid="chest-modal"], [data-testid="daily-modal"]';

export function createTutorial(root: HTMLElement, engine: Engine, sound: SoundSystem): Tutorial {
  let step = -1;
  let clock = 0; // seconds of lesson in all
  let age = 0; // seconds the current step has been on screen
  let cracks = 0; // player cracks during this step
  let misses = 0;
  let readOnlyRarity = false; // step 4 fell back to explaining instead of waiting
  let sawRare = false; // a coloured shell was already cracked during an earlier step
  let finishing = 0; // seconds left of the graduation banner
  let settle = 0.6; // short wait after start-up or a closing sheet
  let praise: { title?: string; text: string; left: number; crystal?: string } | null = null;
  let sincePay = 99; // seconds since coins were last paid out
  let claimed = 0; // seconds left of the first prize flying home
  let paidOnce = false; // the first prize has been taken in this lesson
  let pointing = 0; // seconds the finished goal has been pointed at
  let bounced = false; // POWER has had its one bounce
  let unseen = 0; // time not yet handed to the lesson
  let looked = ''; // what the bench was doing at the last look
  /** The tip whose turn it is. It is `up` while the stage's voice lets it speak; `age` counts only then. */
  let tip: { id: TipId; age: number; boxes: Box[]; rock: number; up: boolean; takeBack: () => void } | null = null;
  let toldRock = -1; // the rock whose trait a tip has explained: its name plate stays away
  let tipRest = 0;
  let quietFrom = -Infinity; // cracks made when a tip or a pop-up last had the screen
  let paused = false;
  let idle = 0; // seconds since the player last touched anything
  let offered = 0; // seconds a sell-or-re-cut choice has been waiting

  const nudge = createNudge(root);
  const traitLabel = createTraitLabel(root);
  const spot = createSpotlight(root, () => next(), () => skip());
  const staging = createStaging(root, engine, sound);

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

  /** `anyway` measures a place that is empty for now. */
  const boxOf = (node: Element | null, anyway = false): Box | null => {
    if (!node) return null;
    const b = node.getBoundingClientRect();
    if (b.width < 2 || b.height < 2 || (!anyway && getComputedStyle(node).visibility === 'hidden')) return null;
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

  const none = { x: 0, y: 0 };
  let stageAt: ReturnType<typeof stageBox> = null;
  let stageWas: Stage | null = null;
  const stageNow = (): Stage => {
    const now = stageBox(root);
    if (now) {
      if (now === stageAt && stageWas) return stageWas;
      stageAt = now;
      return (stageWas = computeStage({
        width: now.width, height: now.height, dpr: 1, safeTop: now.top, safeBottom: now.bottom, coinTarget: none, gemTarget: none,
      }));
    }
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
    return computeStage({ width, height, dpr: 1, safeTop: top, safeBottom: bottom, coinTarget: none, gemTarget: none });
  };

  /** Everything between the header and the dock: the rock, the hammer, the find and the meter. */
  const stageLight = (s: Stage): Box => ({ x: -60, y: s.y, w: s.w + 120, h: s.h, r: 0 });

  const tapAt = (b: Box | null, fx = 0.5, fy = 0.5, from?: 'above' | 'below'): SpotScene['hand'] => {
    if (!b) return null;
    const x = b.x + b.w * fx;
    const y = b.y + b.h * fy;
    return { x, y, from: from ?? (b.y > root.clientHeight * 0.45 ? 'above' : 'below') };
  };
  /** From below, or from the side when there is no room for the wrist or `under` would be hidden. */
  const tapUp = (b: Box | null, fy: number, sideX: number, under: Box | null = null): SpotScene['hand'] => {
    if (!b) return null;
    const y = b.y + b.h * fy;
    const crowded = root.clientHeight - y < 50 || (under !== null && under.y > b.y + b.h / 2);
    return crowded ? { x: b.x + b.w * sideX, y: b.y + b.h * 0.5, from: 'right' } : tapAt(b, 0.5, fy, 'below');
  };
  /** The fingertip on the word itself: it hides neither the word, the flame counter nor the card. */
  const pointCrack = (): SpotScene['hand'] => tapUp(boxOf(root.querySelector('.crack-text')), 0.8, 0.96, boxOf(root.querySelector('.crack-count')));
  const present = (...boxes: Array<Box | null>): Box[] => boxes.filter((b): b is Box => b !== null);

  /**
   * What a card is placed by, measured when it comes up and twice while things settle around it, not in every frame.
   * A new size of the stage or a new board measures again.
   */
  const AGAIN = [0.3, 1] as const;
  let cardOf = '';
  let cardFrom = 0;
  let cardLooks = 0;
  let cardStage: Stage | null = null;
  let slotWas: Box | null = null;
  let keepWas: Box[] | null = null;
  const settleCard = (): void => {
    const stage = stageNow();
    const board = `${step}|${root.classList.contains('tut-solo')}`;
    const passed = clock - cardFrom;
    const later = cardLooks < AGAIN.length && passed >= AGAIN[cardLooks]!;
    if (board === cardOf && stage === cardStage && !later && slotWas) return;
    if (board !== cardOf || stage !== cardStage || passed < 0) {
      cardFrom = clock;
      cardLooks = 0;
    } else if (later) cardLooks++;
    cardOf = board;
    cardStage = stage;
    slotWas = measureSlot();
    keepWas = null;
  };
  const slotFor = (): Box | null => {
    settleCard();
    return slotWas;
  };

  /** The wood where the upgrade cards stand: all of it before Power has come, the part right of Power from then on. */
  const measureSlot = (): Box | null => {
    const row = boxOf(root.querySelector('.cards'), true);
    if (!row || !root.classList.contains('tut-solo')) return row;
    const power = boxOf(root.querySelector('.up-hammer'), true);
    if (!power) return row;
    const x = power.x + power.w + 12;
    return { ...row, x, w: row.x + row.w - x };
  };

  /** What a card should stay off when its wood is too small for it. */
  const protect = (): Box[] => {
    settleCard();
    return (keepWas ??= measureKeep());
  };
  const measureKeep = (): Box[] => {
    const hud = [boxOf(root.querySelector('.topbar')), holeOn('crack-btn', 0)];
    const light = stageLight(stageNow());
    return present(light, light, ...hud);
  };
  const showClear = (scene: SpotScene, dt: number): void => {
    spot.show({ ...scene, keep: protect() }, dt);
  };

  const bouncePower = (delay = 0): void => {
    animate(root.querySelector('.up-hammer')!, [
      { transform: 'scale(1)' }, { transform: 'scale(1.1) rotate(-2deg)', offset: 0.35 },
      { transform: 'scale(0.96) rotate(1deg)', offset: 0.7 }, { transform: 'scale(1)' },
    ], { duration: 620, delay, easing: 'ease-out' });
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

  const advance = (text?: string): void => {
    if (step < 0 || step > GOALS || engine.state().tutorial !== step) return;
    sound.ui('step');
    if (step === GOALS) {
      if (finishing <= 0) finish();
      return;
    }
    praise = text ? { text, left: 1.35 } : null;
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
    // someone who skips the lesson wants the whole game
    staging.showAll();
    hide();
    sound.ui('close');
  }

  /** A tip is over: the next one waits its turn. */
  function dropTip(): void {
    const old = tip;
    tip = null;
    old?.takeBack();
  }
  function endTip(): void {
    dropTip();
    tipRest = TIP_REST;
    quietFrom = engine.state().totalCracks;
  }

  function closeTip(): void {
    endTip();
    sound.ui('tap');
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
    if (!tip?.up || tip.age < 0.4 || (ev.target instanceof Element && ev.target.closest('.tut'))) return;
    const o = root.getBoundingClientRect();
    const x = ev.clientX - o.left;
    const y = ev.clientY - o.top;
    // No tip holds the game, so carrying on playing closes one once it has been read.
    const read = tip.age > 2.5;
    if (read || tip.boxes.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)) closeTip();
  }, true);
  window.addEventListener('keydown', (ev) => {
    if (tip?.up && ev.key === 'Escape') closeTip();
  });

  // ---------- the six steps ----------
  const base = (key: string, text: string, extra: Partial<SpotScene>): SpotScene => ({
    key, title: TITLES[step], text, lit: [], glow: null, hand: null, dim: false, step: step > LEVEL ? step - 1 : step, steps: STEPS, next: null, skip: true,
    tone: 'say', slot: null, keep: [], ...extra,
  });

  /** An action step offers Next once the player has clearly had long enough. */
  const patience = (): string | null => (age > PATIENCE ? 'Next' : null);

  const isReady = (v: RenderView): boolean => v.phase === 'IDLE' || v.phase === 'FEVER';
  /** The last find is off the bench and its coins are home. */
  const isQuiet = (v: RenderView): boolean => isReady(v) && v.phaseTime > BENCH_QUIET && sincePay > COINS_HOME;

  /** "Hit the rock": the whole bench is lit, and all help steps back while the blow and its break play. */
  const strikeScene = (v: RenderView, key: string, text: string, extra: Partial<SpotScene> = {}): SpotScene => {
    const crack = holeOn('crack-btn', 0);
    const waiting = isReady(v);
    return base(key, text, {
      dim: waiting, lit: present(stageLight(stageNow()), crack), glow: waiting ? crack : null, hand: waiting ? pointCrack() : null,
      next: patience(), slot: slotFor(), ...extra,
    });
  };

  /** The goal every new player starts on, while it is still open. */
  const firstGoal = (): { done: boolean; left: number; gems: boolean } | null => {
    const s = engine.state();
    const goals = engine.goals();
    const g = goals.find((x) => s.goals[x.slot]?.index === 0) ?? goals.find((x) => x.done);
    return g ? { done: g.done, left: Math.max(1, g.def.target - g.progress), gems: g.def.rewards[0]?.kind === 'gems' } : null;
  };

  /** A finished goal is paid on the spot, whichever step the lesson is at: nothing keeps a prize waiting. */
  const claimScene = (v: RenderView): SpotScene | 'wait' | null => {
    if (step < UPGRADE || !firstGoal()?.done) return null;
    const claim = holeOn('goal-bar-claim', 0);
    if (!claim) return null;
    if (!isQuiet(v)) return isReady(v) ? 'wait' : null;
    const bar = boxOf(root.querySelector('.topbar .objective'));
    return base('claim', firstGoal()?.gems ? 'Tap Claim. Gems buy new hammers later.' : 'Tap Claim. The coins buy more Power.', {
      title: 'Goal done!', dim: true, lit: present(stageLight(stageNow()), bar && { ...bar, r: 16 }), glow: claim,
      hand: tapAt(claim, 0.5, 0.82, 'below'), slot: slotFor(),
    });
  };

  const stepScene = (v: RenderView): SpotScene | 'wait' => {
    const s = engine.state();
    const light = stageLight(stageNow());
    const prize = claimScene(v);
    if (prize) return prize;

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
        return strikeScene(v, 'strike', text);
      }
      case UPGRADE: {
        const cost = engine.costs().hammer;
        const affordable = s.coins >= cost;
        if ((affordable && cracks >= 8) || cracks >= 16) {
          advance();
          return 'wait';
        }
        const power = holeOn('upgrade-hammer', 4);
        const price = boxOf(find('upgrade-hammer'));
        if (affordable && power) {
          // the payout has the stage to itself; only then does the lesson talk about spending it
          if (!isQuiet(v)) return 'wait';
          if (!bounced) {
            bounced = true;
            bouncePower();
          }
          return base('buy', 'Tap POWER. Every crack then pays more.', {
            dim: true, lit: present(light, power, holeOn('coins', 4)), glow: holeOn('upgrade-hammer', 0),
            hand: tapUp(price, 0.72, 0.76), next: patience(), slot: slotFor(),
          });
        }
        // A replay by someone who knows Power already: just say it.
        if (s.hammerLevel > 1) {
          if (!isReady(v) && !paused) return 'wait';
          return base('buy-told', 'POWER makes every crack pay more coins.', { dim: true, lit: present(light, power), next: 'Next', slot: slotFor() });
        }
        const have = Math.floor(s.coins);
        return strikeScene(v, 'earn', `Coins are your pay. You need ${cost} for POWER. You have ${have}.`, {
          lit: present(light, holeOn('crack-btn', 0), power),
        });
      }
      case STREAK: {
        if (cracks >= 6) {
          advance();
          return 'wait';
        }
        return strikeScene(v, 'streak', 'Perfects in a row build a streak that pays more.');
      }
      case RARITY: {
        const rarity = v.geode.rarity;
        if (!readOnlyRarity && rarity !== 'COMMON') return strikeScene(v, `rare-${v.geode.id}`, RARE_LINE[rarity]);
        if (readOnlyRarity || sawRare || cracks >= 5 || age > 40) {
          if (!isReady(v) && !paused) return 'wait';
          readOnlyRarity = true;
          return base('rare-told', `The shell shows at least this prize: blue is Rare (${RARITY_MULT.RARE}x), violet Epic (${RARITY_MULT.EPIC}x), gold Mythic (${RARITY_MULT.MYTHIC}x).`, {
            dim: true, lit: [light], next: 'Next', slot: slotFor(),
          });
        }
        // the plain rock before it is still breaking
        if (!isReady(v)) return 'wait';
        return strikeScene(v, 'rare-wait', 'Keep cracking. A shinier shell is on its way.');
      }
      case LEVEL:
        goto(GOALS);
        return 'wait';
      default: {
        if (paidOnce || cracks >= CLAIM_CRACKS) {
          advance();
          return 'wait';
        }
        const goal = firstGoal();
        const bar = boxOf(root.querySelector('.topbar .objective'));
        const lit = present(light, bar && { ...bar, r: 16 });
        if (goal && !goal.done) {
          return strikeScene(v, 'goal-wait', `Crack ${goal.left} more ${goal.left === 1 ? 'geode' : 'geodes'} to finish it.`, { lit: present(...lit, holeOn('crack-btn', 0)) });
        }
        if (!isQuiet(v) && !paused) return 'wait';
        // a replay with nothing to claim: say what the bar is for
        return base('goals', `This bar always shows what to do next. Every ${engine.chest().need} cracks also fill a prize chest!`, {
          title: 'What to do next', dim: true, lit, glow: bar && { ...bar, r: 16 }, hand: tapAt(bar, 0.4, 0.6, 'below'),
          next: 'Start cracking', skip: false, slot: slotFor(),
        });
      }
    }
  };

  /** Steps that only explain something hold the game still. */
  const isReadOnly = (scene: SpotScene): boolean =>
    scene.key === 'buy-told' || scene.key === 'rare-told' || scene.key === 'goals';

  // ---------- one-time tips ----------
  /** Whoever has raised a buddy this far, or has two, has met him long ago. */
  const BUDDY_TIP_LEVEL = 5;
  const THEIRS: Record<string, string> = { him: 'His', her: 'Her', it: 'Its' };
  const whomOf = (id: BuddyId | null): string => {
    const def = BUDDIES.find((b) => b.id === id);
    return def ? themOf(def) : 'him';
  };
  const nextHammerCost = (owned: readonly string[]): number =>
    Math.min(...HAMMERS.filter((h) => !owned.includes(h.id)).map((h) => h.gemCost));

  /** The green has left the middle of the meter. */
  const moved = (v: RenderView): boolean => v.geode.pattern === 'offset' || v.geode.pattern === 'drift';

  const tipDue = (id: TipId, resting: boolean): boolean => {
    const spaced = engine.state().totalCracks - quietFrom >= TIP_CRACKS;
    if (ESSENTIAL.has(id)) return true;
    if (!spaced) return false;
    return URGENT.has(id) || (!resting && !staging.settling());
  };

  /** One message for each special rock: its tip the first time, its name plate from then on. */
  const tipSpeaks = (v: RenderView, running: boolean): boolean => {
    const { trait, id, hitsDone } = v.geode;
    if (!trait || running || hitsDone > 0) return false;
    if (toldRock === id) return true;
    if (tip) return tip.id === TRAIT_TIP(trait);
    return !(engine.state().tips ?? []).includes(TRAIT_TIP(trait)) && tipDue(TRAIT_TIP(trait), tipRest > 0);
  };

  const tipWanted = (v: RenderView, resting: boolean): TipId | null => {
    const s = engine.state();
    const seen = s.tips ?? [];
    // a great rock under blows, with its timed weak spots, is no moment for the menus
    const smashing = v.megaSpots !== null || (v.geode.isMega && v.geode.hitsDone > 0);
    const ready = isReady(v) && !smashing;
    const calm = v.phase === 'IDLE' && !v.recutOffer && !smashing;
    const test: Array<[TipId, () => boolean]> = [
      // the find gets its fanfare first
      ['recut', () => offered > RECUT_TIP_AFTER && find('recut-go') !== null],
      ['fever', () => v.feverActive],
      // told before the first one comes, never after it
      ['fever-near', () => calm && !seen.includes('fever') && !v.feverActive && feverNeed(v) - s.feverCharge <= FEVER_NEAR],
      ['mole', () => v.critter !== null && !v.split],
      ['mega', () => ready && v.geode.isMega && v.geode.hitsDone === 0],
      ['golden', () => ready && v.geode.isGolden],
      // a special rock is introduced once it has landed and can be looked at
      ...TRAIT_IDS.map((t): [TipId, () => boolean] => [
        `trait-${t}`, () => ready && v.geode.trait === t && v.geode.hitsDone === 0 && v.time - v.geode.spawnedAt > 0.7,
      ]),
      ['pattern', () => calm && moved(v) && v.time - v.geode.spawnedAt > 0.7],
      ['buddy', () => ready && s.chiselLevel > 0 && s.chiselLevel <= BUDDY_TIP_LEVEL && s.buddies.lead !== null && Object.keys(s.buddies.owned).length === 1],
      ['chest', () => ready && s.chestsReady > 0],
      ['road', () => calm && onBoard(s, 'levels') && engine.levelRoad().claimable.length > 0],
      ['skills', () => calm && engine.skills().points > 0 && engine.skills().spent === 0],
      ['mastery', () => calm && engine.hammerMastery(s.equippedHammer).level > 0],
      // bronze comes with the find itself: explain stars at the first silver
      ['stars', () => calm && Object.keys(s.discovered).some((id) => engine.crystalStars(id) >= 2)],
      ['hammers', () => calm && s.gems >= nextHammerCost(s.ownedHammers)],
      ['hire', () => calm && s.buddies.eggs.some(isReadyEgg)],
      ['fortune', () => calm && s.luckLevel === 1 && s.coins >= engine.costs().luck],
      ['shelf', () => calm && s.totalCracks >= 14 && Object.keys(s.discovered).length >= 4],
    ];
    // a control that has not arrived yet cannot be pointed at: its tip keeps
    const arrived = (id: TipId): boolean => {
      const target = TIP_TARGET[id];
      return !target || boxOf(find(target)) !== null;
    };
    return test.find(([id, on]) => tipDue(id, resting) && !seen.includes(id) && on() && arrived(id))?.[0] ?? null;
  };

  /**
   * A tip is a chip in the news band, one short line under its name: it covers no control, rock or
   * meter, the game carries on behind it and a ring marks what it is about.
   */
  const tipScene = (id: TipId, v: RenderView): SpotScene | null => {
    const stage = stageNow();
    const say = (title: string, text: string, glow: Box | null = null): SpotScene =>
      base(`tip-${id}`, text, {
        title, step: null, skip: false, next: 'Got it', glow, band: { ...stage.news, r: 0 },
      });
    /** A tip that points at one control. */
    const point = (testid: string, title: string, text: string): SpotScene | null => {
      const hole = holeOn(testid, 3);
      return hole ? say(title, text, hole) : null;
    };
    switch (id) {
      case 'recut': {
        if (!v.recutOffer || (v.split && v.split.t < OFFER_REVEAL_SECONDS)) return null;
        const sell = holeOn('recut-sell', 3);
        const go = holeOn('recut-go', 3);
        if (!sell || !go) return null;
        return say('Re-Cut', `Sell ${formatNum(v.recutOffer.value)}, or cut to win ${formatNum(v.recutOffer.value * RECUT_WIN_MULT)}.`, go);
      }
      case 'fever':
        if (!v.feverActive) return null;
        return say('Gold Fever!', 'Tap the gold rocks as fast as you can!');
      case 'fever-near':
        if (v.feverActive) return null;
        return point('fever-count', `Gold Fever at ${feverNeed(v)}`, 'Then the rocks turn to gold.');
      case 'mole':
        if (!v.critter) return null;
        return say('Tap the mole!', MOLE_ODDS.map((o) => `${percent(o.chance)}% ${o.label}`).join(', '));
      case 'pattern':
        if (!moved(v)) return null;
        return say('The green moved!', `Hit it there for x${v.geode.patternBonus} coins.`);
      case 'mega':
        if (!v.geode.isMega) return null;
        return say('Mega Geode', `Land ${MEGA_HITS} hits: big coins and ${MEGA_GEMS} gems.`);
      case 'golden':
        if (!v.geode.isGolden) return null;
        return say('Golden Geode!', `Pays ${GOLDEN_MULT}x coins. Aim for the middle!`);
      case 'buddy':
        // his own face, or the smith would seem to be the buddy
        return { ...say('Meet your buddy', `${THEIRS[whomOf(engine.state().buddies.lead)]} chips pay up to +${percent(buddyFullBonus(engine.state().chiselLevel))}% coins.`), buddy: engine.state().buddies.lead ?? undefined };
      case 'chest':
        if (engine.state().chestsReady <= 0) return null;
        return point('chest-btn', 'Chest ready!', 'Tap the chest for three prizes.');
      case 'road':
        if (engine.levelRoad().claimable.length === 0) return null;
        return point('artisan', 'Level reward', 'Tap your badge at the top.');
      case 'map':
        return point('nav-map', 'A new place!', 'Richer rocks wait there.');
      case 'hammers':
        return point('shop-btn', 'New hammer', 'You have the gems for one.');
      case 'hire':
        if (!engine.state().buddies.eggs.some(isReadyEgg)) return null;
        return point('goal-pill', 'Something is knocking', 'Tap Hatch and meet your buddy.');
      case 'fortune':
        if (engine.state().luckLevel > 1) return null;
        return point('upgrade-luck', 'Fortune', 'More Rare and Epic geodes.');
      case 'shelf':
        return point('shelf-btn', 'Crystals', 'A set of six boosts your coins.');
      case 'skills':
        if (engine.skills().points <= 0) return null;
        return point('nav-skills', 'Skill point!', 'Spend it on a skill.');
      case 'mastery':
        return point('shop-btn', 'Hammer notches', `Each notch adds +${percent(HAMMER_MASTERY_BONUS)}% coins.`);
      case 'stars':
        return point('shelf-btn', 'Crystal frames', 'Repeat finds earn a better frame.');
      case 'trait-studded':
      case 'trait-volatile':
      case 'trait-armored':
      case 'trait-twin': {
        const trait = id.slice(6) as RockTrait;
        // once the first blow has landed there is nothing left to explain
        if (v.geode.trait !== trait || v.geode.hitsDone > 0) return null;
        return say(`${TRAITS[trait].name} rock`, TRAIT_TIPS[trait]);
      }
    }
  };

  // ---------- "what now?" ----------
  const nudgeTargets = (): Array<[testid: string, label: string]> => {
    const s = engine.state();
    const costs = engine.costs();
    const out: Array<[string, string]> = [];
    if (s.chestsReady > 0) out.push(['chest-btn', 'Open your chest!']);
    // after the lesson goals pay by themselves
    if (s.tutorial < TUTORIAL_DONE && engine.goals().some((g) => g.done)) out.push(['goal-pill', 'Claim your prize!']);
    if (onBoard(s, 'levels') && engine.levelRoad().claimable.length > 0) out.push(['artisan', 'Level reward!']);
    if (costs.nextTier !== null && s.coins >= costs.nextTier) out.push(['nav-map', 'New place!']);
    if (engine.skills().points > 0) out.push(['nav-skills', 'Skill point!']);
    const upgrades: Array<[id: string, kind: 'hammer' | 'luck', level: number]> = [
      ['upgrade-hammer', 'hammer', s.hammerLevel], ['upgrade-luck', 'luck', s.luckLevel],
    ];
    for (const [id, kind, level] of upgrades.sort((a, b) => costs[a[1]] - costs[b[1]])) {
      if (s.coins >= costs[kind] && !tooDear(costs[kind], s.unlockedTier, costs.nextTier) && level < engine.upgradeLimit(kind).cap) out.push([id, 'Upgrade ready!']);
    }
    out.push(['crack-btn', 'Tap when it is green!']);
    return out;
  };

  const runNudge = (dt: number, v: RenderView): void => {
    idle += dt;
    if (idle < IDLE_NUDGE || v.megaSpots || v.geode.hitsDone > 0 || v.phase !== 'IDLE' || v.recutOffer) return nudge.hide();
    for (const [testid, label] of nudgeTargets()) {
      const box = holeOn(testid, 0);
      if (box) return nudge.show(box, label, testid === 'goal-pill', testid === 'crack-btn' ? null : holeOn('crack-btn', 0));
    }
    nudge.hide();
  };

  const blocked = (v: RenderView): boolean =>
    v.phase === 'OFFLINE_CLAIM'
    || (root.hasAttribute('data-reveal-pending') && !v.recutOffer)
    || [...root.querySelectorAll(OVERLAYS)].some((n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden');

  /**
   * A tip waits for its turn in the stage's one voice (ui/voice.ts), and a strike sends it away at once. The two that
   * explain something only there while the rock is open, the sell offer and Gold Fever, speak with the offer's rank.
   */
  const ask = (id: TipId, v: RenderView): void => {
    const mine: NonNullable<typeof tip> = { id, age: 0, boxes: [], rock: v.geode.id, up: false, takeBack: () => undefined };
    tip = mine;
    const back = voice.say({
      kind: id === 'recut' || id === 'fever' ? 'offer' : 'tip',
      seconds: Infinity, // it knows itself when it has been read
      show: () => {
        mine.up = true;
        if (mine.age > 0) return; // it was only interrupted
        engine.markTip(id);
        if (id.startsWith('trait-')) toldRock = mine.rock;
        sound.ui('open');
      },
      hide: (ms) => {
        mine.up = false;
        spot.leave(ms);
      },
    });
    mine.takeBack = back;
  };

  /** The board while the lesson runs: bare wood for the coach, then Power, which stays from the step that teaches it. */
  const setBoard = (running: boolean, at = step): void => {
    root.classList.toggle('tut-on', running);
    root.classList.toggle('tut-bare', running && at < UPGRADE);
    root.classList.toggle('tut-solo', running && at >= UPGRADE);
  };
  /** Before the first picture of the bench, so that no card stands there only to be taken away. */
  const layBoard = (): void => {
    const at = engine.state().tutorial ?? TUTORIAL_DONE;
    root.classList.add('tut-at-once');
    setBoard(at < TUTORIAL_DONE, at);
    // (two pictures later the change has been drawn, and cards may fade again)
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('tut-at-once')));
  };
  layBoard();

  const look = (dt: number, v: RenderView): void => {
    clock += dt;
    const covered = blocked(v);
    ruleSounds(sound, v);
    const s = engine.state();
    const now = s.tutorial ?? TUTORIAL_DONE;
    const running = now < TUTORIAL_DONE;
    if (s.totalCracks > KNOWS_TRAITS) for (const t of TRAIT_IDS) if (!s.tips.includes(TRAIT_TIP(t))) engine.markTip(TRAIT_TIP(t));
    // (nor over the name of a place just reached, while that is still fading)
    traitLabel.update(v, covered || finishing > 0 || find('arrival') ? null : stageNow, tipSpeaks(v, running));
    sincePay += dt;
    if (now !== step) {
      // left before the last step, or before it had begun: the lesson was skipped
      if (!running && (step < 0 ? s.totalCracks === 0 : step < GOALS)) staging.showAll();
      // fresh out of the lesson: let the player play before the first tip
      if (!running && step >= 0 && step < TUTORIAL_DONE) quietFrom = s.totalCracks;
      step = now;
      age = cracks = misses = claimed = 0;
      readOnlyRarity = bounced = false;
      setPause(false);
      if (running) dropTip();
      if (now === STRIKE) paidOnce = false;
      setBoard(running);
    }
    staging.update(dt, !covered, !covered && v.phase === 'IDLE' && !v.recutOffer && !tip && finishing <= 0);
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

    if (covered) {
      if (root.querySelector(POPUPS)) quietFrom = s.totalCracks;
      // Opening the thing being explained counts as understanding it.
      if (step === GOALS && (find('chest-modal') || root.querySelector('[data-drawer="goals"]'))) {
        finishing = 0;
        goto(TUTORIAL_DONE);
      }
      settle = 0.3;
      idle = 0;
      hide();
      spot.hide(true);
      nudge.hide();
      return;
    }
    // a finished goal is not kept waiting, whatever the lesson is saying
    pointing = running && step >= UPGRADE && firstGoal()?.done ? pointing + dt : 0;
    if (pointing > CLAIM_WAITS && claimed <= 0 && holeOn('goal-bar-claim', 0)) {
      pointing = 0;
      find('goal-bar-claim')?.click();
      return;
    }
    if (settle > 0) {
      settle -= dt;
      return;
    }

    // the prize flies home with the screen to itself, then the lesson closes
    if (claimed > 0) {
      claimed -= dt;
      hide();
      // (the last step was only waiting for it)
      if (claimed <= 0 && step === GOALS) advance();
      return;
    }

    if (praise) {
      praise.left -= dt;
      const busy = v.phase === 'SWINGING' || v.phase === 'SPLITTING';
      if (praise.left <= 0 && (!busy || praise.left < -1.5)) praise = null;
      else {
        setPause(false);
        showClear(base(`praise-${step}`, praise.text, {
          title: praise.title, skip: false, tone: 'praise', slot: slotFor(), crystal: praise.crystal,
        }), dt);
        return;
      }
    }

    if (running) {
      // the bar slides in with the first crack
      if (engine.state().totalCracks > 0 && isReady(v) && staging.show('goals')) settle = 1.2;
      if (settle > 0) return hide();
      age += dt;
      const scene = stepScene(v);
      if (scene === 'wait') return hide();
      setPause(isReadOnly(scene));
      showClear(scene, dt);
      return;
    }

    // an announcement has the band first too
    const news = root.hasAttribute('data-news') || root.hasAttribute('data-toast');
    if (!tip) {
      const id = news ? null : tipWanted(v, tipRest > 0);
      if (!id) {
        hide();
        return runNudge(dt, v);
      }
      ask(id, v);
      if (!tip) return;
    }
    nudge.hide();
    idle = 0;
    const scene = !tip.id.startsWith('trait-') || tip.rock === v.geode.id ? tipScene(tip.id, v) : null;
    // hello is said once: when a find cuts in, it does not come back
    const cutIn = tip.id === 'buddy' && !tip.up && tip.age > 0;
    if (scene && !tip.up && !cutIn) return;
    if (!news) tip.age += dt;
    // every tip leaves on its own
    const spent = tip.age > (tip.id === 'fever' ? 4.5 : tip.id === 'recut' ? 10 : tip.id === 'buddy' || tip.id.startsWith('trait-') ? 4 : 7);
    if (!scene || spent || cutIn) {
      endTip();
      return;
    }
    tip.boxes = scene.glow ? [scene.glow] : [];
    setPause(false);
    spot.show(scene, dt);
  };

  /** The very first finds are the start of a set: say so while the crystal is on show. */
  const firstFind = (result: CrackResult): void => {
    if (!result.isNewCrystal || Object.keys(engine.state().discovered).length !== 1) return;
    const set = getTier(result.tier).crystalIds.length;
    praise = { title: 'New crystal!', text: `Find all ${set} here for +${percent(SHELF_BONUS)}% coins`, left: 2.6, crystal: result.crystalId };
  };

  return {
    update(dt, v) {
      unseen += dt;
      const bench = `${v.phase}|${v.geode.id}|${!!v.recutOffer}`;
      if (unseen < LOOK_EVERY && bench === looked) return;
      looked = bench;
      const waited = unseen;
      unseen = 0;
      // It measures a good deal: as the next frame opens nothing has been written yet, and measuring costs no layout.
      requestAnimationFrame(() => look(waited, v));
    },
    handle(e: GameEvent) {
      if (e.type === 'payout') sincePay = 0;
      if (e.type === 'reset') {
        staging.reset();
        layBoard();
        praise = null;
        dropTip();
        quietFrom = -Infinity;
        finishing = 0;
        step = -1;
        paidOnce = false;
        pointing = 0;
        idle = 0;
        nudge.hide();
        return hide();
      }
      // a special rock that has been opened needs no more telling
      if (e.type === 'split' && e.result.trait && !e.result.isAuto) {
        const known = TRAIT_TIP(e.result.trait);
        if (!engine.state().tips.includes(known)) engine.markTip(known);
      }
      // Before the step is checked: the blow that found it has just moved the lesson on.
      if (e.type === 'split' && !e.result.isAuto && engine.state().tutorial < TUTORIAL_DONE) firstFind(e.result);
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
        advance('Powered up! Every crack pays more now.');
      } else if (e.type === 'goal-claimed' && finishing <= 0) {
        paidOnce = true;
        pointing = 0;
        claimed = PRIZE_FLIGHT;
        // what the coins are for bounces while they fly
        hide();
        bouncePower(260);
      } else if (e.type === 'fever-start') {
        praise = null;
      }
    },
  };
}
