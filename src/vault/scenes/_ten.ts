/**
 * Ten at once: ten small geodes roll out of one door into a felt tray, and the seam of each says what it
 * truly is before anything opens. Then they open from the plainest up. Legendary and better leave the
 * tray for a scene of their own, the best of all last. The order in the tray is the order of the draw.
 *
 * The tray, its stones and the light are painted on the stage's canvas; the skins are elements above it.
 */
import { hash, TAU } from '../../render/fxMath';
import { sprite } from '../../render/sprites';
import { animate, button, el, type UiContext } from '../../ui/dom';
import { createFx, PRISM } from '../fx';
import { starsOf } from '../stars';
import { cardNode, dustImg, starPip } from '../uiArt';
import { SKIN_RARITY } from '../types';
import { canvas, EMBER, REST, restPicture, tintSeam, insets } from './_shell';
import { doorCues, GLOW, SEAM, SWING } from './roll';
import { tierOf, type Find, type Stage } from './stage';
import type { ScenePlayer, VaultScene } from './types';

/** The first stone is out as soon as the door gives way. */
const FIRST = SWING + 0.36;
const EACH = 0.09;
const TRAVEL = 0.72;
/** All ten lie still, and there is time to read them. */
const LANDED = FIRST + EACH * 9 + TRAVEL + 0.12;
const READ = 0.55;
const FRAMES = 24;
const CELL = 200;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOut = (k: number): number => 1 - (1 - k) ** 3;
const easeInOut = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const easeBack = (k: number): number => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;

interface Place {
  find: Find;
  tier: number;
  box: HTMLButtonElement;
  /** A star was earned by this copy. */
  up: boolean;
  /** The middle of its card on the stage. */
  x: number;
  y: number;
  /** When it opened, by the painter's clock; -1 while it is shut. */
  open: number;
  /** How far it stands before the player, 0 in its hollow. */
  show: number;
  /** When the crystals round an Epic begin to grow. */
  crown: number;
  /** When it became the turn of this one. */
  turn: number;
  /** Out of the tray, in a scene of its own. */
  away: boolean;
}

/** Worth in the last picture of the tray: the rarest first, and a new skin before a copy. */
export const worth = (f: { rarity: Find['rarity']; duplicate: boolean }): number => tierOf(f.rarity) * 2 + (f.duplicate ? 0 : 1);

/** The finds with a scene of their own, in the order they play: every Legendary and better, and always the best. */
export const greatOf = (finds: readonly Find[], best: Find): Find[] =>
  [...finds.filter((f) => f !== best && tierOf(f.rarity) >= 3).sort((a, b) => worth(a) - worth(b)), best];

