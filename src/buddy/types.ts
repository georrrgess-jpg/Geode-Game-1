/** One buddy, one module: src/buddy/cast/<id>.ts with a BuddyModule as its default export (found by ./cast.ts). */
import type { SceneBase, ScenePlayer } from '../vault/scenes/types';

export type Pose = 'idle' | 'blink' | 'windup' | 'hit' | 'cheer';
export const POSES: readonly Pose[] = ['idle', 'blink', 'windup', 'hit', 'cheer'];

/** Moves a part from where its pose has it: drawn units and radians. */
export type SetPart = (part: string, dx: number, dy: number, turn: number) => void;
export type PartPose = readonly [dx: number, dy: number, turn: number, sx?: number, sy?: number];

export interface BuddyPart {
  name: string;
  /** Where the picture lies at rest, in drawn units: x, y, w, h. */
  box: readonly [number, number, number, number];
  /** The point it turns about, in the same units. */
  joint: readonly [number, number];
  /** Moves with this part. A parent stands before its children in the list; the list is also the drawing order. */
  parent: string | null;
  /** Shown only once mastery has earned it; an 'effect' only while a trick runs. */
  when?: 'outfit' | 'effect' | 'aura';
}

/** Drawn units: 100 tall, feet at (0,0), facing right. */
export interface BuddyModule {
  id: string;
  /** 'buddy-<id>': its parts are the pictures buddy/<id>_<part>. */
  pack: string;
  /** How big it stands beside the others; 1 is usual. */
  size: number;
  parts: readonly BuddyPart[];
  /** Only the parts a pose moves. */
  poses: Record<Pose, Partial<Record<string, PartPose>>>;
  /** Where the tool meets the rock. */
  tip: readonly [number, number];
  /** Breath and habit, always running. */
  live(t: number, set: SetPart): void;
  /** Its 0.8 s trick (mastery step 2). */
  trick?(t: number, set: SetPart): void;
  hatch: {
    seconds: number;
    assets: readonly string[];
    /** The scene goes on with the very egg from the nest, so the host takes its own away without a word. */
    ownEgg?: true;
    build(s: HatchStage): ScenePlayer;
  };
}

export interface HatchStage extends SceneBase {
  buddy: { id: string; module: BuddyModule; draw(x: number, y: number, size: number, pose: Pose, t: number): void };
}
