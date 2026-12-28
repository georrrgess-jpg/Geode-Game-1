/**
 * The Titan nobody has built yet, or whose pictures are still on their way: a boulder with a face and two
 * round hands, drawn with paths. It plays the same eleven poses as a real body. With a one-piece picture
 * the picture stands in for boulder and face, and only the hands are drawn.
 */
import type { Box, DuelPose, TitanBody, TitanPart } from './bodyTypes';

const INK = '#2A130C';
/** Shade, main, light, and the glow inside: one row a Titan. */
const TONES: readonly (readonly [string, string, string, string])[] = [
  ['#46513F', '#6E7B6A', '#A3AF97', '#8CE0C8'], ['#2C2B30', '#4C4B52', '#7F7E88', '#FFA45C'],
  ['#8A5A2C', '#C98F4E', '#EFC488', '#58D6A0'], ['#4A3A56', '#7A6390', '#B7A2C8', '#E9A8FF'],
  ['#3E6F92', '#7DB4D2', '#CFEBF7', '#BFF4FF'], ['#2A1C18', '#4E3A33', '#8A6A5A', '#FFB62E'],
  ['#5C2F17', '#9C5A2A', '#D8924A', '#FFE08A'], ['#2B3550', '#4B5B82', '#8A9CC8', '#FFF0B4'],
];

const BOX: Box = [0, 0, 1, 1];
const NOWHERE: readonly [number, number] = [0, 0];
const part = (name: string, parent: string | null, z: number): TitanPart => ({ name, box: BOX, joint: NOWHERE, parent, z });
const PARTS: readonly TitanPart[] = [
  part('body', null, 10), part('armUpL', 'body', 4), part('armLowL', 'armUpL', 5), part('handL', 'armLowL', 30),
  part('armUpR', 'body', 4), part('armLowR', 'armUpR', 5), part('handR', 'armLowR', 30),
  part('core', 'body', 11),
  ...[1, 2, 3, 4, 5, 6].map((n) => part(`plate${n}`, 'body', 14 + n)),
  part('head', 'body', 24), part('eyes', 'head', 26), part('pupils', 'head', 25), part('mouth', 'head', 26),
  part('blow', null, 60),
];
const CELLS = [
  'eyesOpen', 'eyesHalf', 'eyesAngry', 'eyesHurt', 'eyesDizzy', 'eyesShut', 'eyesSly', 'mouthShut', 'mouthTalk', 'mouthRoar',
  'mouthO', 'mouthBall', ...[1, 2, 3, 4, 5, 6].map((n) => `crack${n}`),
];

type V = readonly [number, number, number, number?, number?];
/** Everything a pose may change: body, head, and both arms. */
const stand = (
  body: V, head: number, upL: number, lowL: number, upR: number, lowR: number, handL = 1, handR = 1,
): Record<string, V> => ({
  body, head: [0, -21, head],
  armUpL: [-25, -12, upL], armLowL: [0, 17, lowL], handL: [0, 16, -upL - lowL, handL, handL],
  armUpR: [25, -12, upR], armLowR: [0, 17, lowR], handR: [0, 16, -upR - lowR, handR, handR],
});
const POSES: Record<DuelPose, Record<string, V>> = {
  idleA: {
    ...stand([0, -33, 0], 0, 14, -10, -14, 10), eyes: [0, -6, 0], pupils: [0, -6, 0], mouth: [0, 7, 0], core: [0, 6, 0], blow: [0, -30, 0],
    plate1: [-13, -4, -6], plate2: [13, -4, 6], plate3: [-17, 13, -4], plate4: [17, 13, 4], plate5: [-6, 24, 0], plate6: [7, 24, 0],
  },
  idleB: stand([0, -33, -3], 8, 38, 118, -14, 6),
  windL: stand([4, -33, 8], -5, 138, 26, -28, 34, 1.15),
  windR: stand([-4, -33, -8], 5, 28, -34, -138, -26, 1, 1.15),
  hitL: { ...stand([3, -31, 12], 7, -26, -28, -46, 60, 1.3), blow: [-9, -22, 4] },
  hitR: { ...stand([-3, -31, -12], -7, 46, -60, 26, 28, 1, 1.3), blow: [9, -22, -4, -1] },
  both: stand([0, -36, 0], -4, 158, 20, -158, -20, 1.15, 1.15),
  breath: stand([0, -33, 0], -12, 64, 52, -64, -52),
  stagger: stand([7, -30, 15], 14, 84, -22, -40, -30),
  dizzy: stand([0, -28, -6], -16, 22, -26, -30, 22, 0.95, 0.95),
  laugh: stand([0, -32, -5], -14, 20, -112, -20, 112),
};

