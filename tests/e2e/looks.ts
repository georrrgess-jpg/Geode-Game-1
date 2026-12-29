/** The wardrobe of somebody whose three deeds are done and told: no unlock scene waits for him when his save opens. */
import type { SaveState } from '../../src/shared/types';
import { blankWardrobe } from '../../src/vault/capsule';

export const DEEDS_TOLD = (worn: SaveState['wardrobe']['worn'] = {}): SaveState['wardrobe'] =>
  ({ ...blankWardrobe(), owned: ['firstspark', 'voidfox', 'worldturtle'], feats: ['stars24', 'places9', 'crystals54'], worn });
