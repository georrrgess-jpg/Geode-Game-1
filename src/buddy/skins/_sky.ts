/** A sky that turns from one into another in a single fill: two full skies over each other cost twice the paint. */
export type Stops = readonly (readonly [at: number, colour: string])[];

const parts = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const colourAt = (stops: Stops, q: number): number[] => {
  let i = 1;
  while (i < stops.length - 1 && stops[i]![0] < q) i++;
  const [a, from] = stops[i - 1]!;
  const [b, to] = stops[i]!;
  const k = Math.min(1, Math.max(0, (q - a) / (b - a)));
  const d = parts(to);
  return parts(from).map((v, n) => v + (d[n]! - v) * k);
};

/** From `a` (k = 0) to `b` (k = 1), from y0 down to y1. Colours are written #RRGGBB. */
export function turning(ctx: CanvasRenderingContext2D, y0: number, y1: number, a: Stops, b: Stops): (k: number) => CanvasGradient {
  const at = [...new Set([...a, ...b].map((s) => s[0]))].sort((x, y) => x - y);
  const rows = at.map((q) => [q, colourAt(a, q), colourAt(b, q)] as const);
  const make = (k: number): CanvasGradient => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    for (const [q, from, to] of rows) g.addColorStop(q, `rgb(${from.map((v, n) => Math.round(v + (to[n]! - v) * k)).join(',')})`);
    return g;
  };
  const ends = [make(0), make(1)] as const;
  return (k) => (k <= 0 ? ends[0] : k >= 1 ? ends[1] : make(k));
}
