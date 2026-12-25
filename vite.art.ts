/**
 * Pictures. The ones the first screen needs are inlined into the page; every other one is a file
 * beside it (dist/art/<group>/<name>.webp), fetched when first wanted. src/render/sprites.ts reads
 * the list this plugin writes as `virtual:art`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const ROOT = fileURLToPath(new URL('src/assets/', import.meta.url));

/** Inlined: what a new player sees before any file has had time to arrive. */
const INLINE = /^(icon|kit|hammer|buddy|chest|gift|intro)\/|^geode\/([12]-|burst|trait-)|^vault\/key$|^workshop\/(?!.*-[3-9]$)/;

function names(dir = ''): string[] {
  return readdirSync(ROOT + dir).sort().flatMap((n) => {
    const path = dir + n;
    if (statSync(ROOT + path).isDirectory()) return names(`${path}/`);
    return n.endsWith('.webp') ? [path.slice(0, -5)] : [];
  });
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
      const all = names();
      const inline = build ? all.filter((n) => INLINE.test(n)) : [];
      const data = Object.fromEntries(
        inline.map((n) => [n, `data:image/webp;base64,${readFileSync(`${ROOT}${n}.webp`).toString('base64')}`]),
      );
      const beside = all.filter((n) => !data[n]);
      return `export const inlined = ${JSON.stringify(data)};\nexport const beside = ${JSON.stringify(beside.join(' '))}.split(' ');`;
    },
    generateBundle() {
      for (const n of names().filter((name) => !INLINE.test(name))) {
        this.emitFile({ type: 'asset', fileName: `art/${n}.webp`, source: readFileSync(`${ROOT}${n}.webp`) });
      }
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
