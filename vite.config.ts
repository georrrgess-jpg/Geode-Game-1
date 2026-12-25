import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { artFiles, scriptLast } from './vite.art';

/** Served path under audio/ -> source folder. Every .mp3 in it ships. */
const AUDIO: Record<string, string> = {
  music: 'src/assets/music',
  stems: 'src/assets/sfx',
  takes: 'src/assets/sfx/takes',
};

const folder = (dir: string): string => fileURLToPath(new URL(`${dir}/`, import.meta.url));

/** Audio is not inlined: it is copied to dist/audio/** under its own name and fetched at run time. */
function audioFiles(): Plugin {
  return {
    name: 'geode:audio-files',
    generateBundle() {
      for (const [kind, dir] of Object.entries(AUDIO)) {
        for (const name of readdirSync(folder(dir)).filter((n) => n.endsWith('.mp3')).sort()) {
          this.emitFile({ type: 'asset', fileName: `audio/${kind}/${name}`, source: readFileSync(folder(dir) + name) });
        }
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
