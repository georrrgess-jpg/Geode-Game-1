/** Turns game events and secret pokes into particles, text, banners and hammer/chisel flourishes. */
import { getCrystal, getHammer, getTier, TIERS } from '../data/catalog';
import { LEVEL_UP_GEMS, SPAWN_TIME, streakMult } from '../game/balance';
import type { Stage } from '../shared/layout';
import { COIN_GOLD, EMBER, EMERALD, formatNum, GEM_TEAL, RARITY_COLOR } from '../shared/theme';
import type { GameEvent, HitGrade, Layout, SecretId } from '../shared/types';
import { rand, shade, TAU } from './fxMath';
import type { TextStyle, Vfx } from './vfx';

/** What the celebrations need from the renderer. */
export interface Scene {
  vfx: Vfx;
  stage: Stage;
  layout: Layout;
  reduced: boolean;
  tier: number;
  /** Current head position of the hammer. */
  hammerHead(): { x: number; y: number };
  spinHammer(turns: number, seconds: number): void;
  jigChisel(): void;
  shake(px: number): void;
  hitStop(seconds: number): void;
}

const CONFETTI = ['#FF5D73', '#FFB020', '#FFE45C', '#4BE38A', '#4FB6FF', '#B36BFF', '#FFF4DC'];

/** Lane positions for floating text; spaced so lines never overlap. */
export function textLanes(stage: Stage): { status: number; grade: number; gain: number; bonus: number } {
  // Stay under the top HUD row (tier chip, toasts, streak badge), which covers the canvas.
  const grade = Math.max(stage.floatText.y, stage.y + 110);
  const gain = grade + 34;
  // Very short stages (landscape phones) have no room for a second payout row.
  const bonus = stage.h < 260 ? gain : grade + (stage.h < 420 ? 58 : 63);
  return { status: grade - 38, grade, gain, bonus };
}

const count = (s: Scene, n: number): number => Math.max(1, Math.round(s.reduced ? n * 0.4 : n));

function confetti(s: Scene, x: number, y: number, n: number, angle = -Math.PI / 2, spread = Math.PI): void {
  for (let i = 0; i < count(s, n); i++) {
    const a = angle + rand(-spread / 2, spread / 2);
    const v = rand(150, 420);
    s.vfx.emit('confetti', x, y, {
      vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 420, drag: 1.7, size: rand(7, 12),
      life: rand(1.1, 1.8), color: CONFETTI[i % CONFETTI.length]!, vr: rand(-10, 10),
    });
  }
}

function twinkles(s: Scene, x: number, y: number, radius: number, n: number, color: string, spreadTime = 0.5): void {
  for (let i = 0; i < count(s, n); i++) {
    const a = rand(0, TAU);
    const d = Math.sqrt(Math.random()) * radius;
    s.vfx.emit('twinkle', x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85, {
      size: rand(5, 12), life: rand(0.35, 0.6), delay: (i / n) * spreadTime, color, vr: rand(-4, 4),
    });
  }
}

function chips(s: Scene, x: number, y: number, n: number, color: string, speed: number, size: number): void {
  s.vfx.spray('chip', x, y, count(s, n), {
    angle: -Math.PI / 2, spread: Math.PI * 1.35, speed: [speed * 0.5, speed], g: 900, drag: 0.6,
    size, life: 0.75, color,
  });
}

function status(s: Scene, text: string, style: TextStyle = 'status', size = 23): void {
  s.vfx.say('status', text, style, s.stage.geode.x, textLanes(s.stage).status, size, 1.35);
}

function hammerSparks(s: Scene, color: string, n: number): void {
  const h = s.hammerHead();
  s.vfx.spray('spark', h.x, h.y, count(s, n), { speed: [140, 320], g: 500, drag: 2, size: 4, life: 0.55, color });
  twinkles(s, h.x, h.y, s.stage.geode.r * 0.6, 8, color, 0.45);
  s.vfx.ring(h.x, h.y, s.stage.geode.r * 0.75, color, 0.45);
}

// ---------- impacts and splits ----------

