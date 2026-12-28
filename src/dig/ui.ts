/**
 * The Deep Dig screen: the camp, the floor of blocks, the relic draft and the two endings. It reads
 * engine.dig and only ever acts through it; what the model decided at the tap is played back here when
 * the hammer lands.
 */
import './dig.css';
import { preloadSprites, spriteUrl } from '../render/sprites';
import { formatNum } from '../shared/theme';
import { animate, button, el, pop, reducedMotion, setClass, setText, type UiContext } from '../ui/dom';
import { crossIcon } from '../ui/icons';
import { button as kitButton, slideIn } from '../ui/kit';
import { BOSS_CELLS, BOSS_HEART, colOf, distance } from './data';
import {
  digImg, digUrl, haulHtml, hammerLook, hammerUrl, moodOf, relicImg, VEIN_COLORS, VEIN_CRYSTALS, type Mood,
} from './uiArt';
import { createBoard } from './uiBoard';
import { renderCamp, type CampState } from './uiCamp';
import { createFx, IMPACT, type Spot } from './uiFx';
import { renderRecap, type DigTally } from './uiRecap';
import type { DigEvent, DigHaul, DigView, RelicDef } from './types';

export interface DigScreen {
  readonly open: boolean;
  /** A floor or a draft is in play: other celebrations should wait. */
  readonly busy: boolean;
  show(): void;
  hide(): void;
  update(dt: number): void;
}

type Stop = 'camp' | 'floor' | 'relic' | 'over';

/** The blocks of a dig are struck at most this often. */
const TAP_GAP = 105;
const LOW_SWINGS = 5;

const keyWords = (n: number): string => (n > 0 ? `${n} vault ${n === 1 ? 'key' : 'keys'}` : '');

