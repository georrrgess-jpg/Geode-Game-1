/**
 * A save far along wins the looks of its deeds as soon as it is opened, and each is shown over the whole
 * bench. A test of something else starts with them in the wardrobe (src/vault/capsule.ts: winSkins).
 */
import { blankWardrobe } from '../../src/vault/capsule';

export const LOOKS_WON = { ...blankWardrobe(), owned: ['worldturtle', 'firstspark', 'voidfox'] };