const GRADE_TEXT: Record<HitGrade, [string, TextStyle, number]> = {
  MISS: ['MISS', 'miss', 26],
  GOOD: ['GOOD', 'good', 29],
  PERFECT: ['PERFECT!', 'perfect', 37],
  JACKPOT: ['JACKPOT!', 'jackpot', 43],
};

export function onImpact(s: Scene, e: Extract<GameEvent, { type: 'impact' }>): void {
  const { stage, vfx } = s;
  const r = stage.geode.r;
  const tier = getTier(s.tier);
  const shell = shade(tier.shell, 0.14);
  const final = e.hit >= e.hitsNeeded;

  if (e.isAuto) {
    const x = stage.geode.x - r * 0.84;
    const y = stage.geode.y + r * 0.45;
    vfx.burst(x, y, r * 0.24, '#8CFFC0');
    vfx.spray('chip', x, y, count(s, 4), {
      angle: -Math.PI * 0.75, spread: Math.PI * 0.8, speed: [80, 210], g: 800, size: 4, life: 0.55, color: shell,
    });
    return;
  }

  const { x, y } = stage.hammer.impact;
  const big = e.grade === 'PERFECT' || e.grade === 'JACKPOT';
  const burstSize = r * ({ MISS: 0.24, GOOD: 0.36, PERFECT: 0.5, JACKPOT: 0.62 }[e.grade]);
  vfx.burst(x, y, burstSize, e.grade === 'MISS' ? '#C9C3DD' : '#FFE45C');
  chips(s, x, y, { MISS: 4, GOOD: 8, PERFECT: 13, JACKPOT: 18 }[e.grade], shell, big ? 360 : 260, r * 0.062);
  for (const side of [-1, 1]) {
    vfx.emit('dust', x + side * r * 0.35, y + 6, { vx: side * 70, drag: 3, size: r * 0.24, life: 0.45, color: '#E9D3AE' });
  }
  if (big) {
    vfx.ring(x, y, r * (e.grade === 'JACKPOT' ? 1.5 : 1.1), e.grade === 'JACKPOT' ? '#FFE45C' : '#FFC86B');
    vfx.spray('spark', x, y, count(s, e.grade === 'JACKPOT' ? 14 : 8), {
      speed: [220, 460], drag: 3.5, size: 4.5, life: 0.4, color: '#FFF3B0',
    });
  }

  const finale = e.isMega && final;
  s.shake(finale ? 11 : { MISS: 2, GOOD: 4, PERFECT: 6.5, JACKPOT: 9 }[e.grade]);
  if (finale || e.grade === 'JACKPOT') s.hitStop(0.06);
  else if (e.grade === 'PERFECT') s.hitStop(0.045);
  if (e.grade === 'JACKPOT') vfx.flash('#FFF4B0', 0.45, 0.3);

  const [text, style, size] = GRADE_TEXT[e.grade];
  const mult = streakMult(e.streak);
  const badge = big && mult > 1 ? `x${Number.isInteger(mult) ? mult : mult.toFixed(2).replace(/0$/, '')}` : '';
  vfx.say('grade', text, style, stage.geode.x, textLanes(stage).grade, size, 1.05, badge);

  if (e.isMega && !final) {
    vfx.say('status', `${e.hitsNeeded - e.hit} MORE!`, 'status', stage.geode.x, textLanes(stage).status, 22, 0.8);
  }
}

