import { describe, expect, it } from 'vitest';
import { saveToText, textToSave } from '../src/save/transfer';
import { defaultSave, sanitizeSave } from '../src/save/storage';

describe('the save as text', () => {
  const save = sanitizeSave({ ...defaultSave(1_700_000_000_000), coins: 48_000, artisanLevel: 19, totalCracks: 1700, discovered: { 'chalk-quartz': 4 }, tips: ['café'] });

  it('comes back exactly as it left, also when a mail has broken the line', () => {
    const text = saveToText(save);
    expect(textToSave(text)).toEqual(save);
    expect(textToSave(`  ${text.match(/.{1,70}/g)!.join('\n')}\n`)).toEqual(save);
  });

  it('refuses what is not a whole save', () => {
    const text = saveToText(save);
    for (const bad of ['', 'hello', text.slice(0, -40), text.slice(3), `GEODE8.${btoa('{}')}`, `GEODE8.${btoa('null')}`]) expect(textToSave(bad)).toBeNull();
  });

  it('makes a hand-written save safe', () => {
    const cheat = textToSave(`GEODE8.${btoa(JSON.stringify({ version: 2, coins: -5, unlockedTier: 99 }))}`)!;
    expect(cheat.coins).toBe(0);
    expect(cheat.unlockedTier).toBeLessThanOrEqual(9);
  });
});
