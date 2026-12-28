/** Rare, "Tide pool": one drop turns the stone to river glass, it rises from its own mirror, and opens into drops that hang. */
import { hash, TAU } from '../../render/fxMath';
import { createFx } from '../fx';
import { silhouette } from '../cosmos';
import { canvas, REST } from './_shell';
import type { SceneStage, VaultScene } from './types';

const DROP = 0.17;
const RISE = 0.5;
/** The sound begins with the drop: its four notes are 1.1 s later. */
const OPEN = DROP + 1.1;
const HANG = 0.12;
const DROPS = 24;
const TILE = 256;
/** The pool in design px. It ends above the words, and in the wide layout above the edge of the screen. */
const POOL = 150;
const FLAT = 0.2;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOut = (k: number): number => 1 - Math.pow(1 - k, 3);
const easeInOut = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

/** Light on a wall beside water: a net of soft lines that meets itself at every edge. */
const ripples = (): HTMLCanvasElement => canvas(TILE, TILE, (c) => {
  c.lineCap = 'round';
  for (const [width, alpha] of [[9, 0.12], [4.5, 0.28], [1.8, 0.65]] as const) {
    c.lineWidth = width;
    c.strokeStyle = `rgba(150,215,255,${alpha})`;
    for (let row = 0; row < 7; row++) {
      for (const lift of [0, TILE, -TILE]) {
        c.beginPath();
        for (let x = -8; x <= TILE + 8; x += 8) {
          const a = (x / TILE) * TAU;
          const y = (row / 7) * TILE + Math.sin(a * 2 + row * 1.9) * 15 + Math.sin(a * 3 + row * 4.1) * 9 + lift;
          if (x < 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();
      }
    }
  }
});

const scene: VaultScene = {
  rarity: 'RARE',
  seconds: OPEN + 0.5,
  skinAt: OPEN,
  assets: ['scene/rare_glass', 'scene/rare_drop'],
  build(s: SceneStage) {
    const { ctx, u, home } = s;
    const fx = createFx(ctx);
    fx.warm(['#140702', '#3f9dff', '#bde3ff', '#ffffff', '#0c2f72']);
    const drop = s.sprite('scene/rare_drop');
    const net = ripples();
    const shade = silhouette(s.skin.id, '#bde3ff', '#06245c');
    const glass = s.sprite('scene/rare_glass') ?? canvas(256, 256, (c) => {
      const g = c.createRadialGradient(100, 90, 8, 128, 128, 112);
      g.addColorStop(0, '#dff2ff');
      g.addColorStop(0.4, '#3f9dff');
      g.addColorStop(1, '#1550a8');
      c.fillStyle = g;
      c.beginPath();
      c.arc(128, 128, 108, 0, TAU);
      c.fill();
    });
    // where each drop hangs: two loose rings about the glass, and how it falls from there
    const hung = Array.from({ length: DROPS }, (_, i) => {
      const a = (i / DROPS) * TAU + (hash(i * 7.31 + 2) - 0.5) * 0.2;
      const r = (i % 2 ? 122 : 88) + hash(i * 7.31 + 4) * 20;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.94, size: 20 + hash(i * 7.31 + 6) * 24, wait: hash(i * 7.31 + 8) * 0.07, fell: false };
    });
    const pool = s.ground + 2 * u;
    const waves: Array<{ x: number; y: number; at: number; big: number }> = [];
    // a low screen has no room for the plate to sink towards the words or the edge
    const sink = s.h > 620 ? 12 * u : 0;
    let begun = false;
    let hit = false;
    let opened = false;
    let ended = false;

    /** Two layers of the same net slide over the wall, one each way. */
    function wall(t: number, k: number): void {
      if (k <= 0) return;
      const side = 210 * u;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-20, -40 * u, s.w + 40, s.y + 5 * u + 40 * u);
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      for (let layer = 0; layer < (s.lean ? 1 : 2); layer++) {
        const way = layer ? -1 : 1;
        const ox = ((((t * 26 * way) % 210) + 210) % 210) * u;
        const oy = (((Math.sin(t * 0.9 + layer * 2) * 14 + 210) % 210)) * u;
        ctx.globalAlpha = k * (layer ? 0.16 : 0.24);
        for (let y = oy - side; y < s.y + 20 * u; y += side) for (let x = ox - side; x < s.w + 20; x += side) ctx.drawImage(net, x, y, side, side);
      }
      ctx.restore();
    }

    /** The water on the plate, its rings, and the mirror of what stands above it. */
    function water(t: number, lift: number): void {
      const k = easeOut(clamp01((t - 0.2) / 0.35));
      if (k <= 0) return;
      const rx = POOL * u * k;
      const ry = rx * FLAT;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(s.x, pool, rx, ry, 0, 0, TAU);
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#0f4a9c';
      ctx.fill();
      ctx.lineWidth = 3 * u;
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#bde3ff';
      ctx.stroke();
      ctx.clip();
      const size = REST * u;
      if (t < OPEN) {
        ctx.save();
        ctx.globalAlpha = 0.32;
        ctx.translate(s.x, pool + 4 * u);
        ctx.scale(1, -0.5);
        ctx.drawImage(glass, -size / 2, -size + 18 * u + lift * -1, size, size);
        ctx.restore();
      }
      // still clipped: a ring runs to the edge of the water and no further
      ctx.strokeStyle = '#dff2ff';
      for (const w of waves) {
        const q = (t - w.at) / (0.5 + w.big * 0.5);
        if (q <= 0 || q >= 1) continue;
        ctx.globalAlpha = (1 - q) * 0.8;
        ctx.lineWidth = (3.2 - 2.4 * q) * u;
        ctx.beginPath();
        const r = (12 + 122 * w.big * easeOut(q)) * u;
        ctx.ellipse(w.x, w.y, r, r * FLAT, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    function stone(t: number, y: number): void {
      const size = REST * u;
      const turned = easeInOut(clamp01((t - DROP) / 0.27));
      const line = -size / 2 + size * turned;
      if (turned < 1) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(s.x - size, y + line, size * 2, size * 2);
        ctx.clip();
        s.shell.whole(1, 0, y - s.y);
        ctx.restore();
      }
      if (turned > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(s.x - size, y - size, size * 2, size + line);
        ctx.clip();
        // what is inside turns, seen through the glass
        fx.glow(s.x, y, size * 0.52, '#3f9dff', 0.5 * turned);
        ctx.drawImage(glass, s.x - size / 2, y - size / 2, size, size);
        const seen = clamp01((t - 0.36) / 0.2);
        if (seen > 0) {
          const flat = Math.cos((t - OPEN) * 7.5);
          const k = 138 * u;
          ctx.translate(s.x, y);
          ctx.scale(Math.sign(flat) * Math.max(0.1, Math.abs(flat)), 1);
          ctx.globalAlpha = 0.92 * seen;
          ctx.drawImage(shade.white, -k / 2, -k / 2, k, k);
          ctx.globalAlpha = 0.45 * seen;
          ctx.drawImage(shade.rim, -k / 2, -k / 2, k, k);
        }
        ctx.restore();
        if (turned < 1) {
          // the water line running down the stone
          fx.glow(s.x, y + line, size * 0.46 * Math.sqrt(Math.max(0.05, 1 - Math.pow((line * 2) / size, 2))), '#ffffff', 0.85, 0.07);
        }
      }
    }

    function drops(t: number): void {
      const q = t - OPEN;
      if (q < 0) return;
      for (const d of hung) {
        const out = easeOut(clamp01(q / 0.13));
        const fall = Math.max(0, q - 0.13 - HANG - d.wait);
        const x = home.x + d.x * out * u;
        const y = home.y + (d.y * out + 900 * fall * fall) * u;
        const floor = pool + (d.y / 142) * 19 * u;
        if (y > floor) {
          if (!d.fell) {
            d.fell = true;
            waves.push({ x, y: floor, at: t, big: 0.22 });
          }
          continue;
        }
        const size = d.size * u * (0.4 + 0.6 * out);
        // round while it hangs, long when it falls
        const long = 1 + Math.min(0.5, fall * 2);
        ctx.save();
        ctx.translate(x, y);
        if (!fall) ctx.rotate(Math.atan2(d.y, d.x) + Math.PI / 2 + 0 * q);
        ctx.scale(1 / Math.sqrt(long), long * (fall ? 1 : 0.86));
        if (drop) ctx.drawImage(drop, -size / 2, -size / 2, size, size);
        else fx.glow(0, 0, size * 0.4, '#bde3ff', 0.9);
        ctx.restore();
      }
    }

    return {
      frame(t, dt) {
        if (!begun) {
          begun = true;
          s.camera(0);
        }
        const wet = clamp01((t - 0.16) / 0.4);
        s.dim(0.46 * wet);
        s.camera(sink * easeInOut(clamp01((t - 0.3) / 0.9)));
        wall(t, wet);
        fx.glow(s.x, s.y, 250 * u, '#3f9dff', 0.3 * wet);
        water(t, 0);
        const lift = 40 * easeInOut(clamp01((t - RISE) / 0.5)) + (t > RISE && t < OPEN ? Math.sin((t - RISE) * 6) * 3 : 0);
        s.plinth(clamp01((t - OPEN + 0.12) / 0.26));
        if (t < OPEN) {
          stone(t, s.y - lift * u);
          if (t < DROP) {
            const k = t / DROP;
            const size = 46 * u;
            const y = s.y - 100 * u - (1 - k * k) * 210 * u;
            if (drop) ctx.drawImage(drop, s.x - size / 2 - 4 * u, y - size, size, size * 1.15);
            else fx.glow(s.x, y - size / 2, size * 0.4, '#bde3ff', 1);
          }
        } else {
          const k = clamp01((t - OPEN) / 0.24);
          const size = home.size * (0.74 + 0.26 * easeOut(k) + 0.05 * Math.sin(k * Math.PI));
          s.skin.draw(home.x, home.y, size, t);
          drops(t);
        }
        if (!hit && t >= DROP) {
          hit = true;
          waves.push({ x: s.x, y: pool, at: t + 0.05, big: 1.1 }, { x: s.x, y: pool, at: t + 0.17, big: 0.9 }, { x: s.x, y: pool, at: t + 0.42, big: 0.8 });
          if (!ended) {
            s.sound('skinRare');
            s.buzz(10);
            for (let i = 0; i < 12; i++) {
              const a = -Math.PI * (0.12 + 0.76 * (i / 11));
              fx.emit({ kind: 'spark', x: s.x, y: s.y - 98 * u, vx: Math.cos(a) * 170 * u, vy: Math.sin(a) * (150 + Math.random() * 90) * u, g: 700 * u, color: i % 2 ? '#bde3ff' : '#3f9dff', size: (4 + Math.random() * 4) * u, life: 0.5 });
            }
          }
        }
        if (!opened && t >= OPEN) {
          opened = true;
          if (!ended) {
            s.buzz(18);
            fx.ring(home.x, home.y, 70 * u, 190 * u, 0.5, '#bde3ff', 5 * u);
            fx.burst(home.x, home.y, 14, ['#bde3ff', '#ffffff'], 260 * u, 'star');
          }
        }
        // the plate stays wet: now and then a ring runs out from under the plinth
        if (ended || t > 2) {
          const n = Math.floor(t / 1.7);
          if (!waves.some((w) => w.at === n * 1.7)) {
            while (waves.length > 6) waves.shift();
            waves.push({ x: s.x, y: pool, at: n * 1.7, big: 0.95 });
          }
        }
        fx.frame(dt);
      },
      finish() {
        ended = true;
        for (const d of hung) d.fell = true;
        fx.clear();
      },
      dispose: () => fx.clear(),
    };
  },
};
export default scene;
