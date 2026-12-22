/**
 * The in-play celebration for a great find: the stage dims, light fans out, the crystal spins
 * up huge with its name and rarity, and confetti rains. Everything is a function of its age,
 * so it needs no particles of its own and can never leak.
 */
import { displayFont, INK } from '../shared/theme';
import { clamp, easeOutBack, easeOutCubic, hash, sparkle, TAU, type Ctx } from './fxMath';
import { drawBurstRays, glowSprite } from './fxSprites';
import { drawRarityBadge } from './rarity';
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

/** Never longer than this, however grand the find. */
const MAX_LIFE = 1.45;
/** When the player last tapped or pressed a key: one tap sends the show away. */
let tapped = 0;
if (typeof window !== 'undefined') {
  const note = (): void => { tapped = performance.now(); };
  window.addEventListener('pointerdown', note, true);
  window.addEventListener('keydown', note, true);
}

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
  const shown = performance.now() - age * 1000;
  // (the spec is the one vfx holds, so shortening it here ends the show for everyone)
  s.life = Math.min(s.life, MAX_LIFE, tapped > shown + 150 ? (tapped - shown) / 1000 + 0.14 : MAX_LIFE);
  const fade = clamp(age / 0.14, 0, 1) * clamp((s.life - age) / 0.25, 0, 1);
  if (fade <= 0) return;
  // The place banner sits over the top of the stage and the re-cut choice may cover its foot,
  // so the show lives between them. A short, wide stage splits into two columns instead.
  const wide = box.w > box.h * 2;
  const top = box.y + (wide ? 6 : 52);
  // a short phone's stage has no foot to spare: the choice opens below it, on the dock
  const short = !wide && box.h < 330;
  const foot = box.y + box.h - (wide ? 6 : short ? 14 : 92);
  const room = Math.max(90, foot - top);
  const cx = box.x + box.w * (wide ? 0.22 : 0.5);
  const big = Math.min(box.w * (level === 3 ? 0.17 : 0.13), box.h * (wide ? 0.22 : 0.14), box.w * (wide ? 0.108 : 0.276), 72);
  const nameSize = Math.min(box.w * 0.075, box.h * (wide ? 0.12 : 0.072), 28);
  // there, the crystal takes exactly what the words leave
  const fit = Math.max(72, room - big - nameSize * (s.reward ? 3 : 2));
  let size = wide
    ? Math.min(box.h * 0.78, box.w * 0.3, 210)
    : short ? Math.min(box.w * 0.66, fit * 1.12)
      : Math.min(box.w * 0.66, Math.max(room * (level === 3 ? 0.78 : 0.68), box.h * (level === 3 ? 0.5 : 0.42)), 270);
  let cy = box.y + box.h * 0.46;
  if (!wide) {
    // the crystal lives between the big word and its name: neither is ever printed across it
    const under = top + big * 1.15;
    const over = foot - nameSize * (s.reward ? 1.75 : 0.6) - nameSize * 0.6;
    size = Math.max(56, Math.min(size, over - under));
    cy = under + Math.max(size, over - under) / 2;
  }
  const tx = box.x + box.w * (wide ? 0.79 : 0.5);
  const tw = box.w * (wide ? 0.36 : 0.92);
  ctx.save();

  // Night falls around the find.
  ctx.globalAlpha = fade * (level === 3 ? 0.78 : level === 2 ? 0.6 : 0.5);
  ctx.fillStyle = '#04181a';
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
  // one wave of light as it arrives: the find needs no competition
  const wave = clamp(age / 0.55, 0, 1);
  if (wave < 1) {
    ctx.globalAlpha = fade * (1 - wave) * 0.8;
    ctx.strokeStyle = s.glow;
    ctx.lineWidth = 2 + 8 * (1 - wave);
    ctx.beginPath();
    ctx.arc(cx, cy, size * (0.45 + easeOutCubic(wave) * 1.05), 0, TAU);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = fade;

  // The find itself: faces us from its first frame, swells up, then sways in the light.
  const sway = calm ? 0 : Math.sin(age * 3.2);
  const turn = 1 - 0.07 * Math.abs(sway);
  const pop = 0.45 + 0.55 * easeOutBack(clamp(age / 0.34, 0, 1), 1.2);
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
  const titleY = wide ? box.y + box.h * 0.3 : top + big * 0.55;
  const slam = 1 + (calm ? 0 : 0.6 * (1 - easeOutCubic(clamp((age - 0.12) / 0.2, 0, 1))));
  if (age > 0.12) {
    ctx.save();
    ctx.translate(tx, titleY);
    ctx.scale(slam, slam);
    word(ctx, s.title, 0, 0, big, s.colors, tw);
    // the rank's own shape either side of the word
    if (level !== 2) {
      const reachOut = ctx.measureText(s.title).width / 2 + big * 0.55;
      if (reachOut + big * 0.36 < tw / 2) {
        for (const side of [-1, 1]) drawRarityBadge(ctx, level === 3 ? 'MYTHIC' : 'EPIC', side * reachOut, 0, big * 0.36);
      }
    }
    ctx.restore();
  }
  const nameY = wide ? box.y + box.h * 0.55 : foot - nameSize * (s.reward ? 1.75 : 0.6);
  if (age > 0.3) {
    ctx.globalAlpha = fade * clamp((age - 0.3) / 0.15, 0, 1);
    word(ctx, s.name, tx, nameY, nameSize, ['#FFFFFF', '#FFF0CE'], tw);
    if (s.tag) word(ctx, s.tag, tx, nameY - nameSize * 1.1, nameSize * 0.62, ['#D5FFE9', '#19F0B4'], tw);
    if (s.reward) word(ctx, s.reward, tx, nameY + nameSize * 1.2, nameSize * 1.08, ['#FFF6C4', '#FFC22E'], tw);
    ctx.globalAlpha = fade;
  }

  // Confetti, thrown from the middle and drifting down.
  if (!calm) {
    const n = level === 3 ? 40 : level === 2 ? 28 : 18;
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
