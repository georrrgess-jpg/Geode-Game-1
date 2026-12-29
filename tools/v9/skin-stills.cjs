/* The still of every skin, taken from the living skin itself, sharp enough for the large cards on a phone.
   node tools/v9/skin-stills.cjs [id ...], then node tools/v8/skin-bounds.cjs   -> src/assets/skins/stills_<id>.webp */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const SIZE = 460;
(async () => {
  const { createServer } = await import('vite');
  const root = path.join(__dirname, '../..');
  const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
  await server.listen();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 745 }, reducedMotion: 'reduce' });
    await page.goto(server.resolvedUrls.local[0]);
    const all = await page.evaluate(async () => Object.keys((await import('/src/vault/skins/index.ts')).SKIN_MODULES));
    const some = process.argv.slice(2), ids = some.length ? all.filter((id) => some.includes(id)) : all;
    let sum = 0;
    for (const id of ids) {
      const url = await page.evaluate(async ([id, SIZE]) => {
        const { SKIN_MODULES } = await import('/src/vault/skins/index.ts');
        const { ready } = await import('/src/vault/skins/_kit.ts');
        const m = SKIN_MODULES[id];
        for (let i = 0; i < 200 && !ready(id, m.meta); i++) await new Promise((r) => setTimeout(r, 50));
        const c = document.createElement('canvas');
        const g = c.getContext('2d', { willReadFrequently: true });
        const paint = (n, k, x, y) => {
          c.width = c.height = n;
          g.imageSmoothingQuality = 'high';
          g.setTransform(k, 0, 0, k, x, y);
          m.draw({ ctx: g, id, meta: m.meta, t: 0, squash: 1, flash: 0, ghost: false, still: true, spread: 1, down: 0, menu: true });
        };
        // once small to see how much room it takes, then as large as the picture allows
        const N = 600, side = m.meta.view[2], k = (N * 0.5) / side;
        paint(N, k, N / 2, N * 0.75);
        const d = g.getImageData(0, 0, N, N).data;
        let [x0, y0, x1, y1] = [N, N, 0, 0];
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (d[(y * N + x) * 4 + 3] > 170) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
        const f = (SIZE - 14) / Math.max(x1 - x0, y1 - y0);
        paint(SIZE, k * f, SIZE / 2 - ((x0 + x1) / 2 - N / 2) * f, SIZE / 2 - ((y0 + y1) / 2 - N * 0.75) * f);
        // its own light stays behind: the card brings the light, and a missing skin must be a clean dark shape.
        // Glass inside the body stays; outside, everything fades out within a few pixels of the solid edge.
        const pic = g.getImageData(0, 0, SIZE, SIZE), a = pic.data, all = SIZE * SIZE;
        const solid = m.def?.rarity === 'PRIMORDIAL' ? 243 : 170, far = new Uint16Array(all).fill(9999), next = [];
        for (let i = 0; i < all; i++) if (a[i * 4 + 3] > solid) { far[i] = 0; next.push(i); }
        const near = (i) => [i % SIZE ? i - 1 : i, i % SIZE < SIZE - 1 ? i + 1 : i, i >= SIZE ? i - SIZE : i, i < all - SIZE ? i + SIZE : i];
        for (let q = 0; q < next.length; q++) for (const j of near(next[q])) if (far[j] === 9999) { far[j] = far[next[q]] + 1; next.push(j); }
        const out = new Uint8Array(all), open = [0];
        out[0] = 1;
        while (open.length) for (const j of near(open.pop())) if (!out[j] && far[j] > 2) { out[j] = 1; open.push(j); }
        for (let i = 0; i < all; i++) if (out[i] || solid > 200) a[i * 4 + 3] *= Math.max(0, 1 - (far[i] - 2) / 5);
        g.putImageData(pic, 0, 0);
        return c.toDataURL('image/webp', 0.8);
      }, [id, SIZE]);
      const data = Buffer.from(url.split(',')[1], 'base64');
      sum += data.length;
      fs.writeFileSync(path.join(process.env.OUT || path.join(root, 'src/assets/skins'), `stills_${id}.webp`), data);
    }
    console.log(ids.length, 'stills,', Math.round(sum / 1024), 'KB');
  } finally {
    await browser.close();
    await server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
