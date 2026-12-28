/**
 * The hammer room of the shop and the turntables of the hammers (art/hammer_room.py, art/turntable.py).
 *
 * A sheet is 16 frames in rows of 4: the hammer turned about its haft from -37 to +33 degrees in equal
 * steps, at rest in frame 8. Frame and bench picture (`hammer/<id>`) share one scale and one middle: the
 * bench picture shows the same 160 units of height in a square, so a still can stand in for a frame.
 */

export interface HammerSheet {
  /** Await `loadPack(pack)` before drawing `picture`. */
  pack: string;
  picture: string;
  cols: 4;
  rows: 4;
  w: 384;
  h: 512;
  rest: 8;
}

/** Hammers with a turntable. The others show their still. */
const TURNED: readonly string[] = ['wood', 'iron', 'brass', 'gold', 'plasma'];

export function hammerSheet(id: string): HammerSheet | null {
  if (!TURNED.includes(id)) return null;
  return { pack: `hammer-${id}`, picture: `hammer/${id}_turn`, cols: 4, rows: 4, w: 384, h: 512, rest: 8 };
}

/** The foot of the haft in a frame or a still, as a share of its height. Always in the middle across. */
export const FOOT = 0.919;
/** What the hammer fills of a frame's height, crown to foot: a hammer 230 px tall is a frame 267 px high. */
export const TALL = 0.86;

/**
 * The pictures of the room. `stand` is 640x320 with its notch at STAND: lay it over the room, then draw the
 * hammer over it with FOOT on the notch. `lamp` is light on black: add it ('lighter' or `screen`) between
 * room and stand, its middle behind the head, stronger or weaker for each hammer.
 */
export const ROOM = { pack: 'hammer-shop', room: 'hammer/shop_room', stand: 'hammer/shop_stand', lamp: 'hammer/shop_lamp' } as const;

/** Where the hammer stands on `shop_stand`, as a share of the picture's width and height. */
export const STAND = { x: 0.5, y: 0.3 } as const;
