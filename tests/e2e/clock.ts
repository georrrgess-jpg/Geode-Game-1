/**
 * A clock in the hands of a test. The game runs on its own until `hold()`; from then on time passes only when the
 * test says so, for the script, its timers and frames and for every animation alike. Ten minutes at the bench take one,
 * every run is the same, and every single frame can be looked at. The picture is not painted meanwhile unless asked.
 */
import type { Page } from '@playwright/test';

export interface TestClock {
  hold(): void;
  /**
   * Lets `ms` pass in frames of `frame` ms. `look` is called after every `every`th frame. A slice of real time is
   * given back to the browser now and then, so pictures arrive and observers are told.
   */
  run(ms: number, look?: (now: number) => void, every?: number, frame?: number): Promise<void>;
  /** Drawing on canvases costs most of the time and says nothing about boxes: off for long runs. */
  paint(on: boolean): void;
  now(): number;
}

declare global {
  interface Window { __clock: TestClock }
}

/** Runs in the page before anything else. */
function install(): void {
  const real = {
    now: performance.now.bind(performance), date: Date.now.bind(Date), raf: window.requestAnimationFrame.bind(window),
    set: window.setTimeout.bind(window), clear: window.clearTimeout.bind(window), caf: window.cancelAnimationFrame.bind(window),
  };
  const day0 = real.date() - real.now();
  let held = false;
  let at = 0;
  const now = (): number => (held ? at : real.now());
  type Job = { id: number; due: number; fn: (...a: unknown[]) => void; args: unknown[]; every?: number; native?: number };
  const jobs = new Map<number, Job>();
  let ids = 1e6;
  let frames = new Map<number, FrameRequestCallback>();
  let idle = new Map<number, IdleRequestCallback>();

  performance.now = now;
  Date.now = () => Math.round(day0 + now());
  // an event says when it happened by the same clock
  const stamp = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp')!;
  Object.defineProperty(Event.prototype, 'timeStamp', { configurable: true, get(this: Event) { return held ? at : (stamp.get!.call(this) as number); } });

  const arm = (j: Job): void => {
    j.native = real.set(() => {
      if (held) return;
      fire(j);
    }, Math.max(0, j.due - real.now()));
  };
  const fire = (j: Job): void => {
    if (!jobs.has(j.id)) return;
    if (j.every !== undefined) {
      j.due += Math.max(1, j.every);
      if (!held) arm(j);
    } else jobs.delete(j.id);
    j.fn(...j.args);
  };
  const add = (fn: Job['fn'], ms: number, args: unknown[], every?: number): number => {
    const j: Job = { id: ++ids, due: now() + Math.max(0, ms || 0), fn, args, every };
    jobs.set(j.id, j);
    if (!held) arm(j);
    return j.id;
  };
  const drop = (id?: number): void => {
    const j = jobs.get(id!);
    if (!j) return;
    real.clear(j.native);
    jobs.delete(id!);
  };
  Object.assign(window, {
    setTimeout: (fn: Job['fn'], ms = 0, ...a: unknown[]) => add(fn, ms, a),
    setInterval: (fn: Job['fn'], ms = 0, ...a: unknown[]) => add(fn, ms, a, ms),
    clearTimeout: drop,
    clearInterval: drop,
    requestAnimationFrame: (fn: FrameRequestCallback) => {
      const id = ++ids;
      frames.set(id, fn);
      if (!held) {
        real.raf(() => {
          if (held || !frames.delete(id)) return;
          fn(now());
        });
      }
      return id;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
    requestIdleCallback: (fn: IdleRequestCallback) => {
      const id = ++ids;
      idle.set(id, fn);
      if (!held) real.set(() => { if (!held && idle.delete(id)) fn({ didTimeout: false, timeRemaining: () => 5 }); }, 1);
      return id;
    },
    cancelIdleCallback: (id: number) => idle.delete(id),
  });

  /** Animations as this clock moves them: their own time, taken over when first met. */
  const mine = new WeakSet<Animation>();
  const animate = (ms: number): void => {
    for (const a of document.getAnimations()) {
      if (!mine.has(a)) {
        if (a.playState === 'paused') continue;
        mine.add(a);
        // where it stands now is where it goes on from
        const t = a.currentTime;
        a.pause();
        a.currentTime = t ?? 0;
        continue;
      }
      if (a.playState !== 'paused') continue;
      const t = Number(a.currentTime ?? 0) + ms * a.playbackRate;
      const end = Number(a.effect?.getComputedTiming().endTime ?? 0);
      if (t >= end) a.finish();
      else a.currentTime = t;
    }
  };

  const step = (ms: number): void => {
    at += ms;
    animate(ms);
    for (let turn = 0; turn < 5; turn++) {
      const due = [...jobs.values()].filter((j) => j.due <= at).sort((p, q) => p.due - q.due);
      if (!due.length) break;
      due.forEach(fire);
    }
    const now2 = frames;
    frames = new Map();
    now2.forEach((fn) => fn(at));
    const [first] = idle;
    if (first) {
      idle.delete(first[0]);
      first[1]({ didTimeout: false, timeRemaining: () => 5 });
    }
  };
  const breathe = (): Promise<void> => new Promise((done) => real.raf(() => real.set(done, 0)));

  const proto = CanvasRenderingContext2D.prototype as unknown as Record<string, unknown>;
  const kept: Record<string, unknown> = {};
  let painting = true;

  window.__clock = {
    now,
    hold() {
      if (held) return;
      at = real.now();
      held = true;
    },
    async run(ms, look, every = 1, frame = 1000 / 30) {
      this.hold();
      const n = Math.max(1, Math.round(ms / frame));
      for (let i = 1; i <= n; i++) {
        step(frame);
        await Promise.resolve();
        if (look && i % every === 0) look(at);
        // promises that need a task of their own, pictures, and the observers of sizes
        if (i % 6 === 0) await breathe();
      }
      await breathe();
    },
    paint(on) {
      if (on === painting) return;
      painting = on;
      for (const k of ['drawImage', 'fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText', 'clearRect']) {
        if (on) proto[k] = kept[k];
        else {
          kept[k] = proto[k];
          const was = proto[k] as (...a: unknown[]) => unknown;
          // only what lands on the screen: pictures baked beside it are kept and must be right
          proto[k] = function (this: CanvasRenderingContext2D, ...a: unknown[]) { if (!this.canvas.isConnected) was.apply(this, a); };
        }
      }
    },
  };
}

export const clock = (page: Page): Promise<unknown> => page.addInitScript(install);
