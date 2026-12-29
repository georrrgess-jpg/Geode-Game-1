/** Rare, "Tide pool": one drop turns the stone to river glass, it rises from its own mirror, and opens into drops that hang. */
import { hash, TAU } from '../../render/fxMath';
import { createFx } from '../fx';
import { load, skinPic } from '../uiArt';
import { canvas, insets, REST } from './_shell';
import type { SceneStage, VaultScene } from './types';

const DROP = 0.17;
const RISE = 0.5;
/** The sound begins with the drop: its four notes are 1.1 s later. */
const OPEN = DROP + 1.1;
const HANG = 0.12;
const DROPS = 14;
const SHARDS = 16;
/** Half the picture of the basin, and the open water in it, in design px. It ends above the words, and in the wide layout above the edge of the screen. */
const POOL = 160;
const OPEN_WATER = 124;
const FLAT = 0.2;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOut = (k: number): number => 1 - Math.pow(1 - k, 3);
const easeInOut = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

/** Everything wet is on one sheet, made by art/scene_front.py: x, y, width and height of each part. */
const SHEET = 'scene/rare_pool';
type Part = readonly [number, number, number, number];
const BASIN: Part = [0, 0, 640, 256];
const NET: Part = [0, 256, 256, 256];
const CROWN: Part = [256, 256, 256, 160];
const FALLING: Part = [272, 416, 96, 96];
const HANGING: readonly Part[] = [[400, 416, 96, 96], [528, 416, 96, 96], FALLING];

/** The glass, made by the same script: what is seen through it, what shines on its front, and six shards. */
const GLASS = 'scene/rare_glass';
const PANE = 480;
const SHARD = 160;

/** The still of the skin as it is seen in blue glass: its own colours, cooled, with a pale edge to stand out by. */
const sunk = (id: string): HTMLCanvasElement => canvas(320, 320, (c) => {
  const pic = load(skinPic(id));
  if (!pic.complete || !pic.naturalWidth) return;
  const tinted = (blend: GlobalCompositeOperation, color: string): HTMLCanvasElement => canvas(320, 320, (g) => {
    g.drawImage(pic, 18, 18, 284, 284);
    g.globalCompositeOperation = blend;
    g.fillStyle = color;
    g.fillRect(0, 0, 320, 320);
  });
  const edge = tinted('source-in', '#cfeeff');
  for (let i = 0; i < 12; i++) c.drawImage(edge, Math.cos((i / 12) * TAU) * 4, Math.sin((i / 12) * TAU) * 4);
  c.drawImage(tinted('source-atop', 'rgba(38,120,235,.18)'), 0, 0);
});

/** A ring of light on water: both its edges run out softly. */
const halo = (): HTMLCanvasElement => canvas(256, 256, (c) => {
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, alpha] of [[0, 0], [0.6, 0], [0.76, 0.2], [0.85, 1], [0.91, 0.3], [1, 0]] as const) g.addColorStop(at, `rgba(205,240,255,${alpha})`);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
});

