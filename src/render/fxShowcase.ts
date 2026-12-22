/**
 * The in-play celebration for a great find: the stage dims, light fans out, the crystal spins
 * up huge with its name and rarity, and confetti rains. Everything is a function of its age,
 * so it needs no particles of its own and can never leak.
 */
import { displayFont, INK } from '../shared/theme';
import { clamp, easeOutBack, easeOutCubic, hash, sparkle, TAU, type Ctx } from './fxMath';
import { drawBurstRays, glowSprite } from './fxSprites';
import { sharpSprite } from './sprites';

export interface ShowcaseSpec {
  /** 1 = Epic discovery, 2 = Golden, 3 = Mythic: louder with each step. */
  level: 1 | 2 | 3;
  /** Stage rectangle in CSS px. */
  box: { x: number; y: number; w: number; h: number };
  /** The big word, its gradient and the light around it. */
  title: string;
  colors: readonly string[];
  glow: string;
  name: string;
  /** Small ribbon above the name, e.g. "NEW CRYSTAL". */
  tag?: string;
  /** Coins earned, filled in once the engine has paid. */
  reward?: string;
  sprite: string;
  paint: (ctx: Ctx, size: number, time: number) => void;
  life: number;
  delay?: number;
  calm?: boolean;
}

const BITS = ['#FF4F9E', '#FFB400', '#FFF27A', '#19F0B4', '#1FDCFF', '#B44DFF', '#FFF4DC'];

