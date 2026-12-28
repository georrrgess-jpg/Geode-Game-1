/**
 * First light: the opening of a Primordial. It begins with less: the light goes out and the room breaks.
 * Behind it lies the heart of the mountain, and a black gem that opens in eight hues until they are one.
 * There is no white flash in it: s.light() is never asked for, light is always gold and comes from somewhere.
 * Everything is a function of the time, so holding to hurry, skipping and filming all show the same.
 * It burns the name in on the canvas; at END the letters give way to the stage's own words.
 */
import { easeInCubic, easeInOut, easeOutBack, easeOutCubic } from '../../render/fxMath';
import { hasSprite, tally } from '../../render/sprites';
import { SKIN_MODULES } from '../skins';
import { additive, clamp, hash, lerp, mote, ready, soft, TAU, twinkle, type Ctx } from '../skins/_kit';
import { SKIN_RARITY } from '../types';
import { corner, CORNERS, crackPath, makeShards, shardPath, type Shard } from './_shards';
import { REST } from './_shell';
import { PLATES } from './primordial.meta';
import type { SceneStage, ScenePlayer, VaultScene } from './types';

const SHADES = ['#2a2024', '#1a1114', '#120b0c', '#080404'];
const HUES = ['#ff4a3d', '#ff8a2b', '#ffc93f', '#4be07a', '#2fd8c8', '#3f9dff', '#a66bff', '#ff6fae'];
const GOLD = '#ffc24a';
const PALE = '#ffe9a6';
const EMBER = '#ff6a1c';

/** Seconds from the end of the roll. The sound skinPrimordial is written to the same times, from BEAT_1 on. */
const BEAT_1 = 0.9;
const BEAT_2 = 1.7;
const BREAK = 2.4;
/** Pictures that come late: the room stays dark and its heart goes on beating from HOLD, at the latest until LAST. */
const HOLD = 2.05;
const LAST = 5.2;
const ARRIVE = 6.35;
const OPEN = 6.6;
const EACH = 0.13;
const RUN = 7.6;
/** Everything stands still from here to FORGE. */
const STILL = 7.86;
const FORGE = 8.5;
const FRAME = 9.4;
const NAME = 10.6;
const LETTER = 0.08;
const END = 12;
/** The heart of the light in the gem's picture. */
const HEART: readonly [number, number] = [0.5, 0.47];

/** Reduced motion: these four moments, one after the other. */
const STILLS: ReadonlyArray<readonly [from: number, shown: number]> = [[0, 1.78], [2.4, 5.0], [4.8, 7.58], [7.4, END]];

const span = (t: number, a: number, b: number): number => clamp((t - a) / (b - a), 0, 1);
const smooth = (k: number): number => k * k * (3 - 2 * k);

function sheet(w: number, h: number): [HTMLCanvasElement, Ctx | null] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [tally(c), c.getContext('2d')];
}

type Pic = CanvasImageSource & { width: number; height: number };

/** Where the gate's picture has stone: down to this part of its height, so much of its left and of its right half. */
const STONE = [[0.122, 1, 1], [0.878, 0.5, 0.46], [1, 0.63, 0.66]] as const;
const WHOLE_GATE = [[1, 1, 1]] as const;
/** The box round each plate, as fractions of the gem's picture. */
const boxes = PLATES.map(({ poly }) => {
  const [xs, ys] = [poly.filter((_, i) => i % 2 === 0), poly.filter((_, i) => i % 2 === 1)];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
});

/** "One of 3. 0.1% each open" */
export function primordialLine(): string {
  const many = Object.values(SKIN_MODULES).filter((m) => m.def.rarity === 'PRIMORDIAL').length;
  const odds = `${+(SKIN_RARITY.PRIMORDIAL.odds * 100).toFixed(2)}% each open`;
  return many > 1 ? `One of ${many}. ${odds}` : odds;
}

