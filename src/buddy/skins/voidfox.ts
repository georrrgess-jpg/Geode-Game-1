/** The Fox of a Thousand Gems: the night itself sat down, and every crystal ever found shines in one of her nine tails. */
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

/** From left to right: how each tail leans at rest, and where its tip is (art/buddyskin_d.py notes both). */
const LEAN = [-84, -65.4, -46.8, -28.2, -9.6, 9, 27.6, 46.2, 64.8].map((a) => (a / 180) * Math.PI);
const TIPS = [[-66, -40], [-66, -64], [-55, -88], [-35, -109], [-8, -121], [15, -121], [42, -108], [60, -86], [65, -59]] as const;
const ROOT = [4, -17.4] as const;
const HUES = ['#FF2A4A', '#FF7A1A', '#FFC81E', '#1ED878', '#1AD6DC', '#2A78FF', '#8E46FF', '#FF46C0', '#C4DCFF'] as const;
const PALES = ['#FFC0B8', '#FFE0A8', '#FFF8C0', '#CFFFD8', '#D8FFFF', '#C8E8FF', '#E8D0FF', '#FFD8F4', '#FFFFFF'] as const;
const NAMES = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6', 'tail7', 'tail8', 'tail9'] as const;

const glint = row(0);
const nova = row(0);
const lids = row(1, 0);
const star = row();
const light = { starsglint: glint, glownova: nova, star };
/** How far each tail is turned just now, so that the light knows where the tip is. */
const now = new Float64Array(9);

/** All nine: a slow wave runs from one side to the other. `shut` 0..1 folds the fan, `wave` makes it stronger. */
function fan(set: SetPart, t: number, shut: number, wave = 1): void {
  for (let i = 0; i < 9; i++) {
    const a = 0.034 * wave * Math.sin(t * 1.25 - i * 0.62) + 0.012 * Math.sin(t * 2.7 + i * 1.9) - LEAN[i]! * shut;
    now[i] = a;
    set(NAMES[i]!, 0, 0, a);
  }
}
/** The light on the tip of tail `i`, `k` large. */
function lightOn(set: SetPart, i: number, k: number, t: number): void {
  const x = TIPS[i]![0] - ROOT[0];
  const y = TIPS[i]![1] - ROOT[1];
  const c = Math.cos(now[i]!);
  const s = Math.sin(now[i]!);
  size(glint, k);
  set('starsglint', ROOT[0] + c * x - s * y, ROOT[1] + s * x + c * y + 50, t * 0.7);
}