function word(
  ctx: Ctx, text: string, x: number, y: number, size: number, colors: readonly string[], maxWidth: number,
): void {
  ctx.font = displayFont(size);
  const wide = ctx.measureText(text).width;
  if (wide > maxWidth) {
    size *= maxWidth / wide;
    ctx.font = displayFont(size);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(4, size * 0.24);
  ctx.strokeText(text, x, y + size * 0.1);
  ctx.strokeText(text, x, y);
  const g = ctx.createLinearGradient(x, y - size * 0.45, x, y + size * 0.45);
  colors.forEach((c, i) => g.addColorStop(colors.length > 1 ? i / (colors.length - 1) : 0, c));
  ctx.fillStyle = g;
  ctx.fillText(text, x, y);
}

export function drawShowcase(ctx: Ctx, s: ShowcaseSpec, age: number): void {
  const { box, level, calm } = s;
  const fade = clamp(age / 0.14, 0, 1) * clamp((s.life - age) / 0.25, 0, 1);
  if (fade <= 0) return;
  // The place banner sits over the top of the stage and the re-cut choice may cover its foot,
  // so the show lives between them. A short, wide stage splits into two columns instead.
  const wide = box.w > box.h * 2;
  const top = box.y + (wide ? 6 : 52);
  const foot = box.y + box.h - (wide ? 6 : 92);
  const room = Math.max(90, foot - top);
  const cx = box.x + box.w * (wide ? 0.22 : 0.5);
  const size = wide
    ? Math.min(box.h * 0.78, box.w * 0.3, 210)
    : Math.min(box.w * 0.66, Math.max(room * (level === 3 ? 0.78 : 0.68), box.h * (level === 3 ? 0.5 : 0.42)), 270);
  const cy = wide ? box.y + box.h * 0.46 : top + room * 0.52;
  const tx = box.x + box.w * (wide ? 0.79 : 0.5);
  const tw = box.w * (wide ? 0.36 : 0.92);
  ctx.save();

  // Night falls around the find.
  ctx.globalAlpha = fade * (level === 3 ? 0.78 : level === 2 ? 0.6 : 0.5);
  ctx.fillStyle = '#14053c';
  ctx.fillRect(box.x - 20, box.y - 20, box.w + 40, box.h + 40);

  // Rays and light.
  ctx.globalCompositeOperation = 'lighter';
  const reach = Math.min(Math.max(box.w, box.h) * 0.62, size * 2.1) * easeOutCubic(clamp(age / 0.35, 0, 1));
  ctx.globalAlpha = fade * 0.7;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(calm ? 0 : age * 0.7);
  ctx.scale(reach, reach);
  drawBurstRays(ctx, level === 3 ? null : s.glow);
  ctx.rotate(calm ? 0 : -age * 1.6);
  ctx.scale(0.7, 0.7);
  drawBurstRays(ctx, level === 3 ? '#FFE9A8' : s.glow);
  ctx.restore();
  ctx.globalAlpha = fade;
  ctx.drawImage(glowSprite(s.glow), cx - size * 0.85, cy - size * 0.85, size * 1.7, size * 1.7);
  for (let i = 0; i < 2 + level; i++) {
    const k = clamp((age - i * 0.09) / 0.6, 0, 1);
    if (k <= 0 || k >= 1) continue;
    ctx.globalAlpha = fade * (1 - k);
    ctx.strokeStyle = BITS[(i * 2) % BITS.length]!;
    ctx.lineWidth = 2 + 10 * (1 - k);
    ctx.beginPath();
    ctx.arc(cx, cy, size * (0.3 + easeOutCubic(k) * 1.2), 0, TAU);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = fade;

  // The find itself: whirls in edge-on, then turns slowly in the light.
  const inK = clamp(age / 0.55, 0, 1);
  const spin = calm ? 1 : Math.cos((1 - easeOutCubic(inK)) * TAU * 2);
  const sway = calm ? 0 : Math.sin(age * 3.2);
  const turn = (Math.abs(spin) < 0.14 ? 0.14 : spin) * (1 - 0.07 * Math.abs(sway));
  const pop = easeOutBack(clamp(age / 0.4, 0, 1), 2);
  // picked by the size it settles at, so the sharp render is asked for from the first frame
  const img = sharpSprite(s.sprite, size * ctx.getTransform().a);
  ctx.save();
  ctx.translate(cx, cy + (calm ? 0 : Math.sin(age * 2.4) * size * 0.02));
  ctx.rotate(calm ? 0 : sway * 0.06);
  ctx.scale(turn * pop, pop);
  if (img) ctx.drawImage(img, -size / 2, -size / 2, size, size);
  else s.paint(ctx, size, age);
  ctx.restore();
  for (let i = 0; i < 7; i++) {
    const c = (age * 1.3 + i * 0.149) % 1;
    const a = i * 2.4 + Math.floor(age * 1.3 + i * 0.149);
    sparkle(ctx, cx + Math.cos(a) * size * 0.55, cy + Math.sin(a) * size * 0.45, Math.sin(c * Math.PI) * (6 + level * 3), '#FFFFFF');
  }

  // The words.
  const big = Math.min(box.w * (level === 3 ? 0.17 : 0.13), box.h * (wide ? 0.22 : 0.14), tw * 0.3, 72);
  const titleY = wide ? box.y + box.h * 0.3 : top + big * 0.55;
  const slam = 1 + (calm ? 0 : 1.3 * (1 - easeOutCubic(clamp((age - 0.12) / 0.22, 0, 1))));
  if (age > 0.12) {
    ctx.save();
    ctx.translate(tx, titleY);
    ctx.scale(slam, slam);
    word(ctx, s.title, 0, 0, big, s.colors, tw);
    ctx.restore();
  }
  const nameSize = Math.min(box.w * 0.075, box.h * (wide ? 0.12 : 0.072), 28);
  const nameY = wide ? box.y + box.h * 0.55 : foot - nameSize * (s.reward ? 1.75 : 0.6);
  if (age > 0.3) {
    ctx.globalAlpha = fade * clamp((age - 0.3) / 0.15, 0, 1);
    word(ctx, s.name, tx, nameY, nameSize, ['#FFFFFF', '#E9D6FF'], tw);
    if (s.tag) word(ctx, s.tag, tx, nameY - nameSize * 1.1, nameSize * 0.62, ['#D5FFE9', '#19F0B4'], tw);
    if (s.reward) word(ctx, s.reward, tx, nameY + nameSize * 1.2, nameSize * 1.08, ['#FFF6C4', '#FFC22E'], tw);
    ctx.globalAlpha = fade;
  }

  // Confetti, thrown from the middle and drifting down.
  if (!calm) {
    const n = level === 3 ? 80 : level === 2 ? 50 : 30;
    for (let i = 0; i < n; i++) {
      const t = age - 0.08 - hash(i + 3) * 0.12;
      if (t <= 0) continue;
      const a = hash(i) * TAU;
      const v = size * (1.1 + hash(i + 7) * 2);
      const drag = (1 - Math.exp(-3 * t)) / 3;
      const x = cx + Math.cos(a) * v * drag * 2 + Math.sin(t * 6 + i) * 4;
      const y = cy + Math.sin(a) * v * drag * 1.8 + t * t * size * 0.5;
      if (y > box.y + box.h) continue;
      const w = 6 + hash(i + 11) * 6;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * (hash(i + 13) - 0.5) * 14);
      ctx.fillStyle = level === 2 ? BITS[1 + (i % 2)]! : BITS[i % BITS.length]!;
      ctx.fillRect(-w / 2, -w * 0.3, w, w * 0.6 * Math.abs(Math.cos(t * 8 + i)) + 1.2);
      ctx.restore();
    }
  }
  ctx.restore();
}
