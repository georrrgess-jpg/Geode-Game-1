/** The mallet as early Power dresses it, as one still picture for cards and prizes. */
import { hammerVisual } from '../game/balance';
import { dressMallet, BANDS_AT, RUNE_AT } from '../render/hammerDesigns';
import { drawHammerPreview } from '../render/hammerRenderer';
import { sprite, preloadSprites } from '../render/sprites';
import type { EquippedHammer } from '../shared/types';
import { el } from './dom';

/** '+1' with bands, '+2' with the rune as well, '' for every other hammer. */
export const malletDress = (level: number, equipped: EquippedHammer): string =>
  hammerVisual(level, equipped) !== 'wood' || level < BANDS_AT ? '' : level < RUNE_AT ? '+1' : '+2';

const SIDE = 288;
const made = new Map<string, HTMLCanvasElement>();

/** A picture of its own node each time, painted from one kept copy. */
export function malletPicture(level: number, cls: string): HTMLCanvasElement {
  const node = el('canvas', cls);
  node.width = node.height = SIDE;
  const key = level < BANDS_AT ? '0' : level < RUNE_AT ? '1' : '2';
  const put = (): void => {
    let img = made.get(key);
    if (!img) {
      img = document.createElement('canvas');
      img.width = img.height = SIDE;
      const c = img.getContext('2d')!;
      const still = sprite('hammer/wood');
      if (still) {
        // the still shows 160 units of the hammer in a square, the middle of the head 54 from the top
        c.drawImage(still, 0, 0, SIDE, SIDE);
        c.scale(SIDE / 160, SIDE / 160);
        c.translate(80, 54);
        dressMallet(c, 0.6, level);
        if (sprite('hammer/wood-dress')) made.set(key, img);
      } else drawHammerPreview(c, 'wood', SIDE / 2, SIDE / 2, SIDE, 0);
    }
    node.getContext('2d')?.drawImage(img, 0, 0);
  };
  if (sprite('hammer/wood') && sprite('hammer/wood-dress')) put();
  else void preloadSprites('hammer/wood').then(put, put);
  return node;
}
