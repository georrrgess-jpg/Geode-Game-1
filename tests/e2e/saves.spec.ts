/**
 * The worst old saves in a real browser: they open without an error or a broken picture, play, and survive a reload.
 *
 *   npx playwright test saves
 */
import { expect, test, type Page } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY } from '../../src/save/storage';
import type { SaveState } from '../../src/shared/types';
import { makeSaves } from '../saves';

const SKINS = readdirSync(fileURLToPath(new URL('../../src/vault/skins/', import.meta.url)))
  .flatMap((f) => (/^[a-z0-9]+\.ts$/.test(f) && f !== 'index.ts' ? [f.slice(0, -3)] : []));

const read = (page: Page): Promise<SaveState> => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!) as SaveState, SAVE_KEY);

/** Today's gift has been taken: its sheet would stand in front of the bench. */
const today = (): string => new Date().toLocaleDateString('sv-SE');

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await expect(page.getByTestId('crack-btn')).toBeVisible();
  await page.waitForTimeout(900);
}

/** Pictures on the page that were asked for and did not come. */
const broken = (page: Page): Promise<string[]> =>
  page.evaluate(() => [...document.images].filter((i) => i.getAttribute('src') && i.complete && i.naturalWidth === 0).map((i) => i.src.slice(0, 120)));

for (const name of ['v1', 'v7', 'broken', 'full shelves', '300 keys', 'past level 60', 'in a dig', 'unseen']) {
  test(`${name}: opens, plays and comes back after a reload`, async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (m) => void (m.type() === 'error' && problems.push(m.text())));
    page.on('pageerror', (e) => problems.push(e.message));
    await page.addInitScript(([key, text]) => {
      window.__SKIP_INTRO__ = true;
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(key!, text!);
    }, [SAVE_KEY, JSON.stringify({ ...makeSaves(Date.now(), SKINS)[name], dailyLast: today() })] as const);
    await page.goto('/');
    await ready(page);
    expect(await broken(page)).toEqual([]);

    // the first write comes by itself; from then on nothing may be missing
    await page.waitForFunction((key) => (localStorage.getItem(key) ?? '').includes('"gifted":true'), SAVE_KEY, { timeout: 15_000 });
    const before = await read(page);
    await page.reload();
    await ready(page);
    expect(await broken(page)).toEqual([]);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const after = await read(page);
    for (const key of ['coins', 'gems', 'hammerLevel', 'artisanLevel', 'unlockedTier', 'totalCracks', 'totalShards', 'masteryStars'] as const) {
      expect(after[key], key).toBeGreaterThanOrEqual(before[key]);
    }
    for (const key of ['ownedHammers', 'discovered', 'shelfClaimed', 'claimedLevels', 'chapters', 'forge'] as const) expect(after[key], key).toEqual(before[key]);
    expect(after.vault).toEqual({ ...before.vault, unseen: after.vault.unseen });
    expect(Object.keys(after.buddies.owned)).toEqual(Object.keys(before.buddies.owned));
    expect(after.buddies.eggs).toHaveLength(before.buddies.eggs.length);
    expect(after.dig.run?.haul).toEqual(before.dig.run?.haul);

    // and the rock still breaks (after the scene of a prize that nobody had seen, which stands in front)
    if (name !== 'unseen') {
      const rocks = await page.evaluate(() => window.__GEODE_DEBUG__!.totalCracks);
      await expect.poll(async () => {
        // who comes from before the vault is shown it now
        const later = page.getByTestId('vault-intro-later');
        if (await later.isVisible()) await later.click();
        await page.getByTestId('crack-btn').dispatchEvent('pointerdown', { button: 0, isPrimary: true, pointerId: 1 });
        return page.evaluate(() => window.__GEODE_DEBUG__!.totalCracks);
      }, { timeout: 20_000 }).toBeGreaterThan(rocks);
    }
    expect(await broken(page)).toEqual([]);
    expect(problems).toEqual([]);
  });
}