function build(s: SceneStage): ScenePlayer {
  const { ctx: c, w, h, u } = s;
  const get = (name: string): Pic | null => s.sprite(name) as Pic | null;
  // asked for again until they have come: on a slow line that is after the scene was built
  let cave: Pic | null = null;
  let gates: Pic | null = null;
  let turning: Pic | null = null;
  let whole: Pic | null = null;
  let plates: Pic | null = null;
  let crack: Pic | null = null;
  let gilt: Pic | null = null;

  const [cx, cy] = [s.x, s.y];
  const far = Math.hypot(w, h);
  const gemSize = Math.min(390 * u, w * 1.02, (h - cy) / 0.47);
  const [homeX, skinY, skinSize] = [s.home.x, s.home.y, s.home.size];
  const hues = s.skin.module.hues?.length === 8 ? s.skin.module.hues : HUES;
  /** A slow phone gets fewer. The stage may only find out while the scene runs. */
  const few = (): number => (s.lean ? 0.42 : 1);
  const shards = makeShards(w, h, cx / w, cy / h, u);
  // drawn from the far ones to the near ones
  const order = shards.map((_, i) => i).sort((a, b) => shards[a]!.depth - shards[b]!.depth);

  // ---------------------------------------------------------------- made once
  // The canvases are made here, at once. The dear ones are painted one a frame while the room lies dark, so no frame waits.
  const jobs: Array<() => void> = [];
  // every dot of light the scene uses, so none is made while it runs
  for (const color of [...hues, GOLD, PALE, EMBER, '#ffffff', '#000000', '#120a08', '#ff4a1c', '#ffb14a', '#ff9a3a', '#ff8a2b', '#ff7a1c']) soft(c, -99, -99, 1, color, 0.01);

  const [veins, vg] = sheet(512, 512);
  const paintVeins = (): void => {
    if (!vg || !crack) return;
    vg.drawImage(crack, 0, 0, 512, 512);
    vg.globalCompositeOperation = 'source-in';
    const g = vg.createRadialGradient(20, 492, 0, 20, 492, 640);
    g.addColorStop(0, '#ffdc8c');
    g.addColorStop(0.25, '#ffa632');
    g.addColorStop(0.7, '#ff5a1c');
    g.addColorStop(1, '#e02a10');
    vg.fillStyle = g;
    vg.fillRect(0, 0, 512, 512);
  };
  /** A vein that grows from (x, y): `turn` in quarter turns, `grow` 0 to 1. */
  const vein = (x: number, y: number, size: number, quarter: number, flip: boolean, grow: number, alpha: number): void => {
    if (!crack || !(alpha > 0.004) || !(grow > 0)) return;
    c.save();
    c.translate(x, y);
    c.rotate((quarter * Math.PI) / 2);
    if (flip) c.transform(0, -1, -1, 0, 0, 0); // mirrored in its own diagonal, so it still fills the same corner
    // it spreads from its root; a cut at a growing distance would show as an arc through its glow
    const wide = 0.3 + 0.7 * grow;
    c.scale(wide, wide);
    c.globalAlpha = alpha * Math.min(1, grow * 3);
    c.drawImage(veins, -size * 0.03, -size * 0.97, size, size);
    c.restore();
  };

  // the one large canvas: the last picture of the room before it breaks, and later the room after
  const k2 = Math.min(2, 780 / Math.min(w, 780), 1100 / h);
  const [room, rg] = sheet(w * k2, h * k2);
  /** The hall as the stage hangs it: 900 by 960 design px, the geode's place 440 down (opening.css). */
  function hall(g: Ctx): void {
    g.fillStyle = '#1a0e09';
    g.fillRect(0, 0, w, h);
    const wall = get('vault/roll_hall');
    if (wall) {
      const wide = 900 * u;
      const [l, top] = [cx - wide / 2, cy - 440 * u];
      g.drawImage(wall, l, top, wide, 960 * u);
      if (l > 0 || l + wide < w) {
        // wider than the picture: it ends in the dark
        const fade = g.createLinearGradient(l, 0, l + wide, 0);
        fade.addColorStop(0, 'rgba(26,14,9,1)');
        fade.addColorStop(0.22, 'rgba(26,14,9,0)');
        fade.addColorStop(0.78, 'rgba(26,14,9,0)');
        fade.addColorStop(1, 'rgba(26,14,9,1)');
        g.fillStyle = fade;
        g.fillRect(l, 0, wide, h);
      }
      return;
    }
    const old = get('vault/room');
    const z = old ? Math.max(w / old.width, h / old.height) : 0;
    if (old) g.drawImage(old, (w - old.width * z) / 2, (h - old.height * z) / 2, old.width * z, old.height * z);
  }
  /** Nothing yet, the room as it broke, or the room as it is afterwards. */
  let holds: '' | 'before' | 'after' = '';
  function takeRoom(): void {
    if (!rg || holds) return;
    holds = 'before';
    rg.setTransform(k2, 0, 0, k2, 0, 0);
    hall(rg);
    rg.drawImage(c.canvas, 0, 0, w, h); // the dark, the stone and the last glow, just as they stand
    // and the dark the room had when it broke: here once, and not over every plate of every frame
    rg.globalAlpha = 0.16;
    rg.fillStyle = '#0c0402';
    rg.fillRect(0, 0, w, h);
    rg.globalAlpha = 1;
  }
  function scorch(): void {
    if (!rg || holds === 'after') return;
    holds = 'after';
    rg.setTransform(k2, 0, 0, k2, 0, 0);
    hall(rg);
    rg.globalCompositeOperation = 'multiply';
    const g = rg.createRadialGradient(homeX, skinY, 60 * u, homeX, skinY, Math.max(w, h) * 0.72);
    g.addColorStop(0, '#a87860');
    g.addColorStop(0.5, '#4a2c22');
    g.addColorStop(1, '#1a0d0a');
    rg.fillStyle = g;
    rg.fillRect(0, 0, w, h);
    rg.globalCompositeOperation = 'source-over';
  }

  // the seam of the stone in black, and the fire round it
  const mouth = get('vault/roll_restseam');
  const [black, bg] = sheet(mouth ? 420 : 1, mouth ? 420 : 1);
  const [ember, eg] = sheet(mouth ? 420 : 1, mouth ? 420 : 1);
  for (const [g, color] of [[bg, '#040100'], [eg, '#ff5a1c']] as const) {
    if (!g || !mouth) continue;
    g.drawImage(mouth, 0, 0, 420, 420);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, 420, 420);
  }

  // the lid of darkness: clear in the middle, black outside
  const [lid, lg] = sheet(256, 256);
  if (lg) {
    const g = lg.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(6,2,1,0)');
    g.addColorStop(0.3, 'rgba(6,2,1,.12)');
    g.addColorStop(0.62, 'rgba(6,2,1,.8)');
    g.addColorStop(0.86, 'rgba(6,2,1,1)');
    lg.fillStyle = g;
    lg.fillRect(0, 0, 256, 256);
  }
  /** Darkness with a clear middle of radius `r`; `alpha` how dark. */
  function shade(x: number, y: number, r: number, alpha: number): void {
    if (!(alpha > 0.004)) return;
    c.globalAlpha = alpha;
    c.fillStyle = '#060201';
    const [x0, y0, x1, y1] = [Math.floor(x - r), Math.floor(y - r), Math.ceil(x + r), Math.ceil(y + r)];
    c.drawImage(lid, x0, y0, x1 - x0, y1 - y0);
    // while the camera is off the pixel grid the joints would show as hairs of light: they overlap when it is near black
    const o = alpha > 0.85 ? 1 : 0;
    if (y0 > 0) c.fillRect(0, 0, w, y0 + o);
    if (y1 < h) c.fillRect(0, y1 - o, w, h - y1 + o);
    if (x0 > 0) c.fillRect(0, Math.max(0, y0), x0 + o, Math.min(h, y1) - Math.max(0, y0));
    if (x1 < w) c.fillRect(x1 - o, Math.max(0, y0), w - x1 + o, Math.min(h, y1) - Math.max(0, y0));
    c.globalAlpha = 1;
  }

  // the cavern's place on the screen: its fall of light behind the gem
  const [caveW, caveH] = [832, 1280];
  const caveScale = Math.max((h * 1.17) / caveH, (w * 1.06) / caveW);
  const caveAt = (zoom: number, pan: number): [number, number, number, number] => {
    const k = caveScale * zoom;
    return [clamp(cx - caveW * 0.5 * k, w - caveW * k, 0), clamp(cy - caveH * 0.4 * k + pan, h - caveH * k, 0), caveW * k, caveH * k];
  };
  const rest = caveAt(1.3, -20);

  // The cavern in each of the eight lights: one soft-edged part a hue. Neighbours overlap by FEATHER and add up to one,
  // so no edge shows, neither while the next plate is still shut nor when all are open.
  const FEATHER = (12 / 360) * TAU;
  const [LW, LH] = [caveW / 2, caveH / 2];
  const [ox, oy] = [((cx - rest[0]) / rest[2]) * LW, ((cy - rest[1]) / rest[3]) * LH];
  const HALF = TAU / 16 + FEATHER;
  const lit = hues.map((hue, i) => {
    const mid = Math.PI + ((i + 0.5) * TAU) / 8;
    // the part of the picture this light can reach
    let [x0, y0, x1, y1] = [ox, oy, ox, oy];
    for (let n = 0; n <= 16; n++) {
      const a = mid - HALF + (n / 16) * 2 * HALF;
      const [dx, dy] = [Math.cos(a), Math.sin(a)];
      const r = Math.min(dx > 0 ? (LW - ox) / dx : -ox / (dx || -1e-9), dy > 0 ? (LH - oy) / dy : -oy / (dy || -1e-9));
      [x0, x1] = [Math.min(x0, ox + dx * r), Math.max(x1, ox + dx * r)];
      [y0, y1] = [Math.min(y0, oy + dy * r), Math.max(y1, oy + dy * r)];
    }
    [x0, y0] = [Math.floor(x0), Math.floor(y0)];
    const [pw, ph] = [Math.max(1, Math.ceil(x1) - x0), Math.max(1, Math.ceil(y1) - y0)];
    const [face, g] = sheet(pw, ph);
    const paint = (): void => {
      if (!g || !cave) return;
      g.setTransform(1, 0, 0, 1, -x0, -y0);
      g.drawImage(cave, 0, 0, LW, LH);
      g.globalCompositeOperation = 'color-dodge';
      g.fillStyle = '#5c5c5c';
      g.fillRect(x0, y0, pw, ph);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = hue;
      g.fillRect(x0, y0, pw, ph);
      g.globalCompositeOperation = 'destination-in';
      if (typeof g.createConicGradient === 'function') {
        const fan = g.createConicGradient(mid - Math.PI, ox, oy);
        for (const [off, alpha] of [[-1, 0], [-0.6, 0.1], [0, 0.5], [0.6, 0.9], [1, 1]] as const) {
          const wide = (TAU / 16 - off * FEATHER) / TAU;
          fan.addColorStop(0.5 - wide, `rgba(0,0,0,${alpha})`);
          fan.addColorStop(0.5 + wide, `rgba(0,0,0,${alpha})`);
        }
        g.fillStyle = fan;
        g.fillRect(x0, y0, pw, ph);
      } else {
        // an older browser: a long soft blob down the middle of the part
        const [ux, uy] = [Math.cos(mid), Math.sin(mid)];
        const long = Math.hypot(LW, LH) * 0.55;
        const blob = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        blob.addColorStop(0, 'rgba(0,0,0,1)');
        blob.addColorStop(0.45, 'rgba(0,0,0,.8)');
        blob.addColorStop(1, 'rgba(0,0,0,0)');
        g.save();
        g.transform(ux, uy, -uy, ux, ox + ux * long * 0.8, oy + uy * long * 0.8);
        g.scale(long, long * 0.55);
        g.fillStyle = blob;
        g.fillRect(-20, -20, 40, 40);
        g.restore();
      }
      // strongest near the gem, and gone before it ends
      const far2 = (far / rest[2]) * LW;
      const fade = g.createRadialGradient(ox, oy, 20, ox, oy, far2 * 0.78);
      fade.addColorStop(0, 'rgba(0,0,0,1)');
      fade.addColorStop(0.5, 'rgba(0,0,0,.72)');
      fade.addColorStop(1, 'rgba(0,0,0,.12)');
      g.fillStyle = fade;
      g.fillRect(x0, y0, pw, ph);
    };
    return { face, paint, x: x0 / LW, y: y0 / LH, w: pw / LW, h: ph / LH };
  });

  // the fire behind the eight plates in its own hues, and a shaft of light for each
  const [fires, fg] = sheet(1024, 512);
  const [shafts, sg] = sheet(8 * 64, 256);
  const paintFires = (): void => {
    if (!fg || !plates) return;
    fg.drawImage(plates, 0, 0, 1024, 512);
    fg.globalCompositeOperation = 'source-atop';
    PLATES.forEach((p, i) => {
      const [x, y] = [(i % 4) * 256, i > 3 ? 256 : 0];
      const hx = x + ((HEART[0] - p.at[0]) / p.at[2]) * 256;
      const hy = y + ((HEART[1] - p.at[1]) / p.at[2]) * 256;
      const g = fg.createRadialGradient(hx, hy, 0, hx, hy, (0.44 / p.at[2]) * 256);
      g.addColorStop(0, '#fffdf0');
      g.addColorStop(0.3, hues[i]!);
      g.addColorStop(1, hues[i]!);
      fg.save();
      fg.beginPath();
      fg.rect(x, y, 256, 256);
      fg.clip();
      fg.fillStyle = g;
      fg.fillRect(x, y, 256, 256);
      fg.restore();
    });
  };
  if (sg) jobs.push(() => {
    hues.forEach((hue, i) => {
      const g = sg.createLinearGradient(0, 256, 0, 0);
      g.addColorStop(0, `${hue}ff`);
      g.addColorStop(0.45, `${hue}77`);
      g.addColorStop(1, `${hue}00`);
      // narrow at the gem, wide at the wall, soft at both sides
      for (let n = 0; n < 9; n++) {
        const half = 1 - n / 9;
        sg.globalAlpha = 0.16;
        sg.fillStyle = g;
        sg.beginPath();
        sg.moveTo(i * 64 + 32 - 7 * half, 256);
        sg.lineTo(i * 64 + 32 - 31 * half, 0);
        sg.lineTo(i * 64 + 32 + 31 * half, 0);
        sg.lineTo(i * 64 + 32 + 7 * half, 256);
        sg.fill();
      }
    });
  });

  // the far gate: the same stone seen through warm air
  const [mist, mg] = sheet(416, 640);
  const paintMist = (): void => {
    if (!mg || !gates) return;
    mg.drawImage(gates, 0, 0, mist.width, mist.height);
    mg.globalCompositeOperation = 'source-atop';
    const g = mg.createLinearGradient(0, 0, 0, mist.height);
    g.addColorStop(0, 'rgba(46,20,8,.4)');
    g.addColorStop(0.5, 'rgba(140,66,20,.34)');
    g.addColorStop(1, 'rgba(120,52,16,.3)');
    mg.fillStyle = g;
    mg.fillRect(0, 0, mist.width, mist.height);
  };

  /** Look for the pictures again. When the last of ours is here, what is made of them is put on the list. */
  let here = false;
  function gatherArt(): void {
    if (here) return;
    cave = get('scene/primordial_cave');
    gates = get('scene/primordial_pillars');
    turning = get('scene/primordial_gem');
    whole = get('scene/primordial_gem1');
    plates = get('scene/primordial_facets');
    crack = get('scene/primordial_vein');
    gilt = get('scene/primordial_frame');
    here = ([['cave', cave], ['pillars', gates], ['gem', turning], ['gem1', whole], ['facets', plates], ['vein', crack], ['frame', gilt]] as const)
      .every(([part, pic]) => pic || !hasSprite(`scene/primordial_${part}`));
    if (here) jobs.unshift(paintVeins, paintFires, ...lit.map((l) => l.paint), paintMist);
  }
  gatherArt();

  // ---------- the skin and its outline ----------
  const { module, id } = s.skin;
  /** Its parts may still be on their way when the scene is built. */
  const own = (): boolean => ready(id, module.meta);
  own();
  const [vx, vy, side] = module.meta.view;
  /** The skin as in its portrait but without the light behind it; `ghost`: its solid parts only. */
  function drawSkin(g: Ctx, x: number, y: number, size: number, t: number, ghost: boolean, flash = 0): void {
    if (!own()) {
      if (!ghost) s.skin.draw(x, y, size, t);
      return;
    }
    const k = (size * 0.9) / side;
    g.save();
    g.translate(x, y + (ghost ? 0 : Math.sin(t * 2) * size * 0.012));
    g.imageSmoothingQuality = 'high';
    g.rotate(ghost ? 0 : -0.16 + Math.sin(t * 1.3) * 0.04);
    g.scale(k, k);
    g.translate(-vx, -vy);
    module.draw({ ctx: g, id, meta: module.meta, t, squash: 1, flash, ghost, still: ghost || s.reduced, spread: 1, down: 0, menu: true });
    g.restore();
  }
  const SHAPE = 448;
  const [shape, wg] = sheet(SHAPE, SHAPE);
  const [rim, ig] = sheet(SHAPE, SHAPE);
  // last, and only once its parts are there
  if (wg && ig) jobs.push(() => {
    drawSkin(wg, SHAPE / 2, SHAPE / 2, SHAPE * 0.86, 0, true);
    wg.globalCompositeOperation = 'source-in';
    const g = wg.createLinearGradient(0, SHAPE * 0.1, 0, SHAPE * 0.9);
    g.addColorStop(0, '#fffef6');
    g.addColorStop(0.55, '#fff1c4');
    g.addColorStop(1, '#ffd77a');
    wg.fillStyle = g;
    wg.fillRect(0, 0, SHAPE, SHAPE);
  }, () => {
    for (const [r, n, color] of [[8, 16, '#ff7a1c'], [4, 12, '#ffc85a']] as const) {
      for (let i = 0; i < n; i++) ig.drawImage(shape, Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r);
      ig.globalCompositeOperation = 'source-atop';
      ig.globalAlpha = r === 8 ? 1 : 0.9;
      ig.fillStyle = color;
      ig.fillRect(0, 0, SHAPE, SHAPE);
      ig.globalCompositeOperation = 'source-over';
      ig.globalAlpha = 1;
    }
  });
  /** The outline where the skin will stand, moving as the skin moves. */
  function outline(picture: HTMLCanvasElement, x: number, y: number, size: number, t: number, alpha: number): void {
    const full = size / 0.86;
    c.save();
    c.globalAlpha = alpha;
    c.translate(x, y + Math.sin(t * 2) * size * 0.012);
    c.rotate(-0.16 + Math.sin(t * 1.3) * 0.04);
    c.drawImage(picture, -full / 2, -full / 2, full, full);
    c.restore();
  }

  // ---------- the words ----------
  const name = module.def.name;
  const line = primordialLine();
  // Exactly where the stage writes them a moment later: its own words are hung up unseen once and measured.
  const small = h <= 620 && w <= h;
  let [wordX, base, size] = [w / 2, cy + 200 * u, small ? 20 : 26];
  let [lineY, lineSize] = [base + 56, small ? 11 : 13];
  const stand = s.dom.parentElement?.querySelector('.vo-content');
  if (stand) {
    const probe = document.createElement('div');
    probe.className = 'vo-text r-primordial';
    probe.style.visibility = 'hidden';
    const mark = '<i style="display:inline-block"></i>';
    probe.innerHTML = `<p class="vo-rarity">${SKIN_RARITY.PRIMORDIAL.label}</p><h2></h2><p class="vo-line"><span class="vo-tag is-new">New</span></p><p class="vo-next"></p>`;
    const [title, odds] = [probe.children[1]!, probe.children[3]!];
    title.textContent = name;
    odds.textContent = line;
    for (const el of [title, odds]) el.insertAdjacentHTML('beforeend', mark);
    stand.appendChild(probe);
    const box = title.getBoundingClientRect();
    if (box.width > 0) {
      const from = stand.getBoundingClientRect();
      wordX = box.left + box.width / 2 - from.left;
      base = title.lastElementChild!.getBoundingClientRect().bottom - from.top;
      lineY = odds.lastElementChild!.getBoundingClientRect().bottom - from.top;
      size = parseFloat(getComputedStyle(title).fontSize) || size;
      lineSize = parseFloat(getComputedStyle(odds).fontSize) || lineSize;
    }
    probe.remove();
  }
  const wordY = base - size * 0.36;
  /** What of it the stage has written in the same place, once it has. */
  let follow: '' | 'none' | 'name' | 'both' = '';
  /** Two rows, gold and white-hot, each with its baseline at FOOT. */
  const [ROW, FOOT] = [110, 80];
  const [words, og] = sheet(w * 3 > 1280 ? 1280 : w * 3, ROW * 2);
  const wk = words.width / w;
  const edges: number[] = [];
  if (og) {
    og.textBaseline = 'alphabetic';
    og.textAlign = 'left';
    const font = (px: number): string => `${px}px "Lilita One", "Nunito", sans-serif`;
    og.font = font(size * wk);
    const wide = og.measureText(name).width;
    if (wide > words.width * 0.94) size *= (words.width * 0.94) / wide;
    og.font = font(size * wk);
    const x0 = (words.width - og.measureText(name).width) / 2;
    for (let i = 0; i <= name.length; i++) edges.push((x0 + og.measureText(name.slice(0, i)).width) / wk);
    og.lineJoin = 'round';
    for (const [y, hot] of [[FOOT, false], [ROW + FOOT, true]] as const) {
      og.lineWidth = 3.4 * wk;
      og.strokeStyle = hot ? '#ff6a1c' : '#1a0a05';
      og.strokeText(name, x0, y);
      // the same gold as .r-primordial h2 in opening.css
      const g = og.createLinearGradient(0, y - size * wk * 0.72, 0, y + size * wk * 0.1);
      g.addColorStop(0, hot ? '#ffffff' : '#fff4c8');
      g.addColorStop(0.5, hot ? '#fff6d8' : '#ffc53f');
      g.addColorStop(1, hot ? '#ffd97a' : '#e0662a');
      og.fillStyle = g;
      og.fillText(name, x0, y);
    }
  }
  const nameTime = Math.min(LETTER, 1 / Math.max(1, name.length));

  // ---------- the interface takes part ----------
  // Skip, and whatever else over the show carries data-vein, gets a line of fire inside it.
  const lines: HTMLElement[] = [];
  const VEIN = 'M0 31L14 24L22 28L37 13L49 19L63 8L78 21L92 15L104 25L120 12M37 13L41 0M63 8L70 0M78 21L83 40M22 28L27 40';
  for (const el of s.dom.parentElement?.querySelectorAll<HTMLElement>('.vo-skip, [data-vein]') ?? []) {
    if (getComputedStyle(el).position === 'static') continue;
    const node = document.createElement('i');
    node.setAttribute('aria-hidden', 'true');
    node.style.cssText = 'position:absolute;inset:0;opacity:0;pointer-events:none;overflow:hidden;border-radius:inherit;box-shadow:inset 0 0 0 1.5px #ff8a2b,inset 0 0 9px #ff4a1c';
    node.innerHTML = `<svg viewBox="0 0 120 40" preserveAspectRatio="none" width="100%" height="100%" fill="none" stroke-linejoin="round"><path d="${VEIN}" stroke="#ff4a1c" stroke-width="4" vector-effect="non-scaling-stroke" opacity=".6"/><path d="${VEIN}" stroke="#ffd98a" stroke-width="1.500" vector-effect="non-scaling-stroke"/></svg>`;
    el.appendChild(node);
    lines.push(node);
  }
  let lineAlpha = 0;

  // ---------------------------------------------------------------- the pieces
  /** The strength of the two heartbeats: quick up, slow down. */
  const beat = (t: number, at: number): number => (t < at ? 0 : Math.min(1, (t - at) / 0.09) * Math.exp(-Math.max(0, t - at - 0.09) * 2.9));

  /** Beats beyond the two of the scene, while it waits: when the last one came. */
  let late = 0;
  function beats(time: number): void {
    const n = Math.floor((time - BEAT_2) / 0.8);
    const at = BEAT_2 + n * 0.8;
    if (n < 1 || at <= late) return;
    late = at;
    s.buzz(30);
  }

  /** The seam that was pearl white a moment ago is black now, with fire along its lips. */
  function seam(t: number, glow: number): void {
    const k = smooth(span(t, 0, 0.45));
    const size = REST * u;
    const wide = (2.6 + 2.4 * glow) * u;
    c.globalAlpha = k * (0.45 + 0.55 * glow);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -0.8], [0, 0.8]] as const) c.drawImage(ember, cx - size / 2 + dx * wide, cy - size / 2 + dy * wide, size, size);
    c.globalAlpha = k;
    c.drawImage(black, cx - size / 2, cy - size / 2, size, size);
    c.drawImage(black, cx - size / 2 + 0.8 * u, cy - size / 2, size, size);
    c.globalAlpha = 1;
  }

  /** The veins on the frame of the screen: from every corner inward. */
  function frameVeins(b1: number, b2: number, t: number): void {
    const reach = Math.min(w * 0.78, h * 0.5);
    additive(c, () => {
      const g1 = easeOutCubic(span(t, BEAT_1, BEAT_1 + 0.4)) * 0.62;
      const g2 = easeOutCubic(span(t, BEAT_2, BEAT_2 + 0.45));
      const a = Math.min(1, b1 + b2 + 0.16 * span(t, BEAT_1, BEAT_1 + 0.3));
      const grow = Math.max(g1, g2);
      vein(0, h, reach, 0, false, grow, a);
      vein(w, 0, reach, 2, true, grow, a);
      vein(0, 0, reach * 0.86, 1, false, grow, a * 0.9);
      vein(w, h, reach * 0.9, 3, true, grow, a * 0.9);
    });
  }

  /** The room dies, and beats. */
  function dark(t: number, time = t): void {
    const b1 = beat(time, BEAT_1);
    const b2 = Math.max(beat(time, BEAT_2), late ? beat(time, late) : 0) * 1.05;
    const pulse = b1 + b2;
    const close = easeInOut(span(t, 0, BEAT_1));
    c.save();
    s.camera(0, 1 + 0.02 * pulse); // the whole picture jumps with the heart
    s.shell.whole(1 - span(t, 0, 0.35));
    // light is drawn out of the room, into the stone
    if (t < 1.25) {
      const n = Math.round(56 * few());
      additive(c, () => {
        for (let i = 0; i < n; i++) {
          const from = hash(i * 1.7) * 0.5;
          const k = span(t, from * 0.7, from * 0.7 + 0.62);
          if (k <= 0 || k >= 1) continue;
          const a = hash(i * 5.3) * TAU;
          const r0 = far * (0.24 + 0.32 * hash(i * 2.9));
          const p = easeInCubic(k);
          const r = r0 * (1 - p);
          const turn = a + p * 0.9;
          const [x, y] = [cx + Math.cos(turn) * r, cy + Math.sin(turn) * r * 0.9];
          const back = Math.min(r0 - r, (18 + 90 * p) * u);
          c.globalAlpha = Math.min(1, k * 5) * 0.8;
          c.strokeStyle = i % 3 ? '#ffb14a' : PALE;
          c.lineWidth = (0.8 + 1.4 * hash(i * 8.1)) * u;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + Math.cos(turn - 0.12) * back, y + Math.sin(turn - 0.12) * back * 0.9);
          c.stroke();
        }
      });
      c.globalAlpha = 1;
    }
    // each beat shows a little of the room again, in firelight
    shade(cx, cy, lerp(far * 1.9, 178 * u, close) + 330 * u * pulse, 0.25 + 0.75 * smooth(span(t, 0.05, 0.6)) - 0.12 * pulse);
    if (pulse > 0.01) {
      additive(c, () => {
        soft(c, cx, cy, (190 + 120 * pulse) * u, '#ff4a1c', 0.34 * pulse);
        const grow = Math.max(easeOutCubic(span(t, BEAT_1, 1.3)) * 0.7, easeOutCubic(span(t, BEAT_2, 2.15)));
        for (let q = 0; q < 4; q++) {
          c.save();
          c.translate(cx, cy);
          c.rotate(0.42 + q * 0.06);
          c.translate(-cx, -cy);
          vein(cx, cy, (q % 2 ? 175 : 205) * u, q, q > 1, grow, pulse * 0.75);
          c.restore();
        }
      });
    }
    seam(t, pulse);
    c.restore();
    if (t > 2.24) takeRoom();
    frameVeins(b1, b2, t);
    // stone groans: the picture itself begins to split
    const split = span(t, 2.06, BREAK);
    if (split > 0) splits(easeOutCubic(split), 1);
  }

  function splits(k: number, alpha: number): void {
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const [color, wide, a] of [['#ff4a1c', 7, 0.35], ['#0a0302', 3.4, 1], ['#ffe2a0', 1.3, 1]] as const) {
      c.globalAlpha = alpha * a;
      c.strokeStyle = color;
      c.lineWidth = wide * u;
      crackPath(c, w, h, cx / w, cy / h, k);
      c.stroke();
    }
    c.restore();
  }

  /** Through the broken picture: every plate has its own depth, and the near ones pass the eye first. */
  function fallApart(t: number): void {
    // a jolt, a slow drift in which the light comes through, then the rush
    const jolt = easeOutCubic(span(t, BREAK, 2.72));
    const open = 0.1 * jolt + 0.13 * span(t, 2.55, 3.2) + 0.77 * span(t, 2.95, 3.85) ** 2;
    for (const i of order) {
      const p = shards[i]!;
      // the eye moves forward: what is close grows fast and leaves past the edges
      const z = 1 / Math.max(0.05, 1 - open * (0.72 + 0.62 * p.depth));
      if (z > 9) continue;
      const alpha = 1 - span(z, 4.5, 8.5);
      const tilt = (open + 0.2 * jolt) * (0.9 + p.depth) * 1.2;
      const x = cx + (p.x - cx) * z * (1 + open * 0.42 + 0.05 * jolt) + p.turn * 16 * u * open;
      const y = cy + (p.y - cy) * z * (1 + open * 0.42 + 0.05 * jolt) + open * open * 70 * u;
      c.save();
      c.globalAlpha = alpha;
      c.translate(x, y);
      c.rotate(p.turn * tilt * 0.32);
      c.scale(z * Math.cos(tilt * 0.78 * p.turn), z * Math.cos(tilt * 0.5));
      plate(p, 0, open, 1);
      c.restore();
    }
  }

  /** One plate: its side, its face (the room, turning into black glass) and its golden edge. */
  function plate(p: Shard, ring: number, thick: number, face: number): void {
    const deep = (2 + 9 * Math.min(1, thick * 3)) * u * (1 - ring * 0.6);
    const [dx, dy] = [Math.sign(p.x - cx || 1) * -deep * 0.55, deep];
    const own2 = c.globalAlpha;
    c.fillStyle = '#080302';
    shardPath(c, p, ring, dx, dy);
    c.fill();
    c.strokeStyle = '#8a3a10';
    c.lineWidth = 1.1 * u;
    c.stroke();
    // home: a splinter of obsidian set in gold, painted for exactly this place
    const set = gilt ? smooth(span(ring, 0.62, 1)) : 0;
    if (set >= 1) {
      c.drawImage(gilt!, (p.cell % 3) * 256, Math.floor(p.cell / 3) * 256, 256, 256, p.mx - 64 * u, p.my - 64 * u, 128 * u, 128 * u);
      return;
    }
    c.save();
    shardPath(c, p, ring);
    c.fillStyle = '#0d0605';
    c.fill();
    c.clip();
    if (face > 0.01) {
      const [bx, by, bw, bh] = p.box;
      const alpha = c.globalAlpha;
      c.globalAlpha = alpha * face;
      const [sx, sy] = [clamp((p.x + bx) * k2, 0, room.width - 1), clamp((p.y + by) * k2, 0, room.height - 1)];
      c.drawImage(room, sx, sy, Math.min(bw * k2, room.width - sx), Math.min(bh * k2, room.height - sy), bx, by, bw, bh);
      c.globalAlpha = alpha;
    }
    if (face < 0.99) {
      // black glass, cut like a stone: a table with the gem's own fire asleep in it, and slopes that catch the light
      const alpha = c.globalAlpha;
      const on = alpha * (1 - face);
      if (whole) {
        c.globalAlpha = on * 0.36; // asleep: the glass stays black
        const n = shards.indexOf(p);
        c.drawImage(whole, whole.width * [0.52, 0.24, 0.57][n % 3]!, whole.width * 0.265, whole.width * 0.2, whole.width * 0.15, -80 * u, -80 * u, 160 * u, 160 * u);
      }
      const TABLE = 0.56;
      for (let i = 0; i < CORNERS; i++) {
        const j = (i + 1) % CORNERS;
        const [ax, ay, bx, by] = [corner(p, i, 0, ring), corner(p, i, 1, ring), corner(p, j, 0, ring), corner(p, j, 1, ring)];
        const [nx, ny] = [by - ay, ax - bx];
        const light = (-0.55 * nx - 0.83 * ny) / (Math.hypot(nx, ny) || 1);
        c.beginPath();
        c.moveTo(ax, ay);
        c.lineTo(bx, by);
        c.lineTo(bx * TABLE, by * TABLE);
        c.lineTo(ax * TABLE, ay * TABLE);
        c.closePath();
        c.globalAlpha = on * 0.9;
        c.fillStyle = light > 0.75 ? '#3b2c2a' : light > 0.25 ? '#1c1312' : light > -0.3 ? '#0d0808' : '#050303';
        c.fill();
        c.globalAlpha = on * (light > 0.2 ? 0.8 : 0.35);
        c.strokeStyle = light > 0.6 ? '#fff0d8' : light > 0.2 ? '#c98a4a' : hues[(i + p.cell) % 8]!;
        c.lineWidth = 0.9 * u;
        c.beginPath();
        c.moveTo(ax * TABLE, ay * TABLE);
        c.lineTo(bx * TABLE, by * TABLE);
        c.stroke();
      }
      c.globalAlpha = alpha;
    }
    // a slanting gleam, as on glass
    const lean2 = 60 * u;
    c.fillStyle = `rgba(255,226,176,${0.1 * face})`;
    c.beginPath();
    c.moveTo(-lean2 * 1.1, -400);
    c.lineTo(-lean2 * 0.2, -400);
    c.lineTo(-lean2 * 0.9, 400);
    c.lineTo(-lean2 * 1.8, 400);
    c.fill();
    c.restore();
    shardPath(c, p, ring);
    c.lineJoin = 'miter';
    c.strokeStyle = '#ff6a1c';
    c.lineWidth = 3.4 * u;
    const alpha = c.globalAlpha;
    c.globalAlpha = alpha * 0.4;
    c.stroke();
    c.globalAlpha = alpha;
    // gold with a dark side and a bright ridge
    for (const [color, wide] of [['#6a2c08', 4.4], ['#f2a531', 3], ['#fff0b4', 1]] as const) {
      c.globalAlpha = own2 * (1 - set);
      c.strokeStyle = color;
      c.lineWidth = wide * u;
      c.stroke();
    }
    if (set > 0) {
      // still larger than its place in the ring: the picture grows with it, so there is one frame and not two
      let [now, end] = [0, 0];
      for (let i = 0; i < CORNERS; i++) {
        now += Math.hypot(corner(p, i, 0, ring), corner(p, i, 1, ring));
        end += Math.hypot(corner(p, i, 0, 1), corner(p, i, 1, 1));
      }
      const z = now / end;
      c.globalAlpha = own2 * set;
      c.drawImage(gilt!, (p.cell % 3) * 256, Math.floor(p.cell / 3) * 256, 256, 256, (p.mx - 64 * u) * z, (p.my - 64 * u) * z, 128 * u * z, 128 * u * z);
      c.globalAlpha = own2;
    }
  }

  /** How far down the hall the eye has come, 0 to 1. */
  const journey = (t: number): number => {
    const k = span(t, BREAK, ARRIVE);
    return 1 - (1 - k) ** 1.9 * (1 + 0.9 * k);
  };

  /** Two halves that keep to the sides of the screen, whatever its shape. */
  function gate(picture: Pic | HTMLCanvasElement, zoom: number, y: number, alpha: number, edge: string): void {
    if (!(alpha > 0.004)) return;
    const pw = picture.width;
    const ph = picture.height;
    const gh = h * 1.1 * zoom;
    const half = (gh * pw) / ph / 2;
    const out = (w / 2 + 10) * zoom;
    const top = cy + (-0.44 * h * 1.12) * zoom + y;
    c.globalAlpha = alpha;
    // outside the gate there is only the mountain
    c.fillStyle = edge;
    const [l, r] = [w / 2 - out, w / 2 + out];
    if (l > 0) c.fillRect(0, 0, l + 1, h);
    if (r < w) c.fillRect(r - 1, 0, w - r + 1, h);
    if (top > 0) c.fillRect(l, 0, r - l, top + 1);
    // The way between the pillars is empty in the picture. In strips that meet on whole pixels of the screen, only the stone is painted.
    const m = c.getTransform();
    const level = m.b === 0 && m.c === 0;
    let from = top;
    for (const [down, left, right] of level ? STONE : WHOLE_GATE) {
      const to = down === 1 ? top + gh : level ? (Math.round((top + gh * down) * m.d + m.f) - m.f) / m.d : top + gh * down;
      if (to > 0 && from < h) {
        const [sy, sh] = [((from - top) / gh) * ph, ((to - from) / gh) * ph];
        if (l + half * left > 0) c.drawImage(picture, 0, sy, (pw / 2) * left, sh, l, from, half * left, to - from);
        if (r - half * right < w) c.drawImage(picture, pw - (pw / 2) * right, sy, (pw / 2) * right, sh, r - half * right, from, half * right, to - from);
      }
      from = to;
    }
    c.globalAlpha = 1;
  }

  /** Embers hang in the hall and stream past as the eye moves; they stand when it stands. */
  function embers(t: number, j: number, alpha: number): void {
    const n = Math.round(76 * few());
    additive(c, () => {
      for (let i = 0; i < n; i++) {
        const z = (((hash(i * 3.3) - j * 2.3) % 1) + 1) % 1;
        const deep = 0.12 + z;
        const a = hash(i * 7.9) * TAU + t * 0.03;
        const r = (0.04 + 0.2 * hash(i * 1.3)) * far;
        const x = cx + (Math.cos(a) * r) / deep;
        const y = cy + (Math.sin(a) * r) / deep - ((t * 9 * (0.5 + hash(i))) % 40) * u;
        if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;
        const fade = Math.min(1, (1 - z) * 4) * Math.min(1, z * 9);
        mote(c, x, y, Math.min(3.4, 0.55 / deep) * u, i % 4 ? EMBER : GOLD, alpha * fade * (0.6 + 0.4 * Math.sin(t * 3 + i)));
      }
    });
  }

  function cavern(t: number, dim: number): void {
    const j = journey(t);
    if (cave) {
      const r = caveAt(1 + 0.3 * j, 20 - 40 * j);
      c.drawImage(cave, r[0], r[1], r[2], r[3]);
      // here and there a crystal answers the river
      if (t < OPEN) {
        for (let i = 0; i < (s.lean ? 7 : 16); i++) {
          const wink = Math.max(0, Math.sin(t * 2.3 + i * 1.9)) ** 6;
          const [px, py] = [hash(i * 4.7), hash(i * 9.3)];
          if (Math.abs(px - 0.5) < 0.14) continue;
          twinkle(c, r[0] + px * r[2], r[1] + py * r[3], (5 + 7 * hash(i)) * u * wink, i % 2 ? PALE : hues[i % 8]!, wink, i);
        }
      }
    } else {
      // no picture: a warm depth is still a place
      c.fillStyle = '#140a06';
      c.fillRect(0, 0, w, h);
      soft(c, cx, cy, h * 0.6, '#ff8a2b', 0.5);
      soft(c, cx, cy, h * 0.3, PALE, 0.5);
    }
    if (dim > 0) {
      c.globalAlpha = dim;
      c.fillStyle = '#100402';
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
  }

  /** The gates in front of the cavern. */
  function gatesAt(t: number): void {
    if (!gates || t > ARRIVE) return;
    // two gates on the way: the eye goes through the near one, then the far one, and the hall is open
    const second = span(t, 2.7, ARRIVE);
    if (!s.lean) {
      const zoom = 0.86 / (1 - 0.72 * second ** 1.7);
      gate(mist, zoom, lerp(45, -45, second), 1 - span(zoom, 1.9, 2.9), '#170b06');
    }
    const first = span(t, 2.4, 4.9);
    if (first < 1) {
      const zoom = 0.74 / (1 - first * 0.77);
      gate(gates, zoom, s.lean ? lerp(45, -45, first) : lerp(100, -120, first), 1 - span(zoom, 2, 3), '#070302');
    }
  }

  function gem(t: number): void {
    const k = span(t, 3.5, ARRIVE);
    if (k <= 0) return;
    // it hangs far down the hall and comes as the eye comes
    const g = (gemSize / (1 + 17 * (1 - k) ** 2.3)) * (t > ARRIVE ? 1 + 0.008 * Math.sin((t - ARRIVE) * 2.1) : 1);
    const run = easeInCubic(span(t, RUN, STILL));
    const [x0, y0] = [cx - g / 2, cy - HEART[1] * g];
    const shown = Math.min(1, k * 8) * (1 - run);
    if (shown <= 0) return;
    c.save();
    // its own dark, so the black reads against the light behind it
    soft(c, cx, cy, g * 0.6, '#120a08', 0.4 * shown);
    additive(c, () => soft(c, cx, cy, g * 0.72, EMBER, 0.2 * shown * (0.7 + 0.3 * Math.sin(t * 2.4))));
    c.globalAlpha = shown;
    c.imageSmoothingQuality = 'high';
    const open = t > OPEN - 0.25;
    const sharp = !whole ? 0 : turning ? span(t, 5.65, 6) : 1;
    const spin = (1 - (1 - span(t, 3.5, 5.95)) ** 1.6) * 24;
    if (turning && sharp < 1) {
      const f = Math.min(24, Math.round(spin));
      c.drawImage(turning, (f % 5) * 204, Math.floor(f / 5) * 204, 204, 204, x0, y0, g, g);
    }
    if (whole && sharp > 0) {
      c.globalAlpha = shown * sharp;
      c.drawImage(whole, x0, y0, g, g);
    } else if (!whole && !turning) {
      // drawn: black plates with golden edges, one half in a little more light
      c.lineJoin = 'round';
      c.strokeStyle = GOLD;
      c.lineWidth = Math.max(0.8, 0.007 * g);
      PLATES.forEach((p, i) => {
        polygon(p.poly, x0, y0, g);
        c.fillStyle = SHADES[i % 4]!;
        c.fill();
        c.stroke();
      });
    }
    if (open) facets(t, x0, y0, g, shown, run);
    c.restore();
  }

  const swing = (t: number, i: number): number => span(t, OPEN + i * EACH, OPEN + i * EACH + 0.3);

  /** The plates lift off one after the other; behind each lies its own fire. */
  function facets(t: number, x0: number, y0: number, g: number, shown: number, run: number): void {
    PLATES.forEach((p, i) => {
      const k = swing(t, i);
      if (k <= 0) return;
      const flash = 1 - span(t, OPEN + i * EACH + 0.05, OPEN + i * EACH + 0.5);
      // the hollow
      c.globalAlpha = shown;
      polygon(p.poly, x0, y0, g);
      c.fillStyle = plates ? '#1a0805' : hues[i]!;
      c.fill();
      if (!plates) c.stroke();
      c.globalAlpha = shown * Math.min(1, k * 3);
      const [ax, ay, as] = p.at;
      c.drawImage(fires, (i % 4) * 256, i > 3 ? 256 : 0, 256, 256, x0 + ax * g, y0 + ay * g, as * g, as * g);
      additive(c, () => {
        c.globalAlpha = shown * (0.35 + 0.65 * flash) * Math.min(1, k * 3);
        c.drawImage(fires, (i % 4) * 256, i > 3 ? 256 : 0, 256, 256, x0 + ax * g, y0 + ay * g, as * g, as * g);
      });
    });
    if (!plates) additive(c, () => soft(c, x0 + HEART[0] * g, y0 + HEART[1] * g, 0.42 * g, PALE, 0.9 * shown * swing(t, 0)));
    if (!whole) return;
    PLATES.forEach((p, i) => {
      const k = swing(t, i);
      if (k <= 0) return;
      let [mx, my] = [0, 0];
      for (let n = 0; n < p.poly.length; n += 2) {
        mx += (p.poly[n]! * 2) / p.poly.length;
        my += (p.poly[n + 1]! * 2) / p.poly.length;
      }
      const a = Math.atan2(my - HEART[1], mx - HEART[0]);
      const out = (0.085 * easeOutBack(k, 1.4) + 0.9 * run) * g;
      c.save();
      c.globalAlpha = shown * (1 - run);
      c.translate(x0 + mx * g + Math.cos(a) * out, y0 + my * g + Math.sin(a) * out);
      c.rotate((mx > HEART[0] ? 1 : -1) * 0.13 * easeOutBack(k, 1.4) * (1 + run * 4));
      const fit = 1 - 0.1 * k;
      c.scale(fit, fit * (1 - 0.12 * k));
      c.translate(-mx * g, -my * g);
      polygon(p.poly, 0, 0, g);
      c.save();
      c.clip();
      // only the part under the plate, on whole pixels of the picture
      const [px0, py0, px1, py1] = boxes[i]!;
      const n = whole!.width;
      const [sx, sy] = [Math.max(0, Math.floor(px0 * n) - 1), Math.max(0, Math.floor(py0 * n) - 1)];
      const [sw, sh] = [Math.min(n, Math.ceil(px1 * n) + 1) - sx, Math.min(n, Math.ceil(py1 * n) + 1) - sy];
      c.drawImage(whole!, sx, sy, sw, sh, (sx / n) * g, (sy / n) * g, (sw / n) * g, (sh / n) * g);
      c.restore();
      c.strokeStyle = hues[i]!;
      c.lineWidth = 2 * u;
      c.lineJoin = 'round';
      c.stroke();
      c.restore();
    });
  }

  function polygon(p: readonly number[], x: number, y: number, g: number): void {
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) {
      if (i) c.lineTo(x + p[i]! * g, y + p[i + 1]! * g);
      else c.moveTo(x + p[0]! * g, y + p[1]! * g);
    }
    c.closePath();
  }

  /** Each open plate lights its part of the cavern in its hue. */
  function lights(t: number): void {
    if (t < OPEN) return;
    const run = span(t, RUN, STILL);
    if (run >= 1) return;
    const [rx, ry, rw, rh] = rest;
    additive(c, () => {
      for (let i = 0; i < 8; i++) {
        const k = easeOutCubic(span(t, OPEN + i * EACH, OPEN + i * EACH + 0.34));
        if (k <= 0) continue;
        const a0 = Math.PI + (i * TAU) / 8;
        const a = a0 + TAU / 16;
        const alpha = k * (1 - run);
        if (cave) {
          const part = lit[i]!;
          c.globalAlpha = alpha * 0.92;
          c.drawImage(part.face, rx + part.x * rw, ry + part.y * rh, part.w * rw, part.h * rh);
        }
        c.save();
        c.translate(cx, cy);
        c.rotate(a + Math.PI / 2);
        c.globalAlpha = alpha * (0.5 + 0.12 * Math.sin(t * 5 + i));
        const long = far * 0.56 * k * (1 - 0.7 * run);
        c.drawImage(shafts, i * 64, 0, 64, 256, -long * 0.24, -long, long * 0.48, long);
        c.restore();
        // crystals in that light answer
        for (let n = 0; n < (s.lean ? 2 : 5); n++) {
          const b = a0 + (0.12 + 0.76 * hash(i * 13 + n)) * (TAU / 8);
          const r = far * (0.24 + 0.2 * hash(i * 7 + n * 3));
          const wink = Math.max(0, Math.sin((t - OPEN) * 6 + n * 2.1 + i));
          twinkle(c, cx + Math.cos(b) * r, cy + Math.sin(b) * r, (7 + 9 * hash(n + i)) * u * wink, hues[i]!, alpha * wink, n);
        }
      }
    });
  }

  /** The hues run in along eight spirals and become one. */
  function gather(t: number): void {
    const k = span(t, RUN - 0.06, STILL);
    if (k <= 0 || k >= 1) return;
    additive(c, () => {
      for (let i = 0; i < 8; i++) {
        for (let n = 0; n < (s.lean ? 3 : 7); n++) {
          const q = clamp(k * 1.35 - n * 0.05, 0, 1);
          if (q <= 0) continue;
          const a = Math.PI + ((i + 0.5) * TAU) / 8 + q * q * 2.6;
          const r = (1 - easeInCubic(q)) * far * 0.42;
          soft(c, lerp(cx, homeX, q) + Math.cos(a) * r, lerp(cy, skinY, q) + Math.sin(a) * r, (24 - n * 2.4) * u * (1 - 0.4 * q), hues[i]!, 0.75 * Math.min(1, q * 5));
        }
      }
      soft(c, lerp(cx, homeX, k), lerp(cy, skinY, k), 210 * u * k, PALE, 0.8 * k * k);
    });
  }

  /** Embers wind round it in a double helix, half behind and half before. */
  function helix(t: number, front: boolean): void {
    const k = span(t, FORGE, FORGE + 0.5);
    if (k <= 0) return;
    const fade = lerp(1, 0.6, span(t, FRAME + 0.6, NAME));
    const n = Math.round(26 * few());
    additive(c, () => {
      for (let strand = 0; strand < 2; strand++) {
        for (let i = 0; i < n; i++) {
          const q = (((i / n + (t - FORGE) * 0.16) % 1) + 1) % 1;
          if (q > k * 1.2) continue;
          const a = q * TAU * 1.9 + strand * Math.PI + (t - FORGE) * 1.5;
          const depth = Math.sin(a);
          if (depth > 0 !== front) continue;
          const y = skinY + (0.56 - q * 1.16) * skinSize;
          const r = skinSize * (0.42 + 0.06 * Math.sin(q * Math.PI));
          mote(c, homeX + Math.cos(a) * r, y + depth * 7 * u, (1.5 + 0.9 * depth) * u, (i + strand) % 3 ? EMBER : GOLD, fade * Math.sin(q * Math.PI) * (0.75 + 0.25 * depth));
        }
      }
    });
  }

  /** Light behind it, and behind the frame, whose glass stays black. */
  function halo(t: number): void {
    const come = span(t, STILL - 0.16, STILL);
    if (come <= 0) return;
    additive(c, () => {
      soft(c, homeX, skinY, 235 * u * come, '#ff8a2b', 0.5 * come);
      soft(c, homeX, skinY, 150 * u * come, PALE, lerp(0.75, 0.3, smooth(span(t, FORGE, FORGE + 0.9))) * come);
    });
  }

  function hero(t: number): void {
    const come = span(t, STILL - 0.16, STILL);
    if (come <= 0) return;
    const age = Math.max(0, t - FORGE);
    const k = smooth(span(t, FORGE, FORGE + 0.9));
    const big = skinSize * lerp(0.55, 1, easeOutCubic(come));
    const foot = skinY + big * 0.56;
    const seamY = foot - k * big * 1.14;
    if (t >= FRAME + 0.25) s.plinth(span(t, FRAME + 0.25, FRAME + 0.75));
    c.globalAlpha = 1;
    helix(t, false);
    if (k < 1) {
      outline(rim, homeX, skinY, big, age, come);
      // the metal comes from below; what is above the seam is still light
      c.save();
      c.beginPath();
      c.rect(0, 0, w, k > 0 ? seamY : h);
      c.clip();
      outline(shape, homeX, skinY, big, age, come);
      c.restore();
    }
    if (k > 0) {
      c.save();
      if (k < 1) {
        c.beginPath();
        c.rect(0, seamY, w, h - seamY);
        c.clip();
      }
      drawSkin(c, homeX, skinY, big, age, false);
      c.restore();
    }
    if (k > 0 && k < 1) {
      const wide = big * (0.3 + 0.24 * Math.sin(k * Math.PI));
      additive(c, () => {
        c.save();
        c.translate(homeX, seamY);
        c.scale(1, 0.085);
        soft(c, 0, 0, wide * 1.3, '#ff7a1c', 0.95);
        soft(c, 0, 0, wide * 0.9, '#ffffff', 0.95);
        c.restore();
        const n = Math.round(18 * few());
        for (let i = 0; i < n; i++) {
          const q = (hash(i * 3.7) + t * 1.7) % 1;
          mote(c, homeX + (hash(i * 5.1) - 0.5) * wide * 1.7 * (1 + q * 0.4), seamY - q * 46 * u + q * q * 30 * u, 1.7 * u * (1 - q), i % 2 ? GOLD : EMBER, 1 - q);
        }
      });
    }
    helix(t, true);
  }

  /** When plate `n` (in drawing order) is home. */
  const home = (n: number): number => FRAME + 0.5 + n * 0.045;

  /** The broken room comes back as black glass and gold, and holds the skin. */
  function frame(t: number, settled: boolean): void {
    if (t < FRAME) return;
    order.forEach((i, n) => {
      const p = shards[i]!;
      const k = span(t, FRAME + n * 0.045, home(n));
      if (k <= 0 || (k >= 1) !== settled) return;
      const e = easeOutCubic(k);
      const near = 1 - e;
      const a = Math.atan2(p.ry, p.rx);
      const breathe = k >= 1 ? Math.sin((t - home(n)) * 1.5 + n * 1.3) * 1.6 * u : 0;
      const bump = k >= 1 ? Math.exp(-(t - home(n)) * 9) * Math.sin((t - home(n)) * 30) * 4 * u : 0;
      const away = near * far * 0.62 + breathe + bump;
      c.save();
      c.translate(homeX + p.rx + Math.cos(a) * away, skinY + p.ry + Math.sin(a) * away);
      c.rotate(p.turn * near * 2.6);
      const z = 1 + near * 1.5;
      c.scale(z * Math.cos(near * 1.2 * p.turn), z);
      c.globalAlpha = Math.min(1, k * 5);
      plate(p, smooth(span(k, 0.1, 0.85)), 0.6, 1 - span(k, 0, 0.5));
      c.restore();
      const hit = t - home(n);
      if (hit > 0 && hit < 0.5) {
        additive(c, () => {
          soft(c, homeX + p.rx, skinY + p.ry, 46 * u, GOLD, 0.8 * (1 - hit / 0.5));
          for (let m = 0; m < 3; m++) {
            const b = a + (hash(n * 7 + m) - 0.5) * 1.6;
            const d = easeOutCubic(hit / 0.5) * (40 + 50 * hash(n + m * 3)) * u;
            mote(c, homeX + p.rx + Math.cos(b) * d, skinY + p.ry + Math.sin(b) * d, 1.6 * u * (1 - hit / 0.5), PALE, 1 - hit / 0.5);
          }
        });
      }
    });
    // fire runs once round the joints when the last one is home, and stays as a glow
    const lit2 = t - home(8);
    if (settled && lit2 > 0) {
      // now and then a point of the gold catches the light
      for (let m = 0; m < 2; m++) {
        const turn = lit2 / 1.7 + m * 0.5;
        const p = shards[Math.floor(hash(Math.floor(turn) * 3.1 + m * 7) * 9) % 9]!;
        const at = Math.floor(hash(Math.floor(turn) * 5.7 + m) * CORNERS) % CORNERS;
        const wink = Math.sin(Math.min(1, (turn % 1) * 2.4) * Math.PI);
        twinkle(c, homeX + p.rx + corner(p, at, 0, 1) * 0.93, skinY + p.ry + corner(p, at, 1, 1) * 0.93, 15 * u * wink, PALE, wink, turn);
      }
      additive(c, () => {
        for (let i = 0; i < 9; i++) {
          const a = -Math.PI / 2 + ((i + 0.5) / 9) * TAU;
          const pass = Math.max(0, 1 - Math.abs(lit2 * 1.6 - i / 9) * 5);
          const glow = Math.min(1, lit2 * 2) * (0.4 + 0.16 * Math.sin(t * 2.2 + i)) + pass;
          c.save();
          c.translate(homeX + Math.cos(a) * 122 * u, skinY + Math.sin(a) * 122 * u);
          c.rotate(a);
          c.scale(1, 0.2);
          soft(c, 0, 0, 26 * u, EMBER, glow);
          soft(c, 0, 0, 15 * u, PALE, glow * 0.9);
          c.restore();
        }
      });
    }
  }

  /** The room again, but the fire has stayed in its walls. */
  function roomAfter(t: number): void {
    const k = smooth(span(t, FRAME + 0.05, FRAME + 0.45));
    if (k <= 0) return;
    c.globalAlpha = k;
    c.drawImage(room, 0, 0, w, h);
    c.globalAlpha = 1;
    const pulse = 0.46 + 0.16 * Math.sin(t * 1.9);
    const size2 = Math.min(w * 0.92, h * 0.62);
    additive(c, () => {
      const grow = easeOutCubic(span(t, FRAME + 0.2, FRAME + 1));
      vein(0, h * 0.98, size2, 0, false, grow, k * pulse);
      vein(w, h * 0.02, size2 * 0.95, 2, false, grow, k * pulse * 0.9);
      vein(w, h * 0.94, size2 * 0.8, 3, true, grow, k * (0.9 - pulse) * 0.9);
      vein(0, h * 0.04, size2 * 0.75, 1, true, grow, k * (0.9 - pulse) * 0.9);
    });
  }

  function writing(t: number): void {
    // the stage's own words stand on these before they go: nothing blinks. Where it writes something else, they make room.
    if (t > END && !follow && stand?.querySelector('.vo-text')) follow = stand.querySelector('.is-gilded') ? 'none' : stand.querySelector('.is-told') ? 'both' : 'name';
    const leave = follow === 'none' ? 0 : 1 - span(t, END + 0.3, END + 0.5);
    if (t < NAME || !og || leave <= 0) return;
    const n = name.length;
    const row = (i: number, hot: boolean, alpha: number): void => {
      if (!(alpha > 0.004)) return;
      const pad = 3;
      const a = i ? edges[i]! : edges[0]! - pad;
      const b = i === n - 1 ? edges[n]! + pad : edges[i + 1]!;
      c.globalAlpha = alpha * leave;
      c.drawImage(words, a * wk, hot ? ROW : 0, (b - a) * wk, ROW, a + wordX - w / 2, base - FOOT / wk, b - a, ROW / wk);
    };
    // the glow lies on the shadow of the frame, so the words need a dark bed
    soft(c, wordX, wordY + 8 * u, 130, '#120a08', 0.7 * span(t, NAME, NAME + 0.4));
    for (let i = 0; i < n; i++) {
      const at = NAME + i * nameTime;
      const age = t - at;
      if (age <= 0) continue;
      const hot = 1 - span(age, 0.12, 0.62);
      row(i, false, span(age, 0.04, 0.2));
      row(i, true, Math.min(1, age / 0.06) * hot);
      if (hot > 0) {
        const x = (edges[i]! + edges[i + 1]!) / 2 + wordX - w / 2;
        additive(c, () => {
          soft(c, x, wordY, 26 * u, '#ff7a1c', 0.7 * hot);
          for (let m = 0; m < (s.lean ? 1 : 3); m++) {
            const q = Math.min(1, age / 0.6);
            mote(c, x + (hash(i * 5 + m) - 0.5) * 34 * u * q, wordY - (10 + 34 * hash(i + m * 7)) * u * q, 1.5 * u * (1 - q), GOLD, 1 - q);
          }
        });
      }
    }
    const told = smooth(span(t, NAME + 0.35, NAME + 0.65));
    if (told > 0 && (!follow || follow === 'both')) {
      c.globalAlpha = told * leave;
      c.font = `800 ${lineSize}px Nunito, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      c.lineJoin = 'round';
      c.lineWidth = 4;
      c.strokeStyle = '#1a0a05';
      c.strokeText(line, wordX, lineY);
      c.fillStyle = '#ffe6bb';
      c.fillText(line, wordX, lineY);
    }
    c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- one frame
  function paint(real: number, time = real): void {
    // everything stands still while the outline burns
    const t = real < STILL ? real : real < FORGE ? STILL : real;
    c.save();
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    if (t < BREAK) dark(t, time);
    else {
      if (!holds) {
        // hurried or rebuilt past the moment the picture is taken: draw it now, unseen
        dark(2.3);
        c.clearRect(0, 0, w, h);
      }
      s.camera(0, 1);
      s.dim(1);
      if (t < FRAME + 0.45) {
        const arriving = span(t, 5.2, OPEN);
        // darkness round the gem while it is shut, and round the outline while it burns
        const hush = t < STILL ? 0.42 * arriving * (1 - 0.5 * span(t, OPEN, RUN)) : lerp(0.76, 0.62, span(t, FORGE, FRAME));
        const flood = 1 - span(t, BREAK, 3.3);
        cavern(t, hush);
        lights(t);
        if (flood > 0) additive(c, () => soft(c, cx, cy, h * 0.55, '#ff9a3a', 0.6 * flood));
        gatesAt(t);
        embers(t, journey(t), span(t, 2.7, 3.3) * (1 - span(t, FRAME, FRAME + 0.6)));
        gem(t);
        gather(t);
        if (t > STILL - 0.1) shade(homeX, skinY, 330 * u, 0.6 * span(t, STILL - 0.1, STILL));
        if (t < 3.85) fallApart(t);
        // the crack turns white-hot as it gives way
        if (t < BREAK + 0.16) splits(1, 1 - span(t, BREAK, BREAK + 0.16));
      }
      if (t >= FRAME) {
        scorch();
        roomAfter(t);
      }
      halo(t);
      frame(t, true);
      hero(t);
      frame(t, false);
      writing(t);
    }
    c.restore();
  }

  function chrome(t: number, time: number): void {
    if (!lines.length) return;
    const a = Math.min(1, beat(time, BEAT_1) + beat(time, BEAT_2) + (late ? beat(time, late) : 0) + (t > BEAT_1 && t < BREAK ? 0.14 : 0)) * (1 - span(t, BREAK, 3));
    if (Math.abs(a - lineAlpha) < 0.01 && a !== 0) return;
    if (a === lineAlpha) return;
    lineAlpha = a;
    for (const node of lines) node.style.opacity = a.toFixed(2);
  }

  const cues: Array<[number, () => void]> = [
    [0, () => s.sound('vaultHush')],
    [BEAT_1, () => {
      s.sound('skinPrimordial');
      s.buzz(30);
    }],
    [BEAT_2, () => s.buzz(30)],
    [BREAK, () => s.buzz([40, 30, 20])],
    ...PLATES.map((_, i): [number, () => void] => [OPEN + i * EACH, () => s.buzz(8)]),
    [FORGE, () => s.buzz(60)],
    [home(8), () => s.buzz([20, 40, 60])],
  ];
  let cue = -1;
  let done = false;

  /** When the scene went on after waiting for its pictures; 0 if it never had to, less than that while it waits. */
  let went = -1;
  /** The scene's own time: it stands at HOLD while the pictures are on their way, and has caught up when the gem opens. */
  function ownTime(time: number): number {
    if (went < 0) {
      if (here && jobs.length <= 2) went = time > HOLD ? time : 0;
      else if (time >= LAST) went = time;
    }
    if (time <= HOLD || went === 0 || time >= OPEN) return time;
    return went < 0 ? HOLD : HOLD + ((time - went) / (OPEN - went)) * (OPEN - HOLD);
  }

  return {
    frame(time) {
      gatherArt();
      if (cue < 0) {
        cue = 0;
        // built again for another size of screen: what has been heard and felt is not heard again
        if (time > 0.3 && !done) {
          if (here) went = 0;
          while (cue < cues.length && cues[cue]![0] < time) cue++;
        }
      }
      const t = done ? Math.max(END + 0.2, time) : s.reduced ? time : ownTime(time);
      if (went < 0) beats(time);
      if (jobs.length && (t > 0.1 || !here)) {
        const calm = !done && t < BREAK - 0.15 && !s.reduced;
        if (!calm) while (jobs.length > 2) jobs.shift()!();
        if (jobs.length > 2 || own()) jobs.shift()?.();
        if (t >= STILL - 0.4 && here && own()) while (jobs.length) jobs.shift()!();
      }
      while (cue < cues.length && t >= cues[cue]![0]) {
        if (!done) cues[cue]![1]();
        cue++;
      }
      if (s.reduced) {
        let n = 0;
        while (n + 1 < STILLS.length && t >= STILLS[n + 1]![0]) n++;
        const [from, shown] = STILLS[n]!;
        paint(done || t >= END ? END + 0.2 : shown);
        // through black, slowly enough to be calm
        const next = STILLS[n + 1]?.[0] ?? Infinity;
        const dim = done ? 0 : Math.max(n ? 1 - span(t, from, from + 0.4) : 0, span(t, next - 0.35, next));
        if (dim > 0) {
          c.globalAlpha = smooth(dim);
          c.fillStyle = '#060201';
          c.fillRect(0, 0, w, h);
          c.globalAlpha = 1;
        }
        return;
      }
      paint(t, time);
      chrome(t, time);
    },
    finish() {
      done = true;
      for (const node of lines) node.style.opacity = '0';
    },
    dispose() {
      for (const node of lines) node.remove();
      // give the memory back now, not when the collector comes round
      for (const x of [room, lid, ...lit.map((l) => l.face), fires, shafts, mist, shape, rim, words, veins, black, ember]) x.width = x.height = 0;
    },
  };
}

export default {
  rarity: 'PRIMORDIAL',
  seconds: END,
  skinAt: FORGE,
  assets: [
    'scene/primordial_cave', 'scene/primordial_pillars', 'scene/primordial_gem', 'scene/primordial_gem1',
    'scene/primordial_facets', 'scene/primordial_vein', 'scene/primordial_frame', 'vault/room', 'vault/plinth',
  ],
  build,
} satisfies VaultScene;