/** Wood, brass and felt, with a hollow for every stone. */
function paintTray(w: number, h: number, wells: ReadonlyArray<{ x: number; y: number }>, card: number, px: number): HTMLCanvasElement {
  return canvas(Math.round(w * px), Math.round(h * px), (c) => {
    c.scale(px, px);
    const round = (inset: number, r: number): void => {
      c.beginPath();
      c.roundRect(inset, inset, w - inset * 2, h - inset * 2, r);
    };
    const wood = c.createLinearGradient(0, 0, 0, h);
    wood.addColorStop(0, '#d08a48');
    wood.addColorStop(0.08, '#a5612c');
    wood.addColorStop(0.9, '#7a411c');
    wood.addColorStop(1, '#4c230d');
    round(1.5, 22);
    c.fillStyle = wood;
    c.fill();
    c.save();
    c.clip();
    // the grain of the rim
    for (let i = 0; i < 46; i++) {
      c.globalAlpha = 0.1 + hash(i * 3.1) * 0.12;
      c.strokeStyle = i % 2 ? '#3a1807' : '#ffd9a0';
      c.lineWidth = 0.8;
      const y = hash(i * 7.7) * h;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(w * 0.3, y + 5, w * 0.7, y - 5, w, y + 2);
      c.stroke();
    }
    c.restore();
    c.strokeStyle = '#2a130c';
    c.lineWidth = 3;
    round(1.5, 22);
    c.stroke();
    c.strokeStyle = 'rgba(255,226,170,.55)';
    c.lineWidth = 1.5;
    round(4, 19.5);
    c.stroke();
    // a brass lip, then the felt lying lower
    const brass = c.createLinearGradient(0, 0, w, h);
    ['#fff0b4', '#e0a02c', '#8a5512', '#ffdf86', '#b47718'].forEach((color, i) => brass.addColorStop(i / 4, color));
    c.strokeStyle = brass;
    c.lineWidth = 3.5;
    round(12, 13);
    c.stroke();
    c.strokeStyle = '#2a130c';
    c.lineWidth = 1.2;
    round(14.2, 11.5);
    c.stroke();
    const felt = c.createRadialGradient(w / 2, h * 0.4, 20, w / 2, h / 2, Math.hypot(w, h) * 0.56);
    felt.addColorStop(0, '#1f8a70');
    felt.addColorStop(0.6, '#10604f');
    felt.addColorStop(1, '#072f2a');
    round(14.8, 11);
    c.fillStyle = felt;
    c.fill();
    c.save();
    c.clip();
    for (let i = 0; i < 1500; i++) {
      c.globalAlpha = 0.05 + hash(i * 1.7) * 0.07;
      c.fillStyle = i % 2 ? '#bff5df' : '#021613';
      c.fillRect(hash(i * 2.3) * w, hash(i * 5.9) * h, 1.6, 0.8);
    }
    c.globalAlpha = 1;
    // the rim throws its shadow on the felt
    const shade = c.createLinearGradient(0, 14, 0, 40);
    shade.addColorStop(0, 'rgba(2,14,12,.62)');
    shade.addColorStop(1, 'rgba(2,14,12,0)');
    c.fillStyle = shade;
    c.fillRect(0, 14, w, 30);
    for (const { x, y } of wells) {
      const r = card * 0.55;
      c.save();
      c.translate(x, y);
      c.scale(1, 1.06);
      const dip = c.createRadialGradient(0, r * 0.2, r * 0.1, 0, 0, r);
      dip.addColorStop(0, 'rgba(3,30,26,.35)');
      dip.addColorStop(0.75, 'rgba(2,22,19,.62)');
      dip.addColorStop(1, 'rgba(2,18,16,.75)');
      c.fillStyle = dip;
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = 'rgba(160,255,222,.4)';
      c.beginPath();
      c.arc(0, 0, r, 0.35, Math.PI - 0.35);
      c.stroke();
      c.strokeStyle = 'rgba(0,10,8,.6)';
      c.beginPath();
      c.arc(0, 0, r, Math.PI + 0.3, TAU - 0.3);
      c.stroke();
      c.restore();
    }
    c.restore();
    for (const [x, y] of [[13, 13], [w - 13, 13], [13, h - 13], [w - 13, h - 13]] as const) {
      const pin = c.createRadialGradient(x - 2, y - 2.5, 0.5, x, y, 6.5);
      pin.addColorStop(0, '#fffbe0');
      pin.addColorStop(0.45, '#f0b63c');
      pin.addColorStop(1, '#8a5512');
      c.fillStyle = pin;
      c.strokeStyle = '#2a130c';
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(x, y, 6, 0, TAU);
      c.fill();
      c.stroke();
    }
  });
}

/** One point of amethyst, standing on the middle of its foot. */
const paintPoint = (): HTMLCanvasElement => canvas(72, 150, (c) => {
  const face = (points: ReadonlyArray<readonly [number, number]>, color: string): void => {
    c.fillStyle = color;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.fill();
  };
  face([[36, 3], [66, 44], [56, 147], [16, 147], [6, 44]], '#3b0f63');
  face([[36, 8], [10, 45], [19, 143], [28, 143], [27, 48]], '#9a45ea');
  face([[36, 8], [27, 48], [28, 143], [45, 143], [47, 48]], '#d59bff');
  face([[36, 8], [47, 48], [45, 143], [54, 143], [62, 45]], '#6f23b8');
  face([[36, 8], [10, 45], [27, 48]], '#eccbff');
  face([[36, 8], [47, 48], [62, 45]], '#a35cf0');
  c.globalAlpha = 0.85;
  face([[31, 54], [34, 54], [33, 118], [31, 118]], '#ffffff');
});

export interface Ten {
  /** Out of the door, into the tray and open, to the last picture. */
  play(): Promise<void>;
}

export interface TenOptions {
  stage: Stage;
  ui: UiContext;
  finds: readonly Find[];
  best: Find;
  sceneOf(find: Find): VaultScene;
  /** Between two scenes: wait for the player. */
  pause(label: string): Promise<void>;
  /** A card of the finished tray was tapped. */
  look(find: Find): void;
}