export function onSplit(s: Scene, e: Extract<GameEvent, { type: 'split' }>): void {
  const { stage, vfx } = s;
  const { x, y, r } = stage.geode;
  const res = e.result;
  const crystal = getCrystal(res.crystalId);
  const tier = getTier(res.tier);
  const shell = shade(tier.shell, 0.14);
  const k = res.isAuto ? 0.35 : res.fever ? 0.7 : res.isMega ? 1.7 : 1;

  chips(s, x, y - r * 0.2, Math.round(11 * k), shell, 390, r * 0.075);
  vfx.spray('shard', x, y - r * 0.15, count(s, 13 * k), {
    angle: -Math.PI / 2, spread: Math.PI * 1.25, speed: [160, 430], g: 700, drag: 0.8,
    size: r * 0.075, life: 0.9, color: crystal.color, color2: crystal.color2,
  });
  twinkles(s, x, y, r * 1.1, Math.round(9 * k), crystal.color2);
  if (res.isAuto) return;

  vfx.ring(x, y, r * 1.55, crystal.color, 0.5);
  if (res.rarity === 'MYTHIC') {
    vfx.raysAt(x, y, r * 2.7, null, 1.35);
    vfx.flash('#FFF4DC', 0.55, 0.4);
    vfx.ring(x, y, r * 2, '#FF7AD9', 0.65, 0.08);
    vfx.ring(x, y, r * 2.3, '#4FB6FF', 0.75, 0.16);
    confetti(s, x, y, 24, -Math.PI / 2, TAU);
    s.shake(10);
  } else if (res.rarity === 'EPIC') {
    vfx.raysAt(x, y, r * 2.1, RARITY_COLOR.EPIC, 1.1);
    twinkles(s, x, y, r * 1.5, 10, '#E9B6FF', 0.7);
  } else if (res.rarity === 'RARE') {
    vfx.raysAt(x, y, r * 1.6, RARITY_COLOR.RARE, 0.8);
  }
  if (res.isMega) {
    vfx.raysAt(x, y, r * 2.4, COIN_GOLD, 1.2);
    vfx.ring(x, y, r * 2.2, COIN_GOLD, 0.7, 0.05);
    vfx.flash('#FFD76A', 0.4, 0.35);
    vfx.banner({ title: 'MEGA GEODE!', color: '#FF8A3D', color2: '#C23B22', life: 1.2 });
  }
}

// ---------- payouts ----------

export function onPayout(s: Scene, e: Extract<GameEvent, { type: 'payout' }>, fromAuto: boolean): void {
  const { stage, layout, vfx } = s;
  const lanes = textLanes(stage);
  let ox = stage.geode.x;
  let oy = stage.geode.y;
  let spread = stage.geode.r * 0.9;
  if (e.source === 'secret') {
    ox = stage.cat.x - 12;
    oy = stage.cat.y - 20;
    spread = 50;
  }
  const auto = e.source === 'crack' && fromAuto;
  const coins = Math.max(0, e.coins);
  const gems = Math.max(0, e.gems);
  const nCoins = coins > 0 ? Math.min(14, Math.max(3, Math.round(2 + Math.log10(coins + 1) * 3))) : 0;
  if (nCoins) vfx.fly('coin', auto ? 3 : count(s, nCoins), ox, oy, layout.coinTarget.x, layout.coinTarget.y, spread);
  if (gems) vfx.fly('gem', Math.min(gems, count(s, 8)), ox, oy, layout.gemTarget.x, layout.gemTarget.y, spread * 0.8);

  if (auto) {
    if (coins) vfx.say('gain', `+${formatNum(coins)}`, 'coins', stage.chisel.x + stage.geode.r * 0.15,
      stage.chisel.y - stage.chisel.size * 1.55, 18, 0.85);
    return;
  }
  if (e.source === 'secret') {
    // clear of the timing bar, which sits just above the cat
    if (gems) vfx.say('gain', `+${gems}`, 'gems', stage.cat.x - 26, stage.bar.y - 22, 24, 1.2);
    return;
  }
  const big = e.source === 'recut' || e.source === 'offline';
  const sideBySide = coins > 0 && gems > 0 && lanes.bonus === lanes.gain;
  if (coins) {
    vfx.say('gain', `+${formatNum(coins)}`, 'coins', stage.geode.x - (sideBySide ? 62 : 0), lanes.gain, big ? 33 : 27, 1.25);
  }
  if (gems) {
    vfx.say(coins ? 'bonus' : 'gain', `+${formatNum(gems)}`, 'gems', stage.geode.x + (sideBySide ? 70 : 0),
      coins ? lanes.bonus : lanes.gain, 22, 1.25);
  }
}

// ---------- progression ----------

