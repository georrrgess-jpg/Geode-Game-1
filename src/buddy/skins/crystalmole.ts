/** The Crystal King: he dug until he came to the middle of a geode, and liked it so well that he put it on. */
import * as B from './_boxesD';
import { sprite } from '../../render/sprites';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule, type SetPart } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const size = (r: Row, k: number): void => {
  r[3] = r[4] = k;
};
const HUES = ['#FF2A4A', '#FF7A1A', '#FFC81E', '#1ED878', '#1AD6DC', '#2A78FF', '#9A46FF', '#FF46C0', '#F4DCFF'] as const;

/** The lance sits in his paw: it goes where the arm takes it, and tilts by `more` in the grip. */
const held = (dx: number, dy: number, turn: number, more = 0): readonly [number, number, number] => {
  const a = B.JOINT['crystalmole_armR'] ?? [0, 0];
  const d = B.JOINT['crystalmole_drill'] ?? [0, 0];
  const x = d[0] - a[0];
  const y = d[1] - a[1];
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return [dx + c * x - s * y - x, dy + s * x + c * y - y, turn + more];
};

const lids = row(1, 0);
const glint = row(0);
const gem = row(0);
const spikes = row(0);
const own = { starsglint: glint, gem, spikes };
/** Where light catches: the crown, the stone on his breast, the lance, the cart. */
const LIT = [[-24, -106], [3, -122], [26, -110], [78, -50], [10, -34], [-60, -46], [-72, -38]] as const;

/** The cart and what lies in it: the gems are drawn first, so they cannot hang on it. */
function roll(set: SetPart, dx: number, dy: number, turn: number): void {
  set('cart', dx, dy, turn);
  set('cartgems', dx + 15 * turn, dy, turn);
}