const voidfox: BuddyModule = {
  id: 'voidfox',
  pack: 'buddy-voidfox',
  size: 1,
  parts: partsOf(B, 'voidfox', [
    ['aura', null, 'aura'], ['halo', 'aura'], ['glownova', null, 'effect'],
    // the middle ones stand farthest back
    ['tail5', 'aura'], ['tail4', 'aura'], ['tail6', 'aura'], ['tail3', 'aura'], ['tail7', 'aura'], ['tail2', 'aura'], ['tail8', 'aura'], ['tail1', 'aura'], ['tail9', 'aura'],
    ['body', 'aura'], ['legL', 'aura'], ['legR', 'aura'],
    ['ruff', 'aura'], ['star', 'ruff'], ['headearL', 'ruff'], ['headearR', 'ruff'], ['outfit', 'ruff', 'outfit'], ['head', 'ruff'], ['lids', 'head'], ['grin', 'head'], ['starsglint', null],
  ]),
  poses: {
    idle: { ...light, lids, grin: FOLDED },
    blink: { ...light, grin: FOLDED },
    windup: {
      // the whole fan leans away from the rock
      ...light, aura: [-5, 1, -0.05], lids: [0, 0, 0, 1, 0.4], grin: FOLDED, ruff: [-2, 3, -0.06], headearL: [0, 0, -0.18], headearR: [0, 0, 0.16],
      tail9: [0, 0, -0.85], tail8: [0, 0, -0.72], tail7: [0, 0, -0.56], tail6: [0, 0, -0.42], tail5: [0, 0, -0.3], tail4: [0, 0, -0.2], tail3: [0, 0, -0.12], tail2: [0, 0, -0.06],
    },
    hit: {
      // and comes down on it, one stone after another
      ...light, aura: [3, 0, 0.06], lids: [0, 0, 0, 1, 0.3], grin: FOLDED, ruff: [4, 1, 0.08], headearL: [0, 0, 0.16], headearR: [0, 0, 0.14],
      tail9: [2, 0, 0.42, 1, 1], tail8: [2, 0, 0.5], tail7: [1, 0, 0.52], tail6: [0, 0, 0.5], tail5: [0, 0, 0.44], tail4: [0, 0, 0.38], tail3: [0, 0, 0.3], tail2: [0, 0, 0.2], tail1: [0, 0, 0.1],
    },
    cheer: {
      ...light, aura: [0, -7, 0], ruff: [0, -3, -0.05], legR: [2, -5, -0.75], headearL: [0, 0, 0.1], headearR: [0, 0, -0.1],
      tail1: [0, 0, -0.12], tail2: [0, 0, -0.09], tail3: [0, 0, -0.06], tail4: [0, 0, -0.03], tail6: [0, 0, 0.03], tail7: [0, 0, 0.06], tail8: [0, 0, 0.1], tail9: [0, 0, 0.14],
    },
  },
  tip: [73, -28],
  live(t, set) {
    const b = breath(t, 3.4);
    set('body', 0, 0.35 * b, 0);
    set('ruff', 0, 0.9 * b, 0.014 * breath(t, 6.8));
    set('halo', 0, 0, 0.12 * Math.sin(t * 0.22));
    const beat = (t / 1.7) % 1;
    size(star, 1 + 0.09 * hold(clamp(beat / 0.3, 0, 1), 0.4));
    const twitch = hold(habit(t, 5.9, 0.36, 0.2), 0.4);
    set('headearR', 0, 0, 0.15 * twitch * Math.sin(t * 30));
    size(nova, 0);
    lids[4] = 0;
    const p = habit(t, 12, 4.6, 0.5);
    if (p < 0) {
      // a light goes from stone to stone and back
      fan(set, t, 0);
      const step = (t / 0.55) % 16;
      const i = Math.floor(step);
      lightOn(set, i < 8 ? i : 16 - i, 0.85 * hold(step - i, 0.45), t);
      return;
    }
    // she shuts her eyes and folds the night away; it opens again, much wider than before
    const shut = smooth(p / 0.3) * (1 - smooth((p - 0.52) / 0.1));
    const wide = jolt(p, 0.6, 0.36, 3);
    fan(set, t, 0.72 * shut - 0.13 * wide, 1 + 1.2 * hold(clamp((p - 0.6) / 0.4, 0, 1), 0.3));
    set('ruff', 0, 5 * shut - 3 * wide, 0.05 * shut);
    set('headearL', 0, 0, -0.24 * shut + 0.12 * wide);
    set('headearR', 0, 0, 0.24 * shut - 0.12 * wide);
    lids[4] = smooth((p - 0.06) / 0.16) * (1 - smooth((p - 0.55) / 0.05));
    // nine lights, one after another
    const run = clamp((p - 0.62) / 0.36, 0, 0.999) * 9;
    const i = Math.floor(run);
    lightOn(set, i, p > 0.62 ? 1.35 * hold(run - i, 0.4) : 0, t);
  },
  trick(t, set) {
    // the nine tails go round like a wheel, and behind them a star of nine colours is born
    const p = clamp(t / 0.8, 0, 1);
    const up = hold(p, 0.25);
    size(nova, (0.2 + 0.95 * easeOutBack(clamp(p / 0.6, 0, 1), 1.3)) * (1 - smooth((p - 0.86) / 0.14)));
    set('glownova', 0, 0, 1.4 * p);
    for (let i = 0; i < 9; i++) set(NAMES[i]!, 0, 0, 0.34 * Math.sin(p * TAU * 1.5 - i * 0.7) * up);
    set('aura', 0, -9 * Math.sin(p * Math.PI), 0);
    set('ruff', 0, -3 * up, 0.05 * Math.sin(p * TAU));
    size(star, 1 + 0.35 * up);
  },
  hatch: {
    seconds: 7,
    assets: [CUSHION, 'buddyhatch/voidfox_void', 'buddyhatch/voidfox_eyes', 'buddy/voidfox_gems', 'buddy/voidfox_halo', 'buddy/voidfox_glownova', 'buddy/voidfox_starsglint'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k;
      const top = -(high * 0.5 + 72 * k) / k;
      const low = (high * 0.5 - 72 * k) / k;
      const far = Math.hypot(half, top) + 20;
      const MID = -84;
      const fans = HUES.map((c) => {
        const g = ctx.createRadialGradient(0, 0, 8, 0, 0, far);
        const n = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).join(',');
        g.addColorStop(0, `rgba(${n},0.95)`);
        g.addColorStop(0.4, `rgba(${n},0.5)`);
        g.addColorStop(1, `rgba(${n},0.04)`);
        return g;
      });
      const sky = Array.from({ length: 34 }, (_, i) => ({
        x: (((i * 0.7549) % 1) * 2 - 1) * half, y: top + ((i * 0.5698 + 0.2) % 1) * (low - top), r: 0.1 + 0.22 * ((i * 0.71) % 1) ** 2, p: i * 1.3,
      }));
      /** When each stone wakes: slow at first, then faster and faster. */
      const WAKE = Array.from({ length: 9 }, (_, i) => 0.45 + 2.0 * (1 - (1 - i / 8) ** 1.0) ** 0.72);
      const PULL = 2.85;
      const DARK = 3.55;
      const LOOK = 3.95;
      const BANG = 4.75;

      let at = 0;
      const eyes = row();
      const ring = row(0);
      const act = acting(voidfox, (t, set) => {
        const up = easeOutBack(span(at, BANG + 0.05, BANG + 0.5), 1.3);
        set('ruff', 0, 0.9 * breath(t, 2.4) + 14 * (1 - up), 0.1 * (1 - up));
        const swing = jolt(at, BANG + 0.95, 0.6, 3);
        for (let i = 0; i < 9; i++) {
          // the fan opens from the middle outwards, tail by tail
          const on = BANG + 0.12 + 0.07 * Math.abs(i - 4);
          const open = easeOutBack(span(at, on, on + 0.42), 1.9);
          now[i] = -LEAN[i]! * (1 - open) + 0.034 * Math.sin(t * 1.4 - i * 0.62) + 0.06 * swing * Math.sign(i - 4);
          set(NAMES[i]!, 0, 26 * (1 - open), now[i]!);
        }
        set('headearL', 0, 0, -0.5 * (1 - up) + 0.1 * swing);
        set('headearR', 0, 0, 0.5 * (1 - up) - 0.1 * swing);
        size(star, 1 + 0.12 * Math.abs(Math.sin(t * 3)));
        const run = span(at, BANG + 0.95, BANG + 1.75) * 8.99;
        const i = Math.floor(run);
        lightOn(set, i, at > BANG + 0.95 && at < BANG + 1.75 ? 1.5 * hold(run - i, 0.4) : 0, t);
      }, {
        idle: { ...light, glownova: ring, lids: eyes, grin: FOLDED },
        cheer: { ...voidfox.poses.cheer, glownova: ring, aura: [0, 0, 0], lids: FOLDED },
      });
      const stone = (i: number, x: number, y: number, r: number, turn: number, alpha: number): void => {
        const img = s.sprite('buddy/voidfox_gems') as HTMLImageElement | null;
        if (!img || alpha <= 0 || r <= 0) return;
        const c = img.width / 3;
        ctx.save();
        ctx.globalAlpha *= Math.min(1, alpha);
        ctx.translate(x, y);
        ctx.rotate(turn);
        ctx.drawImage(img, (i % 3) * c, Math.floor(i / 3) * c, c, c, -r, -r, r * 2, r * 2);
        ctx.restore();
      };
      /** Where stone `i` hangs in the sky at `t`, and how large the circle still is. */
      const angle = (i: number, t: number): number => -Math.PI / 2 + (i / 9) * TAU + 0.12 * t + 5.4 * easeInOut(span(t, PULL - 0.3, DARK)) ** 1.5;
      const wideAt = (t: number): number => 70 * (1 - easeInOut(span(t, PULL, DARK)) ** 1.4);

      return play(s, {
        seconds: 7,
        moments: [2.75, 4.3, 6.9],
        glow: '#7A4CFF',
        colours: HUES,
        cues: [
          [0.02, (h) => h.stage.sound('vaultHush')],
          ...WAKE.map((on, i) => [on, (h: Hatch) => {
            h.stage.sound('radiantChime');
            h.stage.buzz(8 + 2 * i);
            const a = angle(i, on);
            h.burst('spark', 5, 70 * Math.cos(a), MID + 70 * Math.sin(a), 60, 50, 4, 0.7, i, 8);
            h.burst('ring', 1, 70 * Math.cos(a), MID + 70 * Math.sin(a), 0, 0, 20, 0.5, i);
          }] as const),
          [PULL - 0.1, (h) => (h.stage.sound('introRise'), h.stage.buzz([20, 40, 30, 30, 50]))],
          [DARK, (h) => (h.stage.sound('introDusk'), h.burst('ring', 1, 0, MID, 0, 0, 60, 0.6, 8))],
          [LOOK, (h) => h.stage.sound('radiantHush')],
          [BANG, (h) => {
            h.stage.sound('skinPrimordial');
            h.stage.sound('buddyHatch');
            h.stage.buzz([40, 30, 80]);
            for (let i = 0; i < 9; i++) h.burst('spark', 6, 0, MID + 20, 250, 190, 6, 1.4, i, 50);
            h.burst('ring', 1, 0, MID, 0, 0, 130, 0.8, 8);
          }],
          ...[0, 1, 2, 3, 4].map((q) => [BANG + 0.2 + 0.07 * q, (h: Hatch) => {
            for (const i of q ? [4 - q, 4 + q] : [4]) h.burst('spark', 4, TIPS[i]![0], TIPS[i]![1] - SEAT, 60, 50, 4.4, 0.8, i, 8);
            if (q % 2 === 0) h.stage.sound('cardFlip');
          }] as const),
          [BANG + 0.95, (h) => h.stage.sound('radiantChime')],
          [6.1, (h) => {
            h.stage.sound('buddyCall');
            for (let i = 0; i < 9; i++) h.burst('spark', 3, TIPS[i]![0] * 0.9, TIPS[i]![1] - SEAT, 90, 70, 4.6, 1, i, 20);
          }],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const born = span(t, BANG, BANG + 0.3);
          // the room goes; there is only sky
          const dark = easeInOut(span(t, 0, 0.6)) * (0.94 - 0.36 * easeInOut(span(t, BANG, BANG + 0.7)));
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = '#04021A';
          ctx.fillRect(-half, top, half * 2, low - top);
          ctx.globalAlpha = was;
          const mist = 0.75 * span(t, 0.3, 1.8) * (1 - 0.8 * span(t, PULL, DARK)) + easeOutCubic(span(t, BANG, BANG + 0.6));
          h.pic('buddy/voidfox_halo', 0, MID + 58, -0.12 * t + 2.2 * easeInOut(span(t, PULL - 0.3, DARK)), 1.25 * (1 - 0.6 * easeInOut(span(t, PULL, DARK)) * (1 - born)) + 0.2 * born, undefined, mist, 0, -58);
          const pull = easeInOut(span(t, PULL, DARK + 0.1));
          for (const q of sky) {
            // the stars are drawn in as well, and thrown out again
            const c = 1 - 0.95 * pull * (1 - easeOutCubic(span(t, BANG, BANG + 0.8)));
            h.pic('buddy/voidfox_starsglint', q.x * c, MID + (q.y - MID) * c + 50, 0, q.r * (0.75 + 0.25 * Math.sin(t * 2.6 + q.p)), undefined, span(t, 0.1, 0.7) * (0.55 + 0.45 * Math.sin(t * 1.9 + q.p * 2)), 0, -50);
          }

          // nine colours out of one point, over the whole sky
          if (born > 0) {
            const wide = easeOutCubic(span(t, BANG, BANG + 0.7));
            const pale = 0.62 - 0.34 * span(t, BANG + 0.7, BANG + 1.6);
            ctx.globalCompositeOperation = 'lighter';
            ctx.save();
            ctx.translate(0, MID + 10);
            for (let i = 0; i < 9; i++) {
              const a = -Math.PI / 2 + ((i - 4) / 9) * TAU + 0.1 * t;
              ctx.fillStyle = fans[i]!;
              for (let j = 0; j < 2; j++) {
                const open = (0.10 + 0.12 * j) * wide;
                ctx.globalAlpha = was * pale * (j ? 0.5 : 0.8);
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.arc(0, 0, far, a - open, a + open);
                ctx.fill();
              }
            }
            ctx.restore();
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = was;
            const flash = span(t, BANG, BANG + 0.9);
            h.pic('buddy/voidfox_glownova', 0, MID + 62, 0.5 * t, 0.2 + 1.5 * easeOutCubic(flash), undefined, 1 - flash ** 2, 0, -52);
          }

          // the circle: every stone lights the next, thread by thread
          const wide = wideAt(t);
          if (t < DARK + 0.05) {
            ctx.lineCap = 'round';
            for (let i = 0; i < 9; i++) {
              const u = easeOutCubic(span(t, WAKE[i]!, WAKE[i]! + (i < 8 ? WAKE[i + 1]! - WAKE[i]! : 0.25)));
              if (u <= 0) continue;
              const a = angle(i, t);
              const b = angle(i + 1, t);
              const x = wide * Math.cos(a);
              const y = MID + wide * Math.sin(a);
              ctx.strokeStyle = HUES[i]!;
              for (let j = 0; j < 2; j++) {
                ctx.globalAlpha = was * (j ? 0.95 : 0.35);
                ctx.lineWidth = j ? 0.9 : 3.6;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x + (wide * Math.cos(b) - x) * u, y + (MID + wide * Math.sin(b) - y) * u);
                ctx.stroke();
              }
              // once the circle is closed every stone sends its colour to the middle
              const ray = span(t, 2.5, PULL);
              if (ray > 0) {
                ctx.globalAlpha = was * 0.5 * ray;
                ctx.lineWidth = 1.2 + 2.4 * ray;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x * (1 - ray), y + (MID - y) * ray);
                ctx.stroke();
              }
            }
            ctx.globalAlpha = was;
          }
          // where the colours meet there is nothing at all, and it grows
          const hole = easeInOut(span(t, 2.7, DARK)) * 0.84 + 0.10 * jolt(t, DARK, 0.5, 2) + 0.04 * Math.sin(t * 5) * span(t, DARK, DARK + 0.4);
          if (hole > 0.01 && t < BANG + 0.12) {
            const tight = 1 - 0.55 * easeInOut(span(t, BANG - 0.3, BANG)) + 3 * span(t, BANG, BANG + 0.12);
            h.shine(0, MID, 100 * hole * tight, 0.5, 6);
            h.pic('buddyhatch/voidfox_void', 0, MID, t * 0.8, hole * tight, undefined, 1 - span(t, BANG, BANG + 0.12));
            // somebody looks out of it
            const lid = easeOutBack(span(t, LOOK, LOOK + 0.16), 1.4) * (1 - 0.95 * hold(span(t, LOOK + 0.34, LOOK + 0.5), 0.4)) * (1 - span(t, BANG - 0.22, BANG - 0.1));
            if (lid > 0) h.pic('buddyhatch/voidfox_eyes', 2.4 * Math.sin(span(t, LOOK + 0.2, LOOK + 0.75) * TAU), MID, 0, 0.92, 0.92 * lid, 1, 0, 0);
          }
          if (t < DARK + 0.05) {
            for (let i = 0; i < 9; i++) {
              const u = span(t, WAKE[i]!, WAKE[i]! + 0.3);
              if (u <= 0) continue;
              const a = angle(i, t);
              const x = wide * Math.cos(a);
              const y = MID + wide * Math.sin(a);
              const r = 13.5 * easeOutBack(u, 2.4) * (0.35 + (0.65 * wide) / 70);
              h.shine(x, y, r * 1.7, 0.75, i);
              stone(i, x, y, r, 0.12 * Math.sin(t * 2 + i), 1);
              h.pic('buddy/voidfox_starsglint', x - r * 0.3, y - r * 0.35 + 50, t + i, 0.55 * (1 - span(t, WAKE[i]!, WAKE[i]! + 0.6)) + 0.16, undefined, 0.9, 0, -50);
            }
          }
          s.light(0.35 * hold(span(t, BANG - 0.06, BANG + 0.42), 0.25));
          if (born <= 0) return;

          // she sits in the sky on her own cushion, and the stones go round her
          ctx.globalAlpha = was * born;
          h.cushion(1 - easeOutBack(span(t, BANG + 0.1, BANG + 0.4), 2));
          eyes[4] = 1 - easeOutBack(span(t, BANG + 0.62, BANG + 0.78), 1.1) + hold(span(t, BANG + 0.92, BANG + 1.06), 0.4);
          const cheer = span(t, 6.1, 6.24);
          const hop = Math.sin(span(t, 6.1, 6.5) * Math.PI) * 9;
          const y = -SEAT + 5;
          const big = easeOutBack(span(t, BANG, BANG + 0.4), 1.6);
          const orbit = (front: boolean): void => {
            const out = easeOutCubic(span(t, BANG + 0.15, BANG + 1.0));
            for (let i = 0; i < 9; i++) {
              const a = (i / 9) * TAU + t * 0.9;
              if (Math.sin(a) > 0 !== front) continue;
              const near = 1 + 0.28 * Math.sin(a);
              stone(i, 82 * out * Math.cos(a), y - 26 + 21 * out * Math.sin(a) + 2 * Math.sin(t * 2 + i), 7.4 * near * out, 0.2 * Math.sin(t * 1.4 + i), born * (front ? 1 : 0.85));
            }
          };
          orbit(false);
          h.shade(0, y, 46, hop);
          size(ring, 0);
          h.buddy(act, 0, y - hop, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 0.94 * (0.7 + 0.3 * big));
          orbit(true);
          ctx.globalAlpha = was;
          h.shine(0, MID + 10, 110, 0.7 * (1 - span(t, BANG, BANG + 0.5)), 8);
        },
      });
    },
  },
};