const made = new Map<number, TitanBody>();
/** The boulder of a place. */
export function boulder(tier: number): TitanBody {
  let body = made.get(tier);
  if (!body) {
    body = {
      id: `boulder${tier}`, tier, sheet: '', size: [100, 100], parts: PARTS,
      cells: Object.fromEntries(CELLS.map((c) => [c, { box: BOX, joint: NOWHERE }])),
      cores: [
        { part: 'handL', at: [0, 0] }, { part: 'handR', at: [0, 0] }, { part: 'armUpL', at: [-3, -4] }, { part: 'armUpR', at: [3, -4] },
        { part: 'body', at: [0, 1] }, { part: 'body', at: [-17, 22] }, { part: 'body', at: [17, 22] },
      ],
      poses: POSES,
      arena: { back: '', front: '' },
      look: { gold: '#FFD23F', danger: '#FF4A3D', room: ['#1E262C', '#2A1F1C', '#14181E'] },
    };
    made.set(tier, body);
  }
  return body;
}

const tones = (tier: number): readonly [string, string, string, string] => TONES[(tier - 1) % TONES.length]!;

/** A stone: warm outline, two tones, one light plane. `pts` are corners round the middle, w and h its half sizes. */
function stone(ctx: CanvasRenderingContext2D, tier: number, w: number, h: number, corners: readonly number[], line = 1): void {
  const [dark, main, light] = tones(tier);
  const n = corners.length;
  const path = (k: number, ox: number, oy: number): void => {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      // corners cut off by a curve through the middles of the sides
      const a = ((i % n) / n) * Math.PI * 2;
      const b = (((i + 1) % n) / n) * Math.PI * 2;
      const ra = corners[i % n]! * k;
      const rb = corners[(i + 1) % n]! * k;
      const ax = Math.cos(a) * w * ra + ox;
      const ay = Math.sin(a) * h * ra + oy;
      const mx = (ax + Math.cos(b) * w * rb + ox) / 2;
      const my = (ay + Math.sin(b) * h * rb + oy) / 2;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.quadraticCurveTo(ax, ay, mx, my);
    }
    ctx.closePath();
  };
  path(1, 0, 0);
  ctx.fillStyle = dark;
  ctx.fill();
  ctx.lineWidth = line;
  ctx.strokeStyle = INK;
  ctx.stroke();
  path(0.88, -w * 0.06, -h * 0.07);
  ctx.fillStyle = main;
  ctx.fill();
  path(0.42, -w * 0.32, -h * 0.4);
  ctx.fillStyle = light;
  ctx.globalAlpha *= 0.55;
  ctx.fill();
  ctx.globalAlpha /= 0.55;
}
const ROUND = [1, 0.94, 1.02, 0.95, 1, 0.97, 1.03, 0.94] as const;
const ROCK = [1, 1.02, 0.92, 1.04, 1.02, 0.95, 1, 0.98, 1.05] as const;
const SLAB = [1.05, 0.98, 1.06, 0.94, 1.04, 1] as const;

