/**
 * The streak ladder on the stage: the prize of a step flies from the badge to where it is kept, and the
 * hammer burns hotter with every step (the flames themselves are drawn in hammerRenderer.ts). The
 * badge is in the HUD.
 */
import { stepPromise, STREAK_STEPS } from '../game/streak';
import type { Stage } from '../shared/layout';
import type { Layout, RenderView, Reward } from '../shared/types';
import { bakeWords, calm, drawWords, IdleBaker, type Words } from './fxGold';
import { clamp, easeInCubic, easeOutBack, lerp, type Ctx } from './fxMath';
import { glowSprite } from './fxSprites';
import { bakeFlames, setHammerFire } from './hammerRenderer';
import { addLayer } from './layers';
import { sprite } from './sprites';
import './fxAura';

const LABELS = ['+2 gems', '+2 gems', 'Sure Rare next', 'Geode chest!', '+1 key', 'Golden rock next'];
const labels: Array<Words | null> = LABELS.map(() => null);
const HOLD_FROM = 0.2;
const HOLD_TO = 0.72;
const LIFE = 1.1;

let step = 0;
let age = 9;
let icon = '';
let goal: 'gems' | 'keys' | 'chest' | 'rock' = 'gems';

const baker = new IdleBaker([
  bakeFlames,
  ...LABELS.map((text, i) => () => ((labels[i] ??= bakeWords(text, 17, true)), true)),
  // decoded ahead, so the first prize does not arrive without its picture
  () => (sprite('icon/gem'), sprite('icon/key'), sprite('icon/chest'), glowSprite('#FFE58A'), true),
]);

function prizeOf(at: number, rewards: readonly Reward[], view: RenderView): void {
  const kind = rewards[0]?.kind;
  goal = stepPromise(at) ? 'rock' : kind === 'keys' ? 'keys' : kind === 'chest' ? 'chest' : 'gems';
  // the rock after this one: shown as it will look here
  const tier = view.selectedTier;
  icon = stepPromise(at) === 'golden' ? `geode/${tier}-golden` : goal === 'rock' ? `geode/${tier}-rare`
    : goal === 'keys' ? 'icon/key' : goal === 'chest' ? 'icon/chest' : 'icon/gem';
}

function drawPrize(ctx: Ctx, s: Stage, layout: Layout): void {
  const img = sprite(icon);
  // out of the badge, held beside it for a moment, then home
  const { streak, chest, vault } = s.side;
  const from = { x: streak.x + streak.w / 2, y: streak.y + streak.h / 2 };
  const words = labels[step - 1] ?? null;
  // on a narrow phone the words stand beside the rock's own, so they are a size smaller
  const small = s.w < 350 ? 0.78 : 1;
  const half = ((words?.w ?? 0) / 2) * small;
  const hx = streak.x - 40;
  const hy = from.y + 14;
  const tx = goal === 'gems' ? layout.gemTarget.x : goal === 'chest' ? chest.x + chest.w / 2 : goal === 'keys' ? vault.x + vault.w / 2 : s.geode.x;
  const ty = goal === 'gems' ? layout.gemTarget.y : goal === 'rock' ? s.geode.y : goal === 'chest' ? chest.y + chest.h / 2 : vault.y + vault.h / 2;
  const out = calm() ? 1 : easeOutBack(clamp(age / HOLD_FROM, 0, 1));
  const home = easeInCubic(clamp((age - HOLD_TO) / (LIFE - HOLD_TO), 0, 1));
  const x = lerp(lerp(from.x, hx, out), tx, home);
  const y = lerp(lerp(from.y, hy, out), ty, home) - Math.sin(home * Math.PI) * 26;
  const size = 54 * (0.4 + 0.6 * out) * (1 - 0.6 * home);
  ctx.globalAlpha = 0.85 * (1 - home);
  ctx.drawImage(glowSprite('#FFE58A'), x - size, y - size, size * 2, size * 2);
  ctx.globalAlpha = 1 - 0.8 * easeInCubic(home);
  if (img) {
    const k = size / Math.max(img.naturalWidth, img.naturalHeight);
    const w = img.naturalWidth * k;
    const h = img.naturalHeight * k;
    ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
  }
  ctx.globalAlpha = clamp((age - 0.08) * 10, 0, 1) * clamp((HOLD_TO + 0.1 - age) * 10, 0, 1);
  if (ctx.globalAlpha > 0.01) drawWords(ctx, words, s.w - half - 6, s.y + Math.max(131, s.h * 0.54), small);
  ctx.globalAlpha = 1;
}

addLayer({
  handle(e, view) {
    if (e.type === 'reset') age = 9;
    if (e.type !== 'streak-step') return;
    step = clamp(e.step, 1, STREAK_STEPS.length);
    age = 0;
    prizeOf(step, e.rewards, view);
  },

  update(dt, view) {
    age += dt;
    setHammerFire(view.streakStep);
    baker.tick(view.phase === 'IDLE' && !view.split && view.time - view.geode.spawnedAt > 0.9);
  },

  drawFront(ctx, view, stage, layout) {
    if (age < LIFE && !view.frenzy && !view.recut) drawPrize(ctx, stage, layout);
  },
});
