// node tools/v9/film.cjs out.jpg "id=phoenixpup&mode=pose&cols=5" [out2 query2 ...]: contact sheets of a buddy or a look (tools/v9/look.ts)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
(async () => {
  const { createServer } = await import('vite');
  const srv = await createServer({ root: process.cwd(), server: { port: Number(process.env.PORT || 5199), hmr: false }, logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  await srv.listen();
  const br = await chromium.launch();
  try {
    for (let i = 2; i < process.argv.length; i += 2) {
      const page = await br.newPage({ viewport: { width: 1600, height: 900 } });
      page.on('console', (m) => ['error', 'log'].includes(m.type()) && console.log(m.text()));
      page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
      await page.goto(`http://localhost:${srv.config.server.port}/tools/v9/look.html?${process.argv[i + 1]}`);
      await page.waitForFunction(() => document.title === 'done', null, { timeout: 40000 });
      const url = await page.evaluate(() => document.getElementById('c').toDataURL('image/jpeg', 0.88));
      require('fs').writeFileSync(process.argv[i], Buffer.from(url.split(',')[1], 'base64'));
      await page.close();
    }
  } finally {
    await br.close();
    await srv.close();
  }
})().catch((e) => (console.error(e), process.exit(1)));
