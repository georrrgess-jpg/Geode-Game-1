import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { artFiles, scriptLast } from './vite.art';

/** Served path under audio/ -> source folder. Every .mp3 in it ships, alone or in a pack. */
const AUDIO: Record<string, string> = {
  music: 'src/assets/music',
  stems: 'src/assets/sfx',
  takes: 'src/assets/sfx/takes',
};

/** Takes and stems are many and small, so they ship as packs: audio/pack/<pack>.json (src/audio/files.ts reads them). */
const TAKE_GROUP = new Map(
  [...readFileSync(fileURLToPath(new URL('src/assets/sfx/takes.ts', import.meta.url)), 'utf8').matchAll(/(\w+): \{ count: \d+, group: '(\w+)' \}/g)]
    .map((m) => [m[1]!, m[2]!]),
);
function audioPack(kind: string, name: string): string | null {
  if (kind === 'takes') return `takes-${TAKE_GROUP.get(name.split('_')[0]!) ?? 'core'}`;
  return kind === 'stems' && !name.startsWith('pack-') ? 'stems' : null;
}

const folder = (dir: string): string => fileURLToPath(new URL(`${dir}/`, import.meta.url));

/** Audio is not inlined: it is copied to dist/audio/** under its own name and fetched at run time. */
function audioFiles(): Plugin {
  return {
    name: 'geode:audio-files',
    generateBundle() {
      const packs: Record<string, Record<string, string>> = {};
      for (const [kind, dir] of Object.entries(AUDIO)) {
        for (const name of readdirSync(folder(dir)).filter((n) => n.endsWith('.mp3')).sort()) {
          const source = readFileSync(folder(dir) + name);
          const pack = audioPack(kind, name);
          if (pack) (packs[pack] ??= {})[`${kind}/${name}`] = source.toString('base64');
          else this.emitFile({ type: 'asset', fileName: `audio/${kind}/${name}`, source });
        }
      }
      for (const [pack, list] of Object.entries(packs)) {
        this.emitFile({ type: 'asset', fileName: `audio/pack/${pack}.json`, source: JSON.stringify(list) });
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const hit = /\/audio\/(music|stems|takes)\/([\w-]+\.mp3)(\?|$)/.exec(req.url ?? '');
        if (!hit) return next();
        try {
          const body = readFileSync(folder(AUDIO[hit[1]!]!) + hit[2]!);
          res.setHeader('Content-Type', 'audio/mpeg');
          res.end(body);
        } catch {
          res.statusCode = 404;
          res.end();
        }
      });
    },
  };
}

// The build is dist/index.html (scripts, styles, fonts and first-screen pictures inlined) plus the
// files in dist/art/ and dist/audio/. Without them the page draws and synthesises its own.
export default defineConfig({
  base: './',
  plugins: [artFiles(), viteSingleFile(), scriptLast(), audioFiles()],
  build: {
    target: 'es2020',
    assetsInlineLimit: 100_000_000,
  },
});