const crystalmole: BuddyModule = {
  id: 'crystalmole',
  pack: 'buddy-crystalmole',
  size: 1,
  parts: partsOf(B, 'crystalmole', [
    ['aura', null, 'aura'], ['halo', 'aura'], ['spikes', null, 'effect'], ['cape', 'aura'], ['tails', 'aura'], ['legL', 'aura'], ['legR', 'aura'], ['body', 'aura'], ['outfit', 'aura', 'outfit'], ['head', 'aura'],
    ['lids', 'head'], ['grin', 'head'], ['crown', 'head'], ['cartgems', null], ['cart', null], ['wheelA', 'cart'], ['wheelB', 'cart'], ['armL', 'aura'], ['padL', 'aura'], ['drill', 'aura'], ['armR', 'aura'], ['padR', 'aura'], ['gem', null], ['starsglint', null],
  ]),
  poses: {
    idle: { ...own, lids, grin: FOLDED },
    blink: { ...own, grin: FOLDED },
    windup: {
      ...own, aura: [-7, 1, -0.12], lids: [0, 0, 0, 1, 0.34], grin: FOLDED, padR: [-2, -5, -0.2], padL: [0, -2, 0.1], armR: [-9, -3, -0.5], drill: held(-9, -3, -0.5, 0.1),
      armL: [0, -2, 0.55], head: [0, 0, 0.05], crown: [-1, -1, -0.05], cape: [0, 0, 0.06], tails: [0, 0, 0.3],
    },
    hit: {
      ...own, aura: [2, 2, 0.1], lids: [0, 0, 0, 1, 0.3], grin: FOLDED, armR: [-7, -2, -0.02], drill: held(-7, -2, -0.02, 0.3), armL: [1, 0, -0.3],
      head: [2, 0, 0.04], crown: [2, -3, 0.07], cape: [-2, 0, -0.08], tails: [0, 0, -0.35], legL: [-1, 0, 0.08], cartgems: [0, -4, 0.04],
    },
    cheer: {
      ...own, aura: [0, -6, 0], armL: [0, -3, 0.62], padR: [1, -5, -0.2], padL: [-1, -4, 0.2], armR: [0, -5, -0.62], drill: held(0, -5, -0.62, -0.1), legL: [-1, 0, 0.12], legR: [1, 0, -0.12], tails: [0, 0, 0.4], crown: [0, -5, 0.05], cartgems: [0, -6, 0],
      cape: [0, 0, 0, 1.06, 1],
    },
  },
  tip: [73, -30],
  live(t, set) {
    const b = breath(t, 3.1);
    set('body', 0, 0.6 * b, 0);
    set('head', 0, 0.9 * b, 0.012 * breath(t, 5.3));
    set('armL', 0, 0.5 * b, 0.05 * breath(t, 3.1));
    set('armR', 0, 0.5 * b, -0.015 * b);
    set('drill', 0, 0.5 * b, -0.015 * b);
    set('padL', 0, 0.6 * b, 0);
    set('padR', 0, 0.6 * b, 0);
    set('tails', 0, 0, 0.10 * Math.sin(t * 2));
    set('cape', 0, 0, 0.012 * Math.sin(t * 1.1));
    set('halo', 0, 0, 0.09 * t);
    lids[4] = 0;
    size(gem, 0);
    size(spikes, 0);
    const p = habit(t, 11, 4.2, 0.5);
    if (p < 0) {
      const step = (t / 0.7) % 10;
      const i = Math.floor(step);
      size(glint, 0);
      if (i < 7) {
        size(glint, 0.95 * hold(step - i, 0.45));
        set('starsglint', LIT[i]![0], LIT[i]![1] + 50, t);
      }
      return;
    }
    // he takes the best ruby of the day, throws it as high as his crown, and the cart catches it
    size(glint, 0);
    const dip = hold(clamp(p / 0.24, 0, 1), 0.45);
    const throw_ = hold(clamp((p - 0.22) / 0.26, 0, 1), 0.3);
    set('armL', -2 * dip, 5 * dip - 4 * throw_, -0.28 * dip + 0.42 * throw_);
    const fly = clamp((p - 0.26) / 0.46, 0, 1);
    if (fly > 0 && fly < 1) {
      size(gem, 1.15);
      const y = -92 * 4 * fly * (1 - fly);
      set('gem', -8 * fly, y - 4, fly * 9);
      const up = 4 * fly * (1 - fly);
      set('head', -1.5 * up, -1.5 * up, -0.09 * up);
      size(glint, 0.9 * Math.abs(Math.sin(fly * 9)));
      set('starsglint', -56 - 8 * fly, y - 48 + 50, t * 2);
    }
    const caught = clamp((p - 0.72) / 0.28, 0, 1);
    if (caught > 0) {
      const j = jolt(caught, 0, 0.7, 3);
      roll(set, 0, 1.2 * j, 0.02 * j);
      set('cartgems', 0, -5 * hold(clamp(caught * 2, 0, 1), 0.4), 0.03 * j);
      set('crown', 0, -2 * hold(clamp(caught * 2, 0, 1), 0.4), 0);
      size(glint, 1.6 * hold(caught, 0.25));
      set('starsglint', -62, 4, t);
      lids[4] = hold(caught, 0.2) * 0.98;
    }
  },
  trick(t, set) {
    // the butt of the lance on the floor: crystals shoot up behind him, and the cart throws its gems in the air
    const p = clamp(t / 0.8, 0, 1);
    const lift = smooth(p / 0.18) * (1 - smooth((p - 0.2) / 0.08));
    const after = clamp((p - 0.26) / 0.74, 0, 1);
    const j = p > 0.26 ? jolt(after, 0, 0.6, 3) : 0;
    set('aura', 0, -8 * lift + 3 * j, 0);
    set('armR', 0, -5 * lift, -0.24 * lift);
    set('drill', 0, -8 * lift, -0.24 * lift);
    set('crown', 0, -9 * Math.sin(clamp(after / 0.6, 0, 1) * Math.PI), 0.10 * j);
    set('cape', 0, 0, 0.05 * j);
    const grow = easeOutBack(clamp(after / 0.35, 0, 1), 1.8) * (1 - smooth((after - 0.74) / 0.26));
    spikes[3] = 1.75 * Math.min(1, grow * 1.4);
    spikes[4] = 2.35 * grow;
    const hop = Math.sin(clamp(after / 0.7, 0, 1) * Math.PI);
    roll(set, 0, -5 * hop, -0.05 * hop);
    set('cartgems', 0, -15 * hop, 0.06 * j);
    set('wheelA', 0, 0, 2 * after);
    set('wheelB', 0, 0, 2 * after);
    size(gem, after > 0 && after < 1 ? 1.1 : 0);
    set('gem', 4 * after, -86 * 4 * after * (1 - after), after * 12);
    size(glint, 1.7 * hold(after, 0.25));
    set('starsglint', 3, -72, t * 3);
  },
  hatch: {
    seconds: 5.8,
    assets: [CUSHION, 'buddyhatch/crystalmole_boulder', 'buddyhatch/crystalmole_open', 'buddy/crystalmole_gems', 'buddy/crystalmole_halo', 'buddy/crystalmole_spikes', 'buddy/crystalmole_starsglint'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k;
      const top = -(high * 0.5 + 72 * k) / k;
      const low = (high * 0.5 - 72 * k) / k;
      const far = Math.hypot(half, top) + 20;
      const MID = -72;
      const cave = ctx.createRadialGradient(0, MID, 10, 0, MID, far);
      for (const [q, c] of [[0, '#3A1C78'], [0.35, '#1C0C4A'], [1, '#070318']] as const) cave.addColorStop(q, c);
      const hall = ctx.createRadialGradient(0, MID - 10, 10, 0, MID - 10, far);
      for (const [q, c] of [[0, '#FFC878'], [0.28, '#C04CC8'], [0.6, '#5A1EA8'], [1, '#1C0A4E']] as const) hall.addColorStop(q, c);
      const beam = ctx.createRadialGradient(0, 0, 4, 0, 0, far);
      beam.addColorStop(0, 'rgba(255,246,214,0.95)');
      beam.addColorStop(0.35, 'rgba(255,206,130,0.45)');
      beam.addColorStop(1, 'rgba(255,160,90,0)');
      const gold = ctx.createLinearGradient(0, top, 0, -70);
      gold.addColorStop(0, 'rgba(255,220,130,0)');
      gold.addColorStop(0.55, 'rgba(255,236,170,0.8)');
      gold.addColorStop(1, 'rgba(255,220,130,0)');
      /** The line along which the stone breaks, from top to bottom. */
      const LINE = [[3, -52], [-5, -38], [6, -26], [-7, -12], [4, 0], [-4, 13], [7, 25], [-2, 40], [3, 52]] as const;
      const KNOCK = [0.5, 0.95, 1.35] as const;
      const BANG = 1.8;
      const CROWN = 3.35;
      const CART = 3.75;
      const CHEER = 4.75;
      const BIG = 1.36;

      let at = 0;
      const eyes = row();
      const tuft = row();
      const act = acting(crystalmole, (t, set) => {
        const b = breath(t, 2.6);
        set('body', 0, 0.6 * b, 0);
        set('halo', 0, 0, 0.2 * t);
        const land = jolt(at, CROWN, 0.45, 3);
        const wait = easeInOut(span(at, BANG + 0.7, BANG + 1.0)) * (1 - span(at, CROWN, CROWN + 0.1));
        set('head', 0, 0.8 * b + 5 * Math.max(0, land) - 2 * wait, 0.03 * wait);
        // the crown comes down out of the light, slowly, and sits
        const down = easeInOut(span(at, BANG + 0.75, CROWN)) ** 1.5;
        set('crown', 2.5 * Math.sin(at * 3) * (1 - down), -92 * (1 - down) + 2 * land, 0.16 * Math.sin(at * 2.4) * (1 - down));
        size(tuft, span(at, BANG + 0.6, BANG + 0.9));
        const near = easeOutCubic(span(at, CART, CART + 0.75));
        roll(set, -120 * (1 - near), 0, 0.03 * jolt(at, CART + 0.7, 0.4, 3));
        set('wheelA', 0, 0, 18 * near);
        set('wheelB', 0, 0, 18 * near);
        set('cartgems', 0, -6 * Math.abs(jolt(at, CART + 0.6, 0.5, 3)), 0.05 * jolt(at, CART + 0.6, 0.5, 3));
        set('armL', 0, 0, -0.5 * (1 - near));
        const shine = hold(span(at, CROWN, CROWN + 0.6), 0.3);
        size(glint, 2.4 * shine);
        set('starsglint', 3, -48, t * 2);
        size(gem, 0);
      }, {
        idle: { ...own, halo: FOLDED, spikes: FOLDED, crown: tuft, lids: eyes, grin: FOLDED },
        cheer: { ...crystalmole.poses.cheer, halo: FOLDED, aura: [0, 0, 0], lids: FOLDED },
      });
      const jewel = (i: number, x: number, y: number, r: number, turn: number, alpha = 1): void => {
        const img = s.sprite('buddy/crystalmole_gems') as HTMLImageElement | null;
        if (!img || alpha <= 0) return;
        const c = img.width / 3;
        ctx.save();
        ctx.globalAlpha *= alpha;
        ctx.translate(x, y);
        ctx.rotate(turn);
        ctx.drawImage(img, (i % 3) * c, Math.floor(i / 3) * c, c, c, -r, -r, r * 2, r * 2);
        ctx.restore();
      };

      return play(s, {
        seconds: 5.8,
        moments: [1.5, 2.9, 5.7],
        glow: '#B060FF',
        sky: true,
        colours: HUES,
        cues: [
          [0.02, (h) => h.stage.sound('vaultHush')],
          ...KNOCK.map((on, i) => [on, (h: Hatch) => {
            h.stage.sound(i ? 'mineHit' : 'mineBreak');
            h.stage.buzz(16 + 8 * i);
            h.burst('chip', 7, 0, MID - 20 + 20 * i, 110, 90, 4, 0.8, 8, 40);
            h.burst('spark', 5, 0, MID - 30 + 26 * i, 60, 60, 4, 0.7, 6, 12);
          }] as const),
          [BANG - 0.3, (h) => h.stage.sound('introRise')],
          [BANG, (h) => {
            h.stage.sound('skinLegendary');
            h.stage.sound('mineBreak');
            h.stage.buzz([40, 30, 70]);
            for (const i of [6, 7, 8]) h.burst('chip', 12, 0, MID, 230, 180, 5.5, 1.2, i, 60);
            h.burst('spark', 22, 0, MID, 200, 150, 5.5, 1.2, 6, 60);
            h.burst('ring', 1, 0, MID, 0, 0, 120, 0.7, 8);
          }],
          ...[0, 1, 2].map((i) => [BANG + 0.35 + 0.16 * i, (h: Hatch) => {
            h.stage.sound('radiantChime');
            for (const x of [-1, 1]) h.burst('spark', 6, x * (56 + 9 * i), -30, 40, 90, 4.6, 0.8, 7, 12);
          }] as const),
          [CROWN - 0.55, (h) => h.stage.sound('introSweep')],
          [CROWN, (h) => {
            h.stage.sound('forge');
            h.stage.buzz([30, 20, 40]);
            h.burst('ring', 1, 0, -116, 0, 0, 74, 0.6, 2);
            h.burst('spark', 24, 0, -116, 150, 80, 5.5, 1, 2, 44);
          }],
          [CART, (h) => h.stage.sound('dustPour')],
          [CART + 0.65, (h) => (h.stage.sound('step'), h.stage.buzz(18), h.burst('spark', 9, -58, -56, 60, 90, 5, 0.9, 4, 30))],
          [CHEER, (h) => {
            h.stage.sound('buddyCall');
            h.stage.sound('starLand');
            for (let i = 0; i < 9; i++) h.burst('spark', 4, -52 + 13 * i, -80, 110, 130, 5, 1.1, i, 20);
          }],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const lit = easeOutCubic(span(t, BANG, BANG + 0.6));
          const dark = easeInOut(span(t, 0, 0.45));
          ctx.globalAlpha = was * dark * 0.95;
          ctx.fillStyle = cave;
          if (lit < 1) ctx.fillRect(-half, top, half * 2, low - top);
          if (lit > 0) {
            ctx.globalAlpha = was * lit;
            ctx.fillStyle = hall;
            ctx.fillRect(-half, top, half * 2, low - top);
            ctx.globalCompositeOperation = 'lighter';
            ctx.save();
            ctx.translate(0, MID - 8);
            ctx.fillStyle = beam;
            for (let i = 0; i < 12; i++) {
              const a = (i / 12) * TAU + 0.10 * t;
              const open = (i % 3 === 0 ? 0.12 : 0.055) * lit;
              ctx.globalAlpha = was * (0.7 - 0.25 * span(t, BANG + 0.6, BANG + 1.6));
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.arc(0, 0, far * 1.2, a - open, a + open);
              ctx.fill();
            }
            ctx.restore();
            ctx.globalCompositeOperation = 'source-over';
          }
          ctx.globalAlpha = was;

          const knock = KNOCK.reduce((a, on) => a + jolt(t, on, 0.32, 3), 0);
          if (t > BANG) {
            // the inside of the stone is his throne; crystals grow on both sides of it
            const open = easeOutBack(span(t, BANG, BANG + 0.5), 1.4);
            h.pic('buddyhatch/crystalmole_open', 0, MID - 4, 0.02 * Math.sin(t), BIG * (0.8 + 0.42 * open), undefined, 1, 0, 0);
            h.shine(0, MID - 8, 72, 0.95 * open, 2);
            for (let i = 0; i < 3; i++) {
              const g = easeOutBack(span(t, BANG + 0.3 + 0.14 * i, BANG + 0.65 + 0.14 * i), 1.9);
              if (g > 0) for (const x of [-1, 1]) h.pic('buddy/crystalmole_spikes', x * (50 + 15 * i), -3 + 3 * i, x * (0.10 + 0.16 * i), x * (0.95 - 0.16 * i), (1.5 - 0.42 * i) * g, 1, 0, 0);
            }
          }
          h.cushion(t > BANG ? 1 - Math.abs(jolt(t, BANG, 0.4, 2)) * 0.3 : 1 + 0.2 * Math.abs(knock));
          const jump = CHEER;
          if (t > BANG) {
            const y = -SEAT + 5;
            const cheer = span(t, jump, jump + 0.14);
            const hop = Math.sin(span(t, jump, jump + 0.42) * Math.PI) * 10;
            // light falls where the crown comes down
            const ray = hold(span(t, BANG + 0.65, CROWN + 0.5), 0.2);
            if (ray > 0) {
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha = was * 0.75 * ray;
              ctx.fillStyle = gold;
              ctx.beginPath();
              ctx.moveTo(-16, top);
              ctx.lineTo(16, top);
              ctx.lineTo(44, -70);
              ctx.lineTo(-44, -70);
              ctx.fill();
              ctx.globalCompositeOperation = 'source-over';
              ctx.globalAlpha = was;
            }
            // he waits with his eyes shut until it sits
            eyes[4] = 1 - easeOutBack(span(t, CROWN + 0.02, CROWN + 0.18), 1.1) + hold(span(t, CROWN + 0.5, CROWN + 0.64), 0.4);
            h.shade(0, y, 46, hop);
            h.buddy(act, 0, y - hop, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 0.94 * (0.72 + 0.28 * easeOutBack(span(t, BANG, BANG + 0.4), 1.6)));
          }
          // the stone: three knocks from inside, light in the crack, and the halves fly
          const gone = span(t, BANG, BANG + 0.75);
          if (gone < 1) {
            const cx = 1.6 * knock;
            const cy = MID + 4 - 3 * Math.abs(knock);
            const crack = KNOCK.reduce((a, on) => a + 0.34 * easeOutCubic(span(t, on, on + 0.16)), 0);
            if (crack > 0 && gone <= 0) h.shine(0, MID, 60 + 50 * crack, 0.5 * crack, 6);
            for (const side of [-1, 1]) {
              ctx.save();
              ctx.translate(cx + side * 118 * easeOutCubic(gone), cy + 210 * gone * gone - 46 * gone);
              ctx.rotate(side * 1.5 * gone + 0.02 * knock);
              ctx.scale(BIG, BIG);
              ctx.beginPath();
              ctx.moveTo(side * 70, -62);
              for (const [x, y] of LINE) ctx.lineTo(x - side * 0.3, y);
              ctx.lineTo(side * 70, 62);
              ctx.clip();
              h.pic('buddyhatch/crystalmole_boulder', 0, 0, 0, dark, undefined, 1 - smooth((gone - 0.7) / 0.3), 0, 0);
              ctx.restore();
            }
            if (crack > 0 && gone <= 0) {
              ctx.save();
              ctx.translate(cx, cy);
              ctx.scale(BIG, BIG);
              ctx.lineJoin = 'round';
              ctx.lineCap = 'round';
              const reach = Math.min(1, crack) * 38;
              const hot = span(t, KNOCK[2], BANG);
              for (let j = 0; j < 3; j++) {
                ctx.strokeStyle = ['#8A2CFF', '#E08CFF', '#FFFFFF'][j]!;
                ctx.globalAlpha = was * [0.5, 0.9, 1][j]!;
                ctx.lineWidth = [6, 2.8, 1.1][j]! * (0.7 + 1.5 * hot);
                ctx.beginPath();
                let first = true;
                for (const [x, y] of LINE) {
                  if (Math.abs(y) > reach) continue;
                  if (first) ctx.moveTo(x, y);
                  else ctx.lineTo(x, y);
                  first = false;
                }
                // side cracks, one with every knock
                for (let i = 0; i < 3; i++) {
                  const u = easeOutCubic(span(t, KNOCK[i]!, KNOCK[i]! + 0.2));
                  if (u <= 0) continue;
                  const [x, y] = LINE[2 + i * 2]!;
                  const d = i % 2 ? 1 : -1;
                  ctx.moveTo(x, y);
                  ctx.lineTo(x + d * 11 * u, y - 6 * u);
                  ctx.lineTo(x + d * 22 * u, y + 1 * u);
                }
                ctx.stroke();
              }
              ctx.restore();
              ctx.globalAlpha = was;
            }
          }
          // gems rain down when he lifts the lance
          if (t > jump) {
            for (let i = 0; i < 18; i++) {
              const u = clamp((t - jump - (i % 6) * 0.05) / 1.15, 0, 1);
              if (u <= 0 || u >= 1) continue;
              const a = (((i * 0.618) % 1) * 2 - 1) * 1.05;
              jewel(i % 9, -48 * (1 - u) + 125 * a * u, -50 - 300 * u * (1 - u) * (0.75 + 0.25 * Math.cos(a)) + 46 * u * u, 6.4 + (i % 3) * 1.4, i + u * 6, clamp((1 - u) * 5, 0, 1));
            }
          }
          s.light(0.32 * hold(span(t, BANG - 0.05, BANG + 0.36), 0.25));
        },
      });
    },
  },
};