let turn = 0;
let last = 9;
/** Every blow a stone of another colour: it bursts into facets, with a ring of light and small stones that fly. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  if (age < last) turn = (turn + 1) % 9;
  last = age;
  const u = age / 0.66;
  if (u >= 1) return;
  const hue = HUES[turn]!;
  const out = easeOutCubic(u);
  const fade = clamp((1 - u) * 2, 0, 1);
  const was = ctx.globalAlpha;
  const nova_ = sprite('buddy/voidfox_glownova');
  const gems = sprite('buddy/voidfox_gems');
  const shine = sprite('buddy/voidfox_starsglint');
  ctx.save();
  ctx.translate(x, y);
  if (nova_) {
    const k = r * (0.5 + 1.5 * out);
    ctx.globalAlpha = was * (1 - u) ** 1.3;
    ctx.save();
    ctx.rotate(turn + u * 0.8);
    ctx.drawImage(nova_, -k, -k, k * 2, k * 2);
    ctx.restore();
  }
  // the star of facets: nine blades, a light and a dark half each
  const reach = r * (0.35 + 1.0 * easeOutBack(clamp(u / 0.35, 0, 1), 2));
  ctx.globalAlpha = was * fade;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + turn;
    const l = reach * (i % 2 ? 0.7 : 1);
    const cx = Math.cos(a);
    const cy = Math.sin(a);
    const wide = reach * 0.15 * (1 - 0.6 * u);
    const from = reach * 0.9 * u * u;
    for (const side of [-1, 1]) {
      ctx.fillStyle = side < 0 ? hue : PALES[turn]!;
      ctx.beginPath();
      ctx.moveTo(cx * from, cy * from);
      ctx.lineTo(cx * (from + l * 0.34) - cy * wide * side, cy * (from + l * 0.34) + cx * wide * side);
      ctx.lineTo(cx * (from * 0.6 + l), cy * (from * 0.6 + l));
      ctx.fill();
    }
  }
  if (gems) {
    const c = gems.width / 3;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * (0.04 + (0.92 * i) / 5);
      const go = r * (0.2 + (1.35 + 0.3 * (i % 2)) * out);
      const q = r * 0.24 * (1 - 0.35 * u);
      ctx.globalAlpha = was * fade;
      ctx.save();
      ctx.translate(Math.cos(a) * go, Math.sin(a) * go + r * 1.1 * u * u);
      ctx.rotate((i - 2.5) * 1.6 * u);
      ctx.drawImage(gems, (turn % 3) * c, Math.floor(turn / 3) * c, c, c, -q, -q, q * 2, q * 2);
      ctx.restore();
    }
  }
  if (shine) {
    const k = r * 0.95 * Math.sin(clamp(u * 1.8 + 0.25, 0, 1) * Math.PI);
    ctx.globalAlpha = was;
    ctx.rotate(0.5 * u);
    if (k > 0) ctx.drawImage(shine, -k, -k, k * 2, k * 2);
  }
  ctx.restore();
}

const skin: BuddySkin = {
  id: 'voidfox', buddy: 'prismfox', name: 'Fox of a Thousand Gems', blurb: 'The night sat down, and every crystal shines in its tails.',
  rarity: 'PRIMORDIAL', feat: 'crystals54', module: voidfox, strike, debut: voidfox.hatch,
};
export default skin;
