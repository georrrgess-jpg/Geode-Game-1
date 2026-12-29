/* Shared helpers. const {open, tap, js, shot, strip, crack, SAVES} = require('tools/v8/lib.cjs')
   open({build, w, h, dpr, save:'new|early|mid|late'|{...}, intro:false, touch:false}) -> {page, close, errors}
   tap(page,testid,wait) clicks by data-testid.  shot(page,file).  js(page, fn, arg) = page.evaluate
   strip(page, file, {n, every, cols, clip}) takes n pictures every ms and tiles them in one sheet
   crack(page, 'perfect'|'any') strikes the waiting rock.  g = window.__GEODE_DEBUG__ (see src/shared/types.ts GeodeDebug) */
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const MIME = { '.html': 'text/html', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
const SAVES = {
  new: {},
  early: { coins: 48000, gems: 140, lifetimeCoins: 150000, hammerLevel: 9, luckLevel: 5, chiselLevel: 2, unlockedTier: 2, selectedTier: 2, artisanLevel: 5, artisanXp: 40, claimedLevels: [2, 3], totalCracks: 190, rockCount: 190, tierCracks: [150, 40], chestCharge: 30, chestsReady: 1, tutorial: 999, dailyLast: day(), dailyCount: 2, tips: ['vault-intro'] },
  mid: { coins: 9e6, gems: 1900, lifetimeCoins: 9e7, hammerLevel: 34, luckLevel: 18, chiselLevel: 11, unlockedTier: 4, selectedTier: 4, artisanLevel: 19, artisanXp: 200, claimedLevels: range(17).slice(1), totalCracks: 1700, rockCount: 1700, tierCracks: [400, 450, 500, 350], ownedHammers: ['magnet', 'guard'], equippedHammer: 'magnet', chestsReady: 1, tutorial: 999, dailyLast: day(), dailyCount: 6, tips: ['vault-intro'], skills: {} },
  late: { wardrobe: { owned: ['firstspark', 'voidfox', 'worldturtle'], worn: {}, opens: 0, taken: 0, seed: 0, feats: ['stars24', 'places9', 'crystals54'], fresh: [] }, coins: 9e12, gems: 9000, lifetimeCoins: 4e13, hammerLevel: 95, luckLevel: 45, chiselLevel: 22, unlockedTier: 9, selectedTier: 8, artisanLevel: 46, artisanXp: 900, claimedLevels: range(45).slice(1), totalCracks: 9500, rockCount: 9500, tierCracks: [900, 900, 1100, 1200, 1300, 1300, 1400, 1100, 300], ownedHammers: ['magnet', 'guard', 'fever', 'prism', 'lucky', 'cosmic'], equippedHammer: 'cosmic', chestsReady: 2, tutorial: 999, dailyLast: day(), dailyCount: 30, tips: ['vault-intro'] },
};
function serve(dir) {
  const s = http.createServer((q, r) => {
    let f = path.join(dir, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (e, b) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', MIME[path.extname(f)] || 'application/octet-stream'); r.end(b); });
  });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(s)));
}
async function open(o = {}) {
  const { build, w = 390, h = 745, dpr = 1, save = 'early', intro = false, touch = false, slow = 1, reduced = false } = o;
  const srv = await serve(build), url = `http://127.0.0.1:${srv.address().port}/`;
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: touch, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const over = typeof save === 'string' ? SAVES[save] : save;
  await page.addInitScript(([k, s, i]) => { if (!i) window.__SKIP_INTRO__ = true; if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); if (Object.keys(s).length) localStorage.setItem(k, JSON.stringify(s)); } }, [SAVE_KEY(), full(over), intro]);
  if (slow > 1) { const c = await ctx.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate: slow }); }
  await page.goto(url); await page.waitForFunction(() => !!window.__GEODE_DEBUG__); await page.evaluate(() => document.fonts.ready.then(() => 0)); await page.waitForTimeout(intro ? 200 : 900);
  return { page, errors, url, close: async () => { await br.close(); srv.close(); } };
}
const SAVE_KEY = () => { const t = fs.readFileSync(path.join(__dirname, '../../src/save/storage.ts'), 'utf8'); return /SAVE_KEY\s*=\s*'([^']+)'/.exec(t)[1]; };
const full = (s) => (Object.keys(s).length ? { version: 2, ...s } : s);
const tap = async (page, id, wait = 450) => { const ok = await page.evaluate((k) => { const e = [...document.querySelectorAll(`[data-testid="${k}"]`)].find((n) => n.getBoundingClientRect().width > 0); e?.click(); return !!e; }, id); if (!ok) console.log('not on screen:', id); await page.waitForTimeout(wait); return ok; };
const js = (page, fn, arg) => page.evaluate(fn, arg);
const shot = (page, file, clip) => page.screenshot({ path: file, ...(clip ? { clip } : {}) });
async function strip(page, file, { n = 12, every = 80, cols = 6, clip } = {}) {
  const c = await page.context().newCDPSession(page), frames = []; const t0 = Date.now();
  c.on('Page.screencastFrame', (f) => { frames.push([Date.now() - t0, f.data]); c.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await c.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 }); await page.waitForTimeout(n * every + 150); await c.send('Page.stopScreencast');
  const dir = file + '.d'; fs.mkdirSync(dir, { recursive: true }); const times = [];
  for (let i = 0; i < n; i++) { const want = i * every; let best = frames[0]; for (const f of frames) if (Math.abs(f[0] - want) < Math.abs(best[0] - want)) best = f; fs.writeFileSync(`${dir}/${String(i).padStart(2, '0')}.jpg`, Buffer.from(best[1], 'base64')); times.push(best[0]); }
  execFileSync('python3', ['-c', `
import sys,glob
from PIL import Image
d,out,cols=sys.argv[1],sys.argv[2],int(sys.argv[3]);fs=[Image.open(f) for f in sorted(glob.glob(d+'/*.jpg'))]
clip=[float(x) for x in sys.argv[4].split(',')] if len(sys.argv)>4 and sys.argv[4] else None
if clip: fs=[f.crop((clip[0],clip[1],clip[0]+clip[2],clip[1]+clip[3])) for f in fs]
w,h=fs[0].size;k=min(1,300/w);w2,h2=int(w*k),int(h*k)
im=Image.new('RGB',(cols*(w2+4),-(-len(fs)//cols)*(h2+4)))
for i,f in enumerate(fs): im.paste(f.resize((w2,h2)),((i%cols)*(w2+4),(i//cols)*(h2+4)))
im.save(out)`, dir, file, String(cols), clip ? [clip.x, clip.y, clip.width, clip.height].join(',') : '']);
  fs.rmSync(dir, { recursive: true }); return times;
}
const crack = (page, how = 'perfect') => page.evaluate((how) => new Promise((done) => { const g = window.__GEODE_DEBUG__, t0 = performance.now(); const tick = () => { const age = performance.now() - t0; if (g.phase === 'IDLE' && (how === 'any' || Math.abs(g.needle - g.aim) < 0.03 || age > 5000)) { const b = document.querySelector('[data-testid="crack-btn"]'); const o = { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true }; b.dispatchEvent(new PointerEvent('pointerdown', { ...o, buttons: 1 })); b.dispatchEvent(new PointerEvent('pointerup', { ...o, buttons: 0 })); return done(true); } if (age > 7000) return done(false); requestAnimationFrame(tick); }; tick(); }), how);
module.exports = { open, tap, js, shot, strip, crack, serve, SAVES };
