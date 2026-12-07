import { it } from 'vitest';
import { simulateRun } from '../src/core/sim';
it('balance', () => {
  for (const buy of [false, true]) {
    const N = 400; const byWins = Array(10).fill(0); let cleared = 0, dmg = 0;
    for (let s = 1; s <= N; s++) { const r = simulateRun(s * 7919, buy); byWins[r.wins]++; if (r.cleared) cleared++; dmg += r.maxDamage; }
    (globalThis as any).process.stderr.write(`buy=${buy} 쓰러뜨린 요괴 수 분포 ${JSON.stringify(byWins)} 클리어 ${(cleared / N * 100).toFixed(1)}% 평균최대피해 ${(dmg / N).toFixed(0)}\n`);
  }
});
