import { writeFileSync } from 'node:fs';
import { it, vi } from 'vitest';
vi.mock('../src/game/pattern', async (orig) => {
  const m = await orig<typeof import('../src/game/pattern')>();
  const e = process.env.PAT ?? 'on';
  return { ...m, PATTERN_SHOW: e.includes('nohold') ? 0 : m.PATTERN_SHOW, needleSpeedFor: e.includes('nospeed') ? (t: number) => m.needleSpeedFor(t, 0) : m.needleSpeedFor,
   rollPattern: e.startsWith('off') ? () => m.PLAIN_ROLL : m.rollPattern };
});
import { simulate } from './pacing';
it('x', () => {
  const rows: string[] = [];
  let c = 0; const ts: Record<number, number> = {4:0,6:0,8:0};
  for (const seed of [12345, 777, 4242, 7, 42, 99, 1001, 2024, 2718, 31337]) {
    const r = simulate({ hours: 12, seed });
    c += r.cracks; for (const t of [4,6,8]) ts[t]! += r.tierAt[t] ?? 999;
    rows.push([2,3,4,5,6,7,8].map((t) => (r.tierAt[t] ?? 999).toFixed(1)).join(' ') + '  life ' + r.end.lifetime.toExponential(2));
  }
  writeFileSync(`/tmp/claude-0/s/834942362517/scratchpad/v7/timing/${process.env.PAT}.txt`, `${process.env.PAT} ${[4,6,8].map((t)=>(ts[t]!/10).toFixed(1))} cracks ${c}\n` + rows.join('\n'));
}, 400000);