const scene: VaultScene = {
  rarity: 'RARE',
  seconds: OPEN + 0.5,
  skinAt: OPEN,
  assets: [GLASS, SHEET],
  build(s: SceneStage) {
    const { ctx, u, home } = s;
    const fx = createFx(ctx);
    fx.warm(['#140702', '#3f9dff', '#bde3ff', '#ffffff', '#0c2f72']);
    const sheet = s.sprite(SHEET);
    const ring = halo();
    /** One part of the sheet; false when the picture could not be had. */
    const put = (part: Part, x: number, y: number, w: number, h: number): boolean => {
      if (sheet) ctx.drawImage(sheet, part[0], part[1], part[2], part[3], x, y, w, h);
      return !!sheet;
    };
    const inside = sunk(s.skin.id);
    const sheetOfGlass = s.sprite(GLASS);
    /** The glass from behind (0) or its front (1); without its picture a plain blue light. */
    const pane = (side: 0 | 1, x: number, y: number, size: number): void => {
      if (sheetOfGlass) ctx.drawImage(sheetOfGlass, side * PANE, 0, PANE, PANE, x - size / 2, y - size / 2, size, size);
      else if (!side) fx.glow(x, y, size * 0.46, '#3f9dff', 1);
    };
    // where each shard lies in the glass, and how it flies when that breaks
    const broken = Array.from({ length: SHARDS }, (_, i) => {
      const a = (i / SHARDS) * TAU + (hash(i * 3.7 + 1) - 0.5) * 0.35;
      const r = i % 3 ? 62 + hash(i * 5.3) * 26 : 26 + hash(i * 5.3) * 20;
      const fast = (i % 3 ? 250 : 430) + hash(i * 9.1 + 3) * 220;
      return {
        x: Math.cos(a) * r, y: Math.sin(a) * r, vx: Math.cos(a) * fast, vy: Math.sin(a) * fast - 150,
        turn: hash(i * 2.3) * TAU, spin: (hash(i * 4.9 + 2) - 0.5) * 13, flip: 5 + hash(i * 6.1) * 7, size: 27 + hash(i * 8.3 + 5) * 26,
      };
    });
    // where each drop hangs: two loose rings about the glass, and how it falls from there
    const hung = Array.from({ length: DROPS }, (_, i) => {
      const a = (i / DROPS) * TAU + (hash(i * 7.31 + 2) - 0.5) * 0.2;
      const r = (i % 2 ? 122 : 88) + hash(i * 7.31 + 4) * 20;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.94, size: 20 + hash(i * 7.31 + 6) * 24, wait: hash(i * 7.31 + 8) * 0.07, fell: false };
    });
    const pool = s.ground + 2 * u;
    const waves: Array<{ x: number; y: number; at: number; big: number }> = [];
    /** Water thrown up: over the stone, and small where a drop falls into the pool. */
    const splashes: Array<{ x: number; y: number; at: number; wide: number }> = [];
    // a low screen has no room for the plate to sink towards the words or the edge
    const sink = s.h > 620 ? 12 * u : 0;
    let begun = false;
    let hit = false;
    let opened = false;
    let ended = false;

    /** Two copies of the light beside water drift over a field, one each way. */
    function drift(t: number, side: number, flat: number, alpha: number, left: number, top: number, right: number, bottom: number): void {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      for (let layer = 0; layer < (s.lean ? 1 : 2); layer++) {
        const at = (v: number): number => ((v % side) + side) % side;
        const x0 = left - side + at((layer ? -1 : 1) * t * side * 0.11 + layer * side * 0.37);
        const y0 = top + (at(Math.sin(t * 0.9 + layer * 2) * side * 0.07 + layer * side * 0.53) - side) * flat;
        for (let y = y0; y < bottom; y += side * flat) for (let x = x0; x < right; x += side) put(NET, x, y, side, side * flat);
      }
    }

    function wall(t: number, k: number): void {
      if (k <= 0) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-20, -40 * u, s.w + 40, s.y + 45 * u);
      ctx.clip();
      drift(t, 230 * u, 1, 0.2 * k, -20, -40 * u, s.w + 20, s.y + 5 * u);
      ctx.restore();
    }

    /** The basin about the plate, its rings, and the mirror of what stands above it. */
    function water(t: number): void {
      const k = easeOut(clamp01((t - 0.2) / 0.35));
      if (k <= 0) return;
      const rx = POOL * u * (0.6 + 0.4 * k);
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.6);
      if (!put(BASIN, s.x - rx, pool - rx * 0.4, rx * 2, rx * 0.8)) fx.glow(s.x, pool, rx, '#0c2f72', 0.9 * k, FLAT);
      const open = OPEN_WATER * (rx / POOL);
      const top = pool - 3 * u;
      ctx.beginPath();
      ctx.ellipse(s.x, top, open, open * 0.18, 0, 0, TAU);
      ctx.clip();
      const size = REST * u;
      if (t < OPEN) {
        ctx.save();
        ctx.globalAlpha = 0.3 * k;
        ctx.translate(s.x, pool + 4 * u);
        ctx.scale(1, -0.5);
        pane(0, 0, 18 * u - size / 2, size);
        ctx.restore();
      }
      drift(t * 1.6, 120 * u, FLAT, 0.1 * k, s.x - open, top - open * 0.18, s.x + open, top + open * 0.18);
      // still clipped: a ring runs to the edge of the water and no further
      for (const w of waves) {
        const q = (t - w.at) / (0.5 + w.big * 0.5);
        if (q <= 0 || q >= 1) continue;
        ctx.globalAlpha = (1 - q) * 0.6;
        const r = (14 + 128 * w.big * easeOut(q)) * u;
        ctx.drawImage(ring, w.x - r, w.y - r * FLAT, r * 2, r * 2 * FLAT);
      }
      ctx.restore();
    }

    function crowns(t: number): void {
      for (const c of splashes) {
        const q = (t - c.at) / 0.34;
        if (q < 0 || q >= 1) continue;
        const up = easeOut(clamp01(q / 0.45));
        const w = c.wide * (0.62 + 0.38 * easeOut(q)) * u;
        // it stands up from its foot, and sinks back into it
        const h = w * 0.625 * (0.25 + 0.75 * up) * (1 - 0.35 * clamp01((q - 0.5) / 0.5));
        ctx.globalAlpha = 1 - clamp01((q - 0.55) / 0.45);
        put(CROWN, c.x - w / 2, c.y - h * 0.8, w, h);
      }
      ctx.globalAlpha = 1;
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
        fx.glow(s.x, y, size * 0.56, '#3f9dff', 0.5 * turned);
        pane(0, s.x, y, size);
        // what it holds turns between the two sides of the glass, with a light of its own behind it
        const seen = clamp01((t - 0.34) / 0.24);
        if (seen > 0) {
          const flat = Math.cos((t - OPEN) * 7.5);
          const k = 150 * u;
          fx.glow(s.x, y, 74 * u, '#bde3ff', (0.45 + 0.4 * clamp01((t - OPEN + 0.35) / 0.35)) * seen);
          ctx.save();
          ctx.translate(s.x, y);
          ctx.scale(Math.sign(flat) * Math.max(0.12, Math.abs(flat)), 1);
          ctx.globalAlpha = seen;
          ctx.drawImage(inside, -k / 2, -k / 2, k, k);
          ctx.restore();
        }
        pane(1, s.x, y, size);
        ctx.restore();
        if (turned < 1) {
          // the water line running down the stone
          fx.glow(s.x, y + line, size * 0.46 * Math.sqrt(Math.max(0.05, 1 - Math.pow((line * 2) / size, 2))), '#ffffff', 0.85, 0.07);
        }
      }
    }

    // the buttons stand below this line: nothing of the glass is left there
    const clear = s.h - 96 - insets(s.dom).b;
    /** The glass flies apart: every shard turns, catches the light when it lies flat, and falls. What goes up comes down behind the skin. */
    function shards(t: number, behind: boolean): void {
      const q = t - OPEN;
      if (q < 0 || q > 0.8 || !sheetOfGlass) return;
      const from = s.y - 40 * u;
      for (const [i, p] of broken.entries()) {
        if (behind !== (p.y < 0 && Math.abs(p.x) < 62)) continue;
        const slow = (1 - Math.exp(-2.6 * q)) / 2.6;
        const flat = Math.cos(q * p.flip);
        const size = p.size * u * (1 + 0.25 * q);
        const x = s.x + (p.x + p.vx * slow) * u;
        const y = from + (p.y + p.vy * slow + 620 * q * q) * u;
        const seen = clamp01((0.8 - q) / 0.25) * clamp01((clear - y - size / 2) / (80 * u));
        if (seen <= 0) continue;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.turn + p.spin * q);
        ctx.scale(1, Math.max(0.14, Math.abs(flat)));
        ctx.globalAlpha = seen;
        ctx.drawImage(sheetOfGlass, (i % 6) * SHARD, PANE, SHARD, SHARD, -size / 2, -size / 2, size, size);
        ctx.restore();
        if (Math.abs(flat) > 0.985) fx.glow(x, y, size * 0.4, '#ffffff', 0.7 * seen);
      }
    }

    function drops(t: number): void {
      const q = t - OPEN;
      if (q < 0) return;
      for (const [i, d] of hung.entries()) {
        const out = easeOut(clamp01(q / 0.13));
        const fall = Math.max(0, q - 0.13 - HANG - d.wait);
        const x = home.x + d.x * out * u;
        const y = home.y + (d.y * out + 900 * fall * fall) * u;
        const floor = pool + (d.y / 142) * 19 * u;
        if (y > floor) {
          if (!d.fell) {
            d.fell = true;
            waves.push({ x, y: floor, at: t, big: 0.22 });
            if (i % 2) splashes.push({ x, y: floor, at: t, wide: 40 });
          }
          continue;
        }
        const size = d.size * u * (0.4 + 0.6 * out);
        // round while it hangs, long when it falls
        const long = 1 + Math.min(0.5, fall * 2);
        ctx.save();
        ctx.translate(x, y);
        if (!fall) ctx.rotate(Math.atan2(d.y, d.x) + Math.PI / 2);
        ctx.scale(1 / Math.sqrt(long), long * (fall ? 1 : 0.86));
        if (!put(fall ? FALLING : HANGING[i % 3]!, -size / 2, -size / 2, size, size)) fx.glow(0, 0, size * 0.4, '#bde3ff', 0.9);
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
        s.dim(0.46 * wet - 0.32 * clamp01((t - OPEN) / 0.5));
        s.camera(sink * easeInOut(clamp01((t - 0.3) / 0.9)));
        wall(t, wet);
        // smaller once the hall shines behind the skin
        fx.glow(s.x, s.y, (215 - 85 * clamp01((t - OPEN + 0.1) / 0.2)) * u, '#3f9dff', 0.3 * wet);
        water(t);
        const lift = 40 * easeInOut(clamp01((t - RISE) / 0.5)) + (t > RISE && t < OPEN ? Math.sin((t - RISE) * 6) * 3 : 0);
        s.plinth(clamp01((t - OPEN + 0.12) / 0.26));
        if (t < OPEN) {
          stone(t, s.y - lift * u);
          if (t < DROP) {
            const k = t / DROP;
            const size = 46 * u;
            const y = s.y - 100 * u - (1 - k * k) * 210 * u;
            if (!put(FALLING, s.x - size / 2 - 4 * u, y - size, size, size * 1.15)) fx.glow(s.x, y - size / 2, size * 0.4, '#bde3ff', 1);
          }
        } else {
          const k = clamp01((t - OPEN) / 0.24);
          const size = home.size * (0.74 + 0.26 * easeOut(k) + 0.05 * Math.sin(k * Math.PI));
          shards(t, true);
          s.skin.draw(home.x, home.y, size, t);
          drops(t);
          shards(t, false);
        }
        crowns(t);
        const wide = (t - OPEN) / 0.5;
        if (!ended && wide > 0 && wide < 1) {
          // a ring of light runs out from what was inside
          const r = (80 + 130 * easeOut(wide)) * u;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = (1 - wide) * 0.8;
          ctx.drawImage(ring, home.x - r, home.y - r, r * 2, r * 2);
          ctx.restore();
        }
        if (!hit && t >= DROP) {
          hit = true;
          waves.push({ x: s.x, y: pool, at: t + 0.05, big: 1.1 }, { x: s.x, y: pool, at: t + 0.17, big: 0.9 }, { x: s.x, y: pool, at: t + 0.42, big: 0.8 });
          if (!ended) {
            splashes.push({ x: s.x - 4 * u, y: s.y - 90 * u, at: t, wide: 150 });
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
        splashes.length = 0;
        fx.clear();
      },
      dispose: () => fx.clear(),
    };
  },
};
export default scene;
