import { at, clamp, glints, hash, head, headPart, mood, puffs, slam, soft, TAU, TRAIL, type Ctx, type SkinModule } from './_kit';
import { stamp } from './_stamp';
import meta from './chessrook.meta';

const EBONY = '#4a2c1e';
const CREAM = '#ffe9c0';
const SQUARES = 28;

/** Two rows of a chessboard bent into a ring on the bench. */
function board(c: Ctx, r: number, wide: number, alpha: number, turn: number): void {
  const base = c.globalAlpha;
  c.globalAlpha = base * clamp(alpha, 0, 1);
  for (const dark of [true, false]) {
    c.fillStyle = dark ? EBONY : CREAM;
    c.beginPath();
    for (let row = 0; row < 2; row++) {
      const r0 = r + row * wide;
      const r1 = r0 + wide;
      for (let i = 0; i < SQUARES; i++) {
        if (((i + row) % 2 === 0) !== dark) continue;
        const a = turn + (i * TAU) / SQUARES;
        const b = a + TAU / SQUARES;
        c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.44);
        c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.44);
        c.lineTo(Math.cos(b) * r1, Math.sin(b) * r1 * 0.44);
        c.lineTo(Math.cos(b) * r0, Math.sin(b) * r0 * 0.44);
        c.closePath();
      }
    }
    c.fill();
  }
  c.globalAlpha = base;
}

export default {
  def: { id: 'chessrook', name: 'Black Rook', rarity: 'RARE', blurb: 'Your move.' },
  meta,
  voice: 'wood',
  motes: 'spark',
  trail: TRAIL(['#4a2412', '#d89a4c', '#fff0d0'], 'brick', 8),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    if (!p.ghost) soft(c, 0, -80, 68, '#ffc878', 0.24);
    at(p, 'haft');
    // it thinks: every few seconds, and before a blow, the rook leans towards the rock
    const u = (run % 5) / 1.5;
    const thought = u < 1 ? Math.sin(u * Math.PI) : 0;
    const lean = -0.07 * thought * (1 - p.down) - 0.05 * Math.sin(p.down * Math.PI);
    head(p, () => {
      c.translate(0, -58);
      c.rotate(lean);
      c.translate(0, 58);
      headPart(p, 4);
    });
    glints(p, [[5.5, -78], [-26, -101], [24, -98]], 5.5, '#ffe0a0');
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#ffd9a0', 84);
    if (age < 0.5) {
      // quick and see-through: the rock opens behind it, the pawns carry the rest
      const k = 1 - age / 0.5;
      c.save();
      c.translate(0, u * 14);
      board(c, u * (22 + 125 * (1 - k ** 3)), u * (mood.fine ? 15 : 12), k * 1.1, seed + age * 0.5);
      c.restore();
    }
    puffs(c, age, 0.5, u, 6, '#f4dcb8', 54, seed);
    // two pawns hop aside, one of each colour; after a Perfect they hop once more
    const hops = mood.fine ? 2 : 1;
    const air = mood.fine ? 0.42 : 0.6;
    for (const side of [-1, 1]) {
      const n = Math.min(hops, age / air);
      const h = n >= hops ? 0 : n % 1;
      const step = Math.min(n, hops);
      const x = side * u * (24 + (mood.fine ? 44 : 74) * step);
      // off the rock they go, down to the bench
      const y = u * (6 + (62 * step) / hops) - Math.sin(h * Math.PI) * u * (n < 1 ? 80 : 52);
      const land = n >= hops ? Math.max(0, 1 - (age - hops * air) * 7) : 0;
      const s = u * 1.35;
      stamp(
        c, 'chessrook', meta, (side > 0) === (seed % 2 === 0) ? 'pawn' : 'dark', x, y - u * 18, side * 0.5 * Math.sin(h * TAU) * (0.6 + 0.4 * hash(seed)),
        s * (1 + 0.16 * land), s * (1 - 0.16 * land), clamp((1.12 - age) / 0.2, 0, 1),
      );
    }
  },
} satisfies SkinModule;