/** Everything is made and laid out here, behind the shut door. */
export function createTen({ stage, ui, finds, best, sceneOf, pause, look }: TenOptions): Ten {
  const { base, clock, content } = stage;
  const { ctx } = base;
  const grid = el('div', 'vo-ten', '', 'vault-summary');
  const title = el('h2', 'vo-ten-title', 'Your ten finds');
  title.setAttribute('role', 'status');
  let finished = false;
  let naming = 0;

  const places: Place[] = finds.map((find) => {
    const cls = `r-${find.rarity.toLowerCase()}`;
    const box = button(`vo-slot ${cls} is-shut`, '', undefined, () => {
      if (!finished) return;
      ui.sound.ui('tap');
      title.innerHTML = `<span></span><small class="${cls}">${SKIN_RARITY[find.rarity].label}</small>`;
      title.firstElementChild!.textContent = find.skin.name;
      window.clearTimeout(naming);
      naming = window.setTimeout(() => (title.textContent = 'Your ten finds'), 2600);
      look(find);
    });
    box.setAttribute('aria-label', `${find.skin.name}, ${SKIN_RARITY[find.rarity].label}, ${find.duplicate ? `copy ${find.copies}, ${find.dust.toLocaleString('en-US')} dust` : 'new'}`);
    const turn = el('span', 'vo-turn');
    turn.append(cardNode(el('span'), find.skin, false, true));
    const star = starsOf(find.skin.id, find.copies);
    const up = star > starsOf(find.skin.id, find.copies - 1);
    if (up) turn.append(el('span', 'vo-up', `${starPip(true)}${star}`));
    box.append(turn, el('span', `vo-slot-tag${find.duplicate ? '' : ' is-new'}`, find.duplicate ? `Copy ${find.copies}` : '<i></i>New'));
    return { find, tier: tierOf(find.rarity), box, up, x: 0, y: 0, open: -1, crown: 0, turn: -1, away: false, show: 0 };
  });
  const finest = places.find((p) => p.find === best)!;
  for (const pic of places.flatMap((p) => [...p.box.querySelectorAll('img')])) void pic.decode().catch(() => undefined);

  const fx = createFx(ctx);
  /** What belongs to the tray and rises with it. */
  const onTray = createFx(ctx);
  fx.warm([...new Set(places.flatMap((p) => [SKIN_RARITY[p.find.rarity].color, SEAM[p.tier]!, GLOW[p.tier]!])), '#fff4dc', '#ffe9c4', '#c9b79c', '#ffd23f', '#ffffff', '#140702', '#ffb347', '#3f9dff', '#7fd0ff', '#bde3ff', '#d59bff', ...PRISM]);
  for (const tier of new Set(places.map((p) => p.tier))) if (tier >= 1) fx.warm([GLOW[tier]!, SEAM[tier]!], [12]);
  const shells = new Map(places.map((p) => [p.tier, stage.shell(p.find.rarity)]));
  const small = canvas(CELL, CELL, (c) => c.drawImage(restPicture(), 0, 0, CELL, CELL));
  const lights = new Map([...new Set(places.map((p) => p.tier))].map((tier) => {
    const seam = sprite('vault/roll_restseam');
    return [tier, canvas(CELL, CELL, (c) => {
      if (seam) tintSeam(c, seam, CELL, SEAM[tier]!);
    })] as const;
  }));
  const point = paintPoint();

  /** The tray for the screen as it is now; `order` runs along its rows from the top. */
  let geo = { w: 0, h: 0, card: 82, tray: small as HTMLCanvasElement, tx: 0, ty: 0, tw: 0, th: 0 };
  let order: Place[] = places;
  function layOut(): void {
    const { w: fullW, h: fullH } = stage.size();
    const wide = fullW > fullH * 1.15;
    // what the notch and the home bar leave
    const edge = insets(content);
    const [W, H] = [fullW - edge.l - edge.r, fullH - edge.t - edge.b];
    const rows = wide ? [5, 5] : [2, 3, 3, 2];
    const rim = wide ? 34 : 40;
    const room = (H - (wide ? 126 : H < 620 ? 158 : 190) - rim) / rows.length;
    const card = Math.floor(Math.min((room - 15) / 1.3, (W - 24 - rim - (rows[1]! - 1) * 12) / rows[1]!, wide || W > 500 ? 150 : 94));
    grid.style.setProperty('--card', `${card}px`);
    grid.replaceChildren();
    let next = 0;
    for (const n of rows) {
      const row = el('div', 'vo-row');
      for (let i = 0; i < n; i++) row.append(order[next++]!.box);
      grid.append(row);
    }
    content.classList.add('is-ten');
    if (!grid.isConnected) content.replaceChildren(title, grid);
    const frame = stage.node.getBoundingClientRect();
    let [left, top, right, foot] = [W, H, 0, 0];
    for (const p of places) {
      const at = p.box.firstElementChild!.getBoundingClientRect();
      p.x = at.left - frame.left + at.width / 2;
      p.y = at.top - frame.top + at.height / 2;
      left = Math.min(left, p.x - card / 2);
      right = Math.max(right, p.x + card / 2);
      top = Math.min(top, p.y - card * 0.65);
      foot = Math.max(foot, p.y + card * 0.65);
    }
    const pad = rim / 2 + 5;
    const [tw, th] = [right - left + pad * 2, foot - top + pad * 2 + 8];
    const [tx, ty] = [left - pad, top - pad + 1];
    // painted once for a screen: a new order only changes who lies where
    if (geo.w !== W || geo.h !== H) {
      geo = { w: W, h: H, card, tx, ty, tw, th, tray: paintTray(tw, th, places.map((p) => ({ x: p.x - tx, y: p.y - ty })), card, Math.min(2, window.devicePixelRatio || 1)) };
    }
    content.style.transformOrigin = `${stage.size().x}px ${stage.size().y}px`;
  }
  content.classList.add('is-waiting');
  layOut();

  // ---------------------------------------------------------------- what is painted
  let time = 0;
  let landed = false;
  /** The whole tray, stones and all, fades while one of them has the stage. */
  let there = 1;
  const flying = { p: null as Place | null, k: 0 };
  /** Which stone comes out of the door when: the far end of the tray fills first. */
  let queue = [...places].sort((a, b) => b.y - a.y || a.x - b.x);
  const sounds = new Set<string>();
  const once = (key: string, go: () => void): void => {
    if (sounds.has(key)) return;
    sounds.add(key);
    if (!clock.skipped) go();
  };

  /** The finer the stone, the more light it gives: the player sees it before it opens. */
  function halo(p: Place, x: number, y: number, size: number, lit: number): void {
    const color = GLOW[p.tier]!;
    const beat = 0.5 + 0.5 * Math.sin(time * (2 + p.tier * 0.5) + p.x);
    if (p.tier === 5) {
      // it burns in a dark of its own, or its light would only turn the felt pale
      fx.glow(x, y, size * 1.25, '#140702', 0.85 * lit * there);
      fx.glow(x, y, size * 0.9, '#140702', 0.6 * lit * there);
      ctx.globalCompositeOperation = 'lighter';
      fx.rays({ x, y, r: size * 1.5, color: EMBER, alpha: 0.75, speed: -0.22, n: 12 }, lit * there);
      fx.rays({ x, y, r: size * 1.3, color, alpha: 0.8, speed: 0.5, n: 12 }, lit * there);
      fx.glow(x, y, size * (1.24 + 0.1 * beat), EMBER, 0.75 * lit * there);
      fx.glow(x, y, size * (0.86 + 0.08 * beat), color, lit * there * (0.75 + 0.25 * beat));
      ctx.globalCompositeOperation = 'source-over';
    } else {
      ctx.globalCompositeOperation = 'lighter';
      if (p.tier >= 3) fx.rays({ x, y, r: size * (0.95 + 0.1 * p.tier), color, alpha: 0.55, speed: 0.5, n: 12 }, lit);
      fx.glow(x, y, size * (0.6 + 0.09 * p.tier), color, lit * (0.26 + 0.1 * p.tier) * (0.75 + 0.25 * beat));
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = there;
  }

  function stone(p: Place, x: number, y: number, size: number, lit: number): void {
    const half = size / 2;
    ctx.drawImage(small, x - half, y - half, size, size);
    if (lit > 0) {
      ctx.globalAlpha = there * Math.min(1, lit);
      ctx.drawImage(lights.get(p.tier)!, x - half, y - half, size, size);
      ctx.globalAlpha = there;
    }
  }

  /** Six points of crystal stand up round an Epic as it opens, and stay. */
  function crown(p: Place, k: number): void {
    const { card } = geo;
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + ((i - 4) / 4) * 1.75;
      const grow = easeBack(clamp01((k - Math.abs(i - 4) * 0.035) / 0.24));
      if (grow <= 0) continue;
      const len = card * (i % 2 ? 0.44 : 0.58) * grow;
      ctx.save();
      ctx.translate(p.x + Math.cos(a) * card * 0.36, p.y + Math.sin(a) * card * 0.48);
      ctx.rotate(a + Math.PI / 2);
      ctx.drawImage(point, -len * 0.24, -len * 0.82, len * 0.48, len);
      ctx.restore();
    }
  }

  const cues = doorCues({ sound: stage.sound, buzz: base.buzz });
  function painter(): ScenePlayer {
    if (geo.w !== stage.size().w || geo.h !== stage.size().h) {
      layOut();
      queue = [...places].sort((a, b) => b.y - a.y || a.x - b.x);
    }
    const frames = sprite('vault/roll_geode');
    return {
      frame(t, dt) {
        time += dt;
        const { u, x: cx, y: cy } = base;
        const { card } = geo;
        const full = card * 1.12;
        if (!landed) {
          stage.door.stay();
          stage.door.at(t);
          if (!clock.skipped) cues(t);
          base.dim(0.55 * easeInOut(clamp01((t - FIRST - 0.5) / 0.8)));
        }
        // the tray comes up to meet them, and has covered the door by the time the last one is in
        const up = landed ? 0 : (1 - easeOut(clamp01((t - FIRST + 0.35) / 0.45))) * geo.h * 0.6 + (1 - easeInOut(clamp01((t - FIRST - 0.15) / 1.1))) * Math.max(0, cy + 60 * u - geo.ty);
        ctx.globalAlpha = there;
        if (there > 0) ctx.drawImage(geo.tray, geo.tx, geo.ty + up, geo.tw, geo.th);

        // light first, then the stones: no glow lies over a neighbour
        for (let i = 0; i < queue.length; i++) {
          const p = queue[i]!;
          const q = landed ? 9 : t - FIRST - i * EACH - TRAVEL;
          if (p.away || p.open >= 0 || q <= 0) continue;
          const shake = p.turn >= 0 ? clamp01((time - p.turn) / 0.3) : 0;
          halo(p, p.x, p.y + up, full * (1 + 0.12 * shake), clamp01(q / 0.08) * (1 + shake * 0.4));
        }
        for (let i = 0; i < queue.length; i++) {
          const p = queue[i]!;
          if (p.away) continue;
          ctx.globalAlpha = there;
          if (p.open >= 0) {
            const k = time - p.open;
            if (p.tier >= 2) {
              ctx.globalCompositeOperation = 'lighter';
              fx.glow(p.x, p.y, card * (1 + 0.14 * p.tier), GLOW[p.tier]!, there * 0.5 * clamp01(k * 5));
              ctx.globalCompositeOperation = 'source-over';
              ctx.globalAlpha = there;
            }
            if (p.tier >= 3) fx.rays({ x: p.x, y: p.y, r: card * (0.95 + 0.1 * p.tier), color: GLOW[p.tier]!, alpha: 0.5, speed: 0.3, n: 12 }, there);
            ctx.globalAlpha = there;
            if (p.tier === 2) crown(p, time - p.crown);
            if (p.open > 0 && k < 0.5) {
              const shell = shells.get(p.tier)!;
              const s = full / (REST * u);
              shell.pieces.forEach((piece, j) => shell.piece(j, p.x - cx - piece.x * u * (1 - s) + piece.x * k * 1.6 * u, p.y - cy - piece.y * u * (1 - s) + (piece.y * k * 1.2 + 420 * k * k - 60 * k) * u, (j % 2 ? 1 : -1) * k * 5, s, there * clamp01((0.5 - k) * 4)));
              ctx.globalAlpha = there;
            }
            continue;
          }
          const go = landed ? 1 : (t - FIRST - i * EACH) / TRAVEL;
          if (go <= 0) continue;
          if (go >= 1) {
            const q = landed ? 9 : t - FIRST - i * EACH - TRAVEL;
            once(`land ${i}`, () => {
              stage.sound(p.tier >= 2 ? 'sealStep' : 'mineHit');
              base.buzz(p.tier >= 3 ? 25 : 6);
              onTray.ring(p.x, p.y, card * 0.4, card * (0.62 + 0.08 * p.tier), 0.35, SEAM[p.tier]!, 3 + p.tier);
              if (p.tier >= 3) onTray.burst(p.x, p.y, p.tier === 5 ? 14 : 8, [GLOW[p.tier]!, '#fff4dc'], p.tier === 5 ? 280 : 150, 'star');
            });
            const shake = p.turn >= 0 ? clamp01((time - p.turn) / 0.3) : 0;
            const pop = 1 + 0.1 * Math.sin(Math.PI * clamp01(q / 0.16)) + 0.12 * shake;
            stone(p, p.x + Math.sin(time * 70) * 2.4 * shake, p.y + up, full * pop, clamp01(q / 0.08) * (1 + shake * 0.4));
            continue;
          }
          // out of the doorway, down the track, over the rim and into its hollow
          const k = go ** 1.25;
          const from = cy - 62 * u;
          const to = p.y + up;
          const size = full * (0.3 + 0.7 * easeOut(k)) * (1 + 0.16 * Math.sin(Math.PI * clamp01((k - 0.45) / 0.55)));
          const x = cx + (p.x - cx) * easeInOut(clamp01((k - 0.12) / 0.88));
          const y = from + (to - from) * k - Math.sin(Math.PI * clamp01((k - 0.3) / 0.7)) * 34 * u;
          ctx.globalAlpha = clamp01(go * 7);
          fx.glow(x, y + size * 0.4, size * 0.5, '#140702', 0.6 * (1 - k), 0.3);
          ctx.globalAlpha = clamp01(go * 7);
          if (frames) {
            const cell = Math.floor((1 - go) * FRAMES * 1.6) % FRAMES;
            ctx.drawImage(frames, (cell % 6) * CELL, ((cell / 6) | 0) * CELL, CELL, CELL, x - size / 2, y - size / 2, size, size);
          } else ctx.drawImage(small, x - size / 2, y - size / 2, size, size);
        }
        // its light goes with the card that is shown
        for (const p of queue) {
          if (!p.show) continue;
          const [x, y] = [p.x + (geo.w / 2 - p.x) * p.show, p.y + (geo.h * 0.41 - p.y) * p.show];
          const r = (150 + 36 * p.tier) * u * (0.4 + 0.6 * p.show);
          fx.glow(x, y, r * 1.5, '#140702', 0.8 * p.show);
          ctx.globalCompositeOperation = 'lighter';
          if (p.tier) fx.rays({ x, y, r: r * 1.5, color: GLOW[p.tier]!, alpha: 0.4 + 0.12 * p.tier, speed: 0.4, n: 12 }, p.show);
          fx.glow(x, y, r, GLOW[p.tier]!, (0.4 + 0.14 * p.tier) * p.show);
          ctx.globalCompositeOperation = 'source-over';
        }
        const own = flying.p;
        if (own) {
          // the size of the resting stone is the size its scene begins with
          const e = easeInOut(flying.k);
          const s = (full * 1.12) / (REST * u);
          const x = own.x + (cx - own.x) * e;
          const y = own.y + (cy - own.y) * e - Math.sin(flying.k * Math.PI) * 26 * u;
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'lighter';
          fx.glow(x, y, (90 + 60 * e) * u, GLOW[own.tier]!, 0.7 * (1 - e * 0.6));
          ctx.globalCompositeOperation = 'source-over';
          shells.get(own.tier)!.whole(1, x - cx, y - cy, s + (1 - s) * e);
        }
        ctx.globalAlpha = 1;
        ctx.save();
        ctx.translate(0, up);
        onTray.frame(dt);
        ctx.restore();
        fx.frame(dt);
      },
      finish() {
        landed = true;
        stage.outside();
        fx.clear();
        onTray.clear();
      },
      dispose() {
        fx.clear();
        onTray.clear();
      },
    };
  }

  // ---------------------------------------------------------------- what happens
  /** The canvas and the cards over it share one camera. */
  function camera(p: Place | null, zoom: number): void {
    const rise = p ? -(p.y - base.y) * (zoom - 1) : 0;
    base.camera(rise, zoom);
    content.style.transform = zoom === 1 ? '' : `translate(0, ${rise}px) scale(${zoom})`;
  }

  /** The one that is shown now: its name stands under it. */
  const now = el('p', 'vo-now');
  /** One card after another leaps out of its stone, stands large before the player and flies home. A tap goes on. */
  async function parade(list: readonly Place[], life: number, gap: number): Promise<void> {
    if (!list.length) return;
    const total = life + gap * (list.length - 1);
    const big = Math.min(230 * base.u, geo.w * 0.6, geo.h * 0.34) / geo.card;
    const [cx, cy] = [geo.w / 2, geo.h * 0.41];
    if (!stage.calm) content.append(now);
    let named = -1;
    const home = new Set<Place>();
    await clock.tween(total, (whole) => {
      list.forEach((p, i) => {
        const k = clamp01((whole * total - i * gap) / life);
        if (k <= 0 || home.has(p)) return;
        open(p, stage.calm);
        if (stage.calm) return;
        // up out of the stone, a little too large, a held moment, then home and down with a knock
        const out = easeBack(clamp01(k / 0.26));
        const back = clamp01((k - 0.7) / 0.3) ** 2;
        const s = (0.4 + (big - 0.4) * out) * (1 - back) + back;
        const far = Math.min(1, out) * (1 - back);
        const lift = Math.sin(Math.PI * clamp01((k - 0.7) / 0.3)) * -34;
        p.box.classList.add('is-shown');
        p.box.style.zIndex = String(20 + i);
        p.box.style.transform = `translate(${(cx - p.x) * far}px, ${(cy - p.y) * far + lift}px) scale(${s}) rotate(${(1 - clamp01(k / 0.3)) * (i % 2 ? 9 : -9) + back * (1 - back) * (p.x < cx ? -24 : 24)}deg)`;
        p.show = far;
        if (named < i && k < 0.7) {
          named = i;
          now.className = `vo-now r-${p.find.rarity.toLowerCase()}`;
          now.innerHTML = `<b></b><span>${SKIN_RARITY[p.find.rarity].label}</span>`;
          now.firstElementChild!.textContent = p.find.skin.name;
          now.style.top = `${cy + geo.card * big * 0.65 + 7 * big + 4}px`;
        }
        if (named === i) now.style.opacity = String(clamp01(k / 0.2) * (1 - clamp01((k - 0.68) / 0.08)));
        if (k >= 1) {
          home.add(p);
          rest(p);
          if (!clock.skipped) {
            stage.sound('mineHit');
            base.buzz(6 + p.tier * 5);
            fx.ring(p.x, p.y, geo.card * 0.45, geo.card * (0.85 + 0.2 * p.tier), 0.32, SEAM[p.tier]!, 4 + p.tier);
          }
        }
      });
    });
    now.remove();
    for (const p of list) {
      open(p, true);
      rest(p);
    }
  }
  function rest(p: Place): void {
    p.show = 0;
    p.box.style.zIndex = p.box.style.transform = '';
    p.box.classList.remove('is-shown');
  }

  /** `flat`: it opens where it lies. */
  function open(p: Place, flat = false): void {
    if (p.open >= 0) return;
    p.open = p.crown = time;
    p.box.classList.remove('is-shut');
    if (clock.skipped) return;
    const color = SKIN_RARITY[p.find.rarity].color;
    if (flat) animate(p.box, [{ transform: 'scale(0.35)', opacity: 0 }, { transform: `scale(${1.08 + 0.05 * p.tier})`, opacity: 1, offset: 0.55 }, { transform: 'none', opacity: 1 }],
      { duration: 260 + p.tier * 50, easing: 'cubic-bezier(.2,.9,.3,1)' });
    if (p.tier === 0) {
      // called again at once it is one more knock of the ripple
      stage.sound('skinCommon');
      fx.burst(p.x, p.y, 5, ['#ffe9c4', '#c9b79c'], 130, 'spark');
    } else if (p.tier === 1) {
      stage.sound('starLand');
      fx.ring(p.x, p.y, geo.card * 0.4, geo.card * 1.05, 0.42, '#7fd0ff', 5);
      // a splash: drops thrown up that fall again
      for (let i = 0; i < 14; i++) {
        const a = -Math.PI * (0.08 + 0.84 * (i / 13));
        fx.emit({ kind: 'spark', x: p.x, y: p.y, vx: Math.cos(a) * 190, vy: Math.sin(a) * (190 + hash(i * 3.3 + p.x) * 90), g: 640, color: i % 3 ? '#3f9dff' : '#bde3ff', size: 5 + hash(i + p.y) * 5, life: 0.6 });
      }
    } else {
      // its own cue is written for the whole scene; here it only breaks
      stage.sound('mineBreak');
      stage.sound('starLand');
      base.buzz([20, 20, 30]);
      fx.ring(p.x, p.y, geo.card * 0.5, geo.card * 1.7, 0.55, color, 8);
      fx.burst(p.x, p.y, 26, [color, '#d59bff', '#fff4dc'], 330, 'star');
    }
    if (p.up) {
      stage.sound('starLand');
      fx.burst(p.x + geo.card * 0.34, p.y - geo.card * 0.5, 9, ['#ffd23f', '#fff4dc'], 160, 'star');
    }
  }

  /** Back at the tray: it stands as it was left. */
  function back(): void {
    flying.p = null;
    there = 1;
    landed = true;
    content.classList.remove('is-waiting');
    content.classList.add('is-ten');
    content.replaceChildren(title, grid);
    void stage.show(painter, 0);
    stage.outside();
    base.camera(0);
    base.dim(0.55);
    base.plinth(0);
  }

  async function own(p: Place, more: boolean): Promise<void> {
    stage.taps(true);
    p.turn = time;
    stage.sound('sealStep');
    await clock.tween(0.3);
    if (clock.skipped) return;
    p.away = true;
    flying.p = p;
    // the open door is still there behind the tray: the eye follows the stone through it into its hall
    stage.door.tint(GLOW[p.tier]!);
    stage.door.hall(p.find.rarity);
    await clock.tween(0.7, (k) => {
      flying.k = k;
      if (!stage.calm) stage.door.enter(clamp01(k * 1.3 - 0.3));
      there = 1 - easeInOut(clamp01(k * 1.25));
      grid.style.opacity = String(there);
      base.dim(0.55 * there);
    });
    grid.style.opacity = '';
    if (clock.skipped) return;
    content.classList.remove('is-ten');
    content.replaceChildren();
    stage.taps(false);
    // two of a kind: the first of them goes by faster
    const twin = p.tier < 5 && finds.filter((f) => f.rarity === p.find.rarity).length > 1;
    clock.pace = twin && more ? 1 / 0.6 : 1;
    await stage.play(sceneOf(p.find), p.find);
    clock.pace = 1;
    if (more && clock.skipped) return;
    await stage.words(p.find, more);
    if (more) {
      stage.taps(true);
      await clock.tween(1.5);
    } else await pause('See all ten');
    p.open = 0;
    p.box.classList.remove('is-shut');
    p.away = false;
    back();
  }

  return {
    async play() {
      const scenes = greatOf(finds, best).map((f) => places.find((p) => p.find === f)!);
      stage.taps(true);
      await stage.show(painter, LANDED);
      landed = true;
      stage.outside();
      base.dim(0.55);
      title.style.visibility = 'hidden';
      content.classList.remove('is-waiting');
      await clock.tween(READ);
      const of = (tier: number): Place[] => order.filter((p) => p.tier === tier && !scenes.includes(p));
      await parade(of(0), 0.72, 0.44);
      await parade(of(1), 0.92, 0.6);
      for (const p of of(2)) {
        p.turn = time;
        await clock.tween(0.24);
        await parade([p], 1.2, 0);
      }
      for (const p of scenes) {
        if (clock.skipped) break;
        await own(p, p !== finest);
      }

      // the finished tray, the rarest first
      stage.taps(false);
      clock.pace = 1;
      camera(null, 1);
      if (flying.p || !grid.isConnected || !landed) back();
      const was = new Map(places.map((p) => [p, { x: p.x, y: p.y }]));
      order = [...places].sort((a, b) => worth(b.find) - worth(a.find));
      layOut();
      for (const p of places) {
        const from = was.get(p)!;
        p.away = false;
        p.open = 0;
        // the crystals grow again where the card comes to lie
        p.crown = stage.calm ? -9 : time + 0.25;
        p.box.classList.remove('is-shut');
        animate(p.box, [{ transform: `translate(${from.x - p.x}px, ${from.y - p.y}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.3,.8,.3,1)' });
      }
      grid.style.opacity = '';
      title.style.visibility = '';
      finest.box.classList.add('is-finest');
      base.dim(0.6);
      const dust = finds.reduce((sum, f) => sum + f.dust, 0);
      const fresh = finds.filter((f) => !f.duplicate).length;
      const risen = places.filter((p) => p.up).length;
      const parts = [`${fresh} new`, risen ? `${risen} ${risen === 1 ? 'star' : 'stars'}` : ''].filter(Boolean).join(', ');
      content.append(el('p', 'vo-total', `<b>${parts}</b>${dust ? `<span>${dustImg()}+${dust.toLocaleString('en-US')} dust</span>` : ''}`));
      finished = true;
    },
  };
}
