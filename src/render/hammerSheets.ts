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
  /** What forging adds; null for the looks of the trusty hammer, which cannot be forged. */
  forge: ForgeSheet | null;
}

/**
 * The parts of forge steps I, II and III (art/hammers_special.py): three cells side by side, each the size and
 * place of the bench picture, drawn over it one after the other. They are seen at rest only, so in the
 * shop fade them out while the hammer turns away from frame `rest`: a cell covers the middle square of the
 * 160 units a frame is high, so on a frame drawn `tall` high it is `tall` wide and `tall` high about the same middle.
 */
export interface ForgeSheet {
  sheet: string;
  cells: 3;
  /** Edge of one cell in the picture. */
  size: 448 | 512;
}

/** Hammers with a turntable. */
const TRUSTY: readonly string[] = ['wood', 'iron', 'brass', 'gold', 'plasma'];
const SPECIAL: readonly string[] = ['magnet', 'guard', 'fever', 'prism', 'lucky', 'cosmic', 'drill', 'ember', 'starfall'];

const SHEETS = new Map<string, HammerSheet>([...TRUSTY, ...SPECIAL].map((id) => [id, {
  pack: `hammer-${id}`, picture: `hammer/${id}_turn`, cols: 4, rows: 4, w: 384, h: 512, rest: 8,
  forge: SPECIAL.includes(id) ? { sheet: `hammer/${id}_forge`, cells: 3, size: 448 } : null,
}]));

export const hammerSheet = (id: string): HammerSheet | null => SHEETS.get(id) ?? null;

/** The foot of the haft in a frame or a still, as a share of its height. Always in the middle across. */
export const FOOT = 0.919;
/** What the hammer fills of a frame's height, crown to foot: a hammer 230 px tall is a frame 267 px high. */
export const TALL = 0.86;

/**
 * The pictures of the room. `stand` is 640x320 with its notch at STAND: lay it over the room, then draw the
 * hammer over it with FOOT on the notch. `lamp` is light on black: add it ('lighter' or `screen`) between
 * room and stand, its middle behind the head, stronger or weaker for each hammer.
 */
export const ROOM = { pack: 'hammer-shop', room: 'hammer/shop_room', stand: 'hammer/shop_stand', lamp: 'hammer/shop_lamp',
  /** The stage of the hammer room, 1200x760, and what hangs before it (art/armory9.py). */
  hall: 'hammer/shop_hall', front: 'hammer/shop_front',
  /** The smith's own hammer, for the upgrade scene alone. */
  sledge: 'hammer/shop_smith',
} as const;

/** Where the hammer stands on `shop_stand`, as a share of the picture's width and height. */
export const STAND = { x: 0.5, y: 0.3 } as const;
