/**
 * The copies of the two rarest, each with a short form of its own.
 * Celestial: the night opens, the new skin circles the old one, and its orbit closes until they are one.
 * Primordial: everything goes dark, living gold grows out of the corners of the room into the stone, and the skin rises
 * out of the molten light. It is the longer and the heavier of the two.
 */
import { silhouette } from '../cosmos';
import { createFx, perSecond } from '../fx';
import { sprite } from '../../render/sprites';
import { hump, out, plate, put, seg, smooth, starBar, thud, type CopyStage, type Ctx } from './_props';
import { CUE } from './roll';
import type { VaultScene } from './types';

// ------------------------------------------------------------------ Celestial
const NIGHT = ['#4fb4ff', '#f2fbff', '#9ff0ff', '#ff9ed0', '#fff27a'] as const;
/** The rings: how large they are at the end, how far they lean, how they stand, when they come and how fast they turn. */
const RINGS = [
  { r: 0.66, lean: 0.34, at: -0.32, from: 0.1, turn: 0.9 },
  { r: 0.8, lean: 0.27, at: 0.5, from: 0.2, turn: -0.7 },
  { r: 0.94, lean: 0.4, at: 1.35, from: 0.8, turn: 0.55 },
] as const;

export const celestialCopy: VaultScene = {
  rarity: 'CELESTIAL',
  seconds: 3,
  skinAt: 0.2,
  assets: ['vault/orrery'],
  build(stage) {
    const s = stage as CopyStage;
    const { ctx, u, w } = s;
    // the two meet smaller than a new one is won, for both are painted at once; then the one grows to its full size
    const [small, full] = [286 * u, s.home];
    const home = { x: full.x, y: s.y - 71 * u, size: small };
    const [blue, pale, second] = NIGHT;
    const MEET = 1.85;
    const fx = createFx(ctx);
    fx.warm([...NIGHT, '#ffffff', '#ffd23f'], [12]);
    const shape = silhouette(s.skin.id, blue, pale);
    const trail = perSecond(46);
    let met = false;
    let begun = false;
    let ended = false;

    /** Half of the rings: what lies behind the skin, or what passes before it. */
    const rings = (t: number, front: boolean): void => {
      const ring = sprite('vault/orrery');
      if (!ring) return;
      const close = smooth(seg(t, 0.15, MEET));
      const kick = thud(t, MEET, 0.5);
      RINGS.forEach((o, i) => {
        const r = 210 * u * o.r * (1 + 1.15 * (1 - close) + 0.13 * kick);
        ctx.save();
        ctx.globalAlpha = seg(t, o.from, o.from + 0.35) * (0.72 + 0.28 * kick);
        ctx.translate(home.x, home.y);
        ctx.rotate(o.at + (1 - close) * 1.1 * (i % 2 ? -1 : 1));
        ctx.scale(1, o.lean + 0.14 * (1 - close));
        ctx.beginPath();
        ctx.rect(-r * 1.1, front ? 0 : -r * 1.1, r * 2.2, r * 1.1);
        ctx.clip();
        ctx.rotate(t * o.turn + close * close * 5 * Math.sign(o.turn));
        ctx.drawImage(ring, -r, -r, r * 2, r * 2);
        ctx.restore();
      });
    };
    /** The new one on its orbit: `near` runs from -1 (behind) to 1 (before). */
    const comet = (t: number): { x: number; y: number; near: number; size: number } => {
      const k = seg(t, 0.15, MEET);
      const close = smooth(k);
      const a = -2.5 + k * k * 9.2 + k * 2.2;
      const r = 283 * u * (1 - close) * Math.min(1, w / (441 * u));
      const near = Math.sin(a) * (1 - close);
      return { x: home.x + Math.cos(a) * r, y: home.y + Math.sin(a) * r * 0.42 - (1 - close) * 40 * u, near, size: 210 * u * (0.5 + 0.12 * near) + (home.size - 105 * u) * close };
    };
    const drawComet = (t: number): void => {
      const c = comet(t);
      const a = seg(t, 0.2, 0.42);
      fx.glow(c.x, c.y, c.size * 0.58, blue, 0.75 * a);
      put(ctx, shape.rim, c.x, c.y, c.size, c.size, a);
      put(ctx, shape.white, c.x, c.y, c.size, c.size, a * 0.9);
    };

    return {
      frame(clock, dt) {
        const t = ended ? Math.max(clock, 3) : clock;
        const since = t - MEET;
        if (!begun) {
          begun = true;
          if (!ended) {
            s.sound(CUE.CELESTIAL);
            s.buzz(10);
            fx.burst(s.x, s.y, 26, [blue, pale, second], 340 * u, 'star');
          }
        }
        // the observatory has a sky of its own: it only darkens until the two are one
        s.dim(0.58 * seg(t, 0, 0.3) - 0.48 * smooth(seg(since, 0.1, 0.9)));
        s.camera(0, 1 + 0.06 * smooth(seg(t, 0.4, MEET)) - 0.06 * smooth(seg(since, 0.1, 0.8)) + 0.035 * thud(t, MEET, 0.3));
        const lit = seg(since, -0.25, 0.1);
        fx.glow(home.x, home.y, 170 * u, blue, 0.6 * seg(t, 0.1, 0.5) * (1 - seg(since, -0.5, -0.25))); // the rays take over from it
        if (lit > 0) fx.rays({ x: home.x, y: home.y, r: 222 * u, color: second, alpha: 0.4, speed: 0.2, n: 12 }, lit * (1 + 0.9 * thud(t, MEET, 0.5)));
        s.plinth(seg(t, 0.02, 0.26));
        if (t < 0.55) s.shell.pieces.forEach((p, i) => s.shell.piece(i, p.x * out(seg(t, 0, 0.5)) * 1.9 * u, (p.y * t * 2.6 + 560 * t * t) * u, (i % 2 ? 1 : -1) * t * 3, 1, seg(0.55 - t, 0, 0.22)));

        rings(t, false);
        const flies = t > 0.2 && since < 0;
        const near = flies && comet(t).near > 0;
        if (flies && !near) drawComet(t);
        const grown = smooth(seg(since, 0.4, 1));
        home.y = s.y - 71 * u + (full.y - s.y + 71 * u) * grown;
        home.size = small + (full.size - small) * grown;
        const size = home.size * (0.76 + 0.24 * out(seg(t, 0, 0.6)) + 0.13 * hump(t, MEET, MEET + 0.34));
        ctx.globalAlpha = seg(t, 0, 0.12);
        s.skin.draw(home.x, home.y, size, t);
        const hot = since < 0 ? smooth(seg(t, MEET - 0.5, MEET)) * 0.8 : 1 - seg(since, 0, 0.5);
        put(ctx, shape.white, home.x, home.y, size, size, hot * 0.95);
        if (near) drawComet(t);
        rings(t, true);
        if (flies && !s.lean) {
          const c = comet(t);
          trail(dt, () => fx.emit({ kind: 'spark', x: c.x + (Math.random() - 0.5) * c.size * 0.4, y: c.y + (Math.random() - 0.5) * c.size * 0.4, color: Math.random() < 0.5 ? second : pale, size: (4 + Math.random() * 5) * u, life: 0.55 }));
        }
        if (!met && since >= 0) {
          met = true;
          if (!ended) {
            s.sound('starLand');
            s.buzz([30, 30, 60]);
            fx.ring(home.x, home.y, 60 * u, 280 * u, 0.6, pale, 10 * u);
            fx.burst(home.x, home.y, s.lean ? 24 : 54, [...NIGHT], 500 * u, 'star');
          }
        }
        ctx.globalAlpha = 1;
        starBar(s, smooth(seg(since, 0.1, 0.7)), seg(t, 0.4, 0.6) * (1 - seg(t, 2.76, 3)), blue);
        fx.frame(dt);
      },
      finish() {
        ended = met = true;
        fx.clear();
      },
      dispose: () => fx.clear(),
    };
  },
};

