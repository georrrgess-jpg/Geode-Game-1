/**
 * The duel on screen: the card before it, the duel with its lantern and armour, and the two endings. The
 * rules live in duel.ts and the picture in uiFight.ts; this file times them, turns fingers and keys into
 * answers, and says what happened.
 */
import './titan.css';
import { hammerLook } from '../dig/uiArt';
import { preloadSprites, sprite, spriteUrl } from '../render/sprites';
import { holdTone, speaks } from '../audio/speaks';
import type { GeodeDebug, Reward, UiSound } from '../shared/types';
import { animate, burst, button as press, el, pop, reducedMotion, setClass, setText, type UiContext } from '../ui/dom';
import { placeEggIcon, spriteHtml } from '../ui/art';
import { coinIcon } from '../ui/icons';
import { button, page } from '../ui/kit';
import { formatNum } from '../shared/theme';
import { rewardTile } from '../ui/text';
import { bodyFor } from './bodies';
import type { Phase } from './data';
import { rankPrize, RANKS, SLOWER_AFTER, STAR_FLAMES, STAR_GEMS, STARS_ALL } from './data';
import { deckFor } from './decks';
import type { DuelResult, DuelView } from './duel';
import { coreSpots } from './rig';
import { starBit, type StarKind } from './save';
import type { DuelPaid, TitanDuel, TitanEntry, TitanRank } from './types';
import { fetchTitan, titanPortrait } from './uiArena';
import { createScene, lookOf, type Weight } from './uiFight';
import { HIT_ON, PERFECT_OFF } from './records';
import { bestRow, cheer, resultRow } from './uiRecord';
import { FLAME, hallPage, ROMAN, STAR } from './uiHall';
import { HURT, type SwipeDir, type Verb } from './verbs';

export { titanPortrait };

export interface TitanScreen {
  readonly open: boolean;
  /** What a test needs to play a duel. */
  probe(): GeodeDebug['titanFight'];
  show(tier: number): void;
  /** All eight of them. */
  showHall(): void;
  hide(): void;
  escape(): void;
}

type Stop = 'hall' | 'card' | 'duel' | 'ending' | 'result';
type Cue = 'titanIntro' | 'bossEnter' | 'titanGlance' | 'titanPrize' | 'duelWindup' | 'duelParry' | 'duelPerfect' | 'duelDodge' | 'duelHold'
  | 'titanBreak' | 'duelStrike' | 'duelHurt' | 'duelArmour' | 'duelFinish' | 'duelLaugh' | 'reward' | 'titanPhase';

/** The first win over this one is a buddy's feat. */
const FEAT_TITAN = 6;
/** Between a frame being drawn and the glass showing it. */
const SCREEN_LAG = 0.04;
const SWIPE = 32;
/** The entrance, in seconds: three steps in the dark, the eyes, the name with the roar. */
const STEPS = [0.2, 0.58, 0.96] as const;
const EYES_AT = 1.2;
const NAME_AT = 1.5;
/** Seconds of the entrance that a Titan met before leaves out. */
const SHORT = 1.9;
const COUNT_STEP = 0.6;
const PIPS = [1, 2, 3] as const;
const calm = reducedMotion;

const STARS: ReadonlyArray<readonly [StarKind, string]> = [['win', 'Win'], ['flames', `${['', 'One', 'Two', 'Three'][STAR_FLAMES]} flames left`], ['clean', 'Clean break']];

/** The first time a verb is met: five words at most, and a hand that shows it. */
type Lesson = Verb | 'any' | 'order' | 'dial' | 'finish';
const LESSONS: Record<Lesson, string> = {
  parry: 'Tap when it closes', dodge: 'Swipe to the arrows', any: 'Swipe left or right', hold: 'Hold, let go at gold', strike: 'Tap the gold',
  order: 'Tap that order', dial: 'Tap at the top', finish: 'Hold, let go in green',
};
const TIPS: Record<Verb, string> = {
  parry: 'Tap just as the white ring closes.',
  dodge: 'Red floor: swipe the way the arrows point.',
  hold: 'Hold on until the blue bar turns gold.',
  strike: 'Watch the whole order before you tap it.',
};
const SHELL = ['Its shell is off', 'Its heart shows', ''] as const;

export const rankPips = (rank: number): string =>
  `<span class="tt-pips" aria-label="${rank} of 3 stages won">${PIPS.map((r) => `<i class="r${r}${rank >= r ? ' is-won' : ''}">${ROMAN[r]}</i>`).join('')}</span>`;

/** What a win is remembered by: a medal with its face, and the trophy itself for the last stage. */
function medalHtml(tier: number, rank: TitanRank): string {
  const url = spriteUrl(`titan/trophy-${tier}`);
  const pic = url ? `<span style="background-image:url('${url}')"></span>` : '';
  return `<span class="tt-medal r${rank}${rank === 3 && url ? ' is-cup' : ''}">${pic}${rank === 3 && url ? '' : `<em>${ROMAN[rank]}</em>`}</span>`;
}

const HAND = '<svg viewBox="0 0 48 56" aria-hidden="true"><path d="M17 5c3 0 5 2 5 5v15l3-1c2-.6 4 .4 5 2 2-1 5 0 6 2 3-1 6 1 6 4v9c0 9-6 13-13 13-8 0-12-3-16-10L6 32c-1.500-3 .5-5 3-5 1.500 0 2.500.8 3 1.500V10c0-3 2-5 5-5z"/></svg>';

