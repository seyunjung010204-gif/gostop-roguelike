// 런 전체 자동 진행 (난이도 조정용). 플레이어 쪽도 AI가 둔다.
import { Run } from './run';
import { aiPlay, aiChooseFlip, aiGoStop } from './ai';
import type { DiffId } from './difficulty';
import { sacrificable } from './body';

export interface SimResult { reachedAct: number; reachedStage: number; cleared: boolean; wins: number; maxDamage: number; coins: number; talismans: number }

export function simulateRun(seed: number, buy = true, playerGo = 0.35, diff: DiffId = 'normal', sacrifice = true): SimResult {
  const run = new Run(seed, diff);
  run.enterMarketplace();
  while (!run.finished && !run.dead) {
    if (buy && run.shop) {
      const reserve = run.ante + 2;
      for (let i = 0; i < 3; i++) { const id = run.shop.talismans[i]; if (id && run.coins - run.talismanPrice(id) >= reserve) run.buyTalisman(i); }
      for (let i = 0; i < 2; i++) {
        const id = run.shop.consumables[i];
        if (!id || run.coins - run.consumablePrice(id) < reserve) continue;
        const c = run.buyConsumable(i);
        if (c) run.applyConsumable(c, run.consumableChoices()[0]);
      }
      // 체력이 낮으면 약을 쓴다
      for (let i = run.tools.length - 1; i >= 0; i--) {
        const k = run.tools[i];
        if ((k === 'herb' || k === 'ginseng') && run.hp < run.maxHp - 30) run.useTool(i);
      }
    }
    if (run.coins < run.ante) run.raiseAnte();
    let waived = false;
    if (run.coins < run.ante) {
      const ps = sacrificable(run.body);
      if (!sacrifice || !ps.length) break;
      run.sacrifice(ps[0]);
      waived = true;
    }
    run.startFight(waived);
    while (run.fight!.hp > 0 && !run.dead) {
      const m = run.startHand();
      let guard = 0;
      while (m.phase !== 'over' && guard++ < 300) {
        if (m.phase === 'chooseFlip') aiChooseFlip(m);
        else if (m.turn === 0) {
          if (m.phase === 'play') run.autoPlayerMove();
          else aiGoStop(m, 0, { aggression: playerGo, skill: 1 });
        } else {
          if (m.phase === 'play') aiPlay(m, 1, run.foeStyle());
          else aiGoStop(m, 1, run.foeStyle());
        }
        run.processEvents();
        // 공격 도구가 있으면 바로 쓴다
        if (m.phase === 'play' && m.turn === 0) { const ai = run.tools.findIndex((t) => t === 'eomnamu' || t === 'peach' || t === 'thunder'); if (ai >= 0) run.useTool(ai); }
        if (run.fight!.hp <= 0) break;
      }
      if (run.fight!.hp <= 0) { run.match = null; break; }
      run.finishHand();
      if (run.dead && sacrifice) {
        const ps = sacrificable(run.body);
        if (ps.length) { run.sacrifice(ps[ps.length - 1]); run.hp = Math.ceil(run.maxHp * 0.5); }
      }
    }
    if (run.dead) break;
    run.winFight();
  }
  return { reachedAct: run.act, reachedStage: run.stage, cleared: run.finished, wins: run.stats.wins, maxDamage: run.stats.maxDamage, coins: run.coins, talismans: run.talismans.length };
}
