// 런 전체 자동 진행 (난이도 조정용). 플레이어 쪽도 AI가 둔다.
import { Run } from './run';
import { aiPlay, aiChooseFlip, aiGoStop } from './ai';

export interface SimResult { reachedAct: number; reachedStage: number; cleared: boolean; wins: number; maxDamage: number; coins: number; talismans: number }

export function simulateRun(seed: number, buy = true, playerGo = 0.35): SimResult {
  const run = new Run(seed);
  run.enterMarketplace();
  while (!run.finished && !run.dead) {
    if (buy && run.shop) {
      for (let i = 0; i < 3; i++) run.buyTalisman(i);
      for (let i = 0; i < 2; i++) {
        const c = run.buyConsumable(i);
        if (c) run.applyConsumable(c, run.consumableChoices()[0]);
      }
    }
    run.startFight();
    while (run.fight!.hp > 0 && !run.dead) {
      const m = run.startHand();
      let guard = 0;
      while (m.phase !== 'over' && guard++ < 300) {
        if (m.phase === 'chooseFlip') aiChooseFlip(m);
        else if (m.turn === 0) {
          if (m.phase === 'play') run.autoPlayerMove();
          else aiGoStop(m, 0, { aggression: playerGo, skill: 1 });
        } else {
          if (m.phase === 'play') aiPlay(m, 1, run.fight!.yokai.style);
          else aiGoStop(m, 1, run.fight!.yokai.style);
        }
        run.processEvents();
      }
      run.finishHand();
    }
    if (run.dead) break;
    run.winFight();
  }
  return { reachedAct: run.act, reachedStage: run.stage, cleared: run.finished, wins: run.stats.wins, maxDamage: run.stats.maxDamage, coins: run.coins, talismans: run.talismans.length };
}
