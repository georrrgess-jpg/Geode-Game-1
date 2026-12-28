/** Every picture a reward scene names by the number of a place has a file. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TIERS } from '../src/data/catalog';
import { titanFor } from '../src/titan/data';

const SCENES = 'src/ui/scenes';
const ASSETS = 'src/assets';

/** `titan/head-${tier}` and its like, as [file, picture with # for the number]. */
const named = readdirSync(SCENES).filter((f) => f.endsWith('.ts')).flatMap((file) =>
  [...readFileSync(join(SCENES, file), 'utf8').matchAll(/`([a-z]+\/[^`$]*)\$\{(?:tier|place|n|t\.tier)\}([^`$]*)`/g)].map((m) => [file, `${m[1]}#${m[2]}`] as const));

describe('pictures of the reward scenes', () => {
  it('finds the names', () => {
    expect(named.map(([, name]) => name)).toEqual(expect.arrayContaining(['titan/head-#', 'map/#', 'land/#_ground']));
  });

  it.each(named)('%s: %s has a file for every place', (_file, name) => {
    const [folder, rest] = name.split('/') as [string, string];
    const files = readdirSync(join(ASSETS, folder)).map((f) => f.replace(/\.\w+$/, ''));
    // a name that ends in a dash stands for all that begin with it
    const has = (want: string): boolean => files.some((f) => (want.endsWith('-') ? f.startsWith(want) : f === want));
    const places = TIERS.map((t) => t.tier).filter((n) => folder !== 'titan' || titanFor(n));
    expect(places.filter((n) => !has(rest.replace('#', String(n))))).toEqual([]);
  });
});
