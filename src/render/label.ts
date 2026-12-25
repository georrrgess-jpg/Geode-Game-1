/**
 * Words on the stage, written once and then only moved. Outlining a word on the canvas is slow, and
 * measuring it again every frame is waste: a label keeps one picture and repaints it when it changes.
 */
import { makeCanvas, type Ctx } from './geodeUtil';

export class Label {
  private canvas: HTMLCanvasElement | null = null;
  private dpr = 1;
  /** The part of the canvas in use (device pixels). */
  private pw = 0;
  private ph = 0;

  /** Find the canvas ahead of time, big enough for what is likely to be written on it. */
  reserve(w: number, h: number, dpr: number): Ctx | null {
    const pw = Math.ceil(w * dpr);
    const ph = Math.ceil(h * dpr);
    if (!this.canvas) this.canvas = makeCanvas(pw, ph);
    else if (this.canvas.width < pw || this.canvas.height < ph) {
      this.canvas.width = Math.max(pw, this.canvas.width);
      this.canvas.height = Math.max(ph, this.canvas.height);
    }
    return this.canvas.getContext('2d');
  }

  /** Paint it anew; `draw` works in stage pixels about the middle of a `w` by `h` box. */
  paint(w: number, h: number, dpr: number, draw: (ctx: Ctx) => void): void {
    const c = this.reserve(w, h, dpr);
    if (!c || !this.canvas) return;
    this.dpr = dpr;
    this.pw = Math.ceil(w * dpr);
    this.ph = Math.ceil(h * dpr);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(dpr, 0, 0, dpr, this.pw / 2, this.ph / 2);
    draw(c);
  }

  /** Centred on x, y. A `still` one is laid on whole pixels, so its letters stay sharp. */
  draw(ctx: Ctx, x: number, y: number, still = false): void {
    if (!this.canvas || !this.pw) return;
    const { dpr, pw, ph } = this;
    const w = pw / dpr;
    const h = ph / dpr;
    const left = still ? Math.round((x - w / 2) * dpr) / dpr : x - w / 2;
    const top = still ? Math.round((y - h / 2) * dpr) / dpr : y - h / 2;
    ctx.drawImage(this.canvas, 0, 0, pw, ph, left, top, w, h);
  }
}
