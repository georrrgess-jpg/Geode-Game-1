/**
 * The floor: thirty blocks as real buttons, each a few stacked pictures that change only when the block
 * does, and the boss creature laid over the middle of them.
 */
import { animate, el, reducedMotion } from '../ui/dom';
import { BOSS_CELLS, CELLS, COLS, ROWS, colOf, rowOf } from './data';
import { BOSS_ART, digUrl, VEIN_COLORS, type Mood } from './uiArt';
import type { BossView, CellView, DigView } from './types';

export interface Board {
  node: HTMLElement;
  /** Bring the pictures up to date; a held block keeps its old look until its moment. */
  render(view: DigView, mood: Mood, floor: number): void;
  hold(cells: readonly number[], until: number): void;
  release(cell: number): void;
  releaseAll(): void;
  cell(i: number): HTMLButtonElement;
  /** A blow lands: the block jumps. */
  jolt(i: number, hard: boolean): void;
  /** What the block looks like now: its picture and its cracks, for the pieces that fly. */
  look(i: number): { tile: string; crack: string };
  /** The boss flinches. */
  bossHit(hard: boolean, from?: number): void;
  /** It brings its weight down on the pit. */
  bossSlam(): void;
  /** Out of the dark: eyes first, then all of it at once. */
  bossEnter(ms: number): void;
  /** A third of it is gone: it rears up and roars. */
  bossRoar(): void;
  /** Its blow was stopped: it reels. */
  bossReel(): void;
  /** The last blow, held for a moment. */
  bossFreeze(ms: number): void;
  /** Pictures that were missing may have arrived: look again. */
  refresh(): void;
  /** The stairs are open: everything but them steps back for a moment. */
  hush(cell: number, ms: number): void;
  /** The lamp gutters: the roof is coming down. */
  gutter(ms: number): void;
  /** Kept out of sight until bossEnter(). */
  bossWait(): void;
  /** The player's lantern hangs over this block; the rest of the floor lies in the dark. */
  light(i: number): void;
  /** The beaten boss shows it, sinks and is gone. */
  bossDown(): void;
  /** Size the blocks to the room there is. */
  fit(width: number, height: number): number;
}

const src = (img: HTMLImageElement, name: string): void => {
  const url = name && digUrl(name);
  if (img.dataset.name === name && img.hidden === !url) return;
  img.dataset.name = name;
  if (url) img.src = url;
  else img.removeAttribute('src');
  img.hidden = !url;
};

const PEEKS: Record<string, string> = {
  coins: 'peek-coins', ore: 'peek-ore', gem: 'peek-gem', tnt: 'peek-tnt', swings: 'peek-swings', chest: 'peek-chest',
};
const NAMES: Record<string, string> = {
  coins: 'coins', ore: 'ore', gem: 'a gem', tnt: 'dynamite', swings: 'an oil flask: more swings', chest: 'a relic chest',
  crystal: 'a crystal', gas: 'gas', stairs: 'the stairs down',
};
const KINDS = ['Soil', 'Stone', 'Hard rock'];

