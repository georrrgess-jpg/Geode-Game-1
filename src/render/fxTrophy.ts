/**
 * What was won at a place stands on a small shelf over the rock's left shoulder (sideways: at the left end of the table): the Titan's pennant or cup, and from three
 * ticks of its chapter on the chapter trophy, the place itself on a brass foot; with all five the foot is the
 * walnut of the hammer stand, banded in the place's colour. The picture, with its shadow, is made once while
 * the bench is idle.
 */
import type { RenderView } from '../shared/types';
import type { Stage } from '../shared/layout';
import { getTier } from '../data/catalog';
import type { ChapterSave } from '../game/chapters';
import { addLayer } from './layers';
import { sprite } from './sprites';

const TALL = 40;
const BOX = 56;
let ranks: readonly number[] = [];
let chapters: ChapterSave = {};

/** The highest rank beaten at each place, and what its chapter has paid. */
export function setTrophies(medals: readonly number[], paid: ChapterSave): void {
  ranks = medals;
  chapters = { ...paid };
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

/** The foot of the chapter trophy, `wide` across with its lower edge at (x, y): brass, or walnut with the place's band. */
function foot(g: CanvasRenderingContext2D, x: number, y: number, wide: number, band: string | null): void {
  const step = (half: number, top: number, high: number, face: string, side: [string, string, string]): void => {
    const metal = g.createLinearGradient(x - half, 0, x + half, 0);
    side.forEach((c, i) => metal.addColorStop(i / 2, c));
    g.beginPath();
    g.ellipse(x, top + high, half, half * 0.22, 0, 0, Math.PI);
    g.lineTo(x - half, top);
    g.ellipse(x, top, half, half * 0.22, 0, Math.PI, Math.PI * 2);
    g.closePath();
    g.stroke();
    g.fillStyle = metal;
    g.fill();
    g.beginPath();
    g.ellipse(x, top, half, half * 0.22, 0, 0, Math.PI * 2);
    g.fillStyle = face;
    g.fill();
  };
  const half = wide / 2;
  const high = 4.5;
  const top = y - high - half * 0.22;
  g.lineWidth = 2;
  g.strokeStyle = '#2b1a14';
  step(half, top, high, band ? '#b9773f' : '#ffdf8a', band ? ['#6b3a1c', '#a9683a', '#5a2f16'] : ['#a8620c', '#ffd98a', '#8a5a14']);
  if (band) {
    g.beginPath();
    g.ellipse(x, top + high * 0.55, half - 0.6, half * 0.22, 0, 0.12, Math.PI - 0.12);
    g.strokeStyle = band;
    g.lineWidth = 2.2;
    g.stroke();
    g.strokeStyle = '#2b1a14';
    g.lineWidth = 2;
  }
  step(half * 0.5, top - 4, 3.5, '#fff0b8', ['#a8620c', '#ffd98a', '#8a5a14']);
}

/** The shelf it stands on: a board with its front edge, on two brackets. */
function shelf(g: CanvasRenderingContext2D): void {
  const y = BOX - 9;
  g.strokeStyle = '#2b1a14';
  g.lineWidth = 2;
  for (const x of [BOX / 2 - 14, BOX / 2 + 11]) {
    g.beginPath();
    g.roundRect(x, y + 3, 3, 5, 1);
    g.stroke();
    g.fillStyle = '#d99a2e';
    g.fill();
  }
  const wood = g.createLinearGradient(0, y - 3, 0, y + 4);
  wood.addColorStop(0, '#c98a4e');
  wood.addColorStop(0.5, '#a5683a');
  wood.addColorStop(0.52, '#7c4522');
  wood.addColorStop(1, '#5e3217');
  g.beginPath();
  g.roundRect(BOX / 2 - 23, y - 3, 46, 7, 2);
  g.stroke();
  g.fillStyle = wood;
  g.fill();
}

/** Called between rocks only: a break never waits for it. */
function prepare(tier: number, rank: number, paid: number, hung: boolean): void {
  const pic = rank === 3 ? sprite(`titan/trophy-${tier}`) : null;
  const island = paid >= 3 ? sprite(`map/${tier}`) : null;
  const key = `${tier}|${rank}|${!!pic}|${paid}|${!!island}|${hung}`;
  if (key === artKey) return;
  artKey = key;
  art = null;
  if (!island && (!rank || (rank === 3 && !pic))) return;
  const c = document.createElement('canvas');
  c.width = c.height = BOX * 3;
  const g = c.getContext('2d');
  if (!g) return;
  g.scale(3, 3);
  if (hung) shelf(g);
  const shade = g.createRadialGradient(0, 0, 0, 0, 0, 19);
  shade.addColorStop(0, 'rgba(24, 10, 4, 0.62)');
  shade.addColorStop(1, 'rgba(24, 10, 4, 0)');
  g.save();
  g.translate(BOX / 2, BOX - 7.5);
  g.scale(1.15, 0.3);
  g.fillStyle = shade;
  g.fillRect(-20, -20, 40, 40);
  g.restore();
  g.imageSmoothingQuality = 'high';
  if (island) {
    // the place on its foot, and the Titan's prize small beside it
    const wide = 38;
    const x = rank ? 20 : BOX / 2;
    foot(g, x, BOX - 5, 26, paid >= 5 ? getTier(tier).accent : null);
    g.drawImage(island, x - wide / 2, BOX - 14 - wide * 0.86, wide, wide);
    if (pic) g.drawImage(pic, 31, BOX - 6 - 24, 24, 24);
    else if (rank === 1 || rank === 2) {
      g.translate(34, BOX * 0.45);
      g.scale(0.55, 0.55);
      g.translate(-BOX / 2 + 14, 0);
      pennant(g, rank);
    }
  } else if (pic) {
    g.drawImage(pic, BOX / 2 - TALL / 2 - 1, BOX - 6 - TALL, TALL + 2, TALL + 2);
  } else pennant(g, rank);
  art = c;
}

addLayer({
  update(_dt: number, view: RenderView, stage: Stage) {
    if (view.phase !== 'IDLE') return;
    const { tier } = view.geode;
    prepare(tier, ranks[tier - 1] ?? 0, chapters[tier] ?? 0, !!stage.trophy);
  },
  drawBack(ctx: CanvasRenderingContext2D, view: RenderView, stage: Stage) {
    if (!art) return;
    void view;
    const at = stage.trophy;
    if (at) {
      const side = BOX * at.k;
      ctx.drawImage(art, at.x - side / 2, at.y - (BOX - 8) * at.k, side, side);
      return;
    }
    // clear of the buddy, whose place is right beside it
    const x = stage.x - 5;
    const foot = Math.min(stage.benchY - stage.geode.r * 0.08, stage.bar.y - 8);
    ctx.drawImage(art, x, foot - BOX + 6, BOX, BOX);
  },
});
