/* node tour.cjs <build> <outdir> <save> [w] [h] : a picture of every screen */
const { open, tap, js, shot, crack } = require('./lib.cjs'); const fs = require('fs');
(async () => { const [build, out, save, w = 390, h = 745] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const { page, close, errors } = await open({ build, save, w: +w, h: +h }); const s = (n) => shot(page, `${out}/${n}.png`);
  const scroll = (f) => js(page, (f) => { const l = [...document.querySelectorAll('#shell *')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 24 && e.clientHeight > 60).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; if (l) l.scrollTop = l.scrollHeight * f; }, f);
  await s('main');
  for (const [n, id, sc] of [['map', 'nav-map', 1], ['hammers', 'shop-btn', 1], ['skills', 'nav-skills'], ['crystals', 'shelf-btn'], ['goals', 'nav-goals', 1], ['road', 'artisan', 1], ['settings', 'settings-btn'], ['power', 'upgrade-info-hammer'], ['fortune', 'upgrade-info-luck'], ['buddy', 'upgrade-info-chisel']]) {
    if (!await tap(page, id, 900)) continue; await s(n); if (sc) { await scroll(0.45); await page.waitForTimeout(350); await s(n + '-2'); } await tap(page, 'drawer-close', 350); }
  if (await tap(page, 'vault-btn', 1000)) { await s('vault'); const tabs = await js(page, () => [...document.querySelectorAll('[data-testid^="vault-tab"]')].map((e) => e.dataset.testid)); for (const t of tabs) { await tap(page, t, 700); await s(t); } await scroll(0.4); await page.waitForTimeout(300); await s('vault-scrolled'); await tap(page, 'vault-close', 400); }
  if (await tap(page, 'chest-btn', 1000)) { await s('chest'); await tap(page, 'chest-modal', 3500); await s('chest-open'); await tap(page, 'chest-claim', 600); }
  console.log(save, 'errors', errors); await close(); })().catch((e) => { console.error(e); process.exit(1); });
