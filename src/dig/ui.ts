/**
 * The Deep Dig screen: the camp, the floor of blocks, the relic draft and the two endings. It reads
 * engine.dig and only ever acts through it; what the model decided at the tap is played back here when
 * the hammer lands.
 */
import './dig.css';
import { preloadSprites, spriteUrl } from '../render/sprites';
import { formatNum } from '../shared/theme';
import { KEY_REWARD } from '../vault/types';
import { animate, button, el, pop, reducedMotion, setClass, setText, type UiContext } from '../ui/dom';
import { closeIcon } from '../ui/icons';
import { BOSS_CELLS, BOSS_HEART, colOf, distance } from './data';
import {
  digImg, digUrl, haulHtml, hammerLook, hammerUrl, moodOf, relicImg, VEIN_COLORS, VEIN_CRYSTALS, type Mood,
} from './uiArt';
import { createBoard } from './uiBoard';
import { renderCamp, type CampState } from './uiCamp';
import { createFx, IMPACT, type Spot } from './uiFx';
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

export function createDigScreen(layer: HTMLElement, ui: UiContext, blocked: () => boolean): DigScreen {
  const { engine, sound } = ui;
  const camp: CampState = { tab: 'gear', relic: null };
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
  back.append(walls[0], walls[1], el('i', 'dg-shade'), motes, el('i', 'dg-pulse'));

  // ------------------------------------------------------------ the floor
  const floorView = el('div', 'dg-play');
  const top = el('div', 'dg-head');
  const leave = button('dg-x', closeIcon(), 'dig-leave', () => hide());
  leave.setAttribute('aria-label', 'Leave; the dig waits for you');
  const sign = el('div', 'dg-sign', '<b data-testid="dig-floor"></b><small></small>');
  const haulPill = el('div', 'dg-haul', '', 'dig-haul');
  top.append(leave, sign, haulPill);

  /** The one place words appear: the goal, the first-run lesson, or a short notice. */
  const goal = el('div', 'dg-goal', '<div class="dg-goaltext"><b></b><small></small></div>', 'dig-goal');
  goal.setAttribute('role', 'status');
  const goalTitle = goal.querySelector('b')!;
  const goalText = goal.querySelector('small')!;
  const coachOk = button('btn btn-green btn-sm dg-coachok', '<b>Got it</b>', 'dig-coach-ok', () => {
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

  const bossBar = el('div', 'dg-bossbar', '<span><b></b><em></em></span><i class="dg-bosshp"><i></i></i>', 'dig-boss');
  const bossName = bossBar.querySelector('b')!;
  const bossState = bossBar.querySelector('em')!;
  const bossHpFill = bossBar.querySelector<HTMLElement>('.dg-bosshp i')!;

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
  const bankBtn = button('btn btn-gold dg-bank', '<b>Bank haul</b><small></small>', 'dig-bank', () => bank());
  const downBtn = button('btn btn-green dg-down', '<b>Go deeper</b><small></small>', 'dig-descend', () => goDown());
  // Until the stairs are open there is nothing to press, so one plate says what to look for instead.
  const seek = el('div', 'dg-seek', `${digImg('stairs')}<span><b></b><small></small></span>`, 'dig-seek');
  actions.append(seek, bankBtn, downBtn);

  floorView.append(top, goal, meters, bossBar, wrap, actions);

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
    'dig-tap': { n: 1, title: 'Tap a lit block', text: 'Your hammer swings at it. Every swing counts.' },
    'dig-air': { n: 2, title: 'Find the stairs', text: 'Swirls of cold air mean the stairs are next to them.' },
    'dig-choose': { n: 3, title: 'Stairs! Your choice', text: 'Bank keeps it all. Deeper pays more, but can cave in.' },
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
  }
  function fit(): void {
    const w = screen.clientWidth;
    const h = screen.clientHeight;
    fx.resize(w, h);
    back.style.setProperty('--tile', `${Math.ceil((w * 16) / 9)}px`);
    back.style.setProperty('--tall', `${h + Math.ceil((w * 16) / 9)}px`);
    cellSize = board.fit(wrap.clientWidth, wrap.clientHeight);
    meters.classList.toggle('is-tight', meters.clientWidth < 370);
    relicRoom = relicRow.clientWidth - 4;
  }

  // ------------------------------------------------------------ keeping the floor's words and numbers
  function syncHud(v: DigView): void {
    const run = v.save.run;
    if (!run || performance.now() < hudHeld) return;
    const mood = moodOf(run.floor);
    const boss = v.boss;
    setText(sign.querySelector('b')!, `Floor ${run.floor}`);
    setText(sign.querySelector('small')!, run.boss ? 'Boss floor' : mood.name);

    const shown = {
      coins: run.haul.coins - inFlight.coins, gems: run.haul.gems - inFlight.gems, ore: run.haul.ore - inFlight.ore,
    };
    const haul = haulHtml(shown) || '<span class="dg-empty">Haul empty</span>';
    if (haulPill.dataset.sig !== haul) {
      haulPill.dataset.sig = haul;
      haulPill.innerHTML = haul;
    }

    const left = run.swings;
    setText(swingsNum, String(left));
    swingsBar.style.transform = `scaleX(${Math.min(1, left / Math.max(1, v.startSwings)).toFixed(3)})`;
    const low = left <= LOW_SWINGS && run.phase === 'floor';
    setClass(swings, 'is-low', low);
    setClass(screen, 'is-danger', low && v.stairs === null);

    const chain = run.chain >= 2 ? `<b>Chain x${run.chain}</b><small>finds pay more</small>` : '';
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
    screen.classList.toggle('has-boss', !!boss);
    if (boss) {
      setText(bossName, boss.name);
      const state = !boss.reach ? 'Dig a way to it' : boss.id === 'eye' ? (boss.eyeOpen ? 'Eye OPEN' : 'Eye shut')
        : boss.id === 'tremor' ? (boss.quakeIn === 1 ? 'Rubble next swing!' : `Rubble in ${boss.quakeIn}`)
          : `${boss.hp} / ${boss.max}`;
      setText(bossState, state);
      setClass(bossBar, 'is-alert', boss.reach && ((boss.id === 'eye' && boss.eyeOpen) || (boss.id === 'tremor' && boss.quakeIn === 1)));
      bossHpFill.style.transform = `scaleX(${(boss.hp / boss.max).toFixed(3)})`;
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
    } else if (boss) {
      title = `Beat ${boss.name}`;
      text = boss.text;
      tone = 'is-boss';
    } else if (found) {
      title = left > 0 ? 'Stairs found!' : 'Out of swings';
      text = left > 0 ? 'Bank to keep everything, or go deeper for more.' : 'The stairs are your way out. Bank your haul.';
      tone = 'is-found';
    } else if (left <= LOW_SWINGS) {
      title = left === 1 ? 'Last swing!' : `Only ${left} swings left!`;
      text = `No stairs by the last one and you lose ${Math.round((1 - v.keptShare) * 100)}% of the haul.`;
      tone = 'is-risk';
    } else {
      title = 'Find the stairs';
      text = `Run out of swings first and you lose ${Math.round((1 - v.keptShare) * 100)}% of the haul.`;
    }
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
    setText(seek.querySelector('b')!, found ? 'Stairs found!' : boss ? 'Beat the boss' : 'Find the stairs');
    setText(seek.querySelector('small')!, found ? 'The way out is opening' : 'Then bank your haul or go deeper');
    setText(bankBtn.querySelector('small')!, 'Keep it all');
    const bonus = 3 + (run.relics.includes('pendulum') ? 2 : 0) +
      (run.relics.includes('pendulum') && run.relics.includes('lens') ? 3 : 0);
    setText(downBtn.querySelector('small')!, `Floor ${run.floor + 1} · +${bonus} swings`);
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
    fx.avoid(boxOf(goal));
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
    for (const e of events) {
      let at = start;
      if (e.type === 'blast') origin = e.cell;
      if (origin >= 0 && e.type === 'break' && e.blast) at = start + 90 + distance(origin, e.cell) * 85;
      else if (origin >= 0 && e.type !== 'blast' && e.type !== 'break' && e.type !== 'swing') at = last;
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
        fx.chips(at, color, e.blast ? 5 : 9, e.blast ? 320 : 260, s * 0.17);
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
        if (bossNow) later(performance.now() + 1350, light);
        else light();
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
          const also = rubbleNow ? 'Rubble!' : powerNow ? 'Power!' : e.strong ? 'Strong hit!' : undefined;
          // over its head, clear of its face
          fx.word({ x: mid.x, y: mid.y - s * 1.6 }, `-${e.damage}`, e.strong ? 30 : 22, e.strong ? '#ffd23f' : '#ffffff', 0, 0.8, 3, also);
        }
        if (e.strong) {
          fx.sparks(at, '#ffe27a', 12, 380);
          quake(8);
        }
        break;
      }
      case 'boss-quake': {
        const at = cellSpot(e.cell);
        sound.ui('mineBoss');
        board.bossSlam();
        quake(14);
        for (let k = 0; k < 6; k++) fx.chips({ x: at.x, y: at.y - s * (1 + k * 0.25) }, mood.chips[1]!, 1, 30, s * 0.26);
        fx.dust(at, mood.chips[1]!, 6, s);
        if (!bossHitNow) fx.word(at, 'RUBBLE!', 20, '#ffb070', 0, 0.9, 5);
        break;
      }
      case 'boss-down': {
        const at = cellSpot(BOSS_HEART);
        board.bossDown();
        sound.ui('mineBoss');
        later(performance.now() + 420, () => sound.ui('celebrate'));
        BOSS_CELLS.forEach((c, k) => {
          const p = cellSpot(c);
          later(performance.now() + k * 55, () => {
            if (c !== BOSS_HEART && k % 2 === 0) fx.flash(p, s * 0.7, '#ffd060', 0.35);
            fx.chips(p, mood.chips[2]!, 5, 340, s * 0.2);
          });
        });
        fx.ring(at, s * 3.4, '#ffe08a');
        quake(18);
        fx.word({ x: at.x, y: at.y - s * 1.8 }, 'BOSS DOWN!', 36, '#ffd23f', 0.25, 1.7, 9,
          `+${KEY_REWARD.boss} vault keys, +${e.swings} swings`);
        const haul = spotOf(haulPill);
        fly(at, 'icon/coin', haul, { coins: e.gained.coins }, 10, 0.3);
        fly(at, 'icon/gem', haul, { gems: e.gained.gems }, Math.min(6, e.gained.gems), 0.45);
        fly(at, 'dig/ore', haul, { ore: e.gained.ore }, 4, 0.55);
        say('Boss beaten!', `+${KEY_REWARD.boss} vault keys. Now bank it or go deeper.`, 3600, 'is-found');
        holdFor(1900);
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
    if (open) inbox.push(e);
  });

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
    ride(to);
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
    if (run.boss) {
      box.appendChild(el('p', 'dg-keys', `<img alt="" src="${spriteUrl('vault/key') ?? ''}"><span>Boss beaten: +${KEY_REWARD.boss} vault keys</span>`, 'dig-keys'));
    }
    let taken = false;
    run.offer.forEach((id, i) => {
      const r = v.relics.find((x) => x.id === id) as RelicDef | undefined;
      if (!r) return;
      const combo = v.combos.find((c) => c.relics.includes(id) && c.relics.some((x) => x !== id && run.relics.includes(x)));
      const b = button(
        `dg-relic is-${r.rarity.toLowerCase()}`,
        `<span class="dg-relicart">${relicImg(id)}</span><span class="dg-relictext"><em>${r.rarity}</em><b>${r.name}</b><small>${r.text}</small>${
          combo ? `<small class="dg-combo">Combo: ${combo.name}! ${combo.text}</small>` : ''}</span>`,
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
            engine.dig.pickRelic(id);
            const events = inbox.splice(0);
            hideCard();
            stop = 'floor';
            screen.dataset.stop = 'floor';
            play(events, performance.now(), moodOf(run.floor));
            if (combo) say(`Combo: ${combo.name}`, combo.text, 3000, 'is-found');
            else say(r.name, r.text, 2600, 'is-found');
          });
        },
      );
      b.style.animationDelay = `${70 + i * 100}ms`;
      box.appendChild(b);
    });
    sound.ui('reward');
  }

  function showSummary(v: DigView): void {
    const run = v.save.run!;
    const fell = run.outcome === 'collapsed';
    const box = sheet(fell ? 'is-collapse' : 'is-banked', 'dig-summary');
    const lost: DigHaul = run.lost ?? { coins: 0, gems: 0, ore: 0 };
    const kept = haulHtml(run.haul) || '<span class="dg-empty">Nothing</span>';
    box.innerHTML = `${fell ? '' : '<i class="dg-rays"></i>'}
      <h3 class="dg-end">${fell ? 'Cave-in!' : 'Banked!'}</h3>
      <p class="dg-reached">You reached floor <b>${run.floor}</b>${run.floor >= v.save.bestFloor && !fell ? ' · your deepest yet!' : ''}</p>
      <div class="dg-stake"><small>${fell ? 'Saved from the rubble' : 'Yours to keep'}</small><div class="dg-sum">${kept}</div></div>
      ${fell && haulHtml(lost) ? `<div class="dg-stake is-lost"><small>Lost below</small><div class="dg-sum">${haulHtml(lost)}</div></div>` : ''}
      ${milestone ? `<p class="dg-warn is-prize">${digImg('relic-hammer')}<span>${milestone}</span></p>` : ''}`;
    // the numbers arrive one after another
    box.querySelectorAll<HTMLElement>('.dg-stake:not(.is-lost) .dg-amt').forEach((amt, i) => {
      animate(amt, [{ scale: '0', opacity: 0 }, { scale: '1.3', opacity: 1, offset: 0.7 }, { scale: '1', opacity: 1 }],
        { duration: 420, delay: 220 + i * 170, fill: 'backwards' });
    });
    const row = el('div', 'dg-choices');
    row.appendChild(button('btn btn-blue btn-big', '<b>To camp</b>', 'dig-camp', () => {
      sound.ui('tap');
      engine.dig.close();
      render('camp');
    }));
    if (v.save.lanterns > 0) {
      row.appendChild(button('btn btn-gold btn-big', `<b>Dig again</b><small>${v.save.lanterns} ${v.save.lanterns === 1 ? 'lantern' : 'lanterns'}</small>`,
        'dig-again', () => {
          engine.dig.close();
          begin();
        }));
    }
    box.appendChild(row);
    if (!fell) {
      later(performance.now() + 220, () => {
        if (stop !== 'over') return;
        const at = spotOf(box);
        const up = { x: at.x, y: at.y - box.clientHeight * 0.32 };
        for (const c of ['#ffd23f', '#fff4dc', '#7ff0b0']) fx.sparks(up, c, 16, 520);
      });
    }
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
    campTab = camp.tab;
    const node = renderCamp(ui, engine.dig.view(), camp, {
      close: () => hide(),
      start: () => {
        const phase = engine.dig.view().phase;
        if (phase === 'idle' || phase === 'over') begin();
        else resume();
      },
      redraw: () => drawCamp(),
      sparks: (node, color) => fx.sparks(spotOf(node), color, 22, 320),
    });
    if (enter) node.classList.add('is-enter');
    campHost.innerHTML = '';
    campHost.appendChild(node);
    node.querySelector<HTMLElement>('.dg-body')!.scrollTop = campScroll.get(campTab) ?? 0;
  }

  function begin(): void {
    fx.clear();
    timeline = [];
    inFlight = { coins: 0, gems: 0, ore: 0 };
    flying = 0;
    hudHeld = 0;
    note = null;
    milestone = '';
    coldFloor = 0;
    if (!engine.dig.start()) {
      sound.ui('denied');
      render('camp');
      return;
    }
    engine.dig.seenReturn();
    sound.ui('introRise');
    render('floor');
    ride(1);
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
    void preloadSprites('dig/', 'icon/coin', 'icon/gem', ...VEIN_CRYSTALS.map((c) => `crystal/${c}`));
    open = true;
    screen.classList.remove('leaving');
    layer.appendChild(screen);
    ui.lock('dig', true);
    holdUntil = 0;
    hudHeld = 0;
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
      // a blow still in the air counts too: nothing may cut in before its effects are seen
      if (now < holdUntil || now < beatUntil || now < hudHeld || timeline.length || stop === 'relic') return true;
      return stop === 'floor' && engine.dig.view().stairs === null;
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
      fx.update(Math.min(0.05, dt));
      if (stop === 'camp') return;
      const v = engine.dig.view();
      const run = v.save.run;
      if (!run) return render('camp');
      if (run.phase !== 'over') {
        board.render(v, moodOf(run.floor), run.floor);
        syncHud(v);
      } else if (now >= hudHeld) {
        // the floor stays as it fell, with what was kept in the pill
        const haul = haulHtml(run.haul) || '<span class="dg-empty">Haul empty</span>';
        if (haulPill.dataset.sig !== haul) {
          haulPill.dataset.sig = haul;
          haulPill.innerHTML = haul;
        }
        if (run.outcome === 'collapsed') setText(swingsNum, '0');
      }
      // a relic draft or the ending waits for the blow and its effects to be seen
      if (run.phase !== 'floor' && overlayShown !== run.phase && now >= holdUntil && now >= hudHeld && !blocked()) {
        render(run.phase);
      }
    },
  };
}
