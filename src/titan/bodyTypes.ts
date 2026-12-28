/**
 * One Titan, one shape of data (docs/DESIGN_V8.md, section 9). The fight, the furnace, the ladder and
 * every Titan's artist work from these types: nobody changes them.
 */
export type DuelPose = 'idleA' | 'idleB' | 'windL' | 'windR' | 'hitL' | 'hitR' | 'both' | 'breath' | 'stagger' | 'dizzy' | 'laugh';
/** In the sheet, px. */
export type Box = readonly [x: number, y: number, w: number, h: number];
export interface TitanPart { name: string; box: Box; joint: readonly [number, number]; parent: string | null; z: number }
export interface TitanBody {
  id: string;
  tier: number;
  /** 'titan/<id>_rig' */
  sheet: string;
  /** Drawn units; the figure is 100 high, feet at (0,0). */
  size: readonly [number, number];
  /** Always drawn, parent to child, z back to front. */
  parts: readonly TitanPart[];
  /** Swapped or called: eyes, mouths, hands, cores, props. A missing cell is skipped, never an error. */
  cells: Readonly<Record<string, { box: Box; joint: readonly [number, number] }>>;
  /** 6 to 8 places for Strike: hands, shoulders, belly. */
  cores: readonly { part: string; at: readonly [number, number] }[];
  poses: Readonly<Record<DuelPose, Partial<Record<string, readonly [dx: number, dy: number, turn: number, sx?: number, sy?: number]>>>>;
  arena: { back: string; mid?: string; front: string; glow?: string };
  /** `room`: its colour in phases 1, 2, 3. */
  look: { gold: string; danger: string; room: readonly [string, string, string] };
  live?(t: number, call: {
    move(part: string, dx: number, dy: number, turn: number): void;
    cell(slot: string, name: string): void;
    prop(name: string, x: number, y: number, turn: number, scale: number, alpha: number): void;
  }): void;
}
