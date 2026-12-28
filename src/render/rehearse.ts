/**
 * Where effect modules leave the pictures they will want during a break, so that they are painted while
 * the rock still waits (see rehearsal.ts). A file of its own: the modules that call it are the ones the
 * rehearsal draws with.
 *
 *   rehearse('ember fall', ({ ctx, r }) => drawEmberFall(ctx, 0, 0, r, 0.3));
 *
 * The step runs on a context that puts no pixel anywhere, once for every waiting rock, and may be cut
 * short and run again: it must only ask for pictures that are cached by key and made with makeCanvas()
 * from geodeUtil.ts.
 */
import type { Stage } from '../shared/layout';
import type { Layout, RenderView } from '../shared/types';

export interface Rehearsed {
  /** Real measurements, no pixels. In CSS px, at the stage's density. */
  ctx: CanvasRenderingContext2D;
  view: RenderView;
  stage: Stage;
  layout: Layout;
  /** The rock's radius. */
  r: number;
  calm: boolean;
}

type Step = (to: Rehearsed) => void;

const steps = new Map<string, Step>();

/** Play `step` through before each break. The same name replaces the step it had. */
export function rehearse(name: string, step: Step): void {
  steps.set(name, step);
}

export const rehearsedSteps = (): readonly Step[] => [...steps.values()];
