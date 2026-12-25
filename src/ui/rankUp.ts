/**
 * The rank-up ceremony: a warm workshop hall, a banner that drops from the rafters, and the
 * player's own hammer striking the old badge into the new one. Everything that matters has
 * happened within about a second; a tap anywhere sends it away (celebrate.ts).
 */
import { hammerVisual } from '../game/balance';
import { drawSprite } from '../render/sprites';
import { drawStageHammer } from '../vault/skinArt';
import { glow, rays, sparkle } from './art';
import { el, type Painter, type UiContext } from './dom';
import { baked, drift, impact, levelStamp, PLATE_H, PLATE_W, shade, shards } from './prizeStage';
import { rankAt, rankSprite } from './sheetRoad';

/** Seconds from the start to the blow that turns the badge. */
export const RANK_STRIKE = 0.5;

const TAU = Math.PI * 2;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOut = (v: number): number => 1 - (1 - clamp01(v)) ** 3;
const spring = (v: number): number => (v >= 1 ? 1 : 1 - Math.exp(-7 * v) * Math.cos(11 * v));

let beams: HTMLCanvasElement | null = null;

/** Broad shafts of afternoon light, painted once and then only turned. */
function beamWheel(): HTMLCanvasElement {
  if (beams) return beams;
  const R = 320;
  beams = document.createElement('canvas');
  beams.width = beams.height = R * 2;
  const ctx = beams.getContext('2d')!;
  const g = ctx.createRadialGradient(R, R, R * 0.08, R, R, R);
  g.addColorStop(0, 'rgba(255,240,170,0.75)');
  g.addColorStop(0.55, 'rgba(255,196,70,0.28)');
  g.addColorStop(1, 'rgba(255,170,40,0)');
  ctx.fillStyle = g;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.moveTo(R, R);
    ctx.arc(R, R, R, a, a + TAU / 24);
    ctx.closePath();
    ctx.fill();
  }
  return beams;
}