export function celebrate(s: Scene, e: GameEvent): void {
  const { stage, layout, vfx } = s;
  const { x, y, r } = stage.geode;
  switch (e.type) {
    case 'spawn': {
      for (const side of [-1, 1]) {
        vfx.emit('dust', x + side * r * 0.65, stage.benchY, {
          vx: side * 80, drag: 3.5, size: r * 0.3, life: 0.5, delay: SPAWN_TIME * 0.4, color: '#E9D3AE',
        });
      }
      if (e.geode.isMega) status(s, 'MEGA GEODE!  3 HITS', 'perfect', 24);
      break;
    }
    case 'upgrade': {
      if (e.kind === 'hammer') {
        s.spinHammer(1, 0.7);
        hammerSparks(s, '#FFD24A', 16);
        status(s, `HAMMER Lv.${e.level}`, 'gold', 24);
      } else if (e.kind === 'luck') {
        for (let i = 0; i < count(s, 12); i++) {
          vfx.emit('clover', x, y + r * 0.35, {
            ang: (i / 12) * TAU, angV: 4.2, rad: r * 0.85, radV: r * 0.32, size: rand(7, 10), life: 1.25,
            delay: (i % 4) * 0.05, color: i % 3 === 0 ? '#8CF5B4' : '#2FC974', vr: 3,
          });
        }
        vfx.ring(x, y, r * 1.5, EMERALD, 0.6);
        twinkles(s, x, y, r * 1.3, 12, '#B9FFD3', 0.8);
        status(s, `LUCK Lv.${e.level}`, 'shield', 24);
      } else {
        s.jigChisel();
        const cx = stage.chisel.x;
        const cy = stage.chisel.y - stage.chisel.size * 0.5;
        vfx.spray('gear', cx, cy, count(s, 9), {
          angle: -Math.PI / 2, spread: Math.PI * 1.3, speed: [130, 300], g: 650, size: r * 0.085,
          life: 1, color: '#F2BC4E',
        });
        vfx.ring(cx, cy, r * 0.7, '#FFD24A');
        twinkles(s, cx, cy, r * 0.6, 8, '#FFF0B0');
        if (e.level === 1) vfx.banner({ title: 'AUTO-CHISEL!', sub: 'Your little helper is on the job', color: '#2FB8A6', color2: '#136B63' });
        else status(s, `CHISEL Lv.${e.level}`, 'status', 24);
      }
      break;
    }
    case 'hammer-evolve': {
      const h = s.hammerHead();
      s.spinHammer(2, 1.15);
      vfx.raysAt(h.x, h.y, r * 1.7, null, 1.2);
      vfx.flash('#FFF4DC', 0.4, 0.35);
      hammerSparks(s, '#FFE45C', 20);
      confetti(s, x, y - r * 0.4, 22);
      break;
    }
    case 'buy-hammer': {
      const def = getHammer(e.id);
      const h = s.hammerHead();
      s.spinHammer(2, 1.1);
      vfx.raysAt(h.x, h.y, r * 1.6, def.accent, 1.1);
      hammerSparks(s, def.accent, 18);
      confetti(s, x, y - r * 0.4, 18);
      break;
    }
    case 'equip-hammer': {
      const color = e.id === 'standard' ? '#FFD24A' : getHammer(e.id).accent;
      s.spinHammer(1, 0.75);
      hammerSparks(s, color, 14);
      status(s, e.id === 'standard' ? 'CLASSIC HAMMER' : getHammer(e.id).name.toUpperCase(), 'status', 21);
      break;
    }
    case 'unlock-tier': {
      const tier = TIERS[e.tier - 1] ?? getTier(e.tier);
      vfx.ring(x, y, r * 1.4, tier.accent, 0.55);
      vfx.ring(x, y, r * 1.9, '#FFF4DC', 0.65, 0.12);
      vfx.raysAt(x, y, r * 2.3, tier.accent, 1.3);
      chips(s, x, y + r * 0.6, 14, shade(tier.shell, 0.14), 420, r * 0.08);
      confetti(s, x, y, 24, -Math.PI / 2, Math.PI * 1.4);
      s.shake(7);
      break;
    }
    case 'select-tier': {
      twinkles(s, x, y, r * 1.1, 8, getTier(e.tier).accent, 0.3);
      vfx.ring(x, y, r * 1.25, getTier(e.tier).accent, 0.4);
      break;
    }
    case 'star-up': {
      const n = Math.min(5, Math.max(1, e.stars));
      const gap = Math.min(r * 0.36, (layout.width - 60) / 5);
      for (let i = 0; i < n; i++) {
        const off = i - (n - 1) / 2;
        const sx = x + off * gap;
        const sy = y + r * 0.02 - r * 0.2 + off * off * r * 0.045;
        vfx.emit('star5', sx, sy, { size: r * 0.155, life: 1.6, delay: i * 0.11, color: '#FFC22E', vy: -10 });
        vfx.emit('twinkle', sx, sy - r * 0.14, { size: 11, life: 0.45, delay: i * 0.11 + 0.2, color: '#FFF3B0' });
      }
      break;
    }
    case 'level-up': {
      confetti(s, 12, stage.benchY + r * 0.4, 16, -Math.PI * 0.34, 0.8);
      confetti(s, layout.width - 12, stage.benchY + r * 0.4, 16, -Math.PI * 0.66, 0.8);
      vfx.ring(x, y, r * 1.7, GEM_TEAL, 0.7);
      vfx.banner({ title: `LEVEL ${e.level}!`, sub: `+${LEVEL_UP_GEMS} gems`, color: '#21C7A8', color2: '#0C6F68' });
      break;
    }
    case 'era-up': {
      vfx.flash('#FFF0CF', 0.6, 0.55);
      for (let i = 0; i < count(s, 26); i++) {
        vfx.emit('twinkle', rand(16, layout.width - 16), stage.y + rand(20, stage.h - 40), {
          size: rand(6, 14), life: rand(0.45, 0.75), delay: rand(0, 0.8), color: '#FFE9A8',
        });
      }
      break;
    }
    case 'new-crystal': {
      const c = getCrystal(e.crystalId);
      twinkles(s, x, y - r * 0.2, r, 14, c.color2, 0.8);
      break;
    }
    case 'shelf-complete': {
      for (let i = 0; i < count(s, 30); i++) {
        vfx.emit('confetti', rand(10, layout.width - 10), stage.y + rand(0, 40), {
          vx: rand(-30, 30), vy: rand(30, 140), g: 160, drag: 0.6, size: rand(7, 12), life: rand(1.4, 2),
          delay: rand(0, 0.5), color: CONFETTI[i % CONFETTI.length]!, vr: rand(-8, 8),
        });
      }
      break;
    }
    case 'shelf-claim': {
      confetti(s, x, y, 26, -Math.PI / 2, Math.PI * 1.2);
      vfx.raysAt(x, y, r * 2.2, GEM_TEAL, 1.2);
      vfx.spray('shard', x, y, count(s, 12), {
        speed: [200, 420], g: 700, size: r * 0.075, life: 1, color: GEM_TEAL, color2: '#D8FFF8',
      });
      break;
    }
    case 'prestige': {
      vfx.clear();
      vfx.flash('#FFFFFF', 0.92, 1);
      vfx.raysAt(x, y, r * 3, null, 2.2);
      for (let i = 0; i < count(s, 40); i++) {
        const a = i * 0.52;
        const d = r * (0.25 + i * 0.045);
        vfx.emit('twinkle', x + Math.cos(a) * d, y + Math.sin(a) * d, {
          size: rand(8, 15), life: 0.7, delay: i * 0.022, color: i % 2 ? '#CFE6FF' : '#FFE9A8',
        });
      }
      for (let i = 0; i < 4; i++) vfx.ring(x, y, r * (1.3 + i * 0.4), ['#FFE45C', '#FF7AD9', '#4FB6FF', '#B36BFF'][i]!, 0.9, i * 0.16);
      confetti(s, x, y, 30, -Math.PI / 2, TAU);
      s.shake(10);
      break;
    }
    case 'recut-offer': {
      const c = getCrystal(e.crystalId);
      twinkles(s, x, y, r * 0.95, 9, c.color2, 0.9);
      break;
    }
    case 'recut-start': {
      vfx.ring(x, y, stage.dial.r, '#FFD24A', 0.4);
      break;
    }
    case 'recut-result': {
      if (e.success) {
        vfx.burst(x, y, r * 0.6);
        vfx.raysAt(x, y, r * 2.3, COIN_GOLD, 1.2);
        vfx.flash('#FFE27A', 0.45, 0.35);
        confetti(s, x, y, 24, -Math.PI / 2, Math.PI * 1.5);
        twinkles(s, x, y, r * 1.4, 14, '#FFF3B0', 0.6);
        vfx.say('grade', 'FLAWLESS CUT!', 'jackpot', x, textLanes(stage).grade, 34, 1.3);
        s.shake(7);
      } else {
        chips(s, x, y, 9, '#9A93AE', 240, r * 0.06);
        vfx.burst(x, y, r * 0.3, '#C9C3DD');
        vfx.say('grade', 'CHIPPED', 'miss', x, textLanes(stage).grade, 30, 1.1);
        s.shake(3);
      }
      break;
    }
    case 'fever-start': {
      vfx.flash('#FFD34D', 0.55, 0.5);
      vfx.ring(x, y, r * 2.1, COIN_GOLD, 0.7);
      vfx.ring(x, y, r * 2.4, EMBER, 0.8, 0.12);
      confetti(s, x, stage.benchY, 18, -Math.PI / 2, Math.PI);
      s.shake(8);
      vfx.banner({ title: 'GOLD FEVER!', sub: 'Triple coins', color: '#FFC22E', color2: '#E0560C' });
      break;
    }
    case 'fever-end': {
      status(s, 'FEVER OVER', 'status', 20);
      twinkles(s, x, y, r * 1.4, 7, '#FFD24A', 0.4);
      break;
    }
    case 'streak-saved': {
      status(s, 'STREAK SAVED', 'shield', 27);
      vfx.ring(x, y, r * 1.45, EMERALD, 0.55);
      vfx.ring(x, y, r * 1.2, '#B9FFD3', 0.45, 0.1);
      twinkles(s, x, y, r * 1.2, 9, '#B9FFD3', 0.3);
      break;
    }
    case 'streak-lost': {
      if (e.from >= 3) status(s, 'STREAK LOST', 'miss', 19);
      break;
    }
    default:
      break;
  }
}