function face(ctx: CanvasRenderingContext2D, tier: number, cell: string): void {
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  for (const side of [-1, 1]) {
    const x = side * 8;
    if (cell === 'eyesHurt' || cell === 'eyesShut' || cell === 'eyesDizzy') {
      ctx.beginPath();
      if (cell === 'eyesHurt') { ctx.moveTo(x + side * 3.4, -3); ctx.lineTo(x - side * 3, 0); ctx.lineTo(x + side * 3.4, 3); }
      else if (cell === 'eyesShut') ctx.arc(x, -1, 4, 0.25, Math.PI - 0.25);
      else { ctx.arc(x, 0, 4, 0, 5); ctx.moveTo(x + 2, 0); ctx.arc(x, 0, 2, 0, 4.4); }
      ctx.stroke();
      continue;
    }
    // The white of the eye lies under the pupils, so here is only the lid.
    ctx.beginPath();
    ctx.ellipse(x, 0, 5.2, 5.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (cell === 'eyesOpen') continue;
    ctx.fillStyle = tones(tier)[0];
    ctx.beginPath();
    if (cell === 'eyesHalf') ctx.ellipse(x, 0, 5.2, 5.6, 0, Math.PI, Math.PI * 2);
    else {
      const [inner, outer] = cell === 'eyesSly' && side < 0 ? [-5.5, -4] : [0.5, -5];
      ctx.moveTo(x - side * 5.6, inner);
      ctx.lineTo(x + side * 5.6, outer);
      ctx.lineTo(x + side * 5.6, -6.4);
      ctx.lineTo(x - side * 5.6, -6.4);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
  }
}

function mouth(ctx: CanvasRenderingContext2D, cell: string): void {
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#4A150E';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (cell === 'mouthShut') { ctx.moveTo(-6, 0.5); ctx.quadraticCurveTo(0, -1, 6, 0.5); ctx.stroke(); return; }
  if (cell === 'mouthO' || cell === 'mouthBall') ctx.ellipse(0, 1, 4.2, 4.6, 0, 0, Math.PI * 2);
  else if (cell === 'mouthTalk') ctx.ellipse(0, 1, 6, 2.6, 0, 0, Math.PI * 2);
  else ctx.roundRect(-9, -3, 18, 9.5, 4);
  ctx.fill();
  ctx.stroke();
  if (cell !== 'mouthRoar') return;
  ctx.fillStyle = '#FFF4DC';
  ctx.beginPath();
  ctx.roundRect(-6.5, -2.4, 13, 2.6, 1);
  ctx.fill();
}

/** One part of the boulder round its own joint. `picture` stands in for everything but the hands. */
export function drawBoulderPart(
  ctx: CanvasRenderingContext2D, tier: number, name: string, cell: string | null, picture: HTMLImageElement | null,
): void {
  const glow = tones(tier)[3];
  if (name === 'handL' || name === 'handR') return stone(ctx, tier, 10, 9.4, ROUND);
  if (name === 'blow') {
    stone(ctx, tier, 21, 19, ROUND, 1.2);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const x of [-9, 0, 9]) { ctx.moveTo(x, 3); ctx.lineTo(x, 14 - Math.abs(x) * 0.2); }
    ctx.stroke();
    return;
  }
  if (picture) {
    if (name === 'body') ctx.drawImage(picture, -50, -63, 100, 100);
    return;
  }
  if (name === 'body') return stone(ctx, tier, 30, 31, ROCK, 1.2);
  if (name === 'head') {
    stone(ctx, tier, 21, 18, ROUND, 1.1);
    ctx.fillStyle = '#FFF4DC';
    ctx.beginPath();
    ctx.ellipse(-8, -6, 5.2, 5.6, 0, 0, Math.PI * 2);
    ctx.ellipse(8, -6, 5.2, 5.6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (name === 'eyes') face(ctx, tier, cell ?? 'eyesOpen');
  else if (name === 'pupils') {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(-7.4, 0, 2.7, 0, Math.PI * 2);
    ctx.arc(7.4, 0, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(-8.2, -0.9, 0.9, 0, Math.PI * 2);
    ctx.arc(6.6, -0.9, 0.9, 0, Math.PI * 2);
    ctx.fill();
  } else if (name === 'mouth') mouth(ctx, cell ?? 'mouthShut');
  else if (name === 'core') {
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(8, -2); ctx.lineTo(5, 10); ctx.lineTo(-5, 10); ctx.lineTo(-8, -2);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = INK;
    ctx.stroke();
  } else if (name.startsWith('plate')) {
    stone(ctx, tier, 12, 9.5, SLAB, 0.9);
    if (!cell) return;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-6, -7); ctx.lineTo(-1, -2); ctx.lineTo(-3, 2); ctx.lineTo(4, 8);
    ctx.moveTo(-1, -2); ctx.lineTo(6, -4);
    ctx.stroke();
  } else {
    // arms hang from their joint
    ctx.save();
    ctx.translate(0, 8.5);
    stone(ctx, tier, name.startsWith('armUp') ? 8 : 7, 12, ROUND);
    ctx.restore();
  }
}

/** What flies or falls when a sheet has no such cell: a pillar, a glowing coal, or a stone. */
export function drawProp(ctx: CanvasRenderingContext2D, tier: number, name: string): void {
  if (name.startsWith('pillar')) {
    // a column of basalt, its foot at the joint
    const [dark, main, light] = tones(2);
    ctx.beginPath();
    ctx.moveTo(-9, 0); ctx.lineTo(-9, -58); ctx.lineTo(-4, -63); ctx.lineTo(5, -62); ctx.lineTo(9, -57); ctx.lineTo(9, 0);
    ctx.closePath();
    ctx.fillStyle = main;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = dark;
    ctx.fillRect(3.4, -57.5, 5, 57);
    ctx.fillStyle = light;
    ctx.fillRect(-7.6, -56, 2.6, 52);
    return;
  }
  stone(ctx, name === 'coal' ? 6 : tier, 9, name.startsWith('stone') ? 6 : 8.6, SLAB);
  // a bright patch, so it stands out from the body of the same stone
  ctx.fillStyle = name === 'coal' || name === 'chunkHot' ? '#FFB62E' : tones(tier)[3];
  ctx.beginPath();
  ctx.moveTo(-4, -1); ctx.lineTo(1, -4); ctx.lineTo(5, 0); ctx.lineTo(1, 4); ctx.lineTo(-3, 3);
  ctx.closePath();
  ctx.fill();
}