const FACETS = [['#5A1EC8', '#B46CFF', '#F0D4FF'], ['#8A1EA8', '#F05CF0', '#FFD8FF'], ['#3A1CB0', '#7C6CFF', '#DCD8FF']] as const;
/** The rock grows crystals where he hits it: they shoot out, stand for a moment, and burst into gems. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  const u = age / 0.68;
  if (u >= 1) return;
  const was = ctx.globalAlpha;
  const out = easeOutCubic(u);
  const halo = sprite('buddy/crystalmole_halo');
  const gems = sprite('buddy/crystalmole_gems');
  const shine = sprite('buddy/crystalmole_starsglint');
  ctx.save();
  ctx.translate(x, y);
  if (halo) {
    const k = r * (0.9 + 1.4 * out);
    ctx.globalAlpha = was * (1 - u);
    ctx.save();
    ctx.rotate(u);
    ctx.drawImage(halo, -k, -k, k * 2, k * 2);
    ctx.restore();
  }
  const grow = easeOutBack(clamp(u / 0.26, 0, 1), 2.2);
  const burst = clamp((u - 0.42) / 0.5, 0, 1);
  ctx.globalAlpha = was * (1 - burst) ** 0.8;
  for (let i = 0; i < 11; i++) {
    const a = (i * 0.618 * TAU) % TAU;
    const l = r * (0.85 + 0.65 * ((i * 0.37) % 1)) * grow;
    const wide = r * (0.15 + 0.08 * ((i * 0.71) % 1));
    const from = r * (0.08 + 1.1 * burst * burst);
    const f = FACETS[i % 3]!;
    ctx.save();
    ctx.rotate(a);
    ctx.translate(from, 0);
    ctx.scale(1 - 0.45 * burst, 1 - 0.45 * burst);
    // three faces and a point, as a crystal has
    ctx.fillStyle = f[0];
    ctx.beginPath();
    ctx.moveTo(0, -wide * 0.45);
    ctx.lineTo(l * 0.5, -wide);
    ctx.lineTo(l, 0);
    ctx.lineTo(l * 0.5, wide);
    ctx.lineTo(0, wide * 0.45);
    ctx.fill();
    ctx.fillStyle = f[1];
    ctx.beginPath();
    ctx.moveTo(0, -wide * 0.45);
    ctx.lineTo(l * 0.5, -wide);
    ctx.lineTo(l, 0);
    ctx.lineTo(l * 0.47, wide * 0.25);
    ctx.lineTo(0, wide * 0.1);
    ctx.fill();
    ctx.fillStyle = f[2];
    ctx.beginPath();
    ctx.moveTo(l * 0.5, -wide);
    ctx.lineTo(l, 0);
    ctx.lineTo(l * 0.47, wide * 0.25);
    ctx.fill();
    ctx.restore();
  }
  if (gems) {
    const c = gems.width / 3;
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * (0.02 + (0.96 * i) / 8);
      const go = r * (0.25 + (1.3 + 0.35 * (i % 2)) * out);
      const q = r * 0.21 * Math.min(1, u * 6) * (1 - 0.3 * u);
      ctx.globalAlpha = was * clamp((1 - u) * 2.6, 0, 1);
      ctx.save();
      ctx.translate(Math.cos(a) * go, Math.sin(a) * go + r * 1.2 * u * u);
      ctx.rotate((i - 4) * 1.3 * u);
      ctx.drawImage(gems, (i % 3) * c, Math.floor(i / 3) * c, c, c, -q, -q, q * 2, q * 2);
      ctx.restore();
    }
  }
  if (shine) {
    const k = r * 1.15 * Math.sin(clamp(u * 2 + 0.2, 0, 1) * Math.PI);
    ctx.globalAlpha = was;
    if (k > 0) ctx.drawImage(shine, -k, -k, k * 2, k * 2);
  }
  ctx.restore();
}

const skin: BuddySkin = {
  id: 'crystalmole', buddy: 'delver', name: 'Crystal King', blurb: 'He dug up a whole geode and put it on.',
  rarity: 'LEGENDARY', module: crystalmole, strike, debut: crystalmole.hatch,
};
export default skin;
