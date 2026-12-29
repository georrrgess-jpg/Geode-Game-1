/** Films a buddy or a look without the game: look.html?id=phoenixpup&mode=pose|idle|trick|hatch|strike&from=0&to=6&n=20&cols=10. See film.cjs. */
import { preloadSprites, sprite } from '../../src/render/sprites';
import { CAST } from '../../src/buddy/cast';
import { buddySkin } from '../../src/buddy/skins';
import { drawBuddyModule, extentOf } from '../../src/buddy/draw';
import type { HatchStage, Pose } from '../../src/buddy/types';

const q = new URLSearchParams(location.search);
const id = q.get('id')!;
const mode = q.get('mode') ?? 'pose';
const skin = buddySkin(id);
const m = skin?.module ?? CAST[id]!;
const n = Number(q.get('n') ?? 20);
const cols = Number(q.get('cols') ?? 10);
const from = Number(q.get('from') ?? 0);
const to = Number(q.get('to') ?? (mode === 'hatch' ? m.hatch.seconds + 0.6 : 11));
const c = document.getElementById('c') as HTMLCanvasElement;
const ctx = c.getContext('2d')!;
const D = 2;

function room(w: number, h: number): void {
  const g = ctx.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.5, h * 0.6);
  g.addColorStop(0, mode === 'hatch' ? '#5A3626' : '#A87850');
  g.addColorStop(1, mode === 'hatch' ? '#1A0D0A' : '#6A4430');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
function figure(x: number, y: number, size: number, pose: Pose, t: number, trick = -1, other = m, still = false): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale((size / 100) * other.size, (size / 100) * other.size);
  if (!drawBuddyModule(ctx, other, pose, pose, 1, t, { trick, still })) console.log('PART MISSING', other.id);
  ctx.restore();
}
async function go(): Promise<void> {
  await Promise.all([...new Set([m.id, 'emberpup', 'prismfox', 'atlas'])].map((k) => preloadSprites(`buddy/${k}_`)));
  await preloadSprites(...m.hatch.assets);
  const [w, h, k] = mode === 'hatch' ? [390, 745, Number(q.get('k') ?? 0.42)] : mode === 'pose' ? [300, 300, 1] : [280, 260, 0.75];
  const count = mode === 'pose' ? 12 : n;
  c.width = cols * w * k * D;
  c.height = Math.ceil(count / cols) * h * k * D;
  c.style.width = `${c.width / D}px`;
  const tile = (i: number, draw: () => void): void => {
    ctx.save();
    ctx.scale(k * D, k * D);
    ctx.translate((i % cols) * w, Math.floor(i / cols) * h);
    ctx.beginPath();
    ctx.rect(0, 0, w - 2, h - 2);
    ctx.clip();
    room(w, h);
    draw();
    ctx.restore();
  };
  if (mode === 'hatch') {
    let white = 0;
    const stage: HatchStage = {
      ctx, w, h, dom: document.createElement('div'), reduced: q.has('reduced'), lean: false, sprite, light: (a) => (white = a), sound: () => {}, buzz: () => {},
      buddy: { id: m.id, module: m, draw: (x, y, s, p, t) => figure(x, y, s, p, t) },
    };
    const p = m.hatch.build(stage);
    let t = 0;
    for (let i = 0; i < n; i++) {
      const at = from + ((to - from) * i) / (n - 1);
      while (t + 1 / 30 < at) {
        // the grains need every frame, the sheet only some
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, 0, 0);
        ctx.clip();
        p.frame(t, 1 / 30);
        ctx.restore();
        t += 1 / 30;
      }
      white = 0;
      tile(i, () => {
        p.frame(at, 1 / 30);
        ctx.globalAlpha = white;
        ctx.fillStyle = '#FFF';
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
        ctx.fillText(at.toFixed(2), 8, 20);
      });
      t = at;
    }
  } else if (mode === 'pose') {
    (['idle', 'blink', 'windup', 'hit', 'cheer'] as const).forEach((pose, i) => tile(i, () => figure(145, 265, 190, pose, 0.4)));
    for (let i = 0; i < 5; i++) tile(5 + i, () => figure(145, 265, 170, 'idle', 0.4, 0.1 + i * 0.15));
    tile(10, () => {
      figure(50, 90, 60, 'idle', 0.4);
      figure(130, 90, 60, 'hit', 0.4);
      figure(220, 90, 60, 'idle', 0.4, -1, CAST[skin?.buddy ?? 'atlas']!);
      figure(60, 230, 84, 'idle', 0.4);
      figure(200, 230, 84, 'idle', 0.4, -1, CAST[skin?.buddy ?? 'atlas']!);
    });
    tile(11, () => {
      const e = extentOf(m);
      ctx.fillStyle = '#FFF';
      ctx.font = '14px sans-serif';
      ctx.fillText(`left ${e.left.toFixed(0)} right ${e.right.toFixed(0)} top ${e.top.toFixed(0)}`, 10, 30);
      const o = extentOf(CAST[skin?.buddy ?? 'atlas']!);
      ctx.fillText(`buddy: left ${o.left.toFixed(0)} right ${o.right.toFixed(0)} top ${o.top.toFixed(0)}`, 10, 60);
    });
  } else {
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      tile(i, () => {
        if (mode === 'strike') {
          ctx.fillStyle = '#5a4a44';
          ctx.beginPath();
          ctx.arc(140, 150, 60, 0, 7);
          ctx.fill();
          for (let r = 0; r < 1; r++) skin?.strike?.(ctx, 105, 120, u * 0.69, 60);
        } else if (mode === 'trick') figure(140, 225, 130, 'idle', 0.4 + u * 0.8, u * 0.8);
        else figure(140, 235, 150, 'idle', from + (to - from) * u);
        ctx.fillStyle = '#FFF';
        ctx.fillText((mode === 'strike' ? u * 0.69 : mode === 'trick' ? u * 0.8 : from + (to - from) * u).toFixed(2), 6, 14);
      });
    }
  }
  document.title = 'done';
}
go().catch((e) => (console.error(e), (document.title = 'done')));
