import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * A rule such as `.is-done { background: brown }` paints every screen that happens to use the same
 * state word. A state always belongs to a component: `.vo-btn.is-done`, never `.is-done` on its own.
 */
// (read from disk: the test runner hands out every imported style sheet empty, `?raw` or not)
const files: Record<string, string> = Object.fromEntries(
  readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.css'))
    .map((f) => [`../src/${f}`, readFileSync(`src/${f}`, 'utf8')]),
);

/** One state class, perhaps several, perhaps with a pseudo: nothing that names a component. */
const STATE = /\.(?:is|has|can|was|just)-[\w-]+|\.(?:on|off|open|active|selected|disabled|leaving|hidden)\b/;
const ONLY_STATE = new RegExp(`^(?:${STATE.source})(?:${STATE.source}|::?[\\w-]+(?:\\([^)]*\\))?)*$`);

/** Every selector of a sheet, with the line it starts on. */
function selectors(css: string): Array<{ selector: string; line: number }> {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(["'])(?:\\.|(?!\1).)*\1/g, (s) => ' '.repeat(s.length));
  const out: Array<{ selector: string; line: number }> = [];
  for (const m of clean.matchAll(/([^{};]+)\{/g)) {
    const head = m[1]!;
    if (head.trim().startsWith('@')) continue;
    // commas inside :is(...) do not start a new selector
    let [depth, from] = [0, 0];
    const cut = (to: number): void => {
      const part = head.slice(from, to);
      const selector = part.trim().replace(/\s+/g, ' ');
      const at = m.index + from + (part.length - part.trimStart().length);
      if (selector) out.push({ selector, line: clean.slice(0, at).split('\n').length });
      from = to + 1;
    };
    for (let i = 0; i < head.length; i++) {
      if (head[i] === '(') depth++;
      else if (head[i] === ')') depth--;
      else if (head[i] === ',' && depth === 0) cut(i);
    }
    cut(head.length);
  }
  return out;
}

const strays = (css: string): Array<{ selector: string; line: number }> => selectors(css).filter((s) => ONLY_STATE.test(s.selector));

describe('style sheets', () => {
  it('finds the sheets', () => {
    expect(Object.keys(files).length).toBeGreaterThan(8);
    expect(Object.entries(files).filter(([, css]) => css.length < 100).map(([f]) => f)).toEqual([]);
  });

  it('never styles a bare state class', () => {
    const found = Object.entries(files).flatMap(([file, css]) => strays(css).map((s) => `${file.replace('../', '')}:${s.line} ${s.selector}`));
    expect(found, 'name the component too, as in ".vo-btn.is-done"').toEqual([]);
  });

  it('knows a state from a component', () => {
    const lines = (css: string): string[] => strays(css).map((s) => s.selector);
    expect(lines('.is-done { a: b }')).toEqual(['.is-done']);
    expect(lines('.vo-btn, .is-craft.is-off:hover { a: b }')).toEqual(['.is-craft.is-off:hover']);
    expect(lines('@media (x) { .on::after { a: b } }')).toEqual(['.on::after']);
    expect(lines('.dg-screen .is-rare { a: b } .vo-btn.is-wear { a: b } .is-side .gq-prize { a: b } /* .is-done {} */')).toEqual([]);
    expect(lines('@keyframes x { from { a: b } to { a: b } }')).toEqual([]);
  });

  // A part that is only laid out when it comes into view changes its height as it does: the list grows under the thumb.
  it('never lets a list change its height while it scrolls', () => {
    /** Waiting for its own order; take the name off with the fix. */
    const waiting = ['src/vault/vault.css'];
    const found = Object.entries(files)
      .filter(([, css]) => /content-visibility\s*:|contain-intrinsic/.test(css.replace(/\/\*[\s\S]*?\*\//g, '')))
      .map(([file]) => file.replace('../', ''));
    expect(found.filter((f) => !waiting.includes(f))).toEqual([]);
  });

  it('cuts what is too wide in a menu without making a second scroller of it', () => {
    const css = files['../src/styles.css']!;
    const rule = /\n\.scroller\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain('overflow-y: auto');
    expect(rule).toContain('overflow-x: clip');
    expect(rule).toContain('overscroll-behavior: contain');
  });
});
