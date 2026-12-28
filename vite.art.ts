/**
 * Pictures. The ones the first screen needs are inlined into the page. Pictures that are always wanted
 * together (the parts of one skin, one Titan, one buddy, one place's rock) ship as one pack, because the
 * host limits how many files a version may hold: dist/art/pack/<pack>.json, a record of name to base64.
 * Every other picture is a file beside the page (dist/art/<group>/<name>.webp). Packs and files are
 * fetched when first wanted. src/render/sprites.ts reads the lists this plugin writes as `virtual:art`.
 *
 * To pack new art, name it <group>/<owner>_<part>.webp: it lands in the pack <group>-<owner> by itself.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const ROOT = fileURLToPath(new URL('src/assets/', import.meta.url));

/**
 * Inlined: what the first two seconds need. The chest button wears the shut and the ajar chest from the
 * first frame on, as an <img> that would not notice a pack arriving later; the goals show the rare and the golden rock.
 */
const INLINE = /^(icon|kit)\/(?!.*_)|^hammer\/wood$|^chest\/(closed|ajar)$|^geode\/(1-(common|half|bowl|scar|rare$|golden$)|burst|trait-)|^vault\/key$|^workshop\/[a-z]+-0$|^intro\/gate$/;

/** The pack a picture travels in, or null when it is a file of its own (or inlined). */
export function packOf(name: string): string | null {
  if (INLINE.test(name)) return null;
  const part = /^(\w[\w-]*)\/([A-Za-z0-9-]+)_/.exec(name);
  if (part) return `${part[1]}-${part[2]}`;
  // what has no _ in its name but is always wanted together: one skin, the bench hammers, chest, gift, intro
  if (name.startsWith('skins/')) return name.replace('/', '-');
  if (name.startsWith('hammer/')) return 'hammer-bench';
  const set = /^(chest|gift|intro)\//.exec(name);
  if (set) return set[1]!;
  const rock = /^geode\/(\d+)-/.exec(name);
  if (rock) return `geode-${rock[1]}`;
  if (name.startsWith('workshop/')) return `workshop-${/-(\d)$/.exec(name)?.[1] ?? 'life'}`;
  return null;
}

/** Limits of one build (docs/DESIGN_V8.md, section 13). The host itself holds 512 files. */
const MOST_FILES = 480;
const MB = 1_000_000;
const WARN_BYTES = 60 * MB;
const MOST_BYTES = 72 * MB;
const MOST_PAGE = 6 * MB;
function names(dir = ''): string[] {
  return readdirSync(ROOT + dir).sort().flatMap((n) => {
    const path = dir + n;
    if (statSync(ROOT + path).isDirectory()) return names(`${path}/`);
    return n.endsWith('.webp') ? [path.slice(0, -5)] : [];
  });
}

function split(): { inline: string[]; beside: string[]; packs: Record<string, string[]> } {
  const inline: string[] = [];
  const beside: string[] = [];
  const packs: Record<string, string[]> = {};
  for (const n of names()) {
    const pack = packOf(n);
    if (INLINE.test(n)) inline.push(n);
    else if (pack) (packs[pack] ??= []).push(n);
    else beside.push(n);
  }
  return { inline, beside, packs };
}

const base64 = (n: string): string => readFileSync(`${ROOT}${n}.webp`).toString('base64');
const packText = (list: string[]): string => JSON.stringify(Object.fromEntries(list.map((n) => [n, base64(n)])));

/**
 * Puts the inlined script last in the body. The bundler leaves it in the head, where the page would
 * stay blank until every byte of it had arrived; now the splash screen paints first.
 */
export function scriptLast(): Plugin {
  return {
    name: 'geode:script-last',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const page = bundle['index.html'];
        if (page?.type !== 'asset') return;
        const html = String(page.source);
        const from = html.indexOf('<script type="module"');
        const to = html.lastIndexOf('</script>') + '</script>'.length;
        const end = html.lastIndexOf('</body>');
        if (from < 0 || to > end || from > html.indexOf('<body')) return;
        page.source = html.slice(0, from) + html.slice(to, end) + html.slice(from, to) + html.slice(end);
      },
    },
  };
}

const ID = '\0virtual:art';

export function artFiles(): Plugin {
  let build = false;
  return {
    name: 'geode:art-files',
    configResolved(config) {
      build = config.command === 'build';
    },
    resolveId: (id) => (id === 'virtual:art' ? ID : null),
    load(id) {
      if (id !== ID) return null;
      const { inline, beside, packs } = build ? split() : { inline: [], beside: names(), packs: {} };
      const data = Object.fromEntries(inline.map((n) => [n, `data:image/webp;base64,${base64(n)}`]));
      return `export const inlined = ${JSON.stringify(data)};\nexport const beside = ${JSON.stringify(beside.join(' '))}.split(' ');\nexport const packs = ${JSON.stringify(packs)};`;
    },
    generateBundle() {
      const { beside, packs } = split();
      for (const n of beside) {
        this.emitFile({ type: 'asset', fileName: `art/${n}.webp`, source: readFileSync(`${ROOT}${n}.webp`) });
      }
      for (const [pack, list] of Object.entries(packs)) {
        this.emitFile({ type: 'asset', fileName: `art/pack/${pack}.json`, source: packText(list) });
      }
    },
    writeBundle: {
      order: 'post', // the page has its scripts and pictures in it by now
      handler(_options, bundle) {
        const sizes = Object.entries(bundle).map(([name, f]) => {
          const body = f.type === 'asset' ? f.source : f.code;
          return { name, bytes: typeof body === 'string' ? Buffer.byteLength(body) : body.byteLength };
        });
        const files = sizes.length;
        const total = sizes.reduce((n, f) => n + f.bytes, 0);
        const page = sizes.find((f) => f.name === 'index.html')?.bytes ?? 0;
        const mb = (n: number): string => (n / MB).toFixed(1);
        const big = sizes.filter((f) => f.name.includes('/pack/')).sort((a, b) => b.bytes - a.bytes).slice(0, 20);
        console.log(`\n${files} files (${MOST_FILES} at most), ${mb(total)} MB (${MOST_BYTES / MB} at most), index.html ${mb(page)} MB (${MOST_PAGE / MB} at most)`);
        console.log(`largest packs: ${big.map((f) => `${f.name.replace(/^.*\/pack\/|\.json$/g, '')} ${mb(f.bytes)}`).join(', ')}`);
        if (total > WARN_BYTES) this.warn(`${mb(total)} MB: ${WARN_BYTES / MB} is the aim.`);
        if (files > MOST_FILES) this.error(`${files} files: ${MOST_FILES} at most. Pack more pictures (packOf in vite.art.ts).`);
        if (total > MOST_BYTES) this.error(`${mb(total)} MB: ${MOST_BYTES / MB} at most.`);
        if (page > MOST_PAGE) this.error(`index.html is ${mb(page)} MB: ${MOST_PAGE / MB} at most. Inline less (INLINE in vite.art.ts).`);
      },
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const hit = /\/art\/((?:[\w-]+\/)+[\w-]+\.webp)(\?|$)/.exec(req.url ?? '');
        if (!hit) return next();
        try {
          const body = readFileSync(ROOT + hit[1]!);
          res.setHeader('Content-Type', 'image/webp');
          res.end(body);
        } catch {
          res.statusCode = 404;
          res.end();
        }
      });
    },
  };
}
