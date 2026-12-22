/**
 * The floor: thirty blocks as real buttons, each a few stacked pictures that change only when the block
 * does, and the boss creature laid over the middle of them.
 */
import { animate, el } from '../ui/dom';
import { BOSS_CELLS, CELLS, COLS, ROWS, colOf, rowOf } from './data';
import { BOSS_ART, digUrl, type Mood } from './uiArt';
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
  shakeBoss(hard: boolean): void;
  /** Size the blocks to the room there is. */
  fit(width: number, height: number): number;
}

const src = (img: HTMLImageElement, name: string): void => {
  const url = name ? digUrl(name) : '';
  if (img.dataset.name === name) return;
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

export function createBoard(onTap: (cell: number) => void): Board {
  const node = el('div', 'dg-board', '', 'dig-board');
  node.setAttribute('role', 'group');
  node.setAttribute('aria-label', 'The floor');

  interface Parts {
    btn: HTMLButtonElement;
    tile: HTMLImageElement;
    crack: HTMLImageElement;
    peek: HTMLImageElement;
    sig: string;
    held: number;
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
    btn.append(tile, crack, peek, el('i', 'dg-air'), el('i', 'dg-dim'), el('i', 'dg-lit'));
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
    return { btn, tile, crack, peek, sig: '', held: 0 };
  });

  const boss = el('div', 'dg-boss', '<i class="dg-boss-glow"></i>', 'dig-boss-art');
  const bossImg = img('dg-boss-img');
  const weak = el('i', 'dg-weak');
  const plates = BOSS_CELLS.map((c) => {
    const p = img('dg-plate-crack');
    p.style.left = `${((colOf(c) - 1) / 3) * 100}%`;
    p.style.top = `${((rowOf(c) - 2) / 3) * 100}%`;
    return p;
  });
  boss.append(bossImg, ...plates, weak);
  boss.hidden = true;
  node.appendChild(boss);
  let bossSig = '';

  function paintCell(i: number, c: CellView, mood: Mood, floor: number, found: boolean): void {
    const p = parts[i]!;
    const under = c.boss;
    const sig = `${mood.key}${floor}|${c.kind}|${c.hp}|${c.open}|${c.reach}|${c.show}|${c.tint}|${c.draught}|${under}|${found}`;
    if (sig === p.sig) return;
    p.sig = sig;
    const variant = (i * 7 + floor * 3 + (i >> 2)) % 2;
    const solid = !c.open && !under;
    src(p.tile, c.open && c.show === 'stairs' ? 'stairs' : solid ? `tile-${mood.key}-${c.kind}-${variant}` : `tile-pit-${mood.key}`);
    src(p.crack, solid && c.hp < c.max ? `crack-${c.hp === 1 ? 2 : 1}` : '');
    const peek = !solid || !c.show ? '' : c.show === 'crystal' ? `peek-crystal-${c.tint}` : PEEKS[c.show] ?? '';
    src(p.peek, peek);
    const cl = p.btn.classList;
    cl.toggle('is-open', c.open);
    cl.toggle('is-reach', c.reach);
    cl.toggle('is-shut', solid && !c.reach);
    cl.toggle('is-gas', solid && c.show === 'gas');
    cl.toggle('is-draught', c.draught && c.show !== 'stairs');
    cl.toggle('is-stairs', c.open && c.show === 'stairs');
    cl.toggle('is-under', under);
    cl.toggle('has-find', !!peek);
    p.btn.dataset.find = c.show ?? '';
    p.btn.dataset.reach = c.reach ? '1' : '';
    const what = under ? 'The boss' : c.open ? (c.show === 'stairs' ? 'The stairs down: tap to go deeper' : `Dug out${c.draught ? ', cold air' : ''}`)
      : `${KINDS[c.kind]}, ${c.hp} ${c.hp === 1 ? 'hit' : 'hits'} left${c.show ? `, showing ${NAMES[c.show]}` : ''}${c.reach ? '' : ', out of reach'}`;
    p.btn.setAttribute('aria-label', `Row ${rowOf(i) + 1}, block ${colOf(i) + 1}: ${what}`);
  }

  function paintBoss(b: BossView | null, v: DigView): void {
    const sig = b ? `${b.id}|${b.weak}|${b.cracked.join()}|${b.eyeOpen}|${b.reach}|${v.cells.length}` : '';
    if (sig === bossSig) return;
    bossSig = sig;
    boss.hidden = !b;
    if (!b) return;
    src(bossImg, BOSS_ART[b.id]);
    boss.dataset.boss = b.id;
    boss.classList.toggle('is-far', !b.reach);
    boss.classList.toggle('is-shut', b.id === 'eye' && !b.eyeOpen);
    boss.classList.toggle('is-gaze', b.id === 'eye' && b.eyeOpen);
    weak.hidden = b.weak < 0;
    if (b.weak >= 0) {
      weak.style.left = `${((colOf(b.weak) - 1 + 0.5) / 3) * 100}%`;
      weak.style.top = `${((rowOf(b.weak) - 2 + 0.5) / 3) * 100}%`;
    }
    BOSS_CELLS.forEach((c, k) => src(plates[k]!, b.cracked.includes(c) ? 'crack-1' : ''));
  }

  return {
    node,
    render(v, mood, floor) {
      if (v.cells.length !== CELLS) return;
      const now = performance.now();
      const found = v.stairs !== null;
      v.cells.forEach((c, i) => {
        if (parts[i]!.held <= now) paintCell(i, c, mood, floor, found);
      });
      node.style.setProperty('--glow', mood.glow);
      if (!BOSS_CELLS.some((i) => parts[i]!.held > now)) paintBoss(v.boss, v);
    },
    hold(cells, until) {
      for (const i of cells) parts[i]!.held = Math.max(parts[i]!.held, until);
    },
    release(i) {
      parts[i]!.held = 0;
    },
    releaseAll() {
      for (const p of parts) p.held = 0;
    },
    cell: (i) => parts[i]!.btn,
    jolt(i, hard) {
      animate(parts[i]!.btn, [
        { transform: 'scale(1)' }, { transform: `scale(${hard ? 0.84 : 0.9})`, offset: 0.2 },
        { transform: `scale(${hard ? 1.09 : 1.05}) rotate(${i % 2 ? 2 : -2}deg)`, offset: 0.55 }, { transform: 'scale(1)' },
      ], { duration: 240, easing: 'ease-out' });
    },
    shakeBoss(hard) {
      const d = hard ? 9 : 5;
      animate(bossImg, [
        { transform: 'translate(0,0) scale(1)', filter: 'brightness(2.4)' },
        { transform: `translate(${-d}px,${d * 0.6}px) scale(1.06, 0.92)`, filter: 'brightness(1.5)', offset: 0.25 },
        { transform: `translate(${d * 0.7}px,0) scale(0.97, 1.03)`, filter: 'brightness(1)', offset: 0.6 },
        { transform: 'translate(0,0) scale(1)' },
      ], { duration: 280, easing: 'ease-out' });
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
