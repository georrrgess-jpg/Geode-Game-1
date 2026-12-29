/**
 * What a blow leaves on a Titan: cracks full of light that run out from where the hammer landed and stay, the
 * light of the blow on his body, and at the end the crystals that pour out of him and lie round his feet.
 * Everything is painted ahead by prepare(); draw() only lays pictures down.
 */
import type { Rig } from './rig';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const MOST = 6;
const WEBS = 4;
const SIZE = 192;
/** Seconds a crack takes to run out, and the light of a blow to fade. */
const RUN = 0.13;
const BLINK = 0.2;
const HEAP = 26;

export interface Wounds {
  prepare(color: string, seed: number): void;
  /** Struck at (x, y), units from the feet; `power` 0 to 1. */
  add(rig: Rig, x: number, y: number, power: number): void;
  /** Every crack blazes up at once: a plate goes, or he does. */
  blaze(): void;
  /** Crystals pour from (x, y); `at once` they already lie there. */
  pour(x: number, y: number, now: boolean): void;
  clear(): void;
  /** On him alone, with (0, 0) between his feet and `u` pixels a unit. */
  draw(c: Ctx, rig: Rig, u: number, real: number, calm: boolean, light: HTMLCanvasElement, warm: HTMLCanvasElement): void;
  drawHeap(c: Ctx, u: number, dt: number, pics: readonly HTMLCanvasElement[]): void;
}

