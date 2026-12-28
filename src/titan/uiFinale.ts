/**
 * How a Titan breaks open: when each thing happens, and what is special to the one or the other. The scene in
 * uiFight.ts plays it; nothing here draws a frame.
 */
import type { Rig } from './rig';

/** Seconds of the world's clock since the hammer landed; the stillness of the blow itself comes before. */
export interface Score {
  /** Pieces burst off him, one after another. */
  bursts: readonly number[];
  /** He breaks open and the crystal leaves him; `top` is when it stands over his head. */
  open: number;
  top: number;
  /** His legs give way; he is on the floor at `sit`. */
  drop: number;
  sit: number;
  over: number;
}
const CLEAN: Score = { bursts: [0.08, 0.24, 0.39, 0.52], open: 0.72, top: 1.36, drop: 1.38, sit: 1.62, over: 2.7 };
const PLAIN: Score = { bursts: [0.1, 0.28], open: 0.48, top: 1, drop: 1.02, sit: 1.26, over: 2.1 };
/** Without a body of his own there is less that could fly off. */
const SHORT: Score = { bursts: [0.1, 0.26, 0.42], open: 0.6, top: 1.14, drop: 1.16, sit: 1.4, over: 2.3 };
export const scoreOf = (clean: boolean, body: boolean): Score => (clean ? (body ? CLEAN : SHORT) : PLAIN);

type Place = { x: number; y: number };
/** What comes loose, in this order, and the small things that fly with it. A part a body lacks is skipped. */
const PIECES: Record<number, { off: readonly string[]; bits: readonly string[] }> = {
  1: { off: ['loose3', 'loose2', 'frog', 'loose1'], bits: ['stone1'] },
  2: { off: ['loose2', 'crook', 'loose3', 'loose1'], bits: [] },
  3: { off: ['loose2', 'loose3', '', ''], bits: [] },
  4: { off: ['loose3', 'loose4', 'loose5', 'loose6'], bits: ['flower', 'chip', 'note'] },
  5: { off: ['loose1', 'loose3', 'loose2', 'sceptre'], bits: ['icicle', 'flake'] },
  6: { off: ['chimneyL', 'loose3', 'chimneyR', 'crown'], bits: ['coal'] },
  7: { off: ['monocle', 'loose3', 'handCoin', 'staff'], bits: ['coin'] },
  8: { off: ['', '', '', ''], bits: ['chunk1', 'chunk4', 'chunk7'] },
};
const PLACES: readonly Place[] = [{ x: -20, y: -48 }, { x: 21, y: -58 }, { x: -14, y: -26 }, { x: 16, y: -30 }];

/** One piece goes; `at` is told where. */
export function burstOff(rig: Rig, tier: number, n: number, at: Place): void {
  const set = PIECES[tier];
  const place = PLACES[n % PLACES.length]!;
  const part = set?.off[n];
  if (!rig.body.sheet || !part || !rig.where(part, at)) { at.x = place.x; at.y = place.y; }
  const side = at.x < -3 ? -1 : at.x > 3 ? 1 : n % 2 ? 1 : -1;
  if (part) {
    // a strand of the beard falls and leaves its stump
    const strand = tier === 5 && part.startsWith('loose');
    rig.fling(part, side * (46 + n * 9), -96 - n * 8, side * (240 + n * 60), strand);
    if (strand) rig.cell(part, `stump${part.slice(-1)}`);
    if (part.startsWith('chimney')) rig.fling(part.endsWith('L') ? 'loose1' : 'loose2', side * 20, -130, side * 40);
  }
  const bits = set?.bits ?? ['stone1'];
  for (let i = 0; i < 2 && bits.length; i++) rig.toss(bits[(n + i) % bits.length]!, at.x, at.y, side * (30 + i * 44) - 8, -84 - i * 34, side * (320 - i * 130));
}

/** The one moment that belongs to him alone. */
export function breakOpen(rig: Rig, tier: number, clean: boolean): void {
  const at = { x: 0, y: 0 };
  if (tier === 1) {
    rig.fling('door', 56, -150, 400);
    if (clean) rig.fling('crown', -36, -150, -170);
  } else if (tier === 2) {
    rig.fling('crown', 34, -150, 160);
    rig.fling('gull', -52, -190, -30);
  } else if (tier === 3) {
    if (rig.where('body', at)) for (const [ring, s] of [['ring1', -1], ['ring2', 1], ['ring3', 0.2]] as const) rig.toss(ring, at.x, at.y - 13, s * 60, -150, s * 300);
  } else if (tier === 4) {
    for (const [plate, half, s] of [['plate1', 'crack1', -1], ['plate2', 'crack2', 1]] as const) {
      if (rig.where(plate, at)) rig.toss(half, at.x, at.y, s * 62, -90, s * 260);
    }
    for (let i = 0; i < (clean ? 5 : 2); i++) rig.toss('flower', (i - 2) * 7, -40, (i - 2) * 27, -130 - (i % 2) * 40, (i - 2) * 130);
  } else if (tier === 5) {
    // the long strands would hide what he wears underneath
    for (const n of [1, 2, 3]) rig.cell(`loose${n}`, `stump${n}`);
    rig.fling('body', 58, -120, 95, true);
    rig.fling('legs', -50, -70, -60, true);
    rig.cell('body', 'shirt');
    rig.cell('legs', 'shirtLegs');
    if (clean) rig.fling('crown', -40, -150, -200);
  } else if (tier === 6) {
    rig.fling('door', 60, -150, 420);
  } else if (tier === 7) {
    rig.cell('dial', 'none');
    rig.cell('door', 'doorOpen');
    if (rig.where('dial', at)) for (let i = 0; i < (clean ? 9 : 4); i++) rig.toss('coin', at.x, at.y, (i - 4) * 17, -110 - ((i * 37) % 60), (i - 4) * 150);
    if (clean) {
      rig.fling('crown', 40, -140, 170);
      rig.fling('vent', 66, -170, 300);
      rig.fling('glint', 66, -170, 300);
    }
  } else if (tier === 8) {
    rig.fling('door', 58, -150, 460);
  }
}

/** A gold star, for a head that spins. */
export function bakeStar(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 72;
  const g = c.getContext('2d');
  if (!g) return c;
  g.translate(36, 38);
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 14 : 30;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = 8;
  g.strokeStyle = '#2A130C';
  g.stroke();
  const shine = g.createLinearGradient(-16, -26, 14, 26);
  shine.addColorStop(0, '#fff6c8');
  shine.addColorStop(0.45, '#ffd23f');
  shine.addColorStop(1, '#e8901a');
  g.fillStyle = shine;
  g.fill();
  return c;
}