// ------------------------------------------------------------------ Primordial
const [EMBER, HOT, GOLD] = ['#ff4a1c', '#fff4c8', '#ffc53f'];
const VEIN = 'scene/primordial_vein';

export const primordialCopy: VaultScene = {
  rarity: 'PRIMORDIAL',
  seconds: 4.5,
  skinAt: 2.2,
  assets: [VEIN],
  build(stage) {
    const s = stage as CopyStage;
    const { ctx, u, w, h } = s;
    // a little smaller than a new one: at the landing the metal, the skin, the rays and the veins are all painted at once
    const home = { x: s.home.x, y: s.y - 34 * u, size: 244 * u };
    // two heartbeats, as its score has them; the gold reaches the stone, the skin comes up, and stands
    const [B1, B2, BREAK, UP, LAND] = [0.35, 1.15, 1.85, 2.05, 3.05];
    const fx = createFx(ctx);
    fx.warm([EMBER, HOT, GOLD, '#ffffff', '#140702'], [12], true);
    const shape = silhouette(s.skin.id, GOLD, HOT);
    const fumes = perSecond(26);
    // the painted vein is white: it is cast in gold once, as soon as it is here
    let cast = false;
    let gold: Ctx | null = null;
    const veins = plate(512, 512, (g) => (gold = g));
    const pour = (): void => {
      const art = cast ? null : sprite(VEIN);
      const g = gold as Ctx | null;
      if (!art || !g) return;
      cast = true;
      g.drawImage(art, 0, 0, 512, 512);
      g.globalCompositeOperation = 'source-in';
      const heat = g.createRadialGradient(20, 492, 0, 20, 492, 640);
      heat.addColorStop(0, '#ff7a1c');
      heat.addColorStop(0.4, '#ffa632');
      heat.addColorStop(1, '#ffe9a0');
      g.fillStyle = heat;
      g.fillRect(0, 0, 512, 512);
    };
    pour();
    /** From every corner of the room towards the stone. */
    const corners = [[0, h], [w, h], [0, 0], [w, 0]].map(([x, y]) => {
      const [dx, dy] = [home.x - x!, home.y - y!];
      // the painted vein runs along its own diagonal, up and to the right
      return { x: x!, y: y!, angle: Math.atan2(dy, dx) + Math.PI / 4, size: Math.hypot(dx, dy) * 0.86 };
    });
    // full grown they are one still picture, so the room full of light costs one screen and not four
    let still = false;
    let onStill: Ctx | null = null;
    const grown = plate(Math.ceil(w), Math.ceil(h), (g) => (onStill = g));
    const drawVeins = (grow: number, alpha: number): void => {
      if (!cast || !veins || alpha <= 0.004 || grow <= 0) return;
      if (grow >= 1 && grown) {
        if (!still && onStill) paintVeins(onStill, 1, 1);
        still = true;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(grown, 0, 0, w, h);
        ctx.restore();
      } else paintVeins(ctx, grow, alpha);
    };
    const paintVeins = (ctx: Ctx, grow: number, alpha: number): void => {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      corners.forEach((c, i) => {
        const g = seg(grow, i * 0.06, 0.82 + i * 0.06);
        if (g <= 0) return;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.angle);
        const wide = 0.2 + 0.8 * out(g);
        ctx.scale(wide, wide);
        ctx.globalAlpha = Math.min(1, alpha * Math.min(1, g * 3));
        ctx.drawImage(veins!, -c.size * 0.03, -c.size * 0.97, c.size, c.size);
        ctx.restore();
      });
      ctx.restore();
    };
    let begun = false;
    let beats = 0;
    let broke = false;
    let landed = false;
    let sealed = false;
    let ended = false;
    const foot = s.ground + 6 * u;

    return {
      frame(clock, dt) {
        const t = ended ? Math.max(clock, 4.5) : clock;
        pour();
        if (!begun) {
          begun = true;
          if (ended) beats = 2;
        }
        const pulse = Math.max(thud(t, B1, 0.5), thud(t, B2, 0.55));
        const slam = thud(t, LAND, 0.45);
        s.dim(0.95 * smooth(seg(t, 0, 0.5)) - 0.13 * seg(t, LAND, LAND + 0.8));
        s.camera(0, 1 + 0.03 * pulse + 0.07 * smooth(seg(t, B2, UP)) + 0.05 * slam - 0.07 * smooth(seg(t, LAND, LAND + 0.8)));

        // the living gold: it leaps on with every beat, and breathes when it has come home
        const grow = 0.4 * out(seg(t, B1, B1 + 0.5)) + 0.6 * out(seg(t, B2, B2 + 0.7));
        const breath = 0.42 + 0.13 * Math.sin((t - LAND) * 2.4);
        drawVeins(grow, t < LAND ? 0.62 + 0.38 * Math.max(pulse, seg(t, BREAK, UP)) : Math.max(breath, slam));

        const open = seg(t, BREAK, BREAK + 0.3);
        fx.glow(home.x, home.y, 200 * u, EMBER, (0.34 * seg(t, B1, B1 + 0.2) + 0.3 * pulse + 0.2 * open) * (1 - seg(t, LAND - 0.35, LAND - 0.1)));
        if (t > LAND - 0.1) fx.rays({ x: home.x, y: home.y, r: 225 * u, color: GOLD, alpha: 0.46, speed: 0.12, n: 12 }, seg(t, LAND - 0.1, LAND + 0.1) * (1 + slam));
        // the column of light out of the pool
        const column = seg(t, BREAK, UP) * (1 - smooth(seg(t, LAND, LAND + 0.6)));
        if (column > 0) fx.beam(home.x, -20 * u, foot, 210 * u, GOLD, 0.75 * column);

        if (t < BREAK) {
          // the stone stands in the dark, and its seam beats
          s.shell.whole(0.25 * seg(t, B1, B2) + 0.75 * pulse + 0.6 * seg(t, B2 + 0.3, BREAK), 0, 0, 1 + 0.035 * pulse, 1 + 0.035 * pulse);
        } else {
          s.plinth(seg(t, BREAK, UP));
          const k = t - BREAK;
          if (k < 0.75) s.shell.pieces.forEach((p, i) => s.shell.piece(i, p.x * out(seg(k, 0, 0.7)) * 2.4 * u, (p.y * k * 3 - 120 * k + 620 * k * k) * u, (i % 2 ? 1 : -1) * k * 2.6, 1, seg(0.75 - k, 0, 0.3)));
        }
        // the pool it comes out of
        const pool = seg(t, BREAK, BREAK + 0.25) * (1 - smooth(seg(t, LAND - 0.4, LAND)));
        fx.glow(home.x, foot, 175 * u, EMBER, pool, 0.3);
        fx.glow(home.x, foot, 120 * u, HOT, pool, 0.2);

        if (t > UP) {
          const k = smooth(seg(t, UP, LAND));
          const size = home.size * (1 + 0.1 * hump(t, LAND, LAND + 0.4));
          const y = home.y + (1 - k) * (foot - home.y + home.size * 0.52);
          ctx.save();
          if (k < 1) {
            ctx.beginPath();
            ctx.rect(home.x - w, -h, w * 2, foot + h);
            ctx.clip();
          }
          const molten = 1 - smooth(seg(t, LAND - 0.25, LAND + 0.55));
          fx.glow(home.x, y, size * 0.47, GOLD, 0.85 * molten);
          if (molten < 1) {
            ctx.globalAlpha = 1;
            s.skin.draw(home.x, y, size, t);
          }
          put(ctx, shape.rim, home.x, y, size, size, 1 - seg(t, LAND - 0.45, LAND - 0.25)); // gone before the skin shows through
          put(ctx, shape.white, home.x, y, size, size, molten * 0.95);
          ctx.restore();
          if (k < 1 && !s.lean) fumes(dt, () => fx.emit({ kind: 'ember', x: home.x + (Math.random() - 0.5) * 130 * u, y: foot, vx: (Math.random() - 0.5) * 90 * u, vy: -(120 + Math.random() * 220) * u, g: 260 * u, color: Math.random() < 0.5 ? GOLD : HOT, size: (4 + Math.random() * 5) * u, life: 0.9 }));
        }
        if (!ended) {
          if (beats < 1 && t >= B1) {
            beats = 1;
            s.sound(CUE.PRIMORDIAL); // its first beat is this one
            s.buzz([60, 90, 35]);
            fx.ring(s.x, s.y, 70 * u, 230 * u, 0.5, EMBER, 6 * u);
          }
          if (beats < 2 && t >= B2) {
            beats = 2;
            s.buzz([60, 90, 35]);
            fx.ring(s.x, s.y, 70 * u, 320 * u, 0.6, GOLD, 9 * u);
          }
          if (!broke && t >= BREAK) {
            broke = true;
            fx.burst(s.x, s.y, s.lean ? 20 : 46, [GOLD, HOT, EMBER], 520 * u, 'star');
          }
          if (!sealed && t >= LAND - 0.16) {
            sealed = true;
            // the score would go on for another nine seconds: it gives way to the seal, which strikes after 0.16 s, and its horns
            s.sound('reelStop');
            s.sound('placeSeal');
          }
          if (!landed && t >= LAND) {
            landed = true;
            s.buzz([50, 30, 90]);
            fx.ring(home.x, home.y, 60 * u, 380 * u, 0.7, HOT, 14 * u);
            fx.ring(home.x, home.y, 40 * u, 250 * u, 0.55, GOLD, 8 * u);
            fx.burst(home.x, home.y, s.lean ? 30 : 70, [GOLD, HOT, EMBER], 620 * u, 'star');
          }
        }
        ctx.globalAlpha = 1;
        starBar(s, smooth(seg(t, LAND + 0.2, LAND + 0.95)), seg(t, LAND, LAND + 0.2) * (1 - seg(t, 4.24, 4.5)), GOLD);
        fx.frame(dt);
      },
      finish() {
        ended = true;
        fx.clear();
      },
      dispose: () => fx.clear(),
    };
  },
};