export function createTitanScreen(layer: HTMLElement, ui: UiContext): TitanScreen {
  const { engine, sound } = ui;
  const cue = (name: Cue): void => {
    try {
      sound.ui(name as UiSound);
    } catch { /* a sound is never worth a stopped duel */ }
  };

  const screen = el('div', 'tt-screen', '', 'titan-fight');
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-label', 'Titan duel');
  screen.tabIndex = -1;

  // ------------------------------------------------------------ the picture, back to front
  const scene = createScene(calm);
  const glow = el('i', 'tt-glow');
  const dark = el('i', 'tt-dark');
  const hurt = el('i', 'tt-hurt');
  const flash = el('i', 'tt-flash');

  // ------------------------------------------------------------ name, lantern, armour
  const hud = el('div', 'tt-hud');
  const head = el('div', 'tt-head', '<span class="tt-stage"></span><b></b>');
  const stageNode = head.querySelector<HTMLElement>('.tt-stage')!;
  const nameNode = head.querySelector('b')!;
  const stopButton = press('tt-pause', '<i></i><i></i>', 'titan-pause', () => pause());
  stopButton.setAttribute('aria-label', 'Pause');
  head.append(stopButton);
  const lantern = el('div', 'tt-lantern', '', 'titan-lantern');
  const armour = el('div', 'tt-armour', '<span><u></u><i></i><em></em><b>1</b></span><span><u></u><i></i><em></em><b>2</b></span><span><u></u><i></i><em></em><b>3</b></span>', 'titan-armour');
  const bars = [...armour.children].map((n) => ({ node: n as HTMLElement, trail: n.querySelector('u')!, fill: n.querySelector('i')!, spark: n.querySelector('em')!, now: -1 }));
  const litNode = el('small', 'tt-lit', 'Hammer lit: +3');
  hud.append(head, lantern, armour, litNode);

  const word = el('div', 'tt-word');
  word.setAttribute('role', 'status');
  const wordB = el('b');
  const wordS = el('small');
  word.append(wordB, wordS);
  const hand = el('div', 'tt-hand', HAND);
  const halt = el('div', 'tt-halt', '<b></b>', 'titan-paused');
  const haltWord = halt.querySelector('b')!;
  const haltButtons = el('div', 'tt-halt-buttons');
  haltButtons.append(
    button({ kind: 'go', label: 'Go on', testid: 'titan-resume', onClick: () => countDown() }),
    button({ kind: 'quiet', label: 'Leave the duel', testid: 'titan-leave', onClick: () => leave() }),
  );
  halt.append(haltButtons);
  const host = el('div', 'tt-host');
  screen.append(scene.room.back, glow, scene.room.ground, dark, scene.canvas, hurt, flash, hud, word, hand, halt, host);

  // ------------------------------------------------------------ state
  let open = false;
  let stop: Stop = 'card';
  /** The hall is where this visit began: every way out of a card or a fight leads back there. */
  let fromHall = false;
  let entry: TitanEntry | null = null;
  let stage: TitanRank = 1;
  let duel: TitanDuel | null = null;
  let slower = false;
  let raf = 0;
  let last = 0;
  let paused = false;
  /** The app went away and stopped the duel itself: only then may it start again by itself. */
  let autoPaused = false;
  /** Seconds until a paused duel goes on; -1 while it waits for the button. */
  let counting = -1;
  let seen = 0;
  let steps = 0;
  let named = false;
  let beatId = 0;
  let beats = 0;
  let phase = -1;
  let flames = -1;
  let laughed = false;
  let heldId = 0;
  let rate = 1;
  let slowLeft = 0;
  /** Past the rest of the ending. */
  let skip: (() => void) | null = null;
  let wordLeft = 0;
  let lesson: Lesson | null = null;
  let taught = 0; // the blow that was slowed for a lesson
  const slowed = new Set<Lesson>();
  let after: Array<{ left: number; run: () => void }> = [];
  let timers: number[] = [];
  let paid: { rewards: Reward[] } | null = null;
  let resizer: ResizeObserver | null = null;
  const met = new Set<number>();
  /** The finger that counts: the last one that came down. */
  let finger = -1;
  let fromX = 0;
  let fromY = 0;
  let swiped = false;
  const box = { left: 0, top: 0 };

  function fit(): void {
    if (!open) return;
    const w = screen.clientWidth;
    const h = screen.clientHeight;
    if (!w || !h) return;
    const at = screen.getBoundingClientRect();
    box.left = at.left;
    box.top = at.top;
    if (w === scene.frame.w && h === scene.frame.h) return;
    setClass(screen, 'is-wide', w > h);
    scene.resize(w, h);
  }
  const find = (tier: number): TitanEntry | null => engine.titan.view().titans.find((t) => t.tier === tier) ?? null;
  const later = (left: number, run: () => void): void => { after.push({ left, run }); };
  /** By the clock on the wall, for a card that must come however slowly the picture runs. */
  const surely = (seconds: number, run: () => void): void => { timers.push(window.setTimeout(run, seconds * 1000)); };
  function dropTimers(): void {
    for (const t of timers) window.clearTimeout(t);
    timers = [];
    after = [];
  }
  function go(next: Stop): void {
    stop = next;
    screen.dataset.stop = next;
  }

  // ------------------------------------------------------------ one word at a time
  function say(text: string, tone: 'good' | 'perfect' | 'plain' | 'big' | 'name' | 'win' = 'plain', seconds = 0.6, small = ''): void {
    setText(wordB, text);
    setText(wordS, small);
    word.className = `tt-word is-${tone} is-on`;
    wordLeft = seconds;
    animate(word, [
      { transform: 'translate(-50%, -50%) scale(1.45)', opacity: 0, easing: 'cubic-bezier(.6,0,.9,.5)' },
      { transform: 'translate(-50%, -50%) scale(0.95)', opacity: 1, offset: 0.55 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
    ], { duration: 190 });
  }
  function hush(): void {
    wordLeft = 0;
    word.classList.remove('is-on');
  }

  // ------------------------------------------------------------ lantern and armour
  function showFlames(v: DuelView): void {
    if (lantern.childElementCount !== v.flamesMax) {
      lantern.innerHTML = `<i class="tt-flame">${FLAME}</i>`.repeat(v.flamesMax);
      setClass(lantern, 'is-eight', engine.titan.view().stars >= STARS_ALL);
      flames = -1;
    }
    if (flames === v.flames) return;
    const nodes = [...lantern.children] as HTMLElement[];
    nodes.forEach((n, i) => {
      const lit = i < v.flames;
      const was = !n.classList.contains('is-out');
      setClass(n, 'is-out', !lit);
      if (flames < 0 || lit === was) return;
      if (lit) pop(n, 1.5, 420);
      else {
        animate(n, [{ transform: 'scale(1)' }, { transform: 'scale(1.35) rotate(-8deg)', offset: 0.25 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
        animate(n.lastElementChild!, [{ transform: 'translate(-50%, 0) scale(0.6)', opacity: 0.9 }, { transform: 'translate(-20%, -26px) scale(1.7)', opacity: 0 }], { duration: 700, easing: 'ease-out' });
      }
    });
    flames = v.flames;
    lantern.setAttribute('aria-label', `${v.flames} of ${v.flamesMax} flames`);
  }
  function showArmour(v: DuelView): void {
    bars.forEach((b, i) => {
      const left = v.armour[i]!;
      setClass(b.node, 'is-live', i === v.phase && !v.done);
      setClass(b.node, 'is-gone', left <= 0);
      if (b.now === left) return;
      const lost = b.now - left;
      const move = `translateX(${(left - 100).toFixed(1)}%)`;
      b.now = left;
      b.fill.style.transform = move;
      // what was just knocked off stays lit for a moment, then drains after it
      b.trail.style.transform = move;
      if (lost <= 0 || calm()) return;
      // it lands with the hammer, a swing after the tap: the bar jolts, and light bursts where it broke off
      const far = Math.min(7, 2 + lost * 0.35);
      const jolt = (x: number, y: number): Keyframe => ({ transform: `translate(${(x * far).toFixed(1)}px, ${(y * far).toFixed(1)}px)` });
      animate(armour, [{ transform: 'none' }, jolt(-1, 0.4), jolt(0.8, -0.4), jolt(-0.45, 0.2), jolt(0.2, 0), { transform: 'none' }], { duration: 300, delay: 85 });
      b.spark.style.left = `${left.toFixed(1)}%`;
      animate(b.spark, [{ opacity: 1, transform: 'scale(0.6, 1)' }, { opacity: 1, transform: 'scale(1.6, 1)', offset: 0.3 }, { opacity: 0, transform: 'scale(0.4, 1)' }], { duration: 420, delay: 85, easing: 'ease-out' });
      if (left <= 0) animate(b.node, [{ transform: 'none' }, { transform: 'scale(1.12, 1.35)', offset: 0.25 }, { transform: 'scale(0.97, 0.9)', offset: 0.6 }, { transform: 'none' }], { duration: 460, delay: 85, easing: 'ease-out' });
    });
    setClass(litNode, 'is-on', v.lit && v.act !== 'finish' && !v.done);
  }
  function showPhase(n: number): void {
    if (phase === n) return;
    // the last part: he loses his temper, and the light with it
    if (n === 2 && phase >= 0 && stop === 'duel') cue('titanPhase');
    phase = n;
    screen.dataset.phase = String(n);
  }

  // ------------------------------------------------------------ cards
  function setCard(node: HTMLElement | null, cls = ''): void {
    host.className = `tt-host ${cls}`;
    host.replaceChildren(...(node ? [node] : []));
    if (open) screen.focus({ preventScroll: true });
  }
  function prizeTiles(tier: number, r: TitanRank, rewards: readonly Reward[], first = true): HTMLElement[] {
    const prize = rankPrize(tier, r);
    const tile = (icon: string, text: string, cls = ''): HTMLElement => el('span', `tt-prize ${cls}`, `<i>${icon}</i><b>${text}</b>`);
    const list = rewards.map((x) => {
      const t = rewardTile(x, engine.state().selectedTier);
      return tile(t.icon, x.kind === 'gems' ? `${t.short} gems` : x.kind === 'coins' ? `${t.short} coins` : t.short);
    });
    if (!first) return list;
    // the feat of the Furnace lays an egg of its own (buddy/eggs.ts)
    if (tier === FEAT_TITAN && r === 1 && !engine.state().buddies.owned.emberpup) list.push(tile(spriteHtml('nest/egg_legendary', 'ico', placeEggIcon()), 'Rare egg'));
    if (prize.coinBonus) list.push(tile(coinIcon(), `+${Math.round(prize.coinBonus * 100)}% pay`, 'is-bonus'));
    if (prize.trophy) {
      const url = spriteUrl(`titan/trophy-${tier}`);
      list.push(tile(url ? `<span class="tt-cup" style="background-image:url('${url}')"></span>` : '', 'Trophy', 'is-trophy'));
      list.push(tile(placeEggIcon(), 'Place egg'));
    }
    return list;
  }
  function starRow(tier: TitanEntry, r: TitanRank, fresh: readonly StarKind[] = []): HTMLElement {
    const row = el('div', 'tt-stars', '', 'titan-stars');
    for (const [kind, text] of STARS) {
      const has = (tier.stars & starBit(r, kind)) > 0;
      row.append(el('span', `${has ? 'is-won' : ''}${fresh.includes(kind) ? ' is-new' : ''}`, `${STAR}<small>${text}</small>`));
    }
    return row;
  }
  const slowOffer = (t: TitanEntry): boolean => t.losses.some((n) => n >= SLOWER_AFTER);
  function slowSwitch(lost: number): HTMLElement | null {
    if (lost < SLOWER_AFTER) { slower = false; return null; }
    const node = press('tt-switch', '<i><u></u></i><span><b>Slower blows</b><small>Same prizes</small></span>', 'titan-slower', () => {
      if (starting) return;
      slower = !slower;
      node.setAttribute('aria-checked', String(slower));
      setClass(node, 'is-set', slower);
    });
    node.setAttribute('role', 'switch');
    node.setAttribute('aria-checked', String(slower));
    setClass(node, 'is-set', slower);
    return node;
  }

  /** A duel waits for its pictures. */
  let starting = false;
  /** Which start is meant: one left behind by a closed or changed card must not begin by itself. */
  let turn = 0;
  function callOff(): void {
    turn++;
    starting = false;
  }
  /** The tap has worked, the pictures are still on their way. */
  function showStarting(): void {
    for (const id of ['titan-start', 'titan-card-goon', 'titan-goon', 'titan-retry']) {
      const b = host.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
      if (b) b.disabled = true;
    }
    const go = host.querySelector<HTMLElement>('.kb-go');
    go?.setAttribute('aria-busy', 'true');
    go?.querySelector('b, .kb-label')?.replaceChildren('Getting ready');
  }

  function showHall(): void {
    callOff();
    duel = null;
    entry = null;
    dropTimers();
    endLesson();
    hush();
    scene.clear();
    paused = autoPaused = false;
    counting = -1;
    setClass(screen, 'is-paused', false);
    setClass(screen, 'is-dark', false);
    go('hall');
    const node = hallPage({
      view: () => engine.titan.view(),
      open: (tier) => { showCard(tier); },
      takeChest: () => {
        const took = engine.titan.takeChest();
        if (took) cue('titanPrize');
        return took;
      },
      close: () => hide(),
      denied: () => sound.ui('denied'),
    });
    setCard(node, 'is-page');
    animate(node, [{ transform: 'translateY(28px)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
  }
  const leave = (): void => { if (fromHall && open) showHall(); else hide(); };

  /** The page before a duel: who he is, his trick, which stage, what it brings, one green button. */
  function showCard(tier: number): void {
    const found = find(tier);
    if (!found?.fights) return hide();
    callOff();
    entry = found;
    stage = found.fights;
    duel = null;
    hush();
    scene.clear();
    const look = lookOf(tier);
    screen.style.setProperty('--light', look.light);
    void fetchTitan(tier);

    const body = el('div', 'sheet-body tt-card');
    const face = el('div', 'tt-card-face');
    face.append(titanPortrait(tier, Math.min(200, Math.max(94, screen.clientHeight * 0.6 - 247) - (slowOffer(found) ? 34 : 0) - (found.rank > 0 ? 10 : 0) - (fromHall ? 0 : 40))));
    const trick = el('p', 'tt-trick');
    trick.textContent = deckFor(tier).trick;
    const plates = el('div', 'tt-plates');
    plates.setAttribute('role', 'radiogroup');
    const win = el('div', 'tt-win');
    const { restless: today, replay } = engine.titan.view();
    const draw = (): void => {
      const t = entry!;
      const beaten = t.rank >= stage;
      plates.replaceChildren(...RANKS.map((r) => {
        const ready = r <= t.rank || r === t.fights;
        const waits = r === t.nextRank ? t.cracksToWake : 0;
        const state = r <= t.rank ? 'Won' : ready ? 'Ready' : waits > 0 ? `${waits} more ${waits === 1 ? 'crack' : 'cracks'}` : `After stage ${r - 1}`;
        const b = press(`tt-plate r${r}${r === stage ? ' is-picked' : ''}${ready ? '' : ' is-shut'}`, `<b>${ROMAN[r]}</b><small>${state}</small>`, `titan-stage-${r}`, () => {
          if (!ready || stage === r || starting) return;
          stage = r;
          draw();
        });
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(r === stage));
        b.setAttribute('aria-disabled', String(!ready));
        return b;
      }));
      // a stage already won says what one more win pays today, in place of the prize that is gone
      const stirs = !!today && !today.done && today.tier === tier;
      const pays = stirs ? today.coins : replay.left > 0 ? replay.coins : 0;
      const prizes = el('div', 'tt-prizes');
      if (!beaten) prizes.append(...prizeTiles(tier, stage, rankPrize(tier, stage).rewards));
      const again = el('p', 'tt-again', pays
        ? `<b>A win pays ${coinIcon()}${formatNum(pays)}</b><small>${stirs ? 'Restless today' : `${replay.left} more today`}</small>`
        : '<b>Coins again tomorrow</b><small>Records count today</small>', 'titan-again');
      const open = STARS.filter(([k]) => !(t.stars & starBit(stage, k))).length;
      win.replaceChildren(
        ...(beaten ? [again] : [el('h3', '', 'First win brings'), prizes]),
        starRow(t, stage),
        ...(beaten ? [bestRow(tier, stage, t.times[stage - 1]!)] : []),
        ...(t.goOn[stage - 1]! > 0 ? [button({ kind: 'quiet', label: `Go on from part ${t.goOn[stage - 1]! + 1}`, testid: 'titan-card-goon', onClick: () => void start(t.goOn[stage - 1]!) })] : []),
        slowSwitch(t.losses[stage - 1]!) ?? (t.goOn[stage - 1]! > 0 ? '' : stirs && !beaten
          ? el('p', 'tt-note is-restless', `Restless today: beat it for ${coinIcon()}<b>${formatNum(pays)}</b> more`)
          : el('p', 'tt-note', open ? `Each new star brings ${STAR_GEMS} gems` : `Clock: a Perfect takes ${PERFECT_OFF} s off, a hit adds ${HIT_ON} s`)),
      );
    };
    draw();
    const facts = el('div', 'tt-facts');
    facts.append(trick, plates, win);
    // a way on to all of them; whoever came from there goes back with the cross
    if (!fromHall) facts.append(button({ kind: 'quiet', label: 'All Titans', testid: 'titan-all', onClick: () => { fromHall = true; showHall(); } }));
    body.append(face, facts);
    const card = page({
      title: found.def.name, body, foot: button({ kind: 'go', label: 'Fight', testid: 'titan-start', onClick: () => void start(0) }), testid: 'titan-intro', cls: 'tt-page',
      onClose: () => leave(),
    });
    go('card');
    setCard(card.el, 'is-page');
    animate(card.el, [{ transform: 'translateY(28px)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
  }

  // ------------------------------------------------------------ the duel begins
  async function start(from: Phase): Promise<void> {
    if (!entry || starting || stop === 'duel') return;
    starting = true;
    const mine = ++turn;
    const { tier } = entry;
    showStarting();
    speaks({ titan: tier });
    // his pictures are on their way since the card opened; after a moment the drawn boulder steps in
    const s = engine.state();
    const { worn } = s.vault;
    const held = worn ? `skins/stills_${worn}` : `hammer/${hammerLook(s)}`;
    await Promise.race([Promise.all([fetchTitan(tier), preloadSprites(held)]), new Promise((ok) => setTimeout(ok, 1800))]);
    if (turn !== mine || !entry) return;
    starting = false;
    const hammer = sprite(held) ?? sprite(`hammer/${hammerLook(s)}`);
    scene.prepare(tier, hammer);
    screen.dataset.tier = String(tier);
    // drifting snow is in front of the room, light is behind it
    if (tier === 5) scene.room.ground.after(glow);
    else scene.room.ground.before(glow);
    const body = bodyFor(tier);
    glow.style.backgroundImage = body?.arena.glow && spriteUrl(body.arena.glow) ? `url('${spriteUrl(body.arena.glow)}')` : '';
    duel = engine.titan.beginDuel(tier, { stage, from, slower, spots: coreSpots(scene.rig.body) });
    if (!duel) return hide();
    dropTimers();
    paid = null;
    seen = steps = beatId = beats = heldId = taught = 0;
    named = laughed = false;
    paused = false;
    counting = -1;
    rate = 1;
    slowLeft = 0;
    phase = -1;
    lesson = null;
    finger = -1;
    for (const b of bars) b.now = -1;
    flames = -1;
    lantern.replaceChildren();
    const v = duel.view();
    setText(stageNode, ROMAN[stage]);
    stageNode.className = `tt-stage r${stage}`;
    setText(nameNode, entry.def.name);
    showFlames(v);
    showArmour(v);
    showPhase(from);
    setCard(null);
    hush();
    go('duel');
    setClass(screen, 'is-dark', !calm());
    setClass(screen, 'is-named', false);
    setClass(screen, 'is-breaking', false);
    skip = null;
    if (met.has(tier) || from > 0 || calm()) for (let i = 0; i < SHORT * 20; i++) duel.update(0.05);
    met.add(tier);
    last = performance.now();
    fit();
  }

  function entrance(v: DuelView): void {
    const t = v.time;
    if (named) return;
    while (steps < 3 && t >= STEPS[steps]! && t < NAME_AT) {
      steps++;
      scene.stomp(0.5 + steps * 0.25);
      cue(steps === 1 ? 'bossEnter' : 'titanGlance');
    }
    const come = t < STEPS[0] ? 0 : Math.min(3, steps - 1 + Math.min(1, (t - STEPS[Math.max(0, steps - 1)]!) / 0.2));
    if (t < NAME_AT) {
      scene.enter(0.64 + come * 0.12, Math.max(0, Math.min(1, (t - EYES_AT) / 0.12)), 1);
      return;
    }
    named = true;
    setClass(screen, 'is-dark', false);
    setClass(screen, 'is-named', true);
    scene.enter(1, 0, 0);
    scene.stomp(1.5);
    if (!calm()) animate(flash, [{ opacity: 0.32 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    cue('titanIntro');
    say(entry!.def.name, 'name', 0.95, `Stage ${stage}`);
  }

  // ------------------------------------------------------------ what the duel says
  const knows = (key: Lesson): boolean => engine.state().tips.includes(`duel-${key}`);
  function learn(key: Lesson): void {
    if (!knows(key)) engine.markTip(`duel-${key}`);
    if (lesson === key) endLesson();
  }
  function endLesson(): void {
    lesson = null;
    hand.className = 'tt-hand';
    if (word.classList.contains('is-hint')) hush();
  }
  /** The verb asked for now, if it has never been answered well. */
  function teach(v: DuelView): void {
    let key: Lesson | null = null;
    let id = -1;
    const m = v.act === 'string' ? v.move : null;
    if (m && !m.answered && m.move.sign !== 'feint' && !m.move.hidden) {
      key = m.move.order ? 'order' : m.move.verb === 'dodge' && !m.move.side ? 'any' : m.move.verb;
      id = m.id;
      if (key === 'order' && !m.answer) key = null;
    } else if (v.act === 'opening') key = v.opening === 'dial' ? 'dial' : v.cores.length ? 'strike' : null;
    else if (v.act === 'finish' && v.needle !== null) key = 'finish';
    if (key && knows(key)) key = null;
    if (key !== lesson) {
      endLesson();
      lesson = key;
      if (key) {
        setText(wordB, LESSONS[key]);
        setText(wordS, '');
        word.className = `tt-word is-hint is-on for-${key}`;
        wordLeft = 0;
        const side = m?.move.side;
        hand.className = `tt-hand is-on is-${key}${side ? ` to-${m!.move.blocked ? 'up' : side === 'left' ? 'right' : 'left'}` : ''}`;
        if (!slowed.has(key)) { slowed.add(key); taught = id; } else if (taught !== id) taught = -2;
      }
    }
    rate = lesson && (taught === id || (taught === -1 && id === -1)) ? 0.5 : 1;
  }

  /** Where the hammer meets the blow: the big hand right in front, or the arm while it is still up. */
  function meet(v: DuelView, limb: string | null, weight: Weight, amount: number): void {
    const { poses } = scene.rig.body;
    const at = { x: 0, y: -44 };
    const m = v.move;
    if (limb === 'L' || limb === 'R') {
      const land = poses[limb === 'L' ? 'hitL' : 'hitR'].blow;
      if (!m || m.left < 0.11 || !scene.rig.where(limb === 'L' ? 'handL' : 'handR', at)) { at.x = land?.[0] ?? (limb === 'L' ? -9 : 9); at.y = land?.[1] ?? -40; }
    } else if (limb === 'prop') {
      const side = m && m.id % 2 ? -1 : 1;
      at.x = side * 6;
      at.y = -18;
      if (m?.move.prop === 'icicle') { at.x = -6; at.y = -32; }
    }
    scene.strike(at.x, at.y, weight, amount);
  }

  function hear(v: DuelView): void {
    for (; seen < v.log.length; seen++) {
      const e = v.log[seen]!;
      const off = v.log[seen + 1]?.word === 'armour'; // this one took the plate off
      switch (e.word) {
        case 'good':
        case 'perfect': {
          const perfect = e.word === 'perfect';
          const { verb } = e;
          const m = v.move?.move;
          learn(m?.order ? 'order' : verb === 'dodge' && m && !m.side ? 'any' : verb!);
          if (verb === 'dodge') {
            // What rushes past goes the way the picture goes, away from the blow.
            const way = m?.side === 'left' ? 1 : m?.side === 'right' ? -1 : fromX < scene.frame.w / 2 ? 1 : -1;
            speaks({ away: m?.blocked ? 0 : way });
            cue('duelDodge');
            scene.step(way);
          } else {
            cue(perfect ? 'duelPerfect' : 'duelParry');
            if (verb === 'hold') scene.strike(0, -38, perfect ? 'perfect' : 'good', 0);
            else meet(v, e.limb, off ? 'armour' : perfect ? 'perfect' : 'good', 0);
          }
          say(perfect ? 'Perfect' : 'Good', perfect ? 'perfect' : 'good', 0.5);
          break;
        }
        case 'step': cue('duelStrike'); break;
        case 'soon': say('Too soon', 'plain', 0.6); break;
        case 'read': say('Not fooled', 'good', 0.5); break;
        case 'clank': say('Not yet', 'plain', 0.5); cue('titanGlance'); break;
        case 'strike':
        case 'last': {
          learn(v.opening === 'dial' ? 'dial' : 'strike');
          cue(e.word === 'last' ? 'duelPerfect' : 'duelStrike');
          const weight = off ? 'armour' : e.word;
          // The number says how hard you hit, never the crumb that was left of a plate. When a plate falls
          // the words over it speak alone; the last one falls without words, so it shows the whole blow.
          const full = (e.word === 'last' ? HURT.last : HURT.strike) + (v.lit ? HURT.lit : 0);
          const show = off ? (v.phase < 2 ? 0 : full) : e.amount * 2 < full ? 0 : e.amount;
          if (e.core >= 0 && e.core !== 0) scene.strikeCore(e.core, weight, show);
          else scene.strike(0, -44, weight, show);
          break;
        }
        case 'hurt':
          cue('duelHurt');
          laughed = false;
          finger = -1;
          scene.hurt();
          if (!calm()) animate(hurt, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in' });
          if (lesson) endLesson();
          break;
        case 'flame': cue('reward'); break;
        case 'armour':
          cue('duelArmour');
          if (v.phase < 2) scene.hush();
          if (v.phase < 2) say(SHELL[v.phase]!, 'big', 1.5, `Part ${v.phase + 2}`);
          break;
        case 'tired': say('Getting tired', 'big', 1.1); break;
        case 'pass': say('Once more', 'plain', 0.7); break;
        case 'clean':
        case 'broken': learn('finish'); break;
      }
    }
  }

  /** The two rising beats before every blow, so it can be played by ear. The second is honest. */
  function beat(v: DuelView): void {
    const m = v.act === 'string' ? v.move : null;
    if (!m || m.move.order) return;
    if (m.id !== beatId) {
      beatId = m.id;
      beats = 0;
      const { verb, side } = m.move;
      speaks({ verb, side: side === 'left' ? -1 : side ? 1 : 0 });
    }
    if (beats === 0 && m.left <= 0.5) { beats = 1; speaks({ beat: 1 }); cue('duelWindup'); }
    if (beats === 1 && m.left <= 0.25 && m.real) { beats = 2; speaks({ beat: 2 }); cue('duelWindup'); }
    if (m.held && heldId !== m.id) {
      const hold = holdTone(m.left, m.move.beam ?? 1.2, rate);
      if (hold !== null) { heldId = m.id; speaks({ hold }); cue('duelHold'); }
    }
  }

  // ------------------------------------------------------------ the endings
  function finish(r: DuelResult): void {
    go('ending');
    endLesson();
    showFlames(duel!.view());
    showArmour(duel!.view());
    const dues = duel!.paid();
    if (!r.won) {
      cue('duelLaugh');
      surely(calm() ? 0.2 : 1.3, () => { if (open && stop === 'ending') showLost(r); });
      return;
    }
    setClass(screen, 'is-breaking', true);
    cue('duelFinish');
    let shown = false;
    const card = (): void => {
      if (shown || stop !== 'ending') return;
      shown = true;
      skip = null;
      showWon(r, dues);
    };
    const words = (): void => {
      say('Victory!', 'win', 3, r.clean ? 'Clean break' : '');
      cue('titanBreak');
    };
    // what flies at the player is what he pays, nothing else
    const loot = [...new Set((paid?.rewards ?? dues?.rewards ?? []).map((x) => ({ coins: 'coin', keys: 'key', gems: 'gem' } as Record<string, string>)[x.kind]))]
      .map((name) => (name ? sprite(`icon/${name}`) : null)).filter((p) => p !== null);
    scene.strikeHeart(r.clean, loot, (what) => {
      if (what === 'burst') cue('duelStrike');
      else if (what === 'open') {
        if (!calm()) animate(flash, [{ opacity: r.clean ? 0.35 : 0.22 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
        cue('duelArmour');
      } else if (what === 'top') words();
      else if (what === 'sit') cue('bossEnter');
      else card();
    });
    if (calm()) {
      words();
      later(1.2, card);
      return;
    }
    // who has seen it often may go on with a tap
    later(1, () => { if (!shown) skip = card; });
    // should the picture stand still for any reason, the prize must not wait for it
    surely(6, card);
  }

  function panel(cls: string): HTMLElement {
    const node = el('div', `tt-panel ${cls}`, '', 'titan-result');
    animate(node, [{ transform: 'translateY(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
    return node;
  }

  function showWon(r: DuelResult, dues: DuelPaid | null): void {
    if (!entry) return;
    const found = find(entry.tier)!;
    entry = found;
    const { tier } = found;
    scene.open();
    scene.ending(true);
    hush();
    const fresh = dues?.newMedal ?? false;
    const card = panel('is-won');
    const medal = el('div', `tt-crest${r.clean ? ' is-clean' : ''}`, medalHtml(tier, r.stage));
    const title = el('div', 'tt-title', `<h2>${r.clean && r.counts ? 'Clean break' : `Stage ${r.stage} won`}</h2>`);
    const line = el('p', 'tt-line');
    line.textContent = !r.counts ? 'Win a full run for the stars.'
      : r.hurt === 0 ? 'Not one hit taken.' : `${r.perfect} Perfect, ${r.flames} ${r.flames === 1 ? 'flame' : 'flames'} left.`;
    title.append(line);
    const top = el('div', 'tt-top');
    top.append(medal, title);
    card.append(top, starRow(found, r.stage, dues?.newStars ?? []));
    const record = dues?.record ?? null;
    const clock = record && resultRow(tier, r.stage, record);
    if (clock) card.append(clock);
    const rewards = paid?.rewards ?? dues?.rewards ?? [];
    const tiles = rewards.length || fresh ? prizeTiles(tier, r.stage, rewards, fresh) : [];
    if (tiles.length) {
      const row = el('div', 'tt-prizes');
      row.append(...tiles);
      card.append(row);
    }
    const nextOpen = found.fights !== null && found.fights > r.stage;
    if (!nextOpen && fresh && found.nextRank && found.cracksToWake > 0) {
      card.append(el('p', 'tt-note', `Stage ${found.nextRank} opens after ${found.cracksToWake} more ${found.cracksToWake === 1 ? 'crack' : 'cracks'} here`));
    }
    if (dues?.dry) card.append(el('p', 'tt-note', 'No more coins today'));
    else if (dues?.restless) card.append(el('p', 'tt-note', 'It is calm again until tomorrow'));
    const buttons = el('div', 'tt-buttons');
    if (nextOpen) {
      buttons.append(
        button({ kind: 'later', label: 'Done', testid: 'titan-back', onClick: () => leave() }),
        button({
          kind: 'go', label: 'Next stage', testid: 'titan-next', onClick: () => {
            stage = found.fights!;
            slower = false; // that was help for the stage before
            void again(0);
          },
        }),
      );
    } else buttons.append(button({ kind: 'go', label: 'Done', testid: 'titan-back', onClick: () => leave() }));
    card.append(buttons);
    go('result');
    setCard(card, 'is-end');

    if (calm()) return;
    // the sheet comes up already filled; then each thing on it has its small moment
    animate(medal, [{ transform: 'scale(1)' }, { transform: 'scale(1.16) rotate(-5deg)', offset: 0.4 }, { transform: 'none' }], { duration: 420, delay: 220, easing: 'ease-out' });
    let wait = 0.45;
    for (const star of card.querySelectorAll<HTMLElement>('.tt-stars .is-new')) {
      animate(star, [{ transform: 'none' }, { transform: 'scale(1.3)', offset: 0.4 }, { transform: 'none' }], { duration: 320, delay: wait * 1000, easing: 'ease-out' });
      later(wait + 0.1, () => cue('titanPrize'));
      wait += 0.2;
    }
    if (clock && record.isBest) {
      later(wait + 0.12, () => {
        cue(record.before ? 'reward' : 'titanPrize');
        cheer(clock, record, screen, box);
      });
      wait += 0.4;
    }
    tiles.forEach((tile, i) => {
      const delay = wait + i * 0.22;
      animate(tile, [{ transform: 'none' }, { transform: 'translateY(-9px) scale(1.12)', offset: 0.4 }, { transform: 'translateY(0) scale(1.05, 0.93)', offset: 0.75 }, { transform: 'none' }],
        { duration: 380, delay: delay * 1000, easing: 'ease-in-out' });
      later(delay + 0.16, () => {
        cue('titanPrize');
        const at = tile.getBoundingClientRect();
        burst(screen, at.left - box.left + at.width / 2, at.top - box.top + at.height / 2, [lookOf(tier).hue, '#fff6d8'], 9, 46);
      });
    });
  }

  function showLost(r: DuelResult): void {
    if (!entry) return;
    entry = find(entry.tier)!;
    scene.ending(true);
    hush();
    const on = entry.goOn[stage - 1]!;
    const worst = (Object.entries(r.missed) as Array<[Verb, number]>).sort((a, b) => b[1] - a[1])[0]!;
    const card = panel('is-lost');
    const title = el('div', 'tt-title', `<h2>Part ${r.reached + 1} reached</h2>`);
    const tip = el('p', 'tt-line');
    tip.textContent = r.fooled >= 2 ? 'Broken ring: leave it alone. Whole ring: tap.' : TIPS[worst[0]];
    title.append(tip);
    // how much of each plate you broke
    const way = el('div', 'tt-way', '', 'titan-way');
    way.append(...duel!.view().armour.map((left, i) => {
      const node = el('span', `${left < 100 ? 'is-hit' : ''}${left <= 0 ? ' is-done' : ''}${i === r.reached ? ' is-here' : ''}`, `<i><u></u></i><small>Part ${i + 1}</small>`);
      const fill = node.querySelector('u')!;
      fill.style.transform = `translateX(${-left}%)`;
      animate(fill, [{ transform: 'translateX(-100%)' }, { transform: `translateX(${-left}%)` }], { duration: 260, delay: i * 120, easing: 'ease-out', fill: 'backwards' });
      return node;
    }));
    card.append(title, way);
    const extra = slowSwitch(entry.losses[stage - 1]!);
    if (extra) card.append(extra);
    const buttons = el('div', 'tt-buttons is-stack');
    if (on > 0) {
      buttons.append(
        button({ kind: 'go', label: `Go on from part ${on + 1}`, note: 'Stars need a full run', testid: 'titan-goon', onClick: () => void again(on) }),
        button({ kind: 'later', label: 'Start again', note: 'Counts for the stars', testid: 'titan-retry', onClick: () => void again(0) }),
      );
    } else buttons.append(button({ kind: 'go', label: 'Start again', testid: 'titan-retry', onClick: () => void again(0) }));
    buttons.append(button({ kind: 'quiet', label: fromHall ? 'Back to the Titans' : 'Back to the bench', testid: 'titan-back', onClick: () => leave() }));
    card.append(buttons);
    go('result');
    setCard(card, 'is-end');
  }
  function again(from: Phase): Promise<void> {
    go('card');
    return start(from);
  }

  // ------------------------------------------------------------ the one loop
  function frame(now: number): void {
    if (!open) return;
    raf = requestAnimationFrame(frame);
    const real = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (stop === 'card' || stop === 'hall') return;
    if (paused) {
      if (counting < 0) return;
      const was = Math.ceil(counting / COUNT_STEP);
      counting -= real;
      const n = Math.ceil(counting / COUNT_STEP);
      if (n !== was && n > 0) countWord(n);
      if (counting <= 0) {
        paused = false;
        counting = -1;
        setClass(screen, 'is-paused', false);
      }
      return;
    }
    let dt = real * rate;
    if (scene.stop > 0) dt = 0;
    else if (slowLeft > 0) {
      slowLeft -= real;
      dt = real * 0.22;
    }
    const v = duel ? duel.view() : null;
    if (duel && v && stop === 'duel') {
      if (dt > 0) duel.update(dt);
      hear(v);
      if (v.act === 'enter') entrance(v);
      else if (!named) { named = true; setClass(screen, 'is-dark', false); setClass(screen, 'is-named', true); scene.enter(1, 0, 0); }
      beat(v);
      teach(v);
      showFlames(v);
      showArmour(v);
      showPhase(v.act === 'rest' ? Math.min(2, v.phase + 1) : v.phase);
      if (v.act === 'laugh' && !laughed && v.since > 0.25) { laughed = true; cue('duelLaugh'); }
      if (v.done) finish(v.done);
    }
    for (const job of after) job.left -= real;
    if (after.some((job) => job.left <= 0)) {
      const due = after.filter((job) => job.left <= 0);
      after = after.filter((job) => job.left > 0);
      for (const job of due) job.run();
    }
    if (wordLeft > 0 && (wordLeft -= real) <= 0) word.classList.remove('is-on');
    scene.draw(dt, real, v);
  }

  // ------------------------------------------------------------ fingers and keys
  /** The second of the duel the player acted in, as they saw it. */
  function moment(stamp: number): number {
    const now = performance.now();
    const at = stamp > now - 500 && stamp <= now ? stamp : now;
    return duel!.view().time + ((at - last) / 1000 - SCREEN_LAG) * rate;
  }
  const playing = (): boolean => stop === 'duel' && !!duel && !paused;
  /** A tap goes straight past the entrance. */
  function hurry(v: DuelView): boolean {
    if (v.act !== 'enter' || v.time < 0.3 || v.time > SHORT) return v.act === 'enter';
    while (v.act === 'enter' && v.time < SHORT) duel!.update(0.05);
    return true;
  }
  screen.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    if (ev.button <= 0 && skip && stop === 'ending') { ev.preventDefault(); skip(); return; }
    if (ev.button > 0 || !playing() || (ev.target instanceof Element && ev.target.closest('button'))) return;
    ev.preventDefault();
    const v = duel!.view();
    if (hurry(v)) return;
    finger = ev.pointerId;
    swiped = false;
    fromX = ev.clientX - box.left;
    fromY = ev.clientY - box.top;
    scene.touch(fromX, fromY);
    const target = v.act === 'opening' && v.opening !== 'dial' ? scene.coreAt(fromX, fromY) : v.move?.move.order ? scene.sealAt(fromX, fromY) : undefined;
    duel!.press(moment(ev.timeStamp), target);
    hear(v);
  });
  screen.addEventListener('pointermove', (ev) => {
    if (ev.pointerId !== finger || swiped || !playing()) return;
    const x = ev.clientX - box.left;
    const y = ev.clientY - box.top;
    const dx = x - fromX;
    const dy = y - fromY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    const v = duel!.view();
    if (v.move?.move.order || v.act !== 'string') return;
    const dir: SwipeDir | null = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : null;
    if (!dir) return;
    swiped = true;
    duel!.swipe(dir, moment(ev.timeStamp));
    hear(v);
  });
  const lift = (ev: PointerEvent): void => {
    if (ev.pointerId !== finger) return;
    finger = -1;
    if (!playing()) return;
    duel!.release(moment(ev.timeStamp));
    hear(duel!.view());
  };
  screen.addEventListener('pointerup', lift);
  screen.addEventListener('pointercancel', lift);

  const ARROWS: Record<string, SwipeDir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up' };
  screen.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') return;
    ev.stopPropagation();
    if (skip && stop === 'ending' && !ev.repeat && (ev.code === 'Space' || ev.code === 'Enter')) { ev.preventDefault(); skip(); return; }
    if (!playing() || ev.repeat || (ev.target instanceof Element && ev.target.closest('button'))) return;
    const v = duel!.view();
    const dir = ARROWS[ev.key];
    if (dir) duel!.swipe(dir, moment(ev.timeStamp));
    else if (ev.code === 'Space' || ev.code === 'Enter') {
      if (!hurry(v)) duel!.press(moment(ev.timeStamp));
    } else return;
    ev.preventDefault();
    hear(v);
  });
  screen.addEventListener('keyup', (ev) => {
    if (ev.key !== 'Escape') ev.stopPropagation();
    if ((ev.code !== 'Space' && ev.code !== 'Enter') || !playing()) return;
    duel!.release(moment(ev.timeStamp));
    hear(duel!.view());
  });

  // ------------------------------------------------------------ pause
  function countWord(n: number): void {
    setText(haltWord, String(n));
    pop(haltWord, 1.3, 260);
  }
  function pause(auto = false): void {
    if (stop !== 'duel' || (paused && counting < 0)) return;
    paused = true;
    autoPaused = auto;
    counting = -1;
    if (finger >= 0) { finger = -1; duel?.release(duel.view().time); }
    setText(haltWord, 'Paused');
    setClass(halt, 'is-count', false);
    setClass(screen, 'is-paused', true);
  }
  function countDown(): void {
    if (!paused) return;
    autoPaused = false;
    counting = COUNT_STEP * 3;
    setClass(halt, 'is-count', true);
    countWord(3);
    last = performance.now();
    screen.focus({ preventScroll: true });
  }
  // A duel that ran on while the app was away would be unfair.
  document.addEventListener('visibilitychange', () => {
    if (!open || stop !== 'duel') return;
    if (document.visibilityState === 'hidden') pause(true);
    else if (autoPaused) countDown();
  });

  engine.on((e) => {
    if (e.type === 'titan-result' && open) paid = { rewards: e.rewards };
  });

  function enter(): void {
    open = true;
    slower = false;
    screen.classList.remove('leaving');
    layer.append(screen);
    ui.lock('titan', true);
    engine.setPaused(true, 'titan');
    setClass(screen, 'is-wide', screen.clientWidth > screen.clientHeight);
    fit();
    if (typeof ResizeObserver === 'function') {
      resizer = new ResizeObserver(fit);
      resizer.observe(screen);
    }
    last = performance.now();
    raf = requestAnimationFrame(frame);
    screen.focus({ preventScroll: true });
  }

  function hide(): void {
    if (!open) return;
    callOff();
    open = false;
    cancelAnimationFrame(raf);
    resizer?.disconnect();
    dropTimers();
    paused = autoPaused = false;
    setClass(screen, 'is-paused', false);
    setClass(screen, 'is-dark', false);
    endLesson();
    hush();
    duel = null;
    sound.ui('close');
    engine.setPaused(false, 'titan');
    ui.lock('titan', false);
    screen.classList.add('leaving');
    window.setTimeout(() => {
      if (open) return;
      screen.remove();
      setCard(null);
      scene.clear();
    }, 180);
  }

  return {
    get open() {
      return open;
    },
    probe() {
      if ((stop !== 'duel' && stop !== 'ending') || !duel) return null;
      const v = duel.view();
      const m = v.act === 'string' ? v.move : null;
      return {
        act: v.act, stage: v.stage, phase: v.phase, time: v.time, flames: v.flames, armour: [...v.armour], opening: v.opening, dial: v.dial,
        move: m && {
          id: m.id, verb: m.move.verb, left: m.left, answered: m.answered, held: m.held, beam: m.move.beam ?? 0, real: m.move.sign !== 'feint',
          side: m.move.side ?? null, blocked: !!m.move.blocked, order: m.move.order ? m.move.order.filter((_, i) => i !== m.move.lie) : null,
          answer: m.answer, tapped: m.tapped,
        },
        cores: scene.cores(), seals: m?.move.order ? scene.seals() : [], needle: v.needle, green: v.green, seen: v.log.length,
      };
    },
    show(tier) {
      if (open || !find(tier)?.fights) return;
      fromHall = false;
      enter();
      showCard(tier);
    },
    showHall() {
      if (open) return;
      fromHall = true;
      enter();
      showHall();
    },
    hide,
    escape() {
      if (stop === 'duel' && !paused) pause();
      else if (stop === 'hall') hide();
      else leave();
    },
  };
}
