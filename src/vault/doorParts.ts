/**
 * The parts of the Vault's door (art/vault9.py). Every picture is square and turns about its own centre; all but the bolt
 * have their centre on the door's axis. `wide` is the picture's width as a share of the door's width D, so a part stands at
 * left/top 50 % with width: wide * D and needs no other number. The list is in the order they lie on each other, lowest first.
 * The whole set is the pack "vault-door9": loadPack(DOOR_PACK) before the first look, then art(DOOR.leaf.art).
 */
export const DOOR_PACK = 'vault-door9';

export interface DoorPart {
  /** Name for art() in uiArt.ts. */
  art: string;
  wide: number;
  /** The hole in the middle through which lower parts show, as a share of D (0 = none). */
  hole: number;
}

export const DOOR = {
  /** Coins and stones behind the door: stays where it is while the door opens. Seen through the rings and the gap at the rim. */
  hoard: { art: 'door9_hoard', wide: 0.68, hole: 0 },
  /** Emerald plate with its eight stones. */
  leaf: { art: 'door9_leaf', wide: 1.02, hole: 0.582 },
  /** One of eight bolts, drawn pointing right. See BOLTS. */
  bolt: { art: 'door9_bolt', wide: 0.27, hole: 0 },
  /** Brass rim with the clamps the bolts run through: lies over leaf and bolts. */
  rim: { art: 'door9_rim', wide: 1.04, hole: 0.855 },
  /** Fixed in the wall, does not swing: its mouths cover the tips of the bolts. */
  jamb: { art: 'door9_jamb', wide: 1.3, hole: 1.045 },
  /** Pierced steel, turns. */
  ringa: { art: 'door9_ringa', wide: 0.62, hole: 0.376 },
  /** Brass dial, turns against it. */
  ringb: { art: 'door9_ringb', wide: 0.4, hole: 0.225 },
  /** Copper sun, stands still. */
  core: { art: 'door9_core', wide: 0.23, hole: 0 },
  /** Hand wheel, turns; one spoke every 60 degrees. */
  wheel: { art: 'door9_wheel', wide: 0.48, hole: 0 },
  /** Stands still, the key turns in it. */
  keyhole: { art: 'door9_keyhole', wide: 0.155, hole: 0 },
} as const satisfies Record<string, DoorPart>;

export type DoorPartName = keyof typeof DOOR;

/** Bolt i lies at angle first + i * step (degrees, clockwise on screen). Its centre stands `out` (share of D) from the axis when shot, `back` when drawn. */
export const BOLTS = { count: 8, first: 22.5, step: 45, out: 0.44, back: 0.375 } as const;