function dice(seed: number): () => number {
  let s = seed * 7919 + 17;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** One web: five lines of unequal length, thick where the hammer was, a hair at the end, some of them forked. */
function web(color: string, rand: () => number): HTMLCanvasElement {
  const pic = document.createElement('canvas');
  pic.width = pic.height = SIZE;
  const g = pic.getContext('2d');
  if (!g) return pic;
  g.translate(SIZE / 2, SIZE / 2);
  g.lineCap = g.lineJoin = 'round';
  const bits: Array<[number, number, number, number, number]> = [];
  const run = (x: number, y: number, a: number, long: number, thick: number, fork: boolean): void => {
    const steps = Math.max(2, Math.round(long / 17));
    for (let i = 0; i < steps; i++) {
      const turn = a + (i % 2 ? 1 : -1) * (0.2 + rand() * 0.5);
      const nx = x + Math.cos(turn) * (long / steps);
      const ny = y + Math.sin(turn) * (long / steps);
      bits.push([x, y, nx, ny, thick * (1 - i / steps) + 0.7]);
      if (fork && i === (steps >> 1)) run(nx, ny, a + (rand() < 0.5 ? -0.9 : 0.9), long * 0.42, thick * 0.5, false);
      x = nx; y = ny;
    }
  };
  // one long line that goes right through him, the others shorter and shorter, on uneven sides
  const from = rand() * TAU;
  const far = [86, 62, 47, 30, 20];
  const way = [0, 2.75, 1.35, 4.2, 5.2];
  for (let i = 0; i < far.length; i++) run(0, 0, from + way[i]! + (rand() - 0.5) * 0.5, far[i]! * (0.85 + rand() * 0.15), 10 - i * 1.3, i < 3);
  const lay = (ink: string, more: number, times: number, alpha: number): void => {
    g.strokeStyle = ink;
    g.globalAlpha = alpha;
    for (const [ax, ay, bx, by, w] of bits) {
      g.lineWidth = w * times + more;
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();
    }
  };
  lay(color, 11, 1.5, 0.16);
  lay('#2A130C', 5, 1, 1);
  lay(color, 0.6, 1, 1);
  lay('#ffffff', 0.4, 0.42, 1);
  return pic;
}

export function createWounds(): Wounds {
  let webs: HTMLCanvasElement[] = [];
  const list = Array.from({ length: MOST }, () => ({ on: false, part: 'body', x: 0, y: 0, s: 0, t: 0, a: 0, web: 0 }));
  const heap = Array.from({ length: HEAP }, (_, i) => ({ x: 0, y: 0, s: 0, a: 0, wait: 0, pic: i }));
  const at = { x: 0, y: 0 };
  let next = 0;
  let clock = 0;
  let hot = 9;
  let struck = 9;
  let hitX = 0;
  let hitY = 0;
  let hitS = 0;
  let poured = -1;
  let fromX = 0;
  let fromY = 0;
  let rand = dice(1);

  return {
    prepare(color, seed) {
      const r = dice(seed);
      webs = Array.from({ length: WEBS }, () => web(color, r));
    },
    add(rig, x, y, power) {
      struck = 0; hitX = x; hitY = y; hitS = 34 + 34 * power;
      // his blows are met at the same few places: a new crack looks for stone that is still whole, never his eyes
      const eyes = rig.where('eyes', at) ? { x: at.x, y: at.y } : null;
      let best = -1e9;
      let bx = x;
      let by = y;
      for (let i = 0; i < 12; i++) {
        const far = i ? 6 + rand() * 20 : 0;
        const a = rand() * TAU;
        const px = Math.max(-27, Math.min(27, x + Math.cos(a) * far));
        const py = Math.max(-74, Math.min(-16, y + Math.sin(a) * far));
        let room = 24;
        for (const w of list) if (w.on && rig.where(w.part, at)) room = Math.min(room, Math.hypot(at.x + w.x - px, at.y + w.y - py));
        const face = eyes ? Math.max(0, 19 - Math.hypot((eyes.x - px) * 0.75, eyes.y - py)) : 0;
        const good = room - far * 0.45 - face * 4;
        if (good > best) { best = good; bx = px; by = py; }
      }
      const w = list[next++ % MOST]!;
      w.part = rig.where('head', at) && by < at.y ? 'head' : 'body';
      if (!rig.where(w.part, at)) at.x = at.y = 0;
      w.on = true; w.x = bx - at.x; w.y = by - at.y; w.s = 27 + 21 * power; w.t = 0; w.a = rand() * TAU; w.web = next % WEBS;
    },
    blaze() { hot = 0; },
    pour(x, y, now) {
      if (poured >= 0) { if (now) poured = 9; return; }
      poured = now ? 9 : 0;
      fromX = x; fromY = y;
      for (let i = 0; i < HEAP; i++) {
        const p = heap[i]!;
        // a bank on either side of him, low in the middle: his face stays free
        const k = ((i * 7) % HEAP) / (HEAP - 1) * 2 - 1;
        const side = Math.abs(k);
        p.x = k * 37 + (rand() - 0.5) * 5;
        p.y = (i / HEAP) * 6 - 1 - side * side * 9 * rand();
        p.s = 9 + side * 7 + rand() * 5;
        p.a = k * 0.9 + (rand() - 0.5) * 0.9;
        p.wait = ((i * 11) % HEAP) * 0.018;
      }
    },
    clear() {
      for (const w of list) w.on = false;
      hot = struck = 9; poured = -1; next = 0; clock = 0; rand = dice(5);
    },
    draw(c, rig, u, real, calm, light, warm) {
      clock += real; hot += real; struck += real;
      c.globalCompositeOperation = 'source-atop';
      const fire = calm ? 0 : Math.max(0, 1 - hot / 0.5);
      for (const w of list) {
        if (!w.on || !rig.where(w.part, at)) continue;
        w.t += real;
        const k = calm ? 1 : Math.min(1, w.t / RUN);
        const fresh = calm ? 0 : Math.max(0, 1 - w.t / 0.7);
        const s = w.s * u * (0.3 + 0.7 * (1 - (1 - k) * (1 - k))) * (1 + fire * 0.12);
        c.globalAlpha = Math.min(1, 0.8 + 0.3 * Math.max(fresh, fire) + (calm ? 0 : 0.08 * Math.sin(clock * 3 + w.a)));
        c.save();
        c.translate((at.x + w.x) * u, (at.y + w.y) * u);
        c.rotate(w.a);
        c.drawImage(webs[w.web]!, -s / 2, -s / 2, s, s);
        c.restore();
        if (fire > 0) {
          c.globalAlpha = fire * 0.42;
          c.drawImage(warm, (at.x + w.x) * u - s * 0.6, (at.y + w.y) * u - s * 0.6, s * 1.2, s * 1.2);
        }
      }
      if (struck < BLINK && !calm) {
        // the blow lights up the stone round it
        const s = hitS * u * (0.8 + struck * 2);
        c.globalAlpha = 0.85 * (1 - struck / BLINK);
        c.drawImage(light, hitX * u - s / 2, hitY * u - s / 2, s, s);
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    },
    drawHeap(c, u, dt, pics) {
      if (poured < 0 || !pics.length) return;
      poured += dt;
      for (const p of heap) {
        const k = Math.min(1, (poured - p.wait) / 0.62);
        if (k <= 0) continue;
        const b = Math.max(0, Math.min(1, (poured - p.wait - 0.62) / 0.24));
        const s = p.s * u;
        c.save();
        c.translate((fromX + (p.x - fromX) * k) * u, (fromY + (p.y - fromY) * k - 4 * 34 * k * (1 - k) - 4 * 5 * b * (1 - b)) * u);
        c.rotate(p.a + (1 - k) * 7 * (p.x < 0 ? 1 : -1));
        c.drawImage(pics[p.pic % pics.length]!, -s / 2, -s * 0.72, s, s);
        c.restore();
      }
    },
  };
}
