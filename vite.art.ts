/**
 * Pictures. The ones the first screen needs are inlined into the page, and so are the smallest of the
 * rest (see ART_FILES); every other one is a file beside it (dist/art/<group>/<name>.webp), fetched
 * when first wanted. src/render/sprites.ts reads the list this plugin writes as `virtual:art`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const ROOT = fileURLToPath(new URL('src/assets/', import.meta.url));

/** Inlined: what a new player sees before any file has had time to arrive. */
const INLINE = /^(icon|kit|hammer|buddy|chest|gift|intro)\/|^geode\/([12]-|burst|trait-)|^vault\/key$|^workshop\/(?!.*-[3-9]$)/;

/** The most files one version of the hosted game may hold, the page and the sounds included. */
const HOST_FILES = 512;
/** Our share for pictures. Past it the smallest go into the page, where a few KB each cost least. */
const ART_FILES = 370;

function names(dir = ''): string[] {
  return readdirSync(ROOT + dir).sort().flatMap((n) => {
    const path = dir + n;
    if (statSync(ROOT + path).isDirectory()) return names(`${path}/`);
    return n.endsWith('.webp') ? [path.slice(0, -5)] : [];
  });
}

function split(): { inline: string[]; beside: string[] } {
  const all = names();
  const rest = all.filter((n) => !INLINE.test(n));
  const size = new Map(rest.map((n) => [n, statSync(`${ROOT}${n}.webp`).size]));
  const small = new Set([...rest].sort((a, b) => size.get(a)! - size.get(b)!).slice(0, Math.max(0, rest.length - ART_FILES)));
  return { inline: all.filter((n) => INLINE.test(n) || small.has(n)), beside: rest.filter((n) => !small.has(n)) };
}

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
      const { inline, beside } = build ? split() : { inline: [], beside: names() };
      const data = Object.fromEntries(
        inline.map((n) => [n, `data:image/webp;base64,${readFileSync(`${ROOT}${n}.webp`).toString('base64')}`]),
      );
      return `export const inlined = ${JSON.stringify(data)};\nexport const beside = ${JSON.stringify(beside.join(' '))}.split(' ');`;
    },
    generateBundle() {
      for (const n of split().beside) {
        this.emitFile({ type: 'asset', fileName: `art/${n}.webp`, source: readFileSync(`${ROOT}${n}.webp`) });
      }
    },
    writeBundle(_options, bundle) {
      const n = Object.keys(bundle).length;
      if (n > HOST_FILES) this.error(`${n} files: the host holds ${HOST_FILES}. Lower ART_FILES in vite.art.ts.`);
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
