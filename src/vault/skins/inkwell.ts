import { at, clamp, free, hash, head, headPart, mood, pic, scatter, slam, soft, TAU, TRAIL, type Ctx, type SkinModule } from './_kit';
import { ringing } from './_ringing';
import meta from './inkwell.meta';

const INK = '#173c92';
const PALE = '#dcecff';

/** The pen's way: six loops that look like a name, then, for a Perfect, a stroke back underneath. */
function pen(k: number, u: number, seed: number): { x: number; y: number } {
  if (k <= 1) {
    const a = k * TAU * 6;
    // a tall first letter, then small ones with a riser here and there
    const tall = k < 0.17 ? 1.55 : 0.4 + 0.75 * Math.sin(k * 8.3 + seed * 1.7) ** 6;
    return { x: u * (-78 + 150 * k + 11 * Math.sin(a)), y: u * (-24 * tall * Math.sin(a + 1.5) - 8 * k) };
  }
  const s = k - 1;
  return { x: u * (72 - 150 * s), y: u * (-8 + 36 * Math.min(1, s * 4) - 7 * Math.sin(s * Math.PI)) };
}

function blot(c: Ctx, u: number, size: number, seed: number): void {
  c.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * TAU;
    const r = u * size * (0.74 + 0.2 * Math.sin(a * 5 + seed) + 0.12 * Math.sin(a * 9 + seed * 2.3));
    c.lineTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.86);
  }
  c.closePath();
}

export default {
  def: { id: 'inkwell', name: "Writer's Weight", rarity: 'RARE', blurb: 'Signed with a bang.' },
  meta,
  voice: 'glass',
  motes: 'petal',
  half: 58,
  trail: TRAIL(['#173c92', '#4f97ec', '#e8f4ff'], 'drop', 9, 1.14, 0.15, 0.55),
  draw(p) {
    const c = p.ctx;
    const t = p.t;
    const calm = p.still;
    // the quill stands in its cup, nods in thought and shivers after a blow
    const lean = 0.42 * (0.35 + 0.65 * p.spread);
    const nod = Math.sin(t * 1.3) * 0.035 + Math.max(0, Math.sin(t * 0.55)) ** 12 * Math.sin(t * 8) * 0.06;
    if (!p.ghost) {
      soft(c, 0, -84, 58, '#2f86f0', 0.24);
      free(p, 'quill', 31, -101, lean + nod + p.down * 0.4 + (calm ? 0 : ringing(17, 3) * 0.3), 0.78);
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 5.2);
      // the lid claps after a blow, and now and then it peeps open
      const peep = Math.max(0, Math.sin(t * 0.7 + 1)) ** 24 * 0.22;
      const clap = calm ? 0 : Math.abs(ringing(12, 3.6)) * 0.95;
      free(p, 'lid', 12, -110, peep + clap, 1);
    });
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#7fb8ff', 78);
    const base = c.globalAlpha;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // drops first, so that the writing stays on top
    scatter(0, 0, age, 0.75, 12, 330 * u, 620 * u, seed + 2, (x, y, k, i) => {
      const r = u * (4 + 6 * hash(seed + i * 3.1)) * (0.5 + 0.5 * k);
      c.globalAlpha = base * Math.min(1, k * 2);
      c.fillStyle = PALE;
      c.beginPath();
      c.arc(x, y, r * 1.3, 0, TAU);
      c.fill();
      c.fillStyle = INK;
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
    });
    // the blot: it lands, then draws itself into the line
    if (age < 0.34) {
      const size = 62 * (age < 0.07 ? age / 0.07 : 1 - ((age - 0.07) / 0.27) ** 2);
      c.globalAlpha = base * 0.95;
      blot(c, u, size, seed);
      c.strokeStyle = PALE;
      c.lineWidth = u * 5;
      c.stroke();
      c.fillStyle = INK;
      c.fill();
      soft(c, -u * size * 0.35, -u * size * 0.3, u * size * 0.4, '#8cc4ff', 0.7);
    }
    const end = mood.fine ? 2 : 1;
    const wrote = clamp((age - 0.1) / (0.38 + 0.12 * end), 0, 1) * end;
    if (wrote > 0) {
      const dry = clamp((age - 0.8) / 0.34, 0, 1);
      for (const [color, wide, alpha] of [[PALE, 12, 0.9], [INK, 6, 1]] as const) {
        c.globalAlpha = base * alpha * (1 - dry);
        c.strokeStyle = color;
        c.lineWidth = u * wide * (1 - 0.3 * dry);
        c.beginPath();
        const n = Math.ceil(wrote * 72);
        for (let i = 0; i <= n; i++) {
          const q = pen(Math.min(wrote, i / 72), u, seed);
          c.lineTo(q.x, q.y);
        }
        c.stroke();
      }
      c.globalAlpha = base;
      const img = pic('inkwell', 'quill');
      const b = meta.parts.quill;
      const lift = clamp((age - 0.48 - 0.12 * end) / 0.2, 0, 1);
      if (img && lift < 1) {
        const q = pen(wrote, u, seed);
        const s = u * 1.35;
        c.save();
        c.globalAlpha = base * (1 - lift);
        c.translate(q.x + u * 30 * lift, q.y - u * (6 + 60 * lift));
        c.rotate(0.55 + 0.12 * Math.sin(age * 40));
        c.drawImage(img, b[0] * s, (b[1] - 8) * s, b[2] * s, b[3] * s);
        c.restore();
      }
    }
    c.globalAlpha = base;
  },
} satisfies SkinModule;