export function createDigScreen(layer: HTMLElement, ui: UiContext, blocked: () => boolean): DigScreen {
  const { engine, sound } = ui;
  const camp: CampState = { tab: 'gear', relic: null, gear: null, short: false, stop: null, from: 1 };
  const fx = createFx();

  const screen = el('div', 'dg-screen', '', 'dig-screen');
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-label', 'Deep Dig');
  screen.addEventListener('pointerdown', (ev) => ev.stopPropagation());

  // ------------------------------------------------------------ the shaft behind
  const back = el('div', 'dg-back');
  const walls = [el('i', 'dg-wall'), el('i', 'dg-wall')] as const;
  const motes = el('div', 'dg-motes', Array.from({ length: 12 }, (_, i) =>
    `<i style="left:${(i * 37 + 11) % 100}%;animation-delay:-${(i * 1.37) % 9}s;animation-duration:${7 + (i % 5)}s"></i>`,
  ).join(''));
  back.append(walls[0], walls[1], el('i', 'dg-shade'), motes, el('i', 'dg-light'));

  // ------------------------------------------------------------ the floor
  const floorView = el('div', 'dg-play');
  const top = el('div', 'dg-head');
  const leave = button('close-btn', `<span>${crossIcon()}</span>`, 'dig-leave', () => hide());
  leave.setAttribute('aria-label', 'Leave; the dig waits for you');
  const sign = el('b', 'dg-sign', '', 'dig-floor');
  const haulPill = el('div', 'dg-haul', '', 'dig-haul');
  top.append(leave, sign, haulPill);

  /** The one place words appear: the goal, the first-run lesson, or a short notice. */
  const goal = el('div', 'dg-goal', '<p class="dg-goaltext"><b></b> <small></small></p>', 'dig-goal');
  goal.setAttribute('role', 'status');
  const goalTitle = goal.querySelector('b')!;
  const goalText = goal.querySelector('small')!;
  const coachOk = button('btn btn-slate btn-sm dg-coachok', '<b>Got it</b>', 'dig-coach-ok', () => {
    sound.ui('tap');
    endLesson();
  });
  goal.appendChild(coachOk);

  const meters = el('div', 'dg-meters');
  const swings = el('div', 'dg-swings', `${digImg('pick')}<b data-testid="dig-swings"></b><span><small>swings</small><i><i></i></i></span>`);
  const swingsNum = swings.querySelector('b')!;
  const swingsBar = swings.querySelector<HTMLElement>('i > i')!;
  const chainChip = el('div', 'dg-chain', '', 'dig-chain');
  const relicRow = el('div', 'dg-relics');
  meters.append(swings, chainChip, relicRow);

  // takes the goal's place on a boss floor, at the same height, so the blocks never move; its trick is on the plate below
  const bossBar = el('div', 'dg-bossbar',
    '<span><b></b><em></em></span><i class="dg-bosshp"><i class="is-ghost"></i><i class="is-fill"></i><u></u><u></u></i>', 'dig-boss');
  const bossGhost = bossBar.querySelector<HTMLElement>('.is-ghost')!;
  const bossName = bossBar.querySelector('b')!;
  const bossState = bossBar.querySelector('em')!;
  const bossHpFill = bossBar.querySelector<HTMLElement>('.is-fill')!;

  const board = createBoard(tap, (cell, color) => {
    // a crystal just came within reach
    const at = cellSpot(cell);
    fx.sparks(at, color, 9, 260);
    fx.ring(at, cellSize * 0.8, color);
  });
  const wrap = el('div', 'dg-wrap');
  wrap.appendChild(board.node);
  board.node.addEventListener('keydown', (ev) => ev.stopPropagation());
  const pointer = el('i', 'dg-pointer');
  pointer.hidden = true;
  wrap.appendChild(pointer);

  const actions = el('div', 'dg-actions');
  const bankBtn = kitButton({ kind: 'claim', label: 'Bank', note: ' ', testid: 'dig-bank', onClick: () => bank() });
  const downBtn = kitButton({ kind: 'go', label: 'Go deeper', note: ' ', testid: 'dig-descend', onClick: () => goDown() });
  bankBtn.classList.add('dg-bank');
  downBtn.classList.add('dg-down');
  const bankNote = bankBtn.querySelector('small')!;
  const downNote = downBtn.querySelector('small')!;
  // Until the stairs are open there is nothing to press, so one plate says what to look for instead.
  const seek = el('div', 'dg-seek', `${digImg('stairs')}<span><b></b><small></small></span>`, 'dig-seek');
  const seekTitle = seek.querySelector('b')!;
  const seekText = seek.querySelector('small')!;
  actions.append(seek, bankBtn, downBtn);

  floorView.append(top, goal, bossBar, meters, wrap, actions);

  const campHost = el('div', 'dg-camphost');
  const card = el('div', 'dg-overlay');
  const domFx = el('div', 'dg-fx');
  screen.append(back, floorView, campHost, card, fx.canvas, domFx);

  // ------------------------------------------------------------ state
  let open = false;
  let stop: Stop = 'camp';
  /** An effect is playing; the next card (and the next tap) waits until this moment. */
  let holdUntil = 0;
  let beatUntil = 0; // a moment to watch before a card may open; taps still work
  let relicRoom = 0;
  let narrow = false; // kept by fit(): the floor never asks the page for its width while blocks break
  /** The card at the end is left alone until its numbers have landed and were read. */
  let readUntil = 0;
  let lastTap = 0;
  let inbox: DigEvent[] = [];
  let timeline: Array<{ at: number; run: () => void }> = [];
  /** Finds still flying home: the pill counts them when they arrive. */
  let inFlight: DigHaul = { coins: 0, gems: 0, ore: 0 };
  let flying = 0;
  let note: { title: string; text: string; until: number; tone: string } | null = null;
  let coldFloor = 0;
  let milestone = '';
  let moodKey = '';
  let front = 0;
  let cellSize = 64;
  let hudHeld = 0;
  let overlayShown = '';
  let veinNow = false;
  let bossNow = false;
  let bossHitNow = false;
  let powerNow = false;
  let rubbleNow = false;
  /** What this run has done so far, for the page at its end. */
  let tally: DigTally = { best: -1, bosses: 0, relics: 0, hammer: '' };
  /** The swings last shown, so a low count beats once a tap. */
  let swingsShown = -1;
  /** Time runs slowly until then: the last blow on a boss. */
  let slowUntil = 0;
  let slowFrom = 0;
  /** A beaten boss's chest, waiting for its tap; what it holds is not in the pill yet. */
  let prize: { node: HTMLButtonElement; gained: DigHaul; opens: number } | null = null;
  let baked = '';

  const later = (at: number, run: () => void): void => void timeline.push({ at, run });
  const holdFor = (ms: number): void => {
    holdUntil = Math.max(holdUntil, performance.now() + (reducedMotion() ? 0 : ms));
  };
  const taught = (id: string): boolean => engine.state().tips.includes(id);

  const say = (title: string, text: string, ms = 2200, tone = ''): void => {
    note = { title, text, until: performance.now() + ms, tone };
  };

  // ------------------------------------------------------------ the first dig's three lessons
  type Lesson = 'dig-tap' | 'dig-air' | 'dig-choose';
  const LESSONS: Record<Lesson, { n: number; title: string; text: string }> = {
    'dig-tap': { n: 1, title: 'Tap a lit block', text: 'Every tap costs one swing.' },
    'dig-air': { n: 2, title: 'Find the stairs', text: 'Cold air swirls right beside them.' },
    'dig-choose': { n: 3, title: 'Stairs!', text: 'Bank keeps it all. Deeper pays more, but can cave in.' },
  };
  function lesson(v: DigView): Lesson | null {
    const run = v.save.run;
    if (!run || run.phase !== 'floor') return null;
    if (v.stairs !== null) return taught('dig-choose') ? null : 'dig-choose';
    if (v.save.runs > 1 || run.floor > 1) return null;
    if (!taught('dig-tap')) return run.used === 0 ? 'dig-tap' : null;
    return taught('dig-air') ? null : 'dig-air';
  }
  function endLesson(): void {
    const id = goal.dataset.lesson;
    if (id) engine.markTip(id);
    delete goal.dataset.lesson;
  }

  // ------------------------------------------------------------ places on the screen
  const spotOf = (node: Element): Spot => {
    const a = screen.getBoundingClientRect();
    const b = node.getBoundingClientRect();
    // the screen may be mid-way through its entrance, scaled: measure in its own pixels
    const k = a.width ? screen.clientWidth / a.width : 1;
    return { x: (b.left + b.width / 2 - a.left) * k, y: (b.top + b.height / 2 - a.top) * k };
  };
  const boxOf = (node: Element): { left: number; top: number; right: number; bottom: number } => {
    const c = spotOf(node);
    const el_ = node as HTMLElement;
    return {
      left: c.x - el_.offsetWidth / 2, top: c.y - el_.offsetHeight / 2,
      right: c.x + el_.offsetWidth / 2, bottom: c.y + el_.offsetHeight / 2,
    };
  };
  const cellSpot = (i: number): Spot => spotOf(board.cell(i));
  const centre = (): Spot => spotOf(wrap);

  const quake = (power: number): void => {
    for (const node of [back, wrap]) {
      animate(node, [
        { translate: '0 0' }, { translate: `${-power}px ${power * 0.6}px` }, { translate: `${power * 0.8}px ${-power * 0.5}px` },
        { translate: `${-power * 0.45}px ${power * 0.2}px` }, { translate: `${power * 0.2}px 0` }, { translate: '0 0' },
      ], { duration: 200 + power * 14, easing: 'ease-out' });
    }
  };

  // ------------------------------------------------------------ the walls
  function setMood(mood: Mood): void {
    if (mood.key === moodKey) return;
    moodKey = mood.key;
    front = 1 - front;
    const next = walls[front]!;
    next.style.backgroundImage = `url("${digUrl(`wall-${mood.key}`)}")`;
    next.classList.add('is-on');
    walls[1 - front]!.classList.remove('is-on');
    screen.style.setProperty('--glow', mood.glow);
    screen.dataset.mood = mood.key;
  }
  function fit(): void {
    const w = screen.clientWidth;
    const h = screen.clientHeight;
    fx.resize(w, h);
    back.style.setProperty('--tile', `${Math.ceil((w * 16) / 9)}px`);
    back.style.setProperty('--tall', `${h + Math.ceil((w * 16) / 9)}px`);
    cellSize = board.fit(wrap.clientWidth, wrap.clientHeight);
    if (open && stop === 'floor') fx.arena(boxOf(board.node));
    meters.classList.toggle('is-tight', meters.clientWidth < 370);
    relicRoom = relicRow.clientWidth - 4;
    narrow = w < 360;
  }

  // ------------------------------------------------------------ keeping the floor's words and numbers
  /** What this run carries, on one line; a hammer won on the way is only its picture. */
  function syncHaul(h: DigHaul): void {
    const haul = (haulHtml(h) || (tally.hammer ? '' : '<span class="dg-empty">Nothing yet</span>')) +
      (tally.hammer ? `<img class="dg-won" alt="Hammer won" src="${hammerUrl(engine.state(), tally.hammer)}">` : '');
    if (haulPill.dataset.sig === haul) return;
    haulPill.dataset.sig = haul;
    haulPill.innerHTML = haul;
  }
  function syncHud(v: DigView): void {
    const run = v.save.run;
    if (!run || performance.now() < hudHeld) return;
    const mood = moodOf(run.floor);
    const boss = v.boss;
    setText(sign, `Floor ${run.floor}`);

    const shown = {
      coins: run.haul.coins - inFlight.coins, gems: run.haul.gems - inFlight.gems, ore: run.haul.ore - inFlight.ore,
    };
    syncHaul(shown);
    const bake = `${mood.key}`;
    if (baked !== bake) {
      baked = bake;
      fx.warm([0, 1, 2].flatMap((k) => [0, 1].map((n) => `tile-${mood.key}-${k}-${n}`)), [...mood.chips, mood.glow, '#fff0c8', '#ffe9c0', '#ffd060', ...VEIN_COLORS]);
    }

    const left = run.swings;
    setText(swingsNum, String(left));
    swingsBar.style.transform = `scaleX(${Math.min(1, left / Math.max(1, v.startSwings)).toFixed(3)})`;
    const low = left <= LOW_SWINGS && run.phase === 'floor';
    setClass(swings, 'is-low', low);
    if (low && left < swingsShown) animate(swingsNum, [{ scale: '1' }, { scale: '1.3' }, { scale: '1' }], { duration: 260, easing: 'ease-out' });
    swingsShown = left;

    const chain = run.chain >= 2 ? `<b>Chain x${run.chain}</b>` : '';
    if (chainChip.dataset.sig !== chain) {
      chainChip.dataset.sig = chain;
      chainChip.innerHTML = chain;
      chainChip.hidden = !chain;
      if (chain) pop(chainChip, 1.25, 300);
    }

    // only whole chips: as many as the row holds, the older ones behind "+N"
    const slots = Math.max(1, Math.floor((relicRoom + 5) / 49));
    const relics = `${slots}|${v.perk.hammer}|${run.relics.join()}|${hammerLook(engine.state(), v.perk.hammer)}`;
    if (relicRow.dataset.sig !== relics) {
      relicRow.dataset.sig = relics;
      relicRow.innerHTML = '';
      const chips: { name: string; text: string; make: () => HTMLButtonElement }[] = [];
      if (v.perk.hammer !== 'standard') {
        chips.push({
          name: v.perk.name, text: v.perk.text,
          make: () => button('dg-chiprelic is-hammer', `<img class="ico" src="${hammerUrl(engine.state(), v.perk.hammer)}" alt="">`,
            'dig-floor-perk', () => say(v.perk.name, v.perk.text)),
        });
      }
      for (const id of run.relics) {
        const r = v.relics.find((x) => x.id === id);
        if (!r) continue;
        chips.push({
          name: r.name, text: r.text,
          make: () => button(`dg-chiprelic is-${r.rarity.toLowerCase()}`, relicImg(id), undefined, () => say(r.name, r.text, 2600)),
        });
      }
      const shown = chips.length <= slots ? chips.length : slots - 1;
      const hidden = chips.slice(0, chips.length - shown);
      if (hidden.length) {
        let next = 0;
        const more = button('dg-chiprelic is-more', `<b>+${hidden.length}</b>`, 'dig-relic-more', () => {
          const c = hidden[next++ % hidden.length]!;
          say(c.name, c.text, 2600);
        });
        more.setAttribute('aria-label', `${hidden.length} more: ${hidden.map((c) => c.name).join(', ')}`);
        relicRow.appendChild(more);
      }
      for (const c of chips.slice(chips.length - shown)) {
        const b = c.make();
        b.setAttribute('aria-label', `${c.name}: ${c.text}`);
        relicRow.appendChild(b);
      }
    }

    bossBar.hidden = !boss;
    goal.hidden = !!boss;
    screen.classList.toggle('has-boss', !!boss);
    if (boss) {
      setText(bossName, boss.name);
      const wind = boss.reach && boss.mark >= 0;
      setText(bossState, !boss.reach ? 'Dig a way to it' : wind ? (boss.attackIn === 1 ? 'Hit the red mark now!' : 'Hit the red mark!')
        : `${boss.threat[0]!.toUpperCase()}${boss.threat.slice(1)} in ${boss.attackIn}`);
      setClass(bossBar, 'is-alert', wind);
      const share = `scaleX(${(boss.hp / boss.max).toFixed(3)})`;
      if (bossHpFill.style.transform !== share) bossHpFill.style.transform = bossGhost.style.transform = share;
    }

    // ---- the goal ----
    const found = v.stairs !== null;
    const now = performance.now();
    if (note && now >= note.until) note = null;
    const step = note ? null : lesson(v);
    let title: string;
    let text: string;
    let tone = '';
    if (step) {
      ({ title, text } = LESSONS[step]);
      tone = 'is-coach';
    } else if (note) {
      ({ title, text, tone } = note);
    } else if (boss && left <= LOW_SWINGS) {
      title = left === 1 ? 'Last swing!' : `Only ${left} swings left!`;
      text = `Fall here and you lose ${Math.round((1 - v.keptShare) * 100)}% of the haul.`;
      tone = 'is-risk';
    } else if (boss) {
      title = `Beat ${boss.name.replace('The ', 'the ')}`;
      text = boss.text;
      tone = 'is-boss';
    } else if (found) {
      title = left > 0 ? 'Stairs found!' : 'Out of swings';
      text = left > 0 ? 'Keep it all, or risk it for more.' : 'The stairs are your way out.';
      tone = 'is-found';
    } else if (left <= LOW_SWINGS) {
      title = left === 1 ? 'Last swing!' : `Only ${left} swings left!`;
      text = 'Find the stairs now.';
      tone = 'is-risk';
    } else {
      title = 'Find the stairs';
      text = 'before your swings run out.';
    }
    // the plate under the blocks: a boss's trick, or what the stairs are for
    if (boss) {
      const eye = boss.id === 'eye' && boss.reach && tone === 'is-boss' ? (boss.eyeOpen ? 'The eye is open: triple damage now!' : 'The eye is shut: it opens next swing.') : '';
      setText(seekTitle, title);
      setText(seekText, eye || text);
    } else {
      setText(seekTitle, found ? 'The way out is opening' : 'At the stairs: keep it or go deeper');
      setText(seekText, `A cave-in takes ${Math.round((1 - v.keptShare) * 100)}% of the haul`);
    }
    setClass(seek, 'is-risk', !!boss && tone === 'is-risk');
    // with nothing found there is nothing to keep or to lose
    setClass(seek, 'is-early', !boss && !found && !haulHtml(run.haul));
    fx.calm(!!step || tone === 'is-risk');
    setText(goalTitle, title);
    setText(goalText, text);
    const cls = `dg-goal ${tone}`;
    if (goal.className !== cls) {
      goal.className = cls;
      animate(goal, [{ transform: 'scale(0.96)', opacity: 0.4 }, { transform: 'scale(1)', opacity: 1 }], { duration: 200 });
    }
    if (step) {
      goal.dataset.lesson = step;
      goal.dataset.step = `${LESSONS[step].n} of 3`;
    } else {
      delete goal.dataset.lesson;
      delete goal.dataset.step;
    }
    coachOk.hidden = step !== 'dig-air';
    // a finger over the first block to try
    const want = step === 'dig-tap' ? v.cells.findIndex((c) => c.reach && !!c.show) : -1;
    const at = want >= 0 ? want : step === 'dig-tap' ? 2 : -1;
    pointer.hidden = at < 0 || now < holdUntil;
    if (!pointer.hidden) {
      const a = wrap.getBoundingClientRect();
      const b = board.cell(at).getBoundingClientRect();
      pointer.style.transform = `translate(${b.left + b.width * 0.62 - a.left}px, ${b.top + b.height * 0.62 - a.top}px)`;
    }

    // ---- the two ways out ----
    const can = found && run.phase === 'floor' && performance.now() >= holdUntil;
    bankBtn.disabled = downBtn.disabled = !can;
    setClass(bankBtn, 'can-buy', can);
    setClass(downBtn, 'can-buy', can && left > 0);
    setClass(actions, 'is-ready', can);
    setText(bankNote, run.haul.coins ? `Keep ${formatNum(run.haul.coins)}` : 'Keep it all');
    const bonus = 3 + (run.relics.includes('pendulum') ? 2 : 0) +
      (run.relics.includes('pendulum') && run.relics.includes('lens') ? 3 : 0);
    setText(downNote, `Floor ${run.floor + 1}, ${left + bonus} swings${narrow ? '' : ' left'}`);
  }

  // ------------------------------------------------------------ a swing
  function deny(i: number, text: string): void {
    sound.ui('denied');
    board.jolt(i, false);
    const at = cellSpot(i);
    fx.word({ x: at.x, y: at.y - cellSize * 0.2 }, text, 16, '#ffd9c0', 0, 0.8, 5);
  }

  function tap(i: number): void {
    if (stop !== 'floor' || blocked()) return;
    const now = performance.now();
    if (prize) return openPrize();
    if (now < holdUntil || now - lastTap < TAP_GAP) return;
    const v = engine.dig.view();
    const c = v.cells[i];
    const run = v.save.run;
    if (!c || !run || run.phase !== 'floor') return;
    if (c.open) {
      if (c.show === 'stairs') goDown();
      return;
    }
    if (run.swings <= 0) return deny(i, 'No swings left');
    if (!c.reach) return deny(i, 'Dig next to an opening');
    lastTap = now;
    note = null;
    endLessonOnSwing(v);
    flush();
    const impactAt = now + (reducedMotion() ? 0 : IMPACT * 1000);
    board.hold(Array.from({ length: v.cells.length }, (_, k) => k), impactAt);
    hudHeld = impactAt;
    inbox = [];
    if (!engine.dig.mine(i)) {
      board.releaseAll();
      return;
    }
    const events = inbox.splice(0);
    const power = events.some((e) => e.type === 'swing' && e.power);
    // beside the thing being hit, never on top of it: a block's upper corner, or the creature's flank
    const at = cellSpot(i);
    let spot: Spot;
    let fromLeft: boolean;
    if (c.boss) {
      const mid = cellSpot(BOSS_HEART);
      fromLeft = colOf(i) === 1;
      spot = { x: mid.x + (fromLeft ? -1 : 1) * cellSize * 1.42, y: Math.max(at.y, mid.y) };
    } else {
      fromLeft = colOf(i) >= 3;
      spot = { x: at.x + (fromLeft ? -1 : 1) * cellSize * 0.22, y: at.y - cellSize * 0.14 };
    }
    fx.avoid(boxOf(v.boss ? bossBar : goal));
    board.light(i);
    fx.swing(spot, cellSize, hammerLook(engine.state(), v.perk.hammer), fromLeft, power);
    play(events, impactAt, moodOf(run.floor));
  }

  function endLessonOnSwing(v: DigView): void {
    const run = v.save.run!;
    if (!taught('dig-tap')) engine.markTip('dig-tap');
    // the second lesson has had a few swings to be read
    else if (goal.dataset.lesson === 'dig-air' && run.used >= 5) engine.markTip('dig-air');
  }

  /** Run whatever is still waiting on the timeline at once. */
  function flush(): void {
    const due = timeline.sort((a, b) => a.at - b.at);
    timeline = [];
    board.releaseAll();
    for (const t of due) t.run();
  }

  /** A find flies from a block to where it is kept. */
  function fly(
    from: Spot, name: string, to: Spot, gain: Partial<DigHaul>, count: number, delay: number, big = 0, hero = false,
  ): void {
    const size = big || Math.max(26, cellSize * 0.56);
    for (let k = 0; k < count; k++) {
      const share = {
        coins: k === 0 ? gain.coins ?? 0 : 0, gems: k === 0 ? gain.gems ?? 0 : 0, ore: k === 0 ? gain.ore ?? 0 : 0,
      };
      inFlight = { coins: inFlight.coins + share.coins, gems: inFlight.gems + share.gems, ore: inFlight.ore + share.ore };
      flying++;
      fx.loot(from, to, name, size * (k ? 0.75 : 1), delay + k * 0.05, () => {
        inFlight = { coins: inFlight.coins - share.coins, gems: inFlight.gems - share.gems, ore: inFlight.ore - share.ore };
        flying--;
        if (k === 0) pop(haulPill, 1.12, 240);
      }, hero);
    }
  }

  /** Put what just happened on the screen, starting when the blow lands. */
  function play(events: DigEvent[], start: number, mood: Mood): void {
    let origin = -1;
    let last = start;
    veinNow = events.some((e) => e.type === 'vein');
    bossNow = events.some((e) => e.type === 'boss-down');
    bossHitNow = events.some((e) => e.type === 'boss-hit');
    powerNow = events.some((e) => e.type === 'swing' && e.power);
    rubbleNow = events.some((e) => e.type === 'boss-quake');
    // the last blow hangs in the air for a moment before everything it does
    const beat = bossNow && !reducedMotion() ? 300 : 0;
    if (beat) {
      slowFrom = start;
      slowUntil = start + beat;
      later(start, () => {
        board.bossFreeze(beat);
        fx.flash(cellSpot(BOSS_HEART), cellSize * 2.2, '#ffffff', 0.9);
        animate(wrap, [{ transform: 'scale(1)' }, { transform: 'scale(1.09)', offset: 0.3 }, { transform: 'scale(1.09)', offset: 0.42 }, { transform: 'scale(1)' }],
          { duration: beat * 2.4, easing: 'ease-out' });
      });
    }
    for (const e of events) {
      let at = start;
      if (e.type === 'blast') origin = e.cell;
      if (origin >= 0 && e.type === 'break' && e.blast) at = start + 90 + distance(origin, e.cell) * 85;
      else if (origin >= 0 && e.type !== 'blast' && e.type !== 'break' && e.type !== 'swing') at = last;
      if (beat && e.type !== 'swing' && e.type !== 'boss-hit' && e.type !== 'break' && e.type !== 'blast') at = Math.max(at, start) + beat;
      last = Math.max(last, at);
      if (e.type === 'break' && e.blast) board.hold([e.cell], at);
      // the creature stays put until the blow that beats it arrives
      if (e.type === 'boss-down') board.hold(BOSS_CELLS, at);
      later(at, () => {
        if (e.type === 'break') board.release(e.cell);
        react(e, mood);
      });
    }
    if (events.some((e) => e.type === 'blast')) holdFor(last - performance.now() + 120);
  }

  function react(e: DigEvent, mood: Mood): void {
    if (!open) return;
    const s = cellSize;
    switch (e.type) {
      case 'swing': {
        const at = cellSpot(e.cell);
        board.jolt(e.cell, e.broke || e.power);
        fx.sparks(at, e.power ? '#ffe27a' : '#fff4dc', e.power ? 10 : 5, e.power ? 320 : 220);
        // on the creature the damage number says it all; no flash over its face
        if (!bossHitNow) {
          fx.flash(at, s * (e.power ? 0.7 : 0.45), '#fff0c8', 0.35);
          if (e.power) {
            fx.ring(at, s, '#ffd45a');
            fx.word({ x: at.x, y: at.y + s * 0.55 }, 'POWER!', 21, '#ffd23f', 0, 0.65, 2);
          }
        }
        quake(e.power ? 5 : 2);
        if (!e.broke) {
          sound.ui('mineHit');
          if (!bossHitNow) fx.number({ x: at.x, y: at.y - s * 0.1 }, `-${e.damage}`, e.power ? 36 : 30, e.power ? '#ffd23f' : '#fff4dc');
          const view = engine.dig.view();
          const kind = view.cells[e.cell]?.kind ?? 1;
          fx.chips(at, mood.chips[kind]!, 4, 170, s * 0.13);
          fx.dust(at, mood.chips[kind]!, 2, s * 0.6);
        }
        break;
      }
      case 'break': {
        const at = cellSpot(e.cell);
        const color = mood.chips[e.kind]!;
        fx.crumble(at, board.tile(e.cell), s, e.blast ? 420 : 300);
        fx.chips(at, color, e.blast ? 3 : 6, e.blast ? 320 : 260, s * 0.15);
        fx.flash(at, s * 0.8, mood.glow, 0.45);
        fx.dust(at, color, e.blast ? 2 : 4, s * 0.8);
        if (!e.blast) {
          sound.ui('mineBreak');
          fx.ring(at, s * 0.7, '#ffe9c0');
        }
        const haul = spotOf(haulPill);
        const delay = e.blast ? 0.05 : 0.02;
        if (e.find === 'coins') {
          fly(at, 'icon/coin', haul, { coins: e.coins }, 4, delay);
        } else if (e.find === 'crystal') {
          // the crystal itself comes out big, in its own light
          fx.sparks(at, VEIN_COLORS[e.tint]!, 16, 380);
          fx.ring(at, s * 1.15, VEIN_COLORS[e.tint]!);
          fly(at, `crystal/${VEIN_CRYSTALS[e.tint]}`, haul, { coins: e.coins }, 1, delay, s * 1.15, true);
        } else if (e.find === 'ore') {
          fly(at, 'dig/ore', haul, { ore: e.ore, coins: e.coins }, 2, delay);
        } else if (e.find === 'gem') {
          fx.flash(at, s * 1.2, '#4ff0dc');
          fly(at, 'icon/gem', haul, { gems: e.gems, coins: e.coins }, 2, delay);
        } else if (e.coins) {
          fly(at, 'icon/coin', haul, { coins: e.coins }, 1, delay);
        }
        if (e.swings) {
          fx.loot(at, spotOf(swingsNum), e.find === 'swings' ? 'dig/peek-swings' : 'icon/boost', s * 0.6, delay, () => pop(swings, 1.18, 260));
        }
        const found = !!e.find && e.find !== 'gas' && e.find !== 'stairs' && e.find !== 'tnt';
        if (found) later(performance.now() + 90, () => sound.ui('mineFind'));
        let text = !found ? '' : e.find === 'gem' ? `+${e.gems} ${e.gems === 1 ? 'GEM' : 'GEMS'}!`
          : e.find === 'ore' ? `+${e.ore} ore` : e.find === 'coins' || e.find === 'crystal' ? `+${formatNum(e.coins)}` : '';
        let ink = e.find === 'gem' ? '#7ff6e4' : '#ffe58a';
        // a cleared vein has its own words
        let under = found && e.chain >= 2 && !veinNow ? `Chain x${e.chain}` : undefined;
        if (e.swings) {
          const more = `+${e.swings} ${e.swings === 1 ? 'swing' : 'swings'}`;
          if (text) under = more;
          else {
            text = e.find === 'swings' ? `${more}!` : more;
            ink = '#8ff0c0';
          }
        }
        if (text) {
          if (powerNow && !under) under = 'Power!';
          // under a crystal, which rises; over everything else
          const y = e.find === 'crystal' ? at.y + s * 0.8 : at.y - s * 0.42;
          fx.word({ x: at.x, y }, text, e.find === 'gem' ? 22 : 19, ink, 0.04, 0.9, e.find === 'gem' ? 5 : 4, under);
        }
        break;
      }
      case 'blast': {
        const at = cellSpot(e.cell);
        sound.ui('introImpact');
        fx.flash(at, s * 2.6, '#ffb040', 0.7);
        fx.flash(at, s * 1.3, '#fff6d0', 0.6);
        fx.ring(at, s * 2.6, '#ffd070');
        fx.ring(at, s * 1.8, '#ffffff', 0.06);
        fx.sparks(at, '#ffc040', 36, 620);
        fx.dust(at, '#7a6050', 10, s * 1.7);
        fx.word({ x: at.x, y: at.y - s * 0.6 }, 'BOOM!', 34, '#ffb03a', 0, 0.9, 6);
        quake(13);
        break;
      }
      case 'vein': {
        const at = cellSpot(e.cell);
        sound.ui('reward');
        const mid = centre();
        fx.word({ x: mid.x, y: mid.y - s * 0.2 }, 'VEIN CLEARED!', 30, '#9ff4ff', 0.2, 1.3, 7, `+${formatNum(e.coins)} bonus`);
        fly(at, 'icon/coin', spotOf(haulPill), { coins: e.coins }, 6, 0.2);
        break;
      }
      case 'gas': {
        const at = cellSpot(e.cell);
        sound.ui('denied');
        fx.dust(at, '#8fce4a', 12, s);
        fx.word(at, e.lost ? `GAS! -${e.lost} swings` : 'Gas: no harm', 20, e.lost ? '#c8f070' : '#d8ffd0', 0, 1.1, 5);
        if (e.lost) animate(swings, [{ translate: '0' }, { translate: '-6px 0' }, { translate: '6px 0' }, { translate: '0' }], { duration: 260 });
        break;
      }
      case 'stairs': {
        const at = cellSpot(e.cell);
        const light = (): void => {
          sound.ui('mineStairs');
          fx.beam(at, s * 1.15, '#ffc94a');
          fx.ring(at, s * 1.4, '#ffe08a', 0.05);
          fx.sparks(at, '#ffe08a', 22, 380);
        };
        if (!bossNow) light(); // under a boss the chest stands on them first
        // under a beaten boss the kill has the words
        if (!bossNow) fx.word({ x: at.x, y: at.y - s * 0.55 }, 'STAIRS!', 30, '#ffe06a', 0.05, 1.2, 6);
        if (!reducedMotion()) beatUntil = performance.now() + 600;
        break;
      }
      case 'draught': {
        const v = engine.dig.view();
        const at = cellSpot(e.cell);
        fx.dust(at, '#cfeaff', 3, s * 0.7);
        if (v.save.run && coldFloor !== v.save.run.floor) {
          coldFloor = v.save.run.floor;
          fx.word({ x: at.x, y: at.y + s * 0.3 }, 'Cold air!', 20, '#cfeeff', 0.2, 1.2, 1);
        }
        break;
      }
      case 'chest': {
        const at = cellSpot(e.cell);
        sound.ui('chestOpen');
        // a beaten boss has the words and the light; its draft follows anyway
        if (!bossNow) {
          fx.flash(at, s * 2, '#ffd060');
          fx.sparks(at, '#ffe08a', 24, 420);
          fx.word({ x: at.x, y: at.y - s * 0.6 }, 'RELIC!', 28, '#ffd23f', 0, 0.9, 6);
        }
        holdFor(560);
        break;
      }
      case 'boss-hit': {
        const at = cellSpot(e.cell);
        board.bossHit(e.strong);
        if (!bossNow) {
          const mid = cellSpot(BOSS_HEART);
          // over its head, clear of its face; the number itself leaps from where it was hit
          const also = powerNow && e.strong ? 'Power! Strong hit!' : powerNow ? 'Power!' : e.strong ? 'Strong hit!' : '';
          if (also && !rubbleNow) fx.word({ x: mid.x, y: mid.y - s * 1.7 }, also, 20, '#ffe58a', 0, 0.7, 2);
          const third = (hp: number): number => Math.ceil((hp / e.max) * 3);
          if (third(e.hp) < third(e.hp + e.damage)) {
            const final = third(e.hp) === 1;
            later(performance.now() + 170, () => {
              sound.ui('bossPhase');
              board.bossRoar();
              quake(15);
              fx.ring(mid, s * 2.6, '#ff6a3a');
              fx.ring(mid, s * 1.9, '#ffd070', 0.08);
              fx.sparks(mid, '#ff8a4a', 26, 560);
              fx.word({ x: mid.x, y: mid.y - s * 1.75 }, final ? 'Nearly beaten!' : 'Now it is angry!', 27, '#ff9a6a', 0.02, 1.05, 6);
              animate(bossBar, [{ scale: '1' }, { scale: '1.05' }, { scale: '1' }], { duration: 320 });
            });
          }
        }
        fx.number({ x: at.x, y: at.y - s * 0.15 }, `-${e.damage}`, e.strong || powerNow ? 46 : 36, e.strong ? '#ffd23f' : '#ffffff');
        if (e.strong) {
          fx.sparks(at, '#ffe27a', 12, 380);
          quake(8);
        }
        break;
      }
      case 'boss-quake': {
        const at = cellSpot(e.cell);
        if (!bossHitNow) sound.ui('mineBoss');
        for (let k = 0; k < 6; k++) fx.chips({ x: at.x, y: at.y - s * (1 + k * 0.25) }, mood.chips[1]!, 1, 30, s * 0.26);
        fx.dust(at, mood.chips[1]!, 6, s);
        fx.word(at, 'RUBBLE!', 20, '#ffb070', 0, 0.9, 5);
        break;
      }
      case 'boss-attack': {
        const at = cellSpot(BOSS_HEART);
        later(performance.now() + 140, () => {
          sound.ui('mineBoss');
          board.bossSlam();
          quake(15);
          fx.ring(at, s * 2.8, '#ff5a3a');
          fx.dust({ x: at.x, y: at.y + s * 1.3 }, mood.chips[1]!, 8, s * 1.3);
          if (e.id === 'shell') fx.word({ x: at.x, y: at.y - s * 1.7 }, 'Its plates mend!', 24, '#9fe6ff', 0, 1, 5);
          else if (e.id === 'eye') {
            fx.word({ x: at.x, y: at.y - s * 1.7 }, `Glare! -${e.lost} swings`, 24, '#e0b0ff', 0, 1, 5);
            if (e.lost) animate(swings, [{ translate: '0' }, { translate: '-6px 0' }, { translate: '6px 0' }, { translate: '0' }], { duration: 260 });
          }
        });
        break;
      }
      case 'boss-counter': {
        const at = cellSpot(e.cell);
        const mid = cellSpot(BOSS_HEART);
        sound.ui('titanPerfect');
        board.bossReel();
        fx.flash(at, s * 1.6, '#fff6d0', 0.8);
        fx.ring(at, s * 1.7, '#7ff6e4');
        fx.sparks(at, '#bffff4', 22, 480);
        fx.word({ x: mid.x, y: mid.y - s * 1.7 }, 'STOPPED IT!', 28, '#7ff6e4', 0.02, 1, 6);
        fly(at, 'icon/gem', spotOf(haulPill), { gems: e.gems }, e.gems, 0.12);
        break;
      }
      case 'boss-down': {
        const at = cellSpot(BOSS_HEART);
        board.bossDown();
        sound.ui('bossDown');
        later(performance.now() + 420, () => sound.ui('celebrate'));
        BOSS_CELLS.forEach((c, k) => {
          const p = cellSpot(c);
          later(performance.now() + k * 55, () => {
            if (c !== BOSS_HEART && k % 2 === 0) fx.flash(p, s * 0.7, '#ffd060', 0.35);
            fx.crumble(p, `tile-${mood.key}-2-${k % 2}`, s * 0.95, 520);
            fx.chips(p, mood.chips[2]!, 3, 340, s * 0.2);
          });
        });
        fx.ring(at, s * 3.4, '#ffe08a');
        quake(18);
        const keys = keyWords(engine.dig.view().save.run?.bossKeys ?? 0);
        fx.word({ x: at.x, y: at.y - s * 1.8 }, 'BOSS DOWN!', 36, '#ffd23f', 0.25, 1.7, 9,
          `${keys ? `+${keys}, ` : ''}+${e.swings} swings`);
        fx.sparks(at, '#ffe08a', 40, 720);
        fx.flash(at, s * 3, '#ffd060', 0.8);
        dropPrize(e.gained);
        say('Boss beaten!', `${keys ? `+${keys}. ` : ''}Now bank it or go deeper.`, 3600, 'is-found');
        holdFor(1500);
        break;
      }
      case 'wind':
        sound.ui('reward');
        fx.word(centre(), 'SECOND WIND!', 28, '#cfeeff', 0, 1.3, 8, `+${e.swings} swings`);
        break;
      case 'milestone':
        milestone = e.label;
        holdFor(900);
        later(performance.now() + 500, () => {
          sound.ui('celebrate');
          say(`Depth ${e.floor} reward!`, e.label, 3600, 'is-found');
          fx.sparks(centre(), '#ffd23f', 40, 520);
        });
        break;
      case 'collection':
        later(performance.now() + 700, () => {
          sound.ui('celebrate');
          say('Every relic found!', e.label, 4000, 'is-found');
          fx.sparks(centre(), '#7ff6e4', 40, 520);
        });
        break;
      case 'collapse':
        sound.ui('introImpact');
        later(performance.now() + 380, () => sound.ui('mineBoss'));
        quake(20);
        fx.rubble(54);
        fx.dust(centre(), '#7a5a44', 14, s * 3);
        fx.word(centre(), 'CAVE-IN!', 44, '#ff8a5a', 0.1, 1.5, 9);
        holdFor(1500);
        break;
      case 'banked': {
        sound.ui('reward');
        const from = spotOf(bankBtn);
        const haul = spotOf(haulPill);
        for (let k = 0; k < 12; k++) fx.loot({ x: from.x + (k - 6) * 9, y: from.y }, haul, k % 4 === 3 ? 'icon/gem' : 'icon/coin', 30, k * 0.035);
        holdFor(700);
        break;
      }
      case 'floor-clear':
      case 'floor':
        break;
    }
  }

  engine.dig.on((e) => {
    if (e.type === 'boss-down') tally.bosses++;
    if (open) inbox.push(e);
  });
  engine.on((e) => {
    if (e.type === 'buy-hammer' && open && stop !== 'camp') tally.hammer = e.id;
  });

  // ------------------------------------------------------------ a boss: how it comes in and what it leaves
  const ENTRANCE = 1500;
  function enterBoss(floor: number): void {
    const boss = engine.dig.view().boss;
    if (!boss || reducedMotion()) return;
    holdFor(ENTRANCE);
    board.bossEnter(ENTRANCE);
    sound.ui('bossEnter');
    const card_ = el('div', 'dg-bossname', `<b>${boss.name}</b><small>${moodOf(floor).name}</small>`);
    const c = centre();
    card_.style.cssText = `left:${c.x}px;top:${c.y - cellSize * 2.55}px`;
    domFx.appendChild(card_);
    const an = animate(card_, [
      { transform: 'translate(-50%,-50%) scale(3)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(3)', opacity: 0, offset: 0.5 },
      { transform: 'translate(-50%,-50%) scale(0.92)', opacity: 1, offset: 0.62 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.67 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.9 },
      { transform: 'translate(-50%,-160%) scale(0.5)', opacity: 0 },
    ], { duration: ENTRANCE + 250, easing: 'ease-out' });
    if (an) an.onfinish = () => card_.remove();
    else card_.remove();
    // the bar fills once the creature has landed
    for (const bar of [bossHpFill, bossGhost]) {
      animate(bar, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(0)', offset: 0.55 }, { transform: 'scaleX(1)' }], { duration: ENTRANCE, easing: 'ease-out' });
    }
    later(performance.now() + ENTRANCE * 0.56, () => {
      const at = cellSpot(BOSS_HEART);
      quake(17);
      fx.ring(at, cellSize * 3, '#ffb070');
      fx.dust({ x: at.x, y: at.y + cellSize }, moodOf(floor).chips[1]!, 14, cellSize * 1.6);
      fx.sparks(at, '#ffd070', 26, 620);
    });
  }

  /** The chest a boss was sitting on lands where it stood. */
  function dropPrize(gained: DigHaul): void {
    endPrize();
    if (reducedMotion()) return;
    const node = button('dg-prize', `<i></i><img alt="" src="${spriteUrl('chest/closed') ?? digUrl('peek-chest')}"><b>Tap!</b>`, 'dig-boss-chest', () => openPrize());
    node.setAttribute('aria-label', "Open the boss's chest");
    board.node.appendChild(node);
    // the pill must not count what is still in the chest
    inFlight = { coins: inFlight.coins + gained.coins, gems: inFlight.gems + gained.gems, ore: inFlight.ore + gained.ore };
    flying++;
    prize = { node, gained, opens: performance.now() + 6500 };
    animate(node, [
      { transform: 'translateY(-320%) scale(0.7)', opacity: 0 }, { transform: 'translateY(-320%) scale(0.7)', opacity: 0, offset: 0.5 },
      { transform: 'translateY(-200%) scale(0.8, 1.1)', opacity: 1, offset: 0.62 }, { transform: 'translateY(8%) scale(1.2, 0.78)', opacity: 1, offset: 0.8 },
      { transform: 'translateY(-16%) scale(0.95, 1.06)', opacity: 1, offset: 0.9 }, { transform: 'translateY(0) scale(1)', opacity: 1 },
    ], { duration: 1500, easing: 'ease-in' });
    later(performance.now() + 1200, () => {
      if (!prize) return;
      sound.ui('introImpact');
      quake(7);
      fx.dust({ x: cellSpot(BOSS_HEART).x, y: cellSpot(BOSS_HEART).y + cellSize * 0.5 }, '#c9a070', 8, cellSize);
    });
  }

  /** Forget the chest; what it held is back in the pill's count. */
  function endPrize(): DigHaul | null {
    if (!prize) return null;
    const { node, gained } = prize;
    prize = null;
    node.remove();
    inFlight = { coins: inFlight.coins - gained.coins, gems: inFlight.gems - gained.gems, ore: inFlight.ore - gained.ore };
    flying = Math.max(0, flying - 1);
    return gained;
  }

  function openPrize(): void {
    if (!prize || performance.now() < holdUntil - 120) return;
    const { node } = prize;
    const at = cellSpot(BOSS_HEART);
    const s = cellSize;
    const art = node.querySelector('img')!;
    const gained = endPrize()!;
    // the empty chest stays for a moment, open
    art.src = spriteUrl('chest/open') ?? art.src;
    node.classList.add('is-open');
    node.disabled = true;
    board.node.appendChild(node);
    const an = animate(node, [
      { transform: 'scale(0.86, 1.14)', opacity: 1 }, { transform: 'scale(1.22, 0.92)', opacity: 1, offset: 0.18 },
      { transform: 'scale(1)', opacity: 1, offset: 0.34 }, { transform: 'scale(1)', opacity: 1, offset: 0.8 }, { transform: 'scale(0.7)', opacity: 0 },
    ], { duration: 1150, easing: 'ease-out' });
    if (an) an.onfinish = () => node.remove();
    else node.remove();
    sound.ui('chestOpen');
    fx.flash(at, s * 2.4, '#ffd060', 0.9);
    fx.beam(at, s * 1.6, '#ffc94a');
    fx.ring(at, s * 2.2, '#ffe08a');
    fx.sparks(at, '#ffe08a', 34, 620);
    quake(8);
    const haul = spotOf(haulPill);
    fly(at, 'icon/coin', haul, { coins: gained.coins }, 10, 0.05);
    fly(at, 'icon/gem', haul, { gems: gained.gems }, Math.min(6, gained.gems), 0.16);
    fly(at, 'dig/ore', haul, { ore: gained.ore }, 4, 0.24);
    fx.word({ x: at.x, y: at.y - s * 1.7 }, `+${formatNum(gained.coins)}`, 34, '#ffe58a', 0.05, 1.2, 8, `+${gained.gems} gems, +${gained.ore} ore`);
    holdFor(1250);
  }

  // ------------------------------------------------------------ leaving a floor
  function bank(): void {
    if (stop !== 'floor' || blocked() || performance.now() < holdUntil) return;
    if (goal.dataset.lesson === 'dig-choose') endLesson();
    flush();
    inbox = [];
    if (!engine.dig.bank()) return;
    play(inbox.splice(0), performance.now(), moodOf(engine.dig.view().save.run?.floor ?? 1));
  }

  const RIDE = 720;
  /** Down the shaft, with the next floor's number filling it on the way. */
  function ride(floor: number): void {
    const boss = floor % 5 === 0;
    for (const w of walls) {
      const tile = back.style.getPropertyValue('--tile') || '0px';
      animate(w, [{ transform: 'translateY(0)' }, { transform: `translateY(-${tile})` }],
        { duration: RIDE, easing: 'cubic-bezier(.5,.05,.3,1)' });
    }
    animate(board.node, [
      { transform: 'translateY(0)', opacity: 1 },
      { transform: 'translateY(-55%)', opacity: 0, offset: 0.4 },
      { transform: 'translateY(60%)', opacity: 0, offset: 0.46 },
      { transform: 'translateY(-3%)', opacity: 1, offset: 0.86 },
      { transform: 'translateY(0)', opacity: 1 },
    ], { duration: RIDE, easing: 'cubic-bezier(.4,0,.3,1)' });
    domFx.querySelectorAll('.dg-ride').forEach((n) => n.remove());
    if (!reducedMotion()) {
      const t = el('div', `dg-ride${boss ? ' is-boss' : ''}`, `<b>Floor ${floor}</b><small>${boss ? 'Something big is waiting' : moodOf(floor).name}</small>`);
      const c = centre();
      t.style.cssText = `left:${c.x}px;top:${c.y}px`;
      domFx.appendChild(t);
      const an = animate(t, [
        { transform: 'translate(-50%,40%) scale(0.8)', opacity: 0 },
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.35 },
        { transform: 'translate(-50%,-55%) scale(1)', opacity: 1, offset: 0.7 },
        { transform: 'translate(-50%,-140%) scale(0.9)', opacity: 0 },
      ], { duration: RIDE + 350, easing: 'ease-out' });
      if (an) an.onfinish = () => t.remove();
      else t.remove();
    }
    holdFor(RIDE);
    sound.ui(boss ? 'mineBoss' : 'step');
  }

  function goDown(): void {
    if (stop !== 'floor' || blocked() || performance.now() < holdUntil) return;
    const v = engine.dig.view();
    const run = v.save.run;
    if (!run || run.phase !== 'floor' || v.stairs === null) return;
    if (goal.dataset.lesson === 'dig-choose') endLesson();
    flush();
    endPrize();
    note = null;
    board.hold(Array.from({ length: v.cells.length }, (_, k) => k), performance.now() + (reducedMotion() ? 0 : RIDE * 0.42));
    hudHeld = performance.now() + (reducedMotion() ? 0 : RIDE * 0.42);
    inbox = [];
    // descend() moves the run on in place, so take the number first
    const to = run.floor + 1;
    if (!engine.dig.descend()) return;
    inbox = [];
    milestone = '';
    fx.clear();
    inFlight = { coins: 0, gems: 0, ore: 0 };
    flying = 0;
    setMood(moodOf(to));
    board.light(2);
    ride(to);
    if (to % 5 === 0) later(performance.now() + (reducedMotion() ? 0 : RIDE * 0.72), () => enterBoss(to));
  }

  // ------------------------------------------------------------ cards
  function sheet(cls: string, testid: string): HTMLElement {
    card.className = `dg-overlay is-on ${cls}`;
    card.innerHTML = '';
    const box = el('div', 'dg-card', '', testid);
    card.appendChild(box);
    return box;
  }

  function hideCard(): void {
    card.className = 'dg-overlay';
    card.innerHTML = '';
    overlayShown = '';
  }

  function showRelics(v: DigView): void {
    const run = v.save.run!;
    const box = sheet('is-draft', 'dig-relics');
    box.appendChild(el('h3', 'dg-banner', 'Choose a relic'));
    // a boss floor's draft follows the kill: the keys it paid stay in view (they fly to the vault button on leaving)
    if (run.boss && run.boss.hp <= 0 && run.bossKeys) {
      box.appendChild(el('p', 'dg-keys', `<img alt="" src="${spriteUrl('vault/key') ?? ''}"><span>Boss beaten: +${keyWords(run.bossKeys)}</span>`, 'dig-keys'));
    }
    const hand = el('div', 'dg-hand');
    box.appendChild(hand);
    let taken = false;
    run.offer.forEach((id, i) => {
      const r = v.relics.find((x) => x.id === id) as RelicDef | undefined;
      if (!r) return;
      const combo = v.combos.find((c) => c.relics.includes(id) && c.relics.some((x) => x !== id && run.relics.includes(x)));
      const mate = combo && v.relics.find((x) => x.id !== id && combo.relics.includes(x.id));
      const b = button(
        `dg-relic is-${r.rarity.toLowerCase()}`,
        `<span class="dg-relicart">${relicImg(id)}</span><b>${r.name}</b><small>${r.text}</small>${
          mate ? `<small class="dg-combo">With ${mate.name}: ${combo!.text}</small>` : ''}`,
        `dig-relic-${i}`,
        () => {
          if (taken) return;
          taken = true;
          sound.ui(r.rarity === 'EPIC' ? 'celebrate' : 'claim');
          b.classList.add('is-picked');
          box.classList.add('is-taken');
          fx.sparks(spotOf(b), '#ffe08a', 30, 460);
          holdFor(380);
          later(performance.now() + (reducedMotion() ? 0 : 340), () => {
            inbox = [];
            if (!v.save.relicsSeen.includes(id)) tally.relics++;
            engine.dig.pickRelic(id);
            const events = inbox.splice(0);
            hideCard();
            stop = 'floor';
            screen.dataset.stop = 'floor';
            // a cart start may owe another draft: it opens by itself
            board.releaseAll();
            play(events, performance.now(), moodOf(run.floor));
            if (combo) say(`Combo: ${combo.name}`, combo.text, 3000, 'is-found');
            else say(r.name, r.text, 2600, 'is-found');
          });
        },
      );
      b.setAttribute('aria-label', `${r.name}, ${r.rarity.toLowerCase()}: ${r.text}`);
      b.style.animationDelay = `${70 + i * 100}ms`;
      hand.appendChild(b);
    });
    sound.ui('reward');
  }

  function showSummary(v: DigView): void {
    // the last number lands after about 1.15 s
    readUntil = performance.now() + (reducedMotion() ? 1500 : 2600);
    card.className = 'dg-overlay is-on is-recap';
    card.replaceChildren(renderRecap(ui, v, tally, milestone, {
      later: (ms, run) => later(performance.now() + ms, () => {
        if (stop === 'over') run();
      }),
      camp: (gear) => {
        sound.ui('tap');
        engine.dig.close();
        if (gear) Object.assign(camp, { tab: 'gear', gear, short: false });
        render('camp');
        if (gear) campHost.querySelector(`[data-gear="${gear}"]`)?.scrollIntoView({ block: 'nearest' });
      },
      again: () => {
        engine.dig.close();
        begin(camp.from);
      },
    }));
  }

  // ------------------------------------------------------------ moving between screens
  function render(next: Stop): void {
    stop = next;
    screen.dataset.stop = next;
    campHost.innerHTML = '';
    if (next === 'camp') {
      hideCard();
      fx.clear();
      timeline = [];
      milestone = '';
      setMood(moodOf(1));
      camp.stop = null;
      drawCamp(true);
      return;
    }
    const v = engine.dig.view();
    const run = v.save.run!;
    setMood(moodOf(run.floor));
    if (next === 'floor') {
      hideCard();
      fit();
      board.releaseAll();
      board.render(v, moodOf(run.floor), run.floor);
      syncHud(v);
      return;
    }
    overlayShown = next;
    fx.clear(); // no words or finds left hanging over the card
    if (next === 'relic') showRelics(v);
    else showSummary(v);
  }

  /** Where each camp tab was left, so a tab never opens halfway down because of the one before it. */
  const campScroll = new Map<string, number>();
  let campTab = '';

  function drawCamp(enter = false): void {
    if (campTab) campScroll.set(campTab, campHost.querySelector('.dg-body')?.scrollTop ?? 0);
    const strip = campHost.querySelector('.dg-strip');
    if (strip) campScroll.set('way', strip.scrollLeft);
    campTab = camp.tab;
    const node = renderCamp(ui, engine.dig.view(), camp, {
      close: () => hide(),
      start: () => {
        const phase = engine.dig.view().phase;
        if (phase === 'idle' || phase === 'over') begin(camp.from);
        else resume();
      },
      redraw: () => drawCamp(),
      bought: (id) => {
        drawCamp();
        const fresh = campHost.querySelector(`[data-gear="${id}"]`);
        if (!fresh) return;
        pop(fresh, 1.04, 300);
        fx.sparks(spotOf(fresh), id === 'lamp' ? '#ffd23f' : '#7cf0a0', 18, 300);
      },
    });
    campHost.replaceChildren(node);
    node.querySelector<HTMLElement>('.dg-body')!.scrollTop = campScroll.get(campTab) ?? 0;
    const way = node.querySelector<HTMLElement>('.dg-strip')!;
    const stopWide = way.scrollWidth / way.firstElementChild!.querySelectorAll('.dg-stop').length;
    // the next prize in sight, but never at the cost of the stop the words ask to tap
    const toShow = (Number(way.dataset.show) + 1.6) * stopWide - way.clientWidth;
    const toCart = way.dataset.cart ? (Number(way.dataset.cart) - 0.6) * stopWide : Infinity;
    way.scrollLeft = enter ? Math.min(toShow, toCart) : campScroll.get('way') ?? 0;
    if (enter) slideIn(node);
  }

  function begin(from = 1): void {
    fx.clear();
    endPrize();
    timeline = [];
    inFlight = { coins: 0, gems: 0, ore: 0 };
    flying = 0;
    hudHeld = 0;
    note = null;
    milestone = '';
    coldFloor = 0;
    const best = engine.dig.view().save.bestFloor;
    if (!engine.dig.start(from)) {
      sound.ui('denied');
      render('camp');
      return;
    }
    engine.dig.seenReturn();
    tally = { best, bosses: 0, relics: 0, hammer: '' };
    inbox = [];
    board.light(2);
    sound.ui('introRise');
    render('floor');
    ride(from);
  }

  /** Back to wherever the run stands. */
  function resume(): void {
    const run = engine.dig.view().save.run;
    if (!run || run.legacy) return render('camp');
    render(run.phase);
  }

  let resizer: ResizeObserver | null = null;

  function show(): void {
    if (open) return;
    void preloadSprites('dig/', 'icon/coin', 'icon/gem', 'chest/closed', 'chest/open', ...VEIN_CRYSTALS.map((c) => `crystal/${c}`));
    open = true;
    // a run from before the game was closed: the record it still has to beat
    if (tally.best < 0) tally.best = engine.dig.view().save.bestFloor;
    screen.classList.remove('leaving');
    layer.appendChild(screen);
    ui.lock('dig', true);
    holdUntil = 0;
    hudHeld = 0;
    baked = '';
    inFlight = { coins: 0, gems: 0, ore: 0 };
    flying = 0;
    note = null;
    if (typeof ResizeObserver === 'function') {
      resizer = new ResizeObserver(fit);
      resizer.observe(screen);
      resizer.observe(wrap);
      resizer.observe(relicRow);
    }
    sound.ui('open');
    fit();
    const phase = engine.dig.view().phase;
    if (phase === 'idle') render('camp');
    else resume();
    fit();
  }

  function hide(): void {
    if (!open) return;
    open = false;
    if (engine.dig.view().phase === 'over') engine.dig.close();
    resizer?.disconnect();
    timeline = [];
    endPrize();
    fx.clear();
    screen.classList.add('leaving');
    sound.ui('close');
    ui.lock('dig', false);
    window.setTimeout(() => {
      if (!open) screen.remove();
    }, reducedMotion() ? 0 : 220);
  }

  return {
    get open() {
      return open;
    },
    get busy() {
      if (!open) return false;
      const now = performance.now();
      // a blow still in the air counts too; a hammer won below is forged once the haul is banked
      return now < holdUntil || now < beatUntil || now < hudHeld || timeline.length > 0 || stop === 'relic' || stop === 'floor' ||
        (stop === 'over' && now < readUntil);
    },
    show,
    hide,
    update(dt) {
      if (!open) return;
      const now = performance.now();
      if (timeline.length) {
        const due = timeline.filter((t) => t.at <= now).sort((a, b) => a.at - b.at);
        if (due.length) {
          timeline = timeline.filter((t) => t.at > now);
          for (const t of due) t.run();
        }
      }
      if (!flying) inFlight = { coins: 0, gems: 0, ore: 0 };
      if (prize && now >= prize.opens) openPrize();
      fx.update(Math.min(0.05, dt) * (now >= slowFrom && now < slowUntil ? 0.2 : 1));
      if (stop === 'camp') return;
      const v = engine.dig.view();
      const run = v.save.run;
      if (!run) return render('camp');
      if (run.phase !== 'over') {
        board.render(v, moodOf(run.floor), run.floor);
        syncHud(v);
      } else if (now >= hudHeld) {
        // the floor stays as it fell, with what was kept in the pill
        syncHaul(run.haul);
        if (run.outcome === 'collapsed') setText(swingsNum, '0');
      }
      // a relic draft or the ending waits for the blow and its effects to be seen
      if (run.phase !== 'floor' && overlayShown !== run.phase && now >= holdUntil && now >= hudHeld && !prize && !blocked()) {
        render(run.phase);
      }
    },
  };
}
