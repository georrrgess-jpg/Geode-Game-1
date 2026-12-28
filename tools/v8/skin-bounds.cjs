/* Measures how much of its picture each skin fills, so that all look equally large in the vault.
   Run after new skins arrive: node tools/v8/skin-bounds.cjs   -> src/vault/skinBounds.ts
   A skin that is not in the table is shown with plain margins. */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
(async () => {
  const { createServer } = await import('vite');
  const root = path.join(__dirname, '../..');
  const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
  await server.listen();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 745 } });
    await page.goto(server.resolvedUrls.local[0]);
    const table = await page.evaluate(async () => {
      const { SKIN_MODULES } = await import('/src/vault/skins/index.ts');
      const { ready } = await import('/src/vault/skins/_kit.ts');
      const { drawStageHammer, setSkinMood, setSkinTitans, setWornSkin, skinImageUrl, whenStills } = await import('/src/vault/skinArt.ts');
      await whenStills();
      const c = document.createElement('canvas');
      const g = c.getContext('2d', { willReadFrequently: true });
      const bounds = (floor) => {
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let [x0, y0, x1, y1, n] = [c.width, c.height, 0, 0, 0];
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > floor) {
          n++; if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1;
        }
        return [x0, y0, x1, y1, n];
      };
      /* The head: from the top down to where the picture narrows to its haft. Columns that hold next to nothing
         (an aerial, a wing tip) do not count for its width. */
      const headOf = ([x0, y0, x1, y1]) => {
        const d = g.getImageData(0, 0, c.width, c.height).data;
        const on = (x, y) => d[(y * c.width + x) * 4 + 3] > 50;
        const row = [];
        for (let y = y0; y < y1; y++) { let n = 0; for (let x = x0; x < x1; x++) if (on(x, y)) n++; row.push(n); }
        const even = row.map((_, i) => { let n = 0; for (let j = i - 4; j <= i + 4; j++) n += row[j] ?? 0; return n / 9; });
        const most = Math.max(...even);
        let foot = even.indexOf(most);
        while (foot < even.length - 1 && even[foot] > most * 0.42) foot++;
        const cols = [];
        for (let x = x0; x < x1; x++) { let n = 0; for (let y = y0; y < y0 + foot; y++) if (on(x, y)) n++; if (n >= foot * 0.1) cols.push(x); }
        return [cols[0], y0, cols[cols.length - 1] - cols[0] + 1, foot];
      };
      const out = {};
      for (const [id, m] of Object.entries(SKIN_MODULES)) {
        const pic = new Image();
        pic.src = skinImageUrl(id);
        try { await pic.decode(); } catch { continue; }
        c.width = pic.naturalWidth; c.height = pic.naturalHeight;
        g.drawImage(pic, 0, 0);
        const still = bounds(50);
        const head = headOf(still);
        const size = [c.width, c.height];
        for (let i = 0; i < 100 && !ready(id, m.meta); i++) await new Promise((r) => setTimeout(r, 60));
        const S = 360, [cx, cy, side] = m.meta.view, k = (S * 0.9) / side;
        c.width = c.height = S * 1.6;
        g.translate(S * 0.8, S * 0.8); g.rotate(-0.16); g.scale(k, k); g.translate(-cx, -cy);
        m.draw({ ctx: g, id, meta: m.meta, t: 0, squash: 1, flash: 0, ghost: false, still: true, spread: 1, down: 0, menu: true });
        const live = bounds(110);
        // on the bench, round the grip: the furthest points in 16 directions, through its own motion, waiting and striking
        const D = 16, U = 2.4, far = Array.from({ length: D }, () => [-1e9, 0, 0]);
        c.width = c.height = 840;
        setWornSkin(id);
        for (const [streak, titans] of [[0, 0], [20, 10]]) for (const t of [0.1, 0.9, 1.7, 2.6]) for (const [angle, visual] of [[0, 'wood'], [-1.1, 'wood'], [-1.1, 'gold']]) {
          setSkinMood(streak, null, 9); setSkinTitans(titans);
          g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 840, 840); g.translate(420, 560); g.rotate(-angle);
          drawStageHammer(g, visual, { x: 0, y: 0, angle, length: 100 * U, squash: 1, stretch: 1, electric: 0, alpha: 1, flash: 0 }, t);
          const d = g.getImageData(0, 0, 840, 840).data;
          for (let y = 0; y < 840; y += 2) for (let x = 0; x < 840; x += 2) if (d[(y * 840 + x) * 4 + 3] > 90) for (let i = 0; i < D; i++) {
            const a = (i * 2 * Math.PI) / D, q = Math.cos(a) * (x - 420) + Math.sin(a) * (y - 560);
            if (q > far[i][0]) far[i] = [q, x - 420, y - 560];
          }
        }
        setWornSkin(null); setSkinTitans(0); setSkinMood(0, null, 99);
        g.setTransform(1, 0, 0, 1, 0, 0);
        const r = (v) => Math.round(v * 1000) / 1000;
        out[id] = [[size[0], size[1], still[0], still[1], still[2] - still[0], still[3] - still[1], ...head],
          [r((live[0] + live[2]) / 2 / S - 0.8), r((live[1] + live[3]) / 2 / S - 0.8), r((live[2] - live[0]) / S), r((live[3] - live[1]) / S)], far.flatMap(([, x, y]) => [Math.round(x / U), Math.round(y / U)])];
      }
      return out;
    });
    const lines = Object.entries(table).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, b]) => `  ${id}: ${JSON.stringify(b).replace(/,/g, ', ')},`);
    fs.writeFileSync(path.join(root, 'src/vault/skinBounds.ts'), `/** Written by tools/v8/skin-bounds.cjs. What of its picture each skin fills. */
type Still = readonly [picW: number, picH: number, x: number, y: number, w: number, h: number,
  headX: number, headY: number, headW: number, headH: number];
/** Middle and size of the living portrait, as shares of the size it is drawn at, from its centre. */
type Live = readonly [cx: number, cy: number, w: number, h: number];
/** Its outline in the hand, x, y, x, y..., round the grip: 100 = one hammer length (tryFit.ts). */
type Held = readonly number[];

export const SKIN_BOUNDS: Readonly<Record<string, readonly [Still, Live, Held]>> = {
${lines.join('\n')}
};
`);
    console.log(lines.length, 'skins measured');
  } finally {
    await browser.close();
    await server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
