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

/** Inlined: what a new player sees before any file has had time to arrive. */
const INLINE = /^(icon|kit|hammer|chest|gift|intro)\/(?!.*_)|^geode\/(1-|burst|trait-)|^vault\/key$|^workshop\/[a-z]+-0$/;

/** The pack a picture travels in, or null when it is a file of its own (or inlined). */
export function packOf(name: string): string | null {
  if (INLINE.test(name)) return null;
  const part = /^(\w[\w-]*)\/([A-Za-z0-9-]+)_/.exec(name);
  if (part) return `${part[1]}-${part[2]}`;
  const rock = /^geode\/(\d+)-/.exec(name);
  if (rock) return `geode-${rock[1]}`;
  if (name.startsWith('workshop/')) return `workshop-${/-(\d)$/.exec(name)?.[1] ?? 'life'}`;
  return null;
}

/** The most files one version of the hosted game may hold, the page and the sounds included. */
const HOST_FILES = 512;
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
    writeBundle(_options, bundle) {
      const n = Object.keys(bundle).length;
      if (n > HOST_FILES) this.error(`${n} files: the host holds ${HOST_FILES}. Pack more pictures (packOf in vite.art.ts).`);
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
