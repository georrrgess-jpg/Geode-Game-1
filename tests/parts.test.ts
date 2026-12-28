import { describe, expect, it, vi } from 'vitest';
import { createParts } from '../src/ui/parts';

/** Pages build their slow parts between frames (src/ui/parts.ts, used by ctx.later in drawers.ts). */
describe('the slow parts of a page', () => {
  const setUp = () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    const frames: Array<() => void> = [];
    const page = { open: true };
    const built: number[] = [];
    const parts = createParts(() => page.open, 6, (fn) => void frames.push(fn));
    const add = (n: number): void => parts.add(() => {
      vi.advanceTimersByTime(10); // each takes longer than a slice may
      built.push(n);
    });
    const frame = (): void => frames.splice(0).forEach((fn) => fn());
    return { frames, page, built, parts, add, frame };
  };
  const ten = Array.from({ length: 10 }, (_, i) => i);

  it('a page closed after the first slice and opened again ends with all ten', () => {
    const { frames, page, built, parts, add, frame } = setUp();
    ten.forEach(add);
    parts.carryOn();
    frame();
    expect(built).toEqual([0]);
    page.open = false;
    frame();
    frame();
    expect(built).toEqual([0]);
    page.open = true;
    parts.carryOn();
    for (let i = 0; i < 20; i++) frame();
    expect(built).toEqual(ten);
    expect(frames).toEqual([]);
    vi.useRealTimers();
  });

  it('parts handed in by a patch are built too, and never by a second chain', () => {
    const { frames, built, parts, add, frame } = setUp();
    ten.slice(0, 5).forEach(add);
    parts.carryOn();
    frame();
    ten.slice(5).forEach(add); // from patch(), while the first chain still runs
    parts.carryOn();
    parts.carryOn();
    expect(frames).toHaveLength(1);
    for (let i = 0; i < 20; i++) frame();
    expect(built).toEqual(ten);
    parts.add(() => built.push(10)); // and after it has ended
    parts.carryOn();
    frame();
    expect(built).toHaveLength(11);
    vi.useRealTimers();
  });

  it('closed and opened again within one frame, it goes on as one chain', () => {
    const { frames, page, built, parts, add, frame } = setUp();
    ten.forEach(add);
    parts.carryOn();
    page.open = false;
    page.open = true;
    parts.carryOn();
    expect(frames).toHaveLength(1);
    for (let i = 0; i < 20; i++) frame();
    expect(built).toEqual(ten);
    vi.useRealTimers();
  });
});
