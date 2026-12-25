/**
 * Titan trophies and pennants on the bench: what was won at a place stands at the left end of its
 * table. The picture, with its shadow, is made once while the bench is idle.
 */
import type { RenderView } from '../shared/types';
import type { Stage } from '../shared/layout';
import { addLayer } from './layers';
import { sprite } from './sprites';

const TALL = 40;
const BOX = 56;
let ranks: readonly number[] = [];

/** The highest rank beaten at each place. */
export function setTrophies(medals: readonly number[]): void {
  ranks = medals;
}

let art: HTMLCanvasElement | null = null;
let artKey = '';

function pennant(g: CanvasRenderingContext2D, rank: number): void {
  const metal = rank === 1 ? ['#ffd0a0', '#c9763a', '#7c3f1a'] : ['#ffffff', '#b9c8d6', '#66788a'];
  const x = BOX / 2 - 9;
  const foot = BOX - 8;
  g.lineJoin = 'round';
  g.strokeStyle = '#2b1a14';
  g.fillStyle = '#8a5a14';
  g.lineWidth = 2.5;
  g.beginPath();
  g.roundRect(x - 8, foot - 5, 18, 6, 2.5);
  g.stroke();
  g.fill();
  g.beginPath();
  g.roundRect(x - 0.5, foot - 38, 3, 34, 1.5);
  g.stroke();
  g.fillStyle = '#ffcb52';
  g.fill();
  const cloth = g.createLinearGradient(x, foot - 36, x + 24, foot - 18);
  cloth.addColorStop(0, metal[0]!);
  cloth.addColorStop(0.45, metal[1]!);
  cloth.addColorStop(1, metal[2]!);
  g.beginPath();
  g.moveTo(x + 3, foot - 36);
  g.quadraticCurveTo(x + 15, foot - 40, x + 28, foot - 35);
  g.lineTo(x + 21, foot - 27);
  g.lineTo(x + 28, foot - 18);
  g.quadraticCurveTo(x + 15, foot - 22, x + 3, foot - 18);
  g.closePath();
  g.stroke();
  g.fillStyle = cloth;
  g.fill();
  g.fillStyle = '#2b1a14';
  for (let i = 0; i < rank; i++) g.fillRect(x + (rank === 1 ? 10 : 7.5 + i * 5), foot - 32, 2.6, 9);
}

/** Called between rocks only: a break never waits for it. */
function prepare(tier: number, rank: number): void {
  const pic = rank === 3 ? sprite(`titan/trophy-${tier}`) : null;
  const key = `${tier}|${rank}|${!!pic}`;
  if (key === artKey) return;
  artKey = key;
  art = null;
  if (!rank || (rank === 3 && !pic)) return;
  const c = document.createElement('canvas');
  c.width = c.height = BOX * 3;
  const g = c.getContext('2d');
  if (!g) return;
  g.scale(3, 3);
  const shade = g.createRadialGradient(0, 0, 0, 0, 0, 19);
  shade.addColorStop(0, 'rgba(24, 10, 4, 0.62)');
  shade.addColorStop(1, 'rgba(24, 10, 4, 0)');
  g.save();
  g.translate(BOX / 2, BOX - 7.5);
  g.scale(1.15, 0.3);
  g.fillStyle = shade;
  g.fillRect(-20, -20, 40, 40);
  g.restore();
  if (pic) {
    g.imageSmoothingQuality = 'high';
    g.drawImage(pic, BOX / 2 - TALL / 2 - 1, BOX - 6 - TALL, TALL + 2, TALL + 2);
  } else pennant(g, rank);
  art = c;
}

addLayer({
  update(_dt: number, view: RenderView) {
    if (view.phase !== 'IDLE') return;
    const { tier } = view.geode;
    prepare(tier, ranks[tier - 1] ?? 0);
  },
  drawBack(ctx: CanvasRenderingContext2D, view: RenderView, stage: Stage) {
    if (!art) return;
    void view;
    // clear of the buddy, whose place is right beside it
    const x = stage.x - 5;
    const foot = Math.min(stage.benchY - stage.geode.r * 0.08, stage.bar.y - 8);
    ctx.drawImage(art, x, foot - BOX + 6, BOX, BOX);
  },
});