/** Reaction to poking a hidden spot. */
export function pokeFx(s: Scene, id: SecretId): void {
  const { stage, vfx } = s;
  if (id === 'lamp') {
    const l = stage.lamp;
    for (let i = 0; i < count(s, 14); i++) {
      vfx.emit('mote', l.x + rand(-22, 22), l.y + rand(2, 20), {
        vx: rand(-22, 22), vy: rand(14, 58), drag: 0.5, size: rand(2.5, 4.5), life: rand(0.9, 1.7),
        delay: rand(0, 0.35), color: '#FFD98A',
      });
    }
    vfx.ring(l.x, l.y, l.r * 1.3, '#FFE7A8', 0.4);
  } else if (id === 'window') {
    const w = stage.window;
    for (let i = 0; i < count(s, 12); i++) {
      vfx.emit('twinkle', w.x - 45 + i * 9, w.y + Math.sin(i * 0.9) * 16, {
        size: rand(5, 9), life: 0.5, delay: i * 0.075, color: i % 2 ? '#BDEBFF' : '#FFD6F2',
      });
    }
  } else if (id === 'cat') {
    const c = stage.cat;
    for (let i = 0; i < count(s, 6); i++) {
      vfx.emit('heart', c.x - 12 + rand(-26, 16), c.y - 22 + rand(-8, 8), {
        vx: rand(-20, 12), vy: rand(-85, -45), drag: 0.8, size: rand(7, 11), life: rand(0.9, 1.35),
        delay: i * 0.09, color: i % 2 ? '#FF6F91' : '#FF9BB5',
      });
    }
    vfx.say('status', 'purrr', 'status', c.x - 34, stage.bar.y - 54, 18, 1.1);
  } else {
    s.jigChisel();
    const x = stage.chisel.x;
    const y = stage.chisel.y - stage.chisel.size * 0.6;
    vfx.spray('gear', x, y, count(s, 4), {
      angle: -Math.PI / 2, spread: 2, speed: [120, 220], g: 620, size: stage.geode.r * 0.07, life: 0.8, color: '#F2BC4E',
    });
    twinkles(s, x, y, stage.chisel.size * 0.7, 7, '#FFF0B0', 0.4);
  }
}