/** The hall behind the ceremony: honey light in the middle, dark timber round the edges. */
export function paintRankHall(
  ctx: CanvasRenderingContext2D, w: number, h: number,
  s: { x: number; y: number; r: number; time: number; age: number; calm: boolean },
): void {
  const t = s.calm ? 0 : s.time;
  const after = s.calm ? 1 : s.age - RANK_STRIKE;
  const lit = after >= 0 ? 1 : 0.45 + 0.2 * clamp01(s.age / RANK_STRIKE);
  const reach = Math.hypot(w, h) * 0.62;
  ctx.fillStyle = '#220C03';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(baked('rank-hall', 256, 256, (c) => {
    const sky = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    sky.addColorStop(0, '#FFD873');
    sky.addColorStop(0.2, '#E8902A');
    sky.addColorStop(0.46, '#9C4515');
    sky.addColorStop(0.75, '#4A1D0A');
    sky.addColorStop(1, '#220C03');
    c.fillStyle = sky;
    c.fillRect(0, 0, 256, 256);
  }), s.x - reach, s.y - reach, reach * 2, reach * 2);
  // plank seams, so the warmth reads as wood
  ctx.fillStyle = 'rgba(40,14,2,0.28)';
  const plank = Math.max(48, w / 7);
  for (let x = plank * 0.5; x < w; x += plank) ctx.fillRect(x, 0, 2.5, h);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(s.x, s.y);
  ctx.rotate(t * 0.16);
  const size = reach * (after >= 0 ? 0.7 + 0.3 * easeOut(after / 0.35) : 0.55);
  ctx.globalAlpha = 0.6 * lit;
  ctx.drawImage(beamWheel(), -size, -size, size * 2, size * 2);
  ctx.restore();

  if (!s.calm) {
    // rings thrown out by the blow
    ctx.save();
    ctx.strokeStyle = '#FFF3B8';
    for (let i = 0; i < 3; i++) {
      const since = after - i * 0.12;
      if (since <= 0 || since > 0.7) continue;
      ctx.globalAlpha = 1 - since / 0.7;
      ctx.lineWidth = 16 * (1 - since / 0.7) + 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 0.5 + since * s.r * 4.2, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    impact(ctx, s.x, s.y, s.r * 1.7, after);
    shards(ctx, s.x, s.y, after, 40, s.r * 0.95, RANK_SPLINTERS);
    drift(ctx, w, h, s.x, s.r * 1.3, '#FFC640', s.time, 30);
  }
  shade(ctx, w, h);
}

const RANK_SPLINTERS = ['#FFD23F', '#FF8A3D', '#FF5CA8', '#5CB8FF', '#2FE6C8'];

/** The banner the title and the new rank's name are written on. */
export function rankBanner(title: string, name: string): HTMLElement {
  const banner = el('div', 'rk-banner', '<i class="rk-rod"></i>');
  const cloth = el('div', 'rk-cloth');
  const h2 = el('h2', 'reveal-name');
  h2.textContent = name;
  cloth.append(el('b', 'rk-title', title), h2);
  banner.appendChild(cloth);
  return banner;
}

/** The anvil, the badge on it and the hammer that turns it into the next rank. */
export function rankForge(ui: UiContext, level: number, calm: boolean): Painter {
  const before = rankSprite(Math.max(1, level - 1));
  const after = rankSprite(level);
  const hue = rankAt(level).hue;
  return (ctx, time, w, h, age) => {
    const m = Math.min(w, h);
    const k = calm ? 1.2 : age - RANK_STRIKE;
    const struck = k >= 0;
    const cx = w * 0.48;
    const rest = h * 0.5;
    const size = m * 0.58;
    const squash = struck && !calm ? Math.exp(-9 * k) * Math.sin(k * 26) : 0;

    if (struck) {
      const open = easeOut(k / 0.35);
      rays(ctx, cx, rest, m * 0.47 * open, 14, time * 0.45, hue, 0.65);
      rays(ctx, cx, rest, m * 0.4 * open, 9, -time * 0.7, '#FFF4C8', 0.45);
      glow(ctx, cx, rest, m * 0.5, '#FFE27A', 0.8);
    }

    // the anvil: a brass-bound block of timber
    const top = rest + size * 0.38;
    const bw = m * 0.56;
    ctx.save();
    ctx.translate(0, squash * m * 0.03);
    ctx.fillStyle = 'rgba(30,10,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, top + m * 0.17, bw * 0.6, m * 0.045, 0, 0, TAU);
    ctx.fill();
    const wood = ctx.createLinearGradient(cx - bw / 2, 0, cx + bw / 2, 0);
    wood.addColorStop(0, '#5A2A0C');
    wood.addColorStop(0.4, '#B8702C');
    wood.addColorStop(1, '#4A200A');
    ctx.fillStyle = wood;
    ctx.strokeStyle = '#241004';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx - bw * 0.42, top, bw * 0.84, m * 0.15, m * 0.03);
    ctx.fill();
    ctx.stroke();
    const brass = ctx.createLinearGradient(0, top - m * 0.02, 0, top + m * 0.05);
    brass.addColorStop(0, '#FFF2B0');
    brass.addColorStop(0.5, '#F2B233');
    brass.addColorStop(1, '#8A4F08');
    ctx.fillStyle = brass;
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, top - m * 0.02, bw, m * 0.065, m * 0.022);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // the badge: the old one waits on the block, the blow turns it into the new one, which leaps up
    const leap = struck ? spring(k * 1.6) : 0;
    const bob = struck && !calm ? Math.sin(time * 2.2) * m * 0.008 : 0;
    const s = struck ? size * (0.72 + 0.36 * leap) : size * 0.72;
    const y = rest + size * 0.1 - leap * size * 0.12 + bob;
    ctx.save();
    ctx.translate(cx, y);
    ctx.scale(1 + squash * 0.28, 1 - squash * 0.28);
    if (!drawSprite(ctx, struck ? after : before, 0, 0, s)) {
      ctx.fillStyle = struck ? hue : '#8a6a44';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) ctx.lineTo(Math.sin((i * TAU) / 6) * s * 0.36, -Math.cos((i * TAU) / 6) * s * 0.36);
      ctx.fill();
    }
    ctx.restore();

    if (struck) {
      // the level comes down on the new badge like a die and rings
      const fall = calm ? 1 : clamp01(k / 0.13);
      const ring = calm ? 0 : Math.exp(-7 * Math.max(0, k - 0.13)) * Math.sin(Math.max(0, k - 0.13) * 27) * 0.2;
      const wide = s * 0.86 * (2.5 - 1.5 * fall * fall) * (1 + ring);
      const tall = wide * (PLATE_H / PLATE_W);
      ctx.save();
      ctx.globalAlpha = clamp01(fall * 2);
      ctx.drawImage(levelStamp(level), cx - wide / 2, y - tall * 0.56, wide, tall);
      ctx.restore();
    }

    if (calm) return;

    // the player's own hammer comes down on it, then lifts out of the picture
    const fall = clamp01((age - 0.18) / (RANK_STRIKE - 0.18));
    const gone = clamp01((k - 0.14) / 0.3);
    if (gone < 1) {
      const length = m * 0.36;
      const hitX = cx + size * 0.1;
      const hitY = rest - size * 0.16;
      const state = ui.engine.state();
      drawStageHammer(ctx, hammerVisual(state.hammerLevel, state.equippedHammer), {
        x: hitX + length * 0.95 + gone * m * 0.3,
        y: hitY + length * 0.32 - gone * m * 0.2,
        angle: struck ? -1.25 + easeOut(k / 0.3) * 1.1 : -0.1 - fall ** 3 * 1.15,
        length,
        squash: struck ? 1 - Math.max(0, squash) * 0.3 : 1,
        electric: 0,
        flash: struck ? Math.max(0, 1 - k / 0.15) : 0,
        alpha: clamp01(age / 0.12) * (1 - gone),
      }, time);
    }

    if (struck && k < 0.7) {
      const out = easeOut(k / 0.7);
      glow(ctx, cx + size * 0.08, rest - size * 0.2, m * (0.16 + 0.3 * out), '#FFFFFF', (1 - k / 0.7) ** 2);
      for (let i = 0; i < 18; i++) {
        const a = i * 2.39;
        const d = m * (0.14 + 0.36 * out * (0.55 + (i % 4) * 0.15));
        sparkle(ctx, cx + Math.cos(a) * d, rest + Math.sin(a) * d * 0.8 + k * k * m * 0.3,
          m * 0.045 * (1 - k / 0.7), i % 3 ? '#FFE680' : '#FFFFFF', a);
      }
    }
  };
}
