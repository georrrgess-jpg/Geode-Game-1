/**
 * Onboarding spotlight and one-time tips. Owned by the OPENING agent.
 *
 * Six steps, advanced by real actions; the step lives in the save, so a reload resumes
 * it and Settings can replay it by setting it back to 0. Every action step also has a
 * timed or counted way out, so the player can never be stuck.
 */
import './tutorial.css';
import { RECUT_WIN_MULT, TUTORIAL_DONE } from '../game/balance';
import { computeStage, type Stage } from '../shared/layout';
import type { Engine, GameEvent, Rarity, RenderView, SoundSystem } from '../shared/types';
import { createSpotlight, type Box, type SpotScene } from './spotlight';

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
const OVERLAYS = ['drawer', 'reveal', 'offline-modal', 'chest-modal', 'daily-modal', 'level-road']
  .map((t) => `[data-testid="${t}"]`)
  .join(',');

const RARE_LINE: Record<Exclude<Rarity, 'COMMON'>, string> = {
  RARE: 'Blue seams mean Rare: it pays 2x. Crack it open!',
  EPIC: 'Violet crystals mean Epic: it pays 5x. Crack it open!',
  MYTHIC: 'Gold and rainbow light mean Mythic: 10x! Crack it!',
};

type TipId = 'recut' | 'fever' | 'mega' | 'chest' | 'buddy';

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
  let paused = false;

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

  function closeTip(): void {
    tip = null;
    tipRest = 3;
    sound.ui('tap');
    hide();
  }

  // Using the control a tip points at closes the tip first, so the press goes through.
  window.addEventListener('pointerdown', (ev) => {
    // The card's own buttons answer for themselves.
    if (!tip || tip.age < 0.4 || (ev.target instanceof Element && ev.target.closest('.tut'))) return;
    const o = root.getBoundingClientRect();
    const x = ev.clientX - o.left;
    const y = ev.clientY - o.top;
    // The chest tip does not hold the game, so carrying on playing closes it too.
    if (tip.id === 'chest' || tip.boxes.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)) closeTip();
  }, true);
  window.addEventListener('keydown', (ev) => {
    if (tip && ev.key === 'Escape') closeTip();
  });

  // ---------- the six steps ----------
  const base = (key: string, text: string, extra: Partial<SpotScene>): SpotScene => ({
    key, text, holes: [], hand: null, dim: true, step, steps: STEPS, next: null, skip: true, tone: 'say', keep: [], ...extra,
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
          ? 'Tap CRACK when the white marker is in the green.'
          : misses === 1
            ? 'So close! Wait for the marker to reach the green, then tap.'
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
          return base('buy', 'Coins land in your bank. Tap POWER so every crack pays more.', {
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
            holes: present(geodeHole(stage, 1.35), crack), hand: pointCrack(crack), next: patience(),
          });
        }
        if (readOnlyRarity || sawRare || cracks >= 5 || age > 40) {
          if (!ready && !paused) return 'wait';
          readOnlyRarity = true;
          return base('rare-told', 'Shells show their prize: blue is Rare, violet is Epic, gold is Mythic.', {
            holes: [geodeHole(stage, 1.35)], next: 'Next',
          });
        }
        return base('rare-wait', 'Keep cracking. A shinier shell is on its way.', {
          dim: false, keep: [geodeHole(stage, 1.25), meterHole(stage)],
        });
      }
      case LEVEL: {
        if (!ready && !paused) return 'wait';
        const badge = holeOn('artisan', 6);
        return base('level', 'This is your level. Every level brings a new reward. Tap it to see them.', {
          holes: present(badge), hand: tapAt(badge, 0.6, 0.86, 'below'), next: 'Next',
        });
      }
      default: {
        if (!ready && !paused) return 'wait';
        const goal = holeOn('goal-pill', 5);
        const chest = holeOn('chest-btn', 5);
        return base('goals', 'Finish goals and fill the chest to win free prizes.', {
          holes: present(goal, chest), hand: tapAt(goal, 0.62, 0.8, 'below'), next: 'Start cracking', skip: false,
        });
      }
    }
  };

  /** Steps that only explain something hold the game still. */
  const isReadOnly = (scene: SpotScene): boolean =>
    scene.key === 'buy-told' || scene.key === 'rare-told' || scene.key === 'level' || scene.key === 'goals';

  // ---------- one-time tips ----------
  const tipWanted = (v: RenderView): TipId | null => {
    const s = engine.state();
    const seen = s.tips ?? [];
    const ready = v.phase === 'IDLE' || v.phase === 'FEVER';
    const test: Array<[TipId, boolean]> = [
      ['recut', v.recutOffer !== null && find('recut-go') !== null],
      ['fever', v.feverActive],
      ['mega', ready && v.geode.isMega && v.geode.hitsDone === 0],
      ['buddy', ready && s.chiselLevel > 0],
      ['chest', ready && s.chestsReady > 0],
    ];
    return test.find(([id, on]) => on && !seen.includes(id))?.[0] ?? null;
  };

  const tipScene = (id: TipId, v: RenderView): SpotScene | null => {
    const stage = stageNow();
    const crack = holeOn('crack-btn', 7);
    const say = (text: string, extra: Partial<SpotScene>): SpotScene =>
      base(`tip-${id}`, text, { step: null, skip: false, next: 'Got it', ...extra });
    switch (id) {
      case 'recut': {
        if (!v.recutOffer) return null;
        const sell = holeOn('recut-sell', 5);
        const go = holeOn('recut-go', 5);
        if (!sell || !go) return null;
        return say(`Sell it now, or Re-Cut: win the dial for ${RECUT_WIN_MULT}x coins, miss and get half.`, { holes: [sell, go] });
      }
      case 'fever':
        if (!v.feverActive) return null;
        return say('Gold Fever! Every crack pays 3x. Tap as fast as you can!', { holes: present(crack), hand: pointCrack(crack) });
      case 'mega':
        if (!v.geode.isMega) return null;
        return say('A Mega Geode! Land 3 hits to burst it for a huge prize.', { holes: present(geodeHole(stage, 1.4), crack), hand: pointCrack(crack) });
      case 'buddy': {
        const b = stage.chisel;
        return say('Meet your buddy! It cracks geodes for you, even while you are away.', {
          holes: [circle(b.x, b.y - b.size * 0.5, Math.max(30, b.size * 0.85))],
        });
      }
      case 'chest': {
        if (engine.state().chestsReady <= 0) return null;
        const chest = holeOn('chest-btn', 6);
        return chest ? say('A chest is ready! Tap it to win three prizes.', { holes: [chest], hand: tapAt(chest, 0.6, 0.8, 'below') }) : null;
      }
    }
  };

  const blocked = (v: RenderView): boolean =>
    v.phase === 'OFFLINE_CLAIM'
    || [...root.querySelectorAll(OVERLAYS)].some((n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden');

  const update = (dt: number, v: RenderView): void => {
    const s = engine.state();
    const now = s.tutorial ?? TUTORIAL_DONE;
    const running = now < TUTORIAL_DONE;
    root.classList.toggle('tut-on', running);
    if (now !== step) {
      step = now;
      age = cracks = misses = 0;
      readOnlyRarity = false;
      setPause(false);
      if (running) tip = null;
    }
    if (!running || now === STRIKE) sawRare = false;
    if (running && now > GOALS) return goto(TUTORIAL_DONE);
    tipRest = Math.max(0, tipRest - dt);

    if (finishing > 0) {
      finishing -= dt;
      if (finishing <= 0 && step === GOALS) goto(TUTORIAL_DONE);
      return;
    }

    if (blocked(v)) {
      // Opening the thing being explained counts as understanding it.
      if (step === LEVEL && find('level-road')) goto(GOALS);
      if (step === GOALS && (find('chest-modal') || root.querySelector('[data-drawer="goals"]'))) {
        finishing = 0;
        goto(TUTORIAL_DONE);
      }
      settle = 0.3;
      hide();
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
        spot.show({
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
      spot.show(scene, dt);
      return;
    }

    if (!tip) {
      const id = tipRest > 0 ? null : tipWanted(v);
      if (!id) return hide();
      tip = { id, age: 0, boxes: [] };
      engine.markTip(id);
      sound.ui('open');
    }
    tip.age += dt;
    const scene = tipScene(tip.id, v);
    // Fever is a rush and the chest can wait: those two tips leave on their own.
    const spent = (tip.id === 'fever' && tip.age > 4.5) || (tip.id === 'chest' && tip.age > 7);
    if (!scene || spent) {
      tip = null;
      tipRest = 3;
      return hide();
    }
    tip.boxes = scene.holes;
    // The chest tip asks for a real action, so the game keeps running behind it.
    setPause(tip.id !== 'chest');
    spot.show(scene, dt);
  };

  return {
    update,
    handle(e: GameEvent) {
      if (e.type === 'reset') {
        praise = null;
        tip = null;
        finishing = 0;
        step = -1;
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
