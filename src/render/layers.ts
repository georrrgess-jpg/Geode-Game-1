/**
 * Parts of the stage that draw themselves: each registers here and the renderer calls it in order.
 * Hot path: no allocation, gradient, shadowBlur or filter per frame.
 */
import type { GameEvent, Layout, RenderView } from '../shared/types';
import type { Stage } from '../shared/layout';

export interface StageLayer {
  handle?(e: GameEvent, view: RenderView, stage: Stage): void;
  update?(dt: number, view: RenderView, stage: Stage): void;
  /** Behind the rock, after the scenery and bench. */
  drawBack?(ctx: CanvasRenderingContext2D, view: RenderView, stage: Stage, layout: Layout): void;
  /** In front of the rock and hammer, under the headline words. */
  drawFront?(ctx: CanvasRenderingContext2D, view: RenderView, stage: Stage, layout: Layout): void;
  /**
   * A tap in shell pixels, before it can swing the hammer. 'critter' catches the mole, 'block' swallows
   * the tap (nothing swings), null lets it through.
   */
  pointer?(x: number, y: number, view: RenderView, stage: Stage): 'critter' | 'block' | null;
  /** True hides the normal rock, hammer and meter this frame (the Gold Fever frenzy). */
  takesStage?(view: RenderView): boolean;
}

const list: StageLayer[] = [];
export const layers: readonly StageLayer[] = list;

export function addLayer(layer: StageLayer): void {
  list.push(layer);
}

export const stageTaken = (view: RenderView): boolean => list.some((l) => l.takesStage?.(view) === true);
