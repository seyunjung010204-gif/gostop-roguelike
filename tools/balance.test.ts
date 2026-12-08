import { it } from 'vitest';
import { simulateRun } from '../src/core/sim';
import { DIFFS } from '../src/core/difficulty';
it('balance', () => {
  for (const d of DIFFS) for (const sac of [false, true]) {
    const N = 200; const byWins = Array(10).fill(0); let cleared = 0;
    for (let s = 1; s <= N; s++) { const r = simulateRun(s * 7919, true, 0.35, d.id, sac); byWins[r.wins]++; if (r.cleared) cleared++; }
    (globalThis as any).process.stderr.write(`${d.name} 제물=${sac} 분포 ${JSON.stringify(byWins)} 클리어 ${(cleared / N * 100).toFixed(1)}%\n`);
  }
}, 120000);