export function createBoard(onTap: (cell: number) => void, onGleam: (cell: number, color: string) => void): Board {
  const node = el('div', 'dg-board', '', 'dig-board');
  node.setAttribute('role', 'group');
  node.setAttribute('aria-label', 'The floor');

  interface Parts {
    btn: HTMLButtonElement;
    tile: HTMLImageElement;
    crack: HTMLImageElement;
    peek: HTMLImageElement;
    sig: string;
    /** How far it is cracked: 0 to 3. */
    stage: number;
    held: number;
    /** The floor last painted, and whether a crystal here was within reach. */
    floor: number;
    lit: boolean;
  }
  const img = (cls: string): HTMLImageElement => {
    const i = el('img', cls);
    i.alt = '';
    i.draggable = false;
    i.hidden = true;
    return i;
  };
  const parts: Parts[] = Array.from({ length: CELLS }, (_, i) => {
    const btn = el('button', 'dg-cell', '', `dig-cell-${i}`);
    btn.type = 'button';
    btn.style.gridColumn = String(colOf(i) + 1);
    btn.style.gridRow = String(rowOf(i) + 1);
    const tile = img('dg-tile');
    const crack = img('dg-crack');
    const peek = img('dg-peek');
    // the ground runs on in every direction, never twice the same way up
    btn.classList.add(`turn-${(i * 5 + (i >> 1)) % 4}`);
    btn.append(tile, el('i', 'dg-heat'), crack, el('i', 'dg-glow'), peek, el('i', 'dg-spark'), el('i', 'dg-air'), el('i', 'dg-dim'), el('i', 'dg-lit'));
    btn.addEventListener('pointerdown', (ev) => {
      if (ev.button > 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      onTap(i);
    });
    // detail 0: the keyboard, which never sends a pointerdown
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (ev.detail === 0) onTap(i);
    });
    node.appendChild(btn);
    return { btn, tile, crack, peek, sig: '', stage: 0, held: 0, floor: -1, lit: false };
  });

  // above the rock and under what shows through it, so a find always stands out
  const night = el('div', 'dg-night', '<i></i>');
  const hush = el('i', 'dg-hush');
  const lamp = night.firstElementChild as HTMLElement;
  const gloom = el('i', 'dg-gloom');
  node.append(night, gloom, hush);

  const boss = el('div', 'dg-boss', '<i class="dg-boss-glow"></i>', 'dig-boss-art');
  const eyes = el('i', 'dg-eyes');
  const mark = el('i', 'dg-mark');
  const count = el('b', 'dg-strike');
  const bossImg = img('dg-boss-img');
  const weak = el('i', 'dg-weak');
  const weakArt = img('dg-weakart');
  weak.append(weakArt);
  src(weakArt, 'fx_core');

  const plates = BOSS_CELLS.map((c) => {
    const p = img('dg-plate-crack');
    p.style.left = `${((colOf(c) - 1) / 3) * 100}%`;
    p.style.top = `${((rowOf(c) - 2) / 3) * 100}%`;
    return p;
  });
  boss.append(bossImg, ...plates, weak, mark, count, eyes);
  boss.hidden = true;
  // the workshop's light over rock and creature alike: warm from the upper left, a cool rim on the right
  node.append(boss, el('i', 'dg-light'));
  let bossSig = '';
  let dark: Animation | null = null;

  // ---- the creature's moods: which picture it wears from one moment to the next
  let live: BossView | null = null;
  let hurtUntil = 0;
  let roarUntil = 0;
  let raiseUntil = 0;
  let blinkUntil = 0;
  let nextBlink = 0;
  let gone = 0; // the timer that clears a beaten boss away
  let fall: Animation | null = null;

  /** idle, or the reaction of the moment (art/dig_bosses.py renders one picture for each). */
  function face(now: number): void {
    const b = live;
    if (!b || gone) return;
    if (now >= nextBlink) {
      if (nextBlink && !reducedMotion()) blinkUntil = now + 140;
      nextBlink = now + 2200 + Math.random() * 2600;
    }
    const wound = b.reach && b.attackIn === 1;
    // only one of them has fists to raise; the others roar with the face they have
    const roar = now < roarUntil ? (b.id === 'tremor' ? '-raise' : b.id === 'eye' ? '-shut' : '-hurt') : '';
    const pose = roar || now < raiseUntil && b.id !== 'tremor' ? roar : now < raiseUntil ? '-raise' : now < hurtUntil ? '-hurt' : wound && b.id === 'tremor' ? '-raise'
      : b.id === 'eye' ? (b.eyeOpen ? '' : '-shut') : now < blinkUntil ? '-blink' : '';
    src(bossImg, BOSS_ART[b.id] + pose);
    boss.classList.toggle('is-wound', wound);
  }

  function clearDown(): void {
    window.clearTimeout(gone);
    gone = 0;
    fall?.cancel();
    fall = null;
    boss.classList.remove('is-down');
  }

  /** Is there rock standing over this cell's edge? What is off the floor counts as rock. */
  const stands = (cells: readonly CellView[], col: number, row: number): boolean => {
    if (col < 0 || row < 0) return true;
    const k = row * COLS + col;
    const c = cells[k]!;
    // a block still held in its old look is still standing
    return c.boss ? false : !c.open || (parts[k]!.held > performance.now() && !parts[k]!.btn.classList.contains('is-open'));
  };

  function paintCell(i: number, c: CellView, mood: Mood, floor: number, found: boolean, cells: readonly CellView[]): void {
    const p = parts[i]!;
    const under = c.boss;
    const above = stands(cells, colOf(i), rowOf(i) - 1);
    const beside = stands(cells, colOf(i) - 1, rowOf(i));
    const sig = `${above}|${beside}|${mood.key}${floor}|${c.kind}|${c.hp}|${c.open}|${c.reach}|${c.show}|${c.tint}|${c.draught}|${under}|${found}`;
    if (sig === p.sig) return;
    p.sig = sig;
    const variant = (i * 7 + floor * 3 + (i >> 2)) % 2;
    const solid = !c.open && !under;
    src(p.tile, `${mood.key}_${c.open && c.show === 'stairs' ? 'stairs' : solid ? `b${c.kind}${variant}` : 'pit'}`);
    p.btn.style.setProperty('--rock', solid ? mood.chips[c.kind]! : ''); // what is seen while the pictures are missing
    // three stages: a first fine crack, the same one wide open, then the whole face broken with light behind it
    const stage = !solid || c.hp >= c.max ? 0 : c.hp === 1 ? 3 : c.hp < c.max - 1 ? 2 : 1;
    src(p.crack, stage ? `fx_crack${stage === 3 ? 2 : 1}` : '');
    p.crack.classList.toggle('is-fine', stage === 1);
    if (stage > p.stage && p.floor === floor) runCrack(p.btn, p.crack);
    p.stage = stage;
    const gem = solid && c.show === 'crystal';
    // grown into the rock, in two builds, so that neighbours differ; the shelf's own picture is what flies out
    const peek = !solid || !c.show ? '' : gem ? `vein_${c.tint}${(rowOf(i) + colOf(i)) % 2}` : PEEKS[c.show] ?? '';
    src(p.peek, peek);
    const cl = p.btn.classList;
    cl.toggle('is-open', c.open);
    cl.toggle('is-deep', !solid);
    cl.toggle('sh-t', !solid && above);
    cl.toggle('sh-l', !solid && beside);
    cl.toggle('is-worn', solid && c.hp < c.max);
    cl.toggle('is-near', solid && c.hp === 1 && c.max > 1);
    cl.toggle('is-reach', c.reach);
    cl.toggle('is-shut', solid && !c.reach);
    cl.toggle('is-gas', solid && c.show === 'gas');
    cl.toggle('is-draught', c.draught && c.show !== 'stairs');
    cl.toggle('is-stairs', c.open && c.show === 'stairs');
    cl.toggle('is-under', under);
    cl.toggle('has-find', !!peek);
    cl.toggle('has-crystal', gem);
    if (gem) p.btn.style.setProperty('--tint', VEIN_COLORS[c.tint]!);
    // a crystal that has just come within reach jumps out of the rock
    const lit = gem && c.reach;
    if (lit && !p.lit && p.floor === floor) {
      popCrystal(p.btn, p.peek);
      onGleam(i, VEIN_COLORS[c.tint]!);
    }
    p.lit = lit;
    p.floor = floor;
    p.btn.dataset.find = c.show ?? '';
    p.btn.dataset.reach = c.reach ? '1' : '';
    const what = under ? 'The boss' : c.open ? (c.show === 'stairs' ? 'The stairs down: tap to go deeper' : `Dug out${c.draught ? ', cold air' : ''}`)
      : `${KINDS[c.kind]}, ${c.hp} ${c.hp === 1 ? 'hit' : 'hits'} left${c.show ? `, showing ${NAMES[c.show]}` : ''}${c.reach ? '' : ', out of reach'}`;
    p.btn.setAttribute('aria-label', `Row ${rowOf(i) + 1}, block ${colOf(i) + 1}: ${what}`);
  }

  /** The new crack runs out from the blow, white hot for a moment. */
  function runCrack(btn: HTMLElement, crack: HTMLElement): void {
    animate(crack, [
      { clipPath: 'circle(6% at 50% 46%)', transform: 'scale(1.06)' }, { clipPath: 'circle(75% at 50% 46%)', transform: 'scale(1)' },
    ], { duration: 190, easing: 'cubic-bezier(.1,.8,.3,1)' });
    const heat = btn.querySelector('.dg-heat');
    if (heat) animate(heat, [{ opacity: 0.95 }, { opacity: 0.6, offset: 0.35 }, {}], { duration: 420, easing: 'ease-out' });
  }

  function popCrystal(btn: HTMLElement, peek: HTMLElement): void {
    const run = animate(peek, [
      { transform: 'scale(0.55)' }, { transform: 'scale(1.2)', offset: 0.45 }, { transform: 'scale(0.9)', offset: 0.75 },
      { transform: 'scale(1)' },
    ], { duration: 480, easing: 'ease-out' });
    if (!run) return;
    btn.classList.add('is-popping');
    run.onfinish = run.oncancel = () => btn.classList.remove('is-popping');
  }

  function paintBoss(b: BossView | null, v: DigView): void {
    const sig = b ? `${b.id}|${b.weak}|${b.cracked.join()}|${b.eyeOpen}|${b.reach}|${b.attackIn}|${b.mark}|${Math.ceil((b.hp / b.max) * 3)}|${v.cells.length}` : '';
    if (sig === bossSig) return;
    bossSig = sig;
    live = b;
    if (b) clearDown();
    else {
      hurtUntil = raiseUntil = blinkUntil = 0;
      // a beaten boss stays for its fall
      if (gone) return;
    }
    boss.hidden = !b;
    gloom.classList.toggle('is-on', !!b);
    if (!b) {
      boss.style.visibility = '';
      return;
    }
    boss.dataset.boss = b.id;
    boss.dataset.phase = String(4 - Math.max(1, Math.ceil((b.hp / b.max) * 3)));
    boss.classList.toggle('is-far', !b.reach);
    boss.classList.toggle('is-shut', b.id === 'eye' && !b.eyeOpen);
    face(performance.now());
    boss.classList.toggle('is-gaze', b.id === 'eye' && b.eyeOpen);
    mark.hidden = b.mark < 0;
    if (b.mark >= 0) {
      mark.style.left = `${((colOf(b.mark) - 1 + 0.5) / 3) * 100}%`;
      mark.style.top = `${((rowOf(b.mark) - 2 + 0.5) / 3) * 100}%`;
    }
    count.hidden = !b.reach;
    // while it winds up the count sits in the middle of the mark, where the eye already is
    count.classList.toggle('at-mark', b.mark >= 0);
    count.style.left = b.mark >= 0 ? mark.style.left : '';
    count.style.top = b.mark >= 0 ? mark.style.top : '';
    if (count.textContent !== String(b.attackIn)) {
      count.textContent = String(b.attackIn);
      if (b.reach) animate(count, [{ scale: '1.7' }, { scale: '1' }], { duration: 260, easing: 'ease-out' });
    }
    count.classList.toggle('is-now', b.attackIn <= 2);
    weak.hidden = b.weak < 0;
    if (b.weak >= 0) {
      weak.style.left = `${((colOf(b.weak) - 1 + 0.5) / 3) * 100}%`;
      weak.style.top = `${((rowOf(b.weak) - 2 + 0.5) / 3) * 100}%`;
    }
    BOSS_CELLS.forEach((c, k) => src(plates[k]!, b.cracked.includes(c) ? 'fx_crack1' : ''));
  }

  return {
    node,
    render(v, mood, floor) {
      if (v.cells.length !== CELLS) return;
      const now = performance.now();
      const found = v.stairs !== null;
      v.cells.forEach((c, i) => {
        if (parts[i]!.held <= now) paintCell(i, c, mood, floor, found, v.cells);
      });
      node.style.setProperty('--glow', mood.glow);
      if (!BOSS_CELLS.some((i) => parts[i]!.held > now)) paintBoss(v.boss, v);
      face(now);
    },
    hold(cells, until) {
      for (const i of cells) parts[i]!.held = Math.max(parts[i]!.held, until);
    },
    release(i) {
      parts[i]!.held = 0;
    },
    releaseAll() {
      for (const p of parts) p.held = 0;
      boss.style.visibility = '';
      dark?.cancel();
      dark = null;
    },
    cell: (i) => parts[i]!.btn,
    look: (i) => ({ tile: parts[i]!.tile.dataset.name ?? '', crack: parts[i]!.crack.hidden ? '' : parts[i]!.crack.dataset.name ?? '' }),
    jolt(i, hard) {
      animate(parts[i]!.btn, [
        { transform: 'scale(1)' }, { transform: `scale(${hard ? 0.84 : 0.9})`, offset: 0.2 },
        { transform: `scale(${hard ? 1.09 : 1.05}) rotate(${i % 2 ? 2 : -2}deg)`, offset: 0.55 }, { transform: 'scale(1)' },
      ], { duration: 240, easing: 'ease-out' });
    },
    bossHit(hard, from = -1) {
      if (gone) return;
      hurtUntil = performance.now() + (hard ? 620 : 420);
      face(performance.now());
      // it is thrown away from the side the blow came from, and swings back past its place
      const side = from >= 0 && colOf(from) !== 2 ? (colOf(from) < 2 ? 1 : -1) : Math.random() < 0.5 ? 1 : -1;
      const d = side * (hard ? 17 : 10);
      const deg = side * (hard ? 8 : 4.5);
      const drop = from >= 0 && rowOf(from) >= 4 ? -0.35 : 0.35;
      animate(bossImg, [
        { transform: 'translate(0,0) scale(1)', filter: 'brightness(2.4)' },
        { transform: `translate(${d}px,${Math.abs(d) * drop}px) rotate(${deg}deg) scale(0.93, 1.05)`, filter: 'brightness(1.6)', offset: 0.18 },
        { transform: `translate(${d * 0.8}px,${Math.abs(d) * drop}px) rotate(${deg * 0.8}deg) scale(1.05, 0.95)`, filter: 'brightness(1)', offset: 0.36 },
        { transform: `translate(${-d * 0.35}px,0) rotate(${-deg * 0.4}deg) scale(0.98, 1.02)`, offset: 0.66 },
        { transform: 'translate(0,0) rotate(0) scale(1)' },
      ], { duration: hard ? 430 : 340, easing: 'ease-out' });
      if (!weak.hidden) animate(weak, [{ transform: 'scale(1.5)' }, { transform: 'scale(0.85)', offset: 0.5 }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
    },
    refresh() {
      for (const p of parts) p.sig = '';
      bossSig = '';
      src(weakArt, 'fx_core');
    },
    hush(i, ms) {
      const p = parts[i]!.btn;
      p.classList.add('is-star');
      const run = animate(hush, [{ opacity: 0 }, { opacity: 0.62, offset: 0.16 }, { opacity: 0.62, offset: 0.62 }, { opacity: 0 }], { duration: ms });
      if (run) run.onfinish = run.oncancel = () => p.classList.remove('is-star');
      else p.classList.remove('is-star');
    },
    gutter(ms) {
      // two slow dips, never a flicker
      dark = animate(hush, [{ opacity: 0 }, { opacity: 0.6, offset: 0.2 }, { opacity: 0.25, offset: 0.42 }, { opacity: 0.7, offset: 0.7 }, { opacity: 0.55 }],
        { duration: ms, fill: 'forwards' });
    },
    bossWait() {
      boss.style.visibility = 'hidden';
    },
    light(i) {
      const step = `(var(--cell) + var(--gap))`;
      lamp.style.transform = `translate(calc(${step} * ${colOf(i) - 2}), calc(${step} * ${rowOf(i) - 2.5}))`;
    },
    bossEnter(ms) {
      boss.style.visibility = '';
      if (gone || !live) return;
      const slam = 0.56;
      gloom.classList.add('is-on');
      animate(gloom, [{ opacity: 0 }, { opacity: 0.94, offset: 0.12 }, { opacity: 0.94, offset: slam }, { opacity: 0.3 }], { duration: ms });
      animate(eyes, [
        { opacity: 0, transform: 'scaleY(0.05)' }, { opacity: 0, transform: 'scaleY(0.05)', offset: 0.14 },
        { opacity: 1, transform: 'scaleY(1)', offset: 0.24 }, { opacity: 1, transform: 'scaleY(1)', offset: 0.36 },
        { opacity: 1, transform: 'scaleY(0.08)', offset: 0.4 }, { opacity: 1, transform: 'scaleY(1.15)', offset: 0.45 },
        { opacity: 1, transform: 'scaleY(1)', offset: slam }, { opacity: 0, transform: 'scale(1.5)', offset: 0.7 }, { opacity: 0 },
      ], { duration: ms });
      for (const part of [bossImg, weak, count]) {
        animate(part, [
          { opacity: 0, transform: 'scale(1.7)' }, { opacity: 0, transform: 'scale(1.7)', offset: slam - 0.02 },
          { opacity: 1, transform: 'scale(1.42)', offset: slam }, { opacity: 1, transform: 'scale(0.9, 0.82)', offset: 0.7 },
          { opacity: 1, transform: 'scale(1.07)', offset: 0.84 }, { opacity: 1, transform: 'scale(1)' },
        ], { duration: ms, easing: 'ease-out' });
      }
      roarUntil = 0;
    },
    bossRoar() {
      if (gone) return;
      roarUntil = performance.now() + 640;
      face(performance.now());
      animate(bossImg, [
        { transform: 'translate(0,0) scale(1)' }, { transform: 'translate(0,-5%) scale(1.26, 1.3)', offset: 0.22 },
        { transform: 'translate(-3%,-4%) scale(1.24)', offset: 0.34 }, { transform: 'translate(3%,-4%) scale(1.25)', offset: 0.46 },
        { transform: 'translate(-3%,-4%) scale(1.23)', offset: 0.58 }, { transform: 'translate(2%,-3%) scale(1.2)', offset: 0.7 },
        { transform: 'translate(0,0) scale(1)' },
      ], { duration: 720, easing: 'ease-out' });
    },
    bossReel() {
      if (gone) return;
      hurtUntil = performance.now() + 760;
      raiseUntil = 0;
      face(performance.now());
      animate(bossImg, [
        { transform: 'rotate(0) scale(1)' }, { transform: 'translate(-6%,2%) rotate(-13deg) scale(1.02,0.95)', offset: 0.2 },
        { transform: 'translate(5%,1%) rotate(10deg) scale(1)', offset: 0.45 }, { transform: 'translate(-2%,0) rotate(-5deg) scale(1)', offset: 0.7 },
        { transform: 'rotate(0) scale(1)' },
      ], { duration: 760, easing: 'ease-in-out' });
    },
    bossFreeze(ms) {
      if (gone) return;
      hurtUntil = performance.now() + ms + 200;
      face(performance.now());
      animate(bossImg, [{ transform: 'scale(1.02) rotate(-2deg)' }, { transform: 'scale(1.2) rotate(3deg)' }], { duration: ms, easing: 'ease-out', fill: 'forwards' })
        ?.finished.then((a) => a.cancel()).catch(() => undefined);
    },
    bossSlam() {
      if (gone) return;
      raiseUntil = performance.now() + 260;
      hurtUntil = 0;
      face(performance.now());
      animate(bossImg, [
        { transform: 'translateY(0) scale(1)' },
        { transform: 'translateY(-9%) scale(0.97, 1.06)', offset: 0.4 },
        { transform: 'translateY(6%) scale(1.14, 0.86)', offset: 0.62 },
        { transform: 'translateY(0) scale(1)' },
      ], { duration: 480, easing: 'cubic-bezier(.4,0,.2,1)' });
    },
    bossDown() {
      const id = (boss.dataset.boss ?? 'drifter') as BossView['id'];
      clearDown();
      boss.hidden = false;
      boss.classList.remove('is-far', 'is-shut', 'is-gaze', 'is-wound');
      boss.classList.add('is-down');
      weak.hidden = mark.hidden = count.hidden = true;
      gloom.classList.remove('is-on');
      plates.forEach((p) => src(p, ''));
      src(bossImg, `${BOSS_ART[id]}-down`);
      fall = animate(bossImg, [
        { transform: 'translate(0,0) rotate(0) scale(1)', opacity: 1, filter: 'brightness(2.8)' },
        { transform: 'translate(-7%,0) rotate(-7deg) scale(1.08)', opacity: 1, filter: 'brightness(1.6)', offset: 0.1 },
        { transform: 'translate(7%,0) rotate(7deg) scale(1.04)', opacity: 1, filter: 'brightness(1)', offset: 0.2 },
        { transform: 'translate(-4%,1%) rotate(-4deg) scale(1)', opacity: 1, offset: 0.3 },
        { transform: 'translate(0,5%) rotate(0) scale(1.08, 0.9)', opacity: 1, offset: 0.44 },
        { transform: 'translate(0,5%) rotate(0) scale(1.06, 0.92)', opacity: 1, offset: 0.7 },
        { transform: 'translate(0,24%) rotate(12deg) scale(0.45)', opacity: 0 },
      ], { duration: 1700, easing: 'ease-in-out', fill: 'forwards' });
      gone = window.setTimeout(() => {
        if (!live) boss.hidden = true;
        clearDown();
      }, 1700);
    },
    fit(width, height) {
      const gap = width < 340 ? 2 : 3;
      const size = Math.max(36, Math.floor(Math.min((width - gap * (COLS - 1)) / COLS, (height - gap * (ROWS - 1)) / ROWS, 92)));
      node.style.setProperty('--cell', `${size}px`);
      node.style.setProperty('--gap', `${gap}px`);
      return size;
    },
  };
}
