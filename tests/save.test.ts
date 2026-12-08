import { describe, it, expect, beforeEach } from 'vitest';
import { Run } from '../src/core/run';
import { saveRun, loadRun, saveInfo, clearSave } from '../src/core/save';

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };

describe('이어하기 저장', () => {
  beforeEach(() => mem.clear());
  it('판 상태를 그대로 되살린다', () => {
    const r = new Run(42, 'hard');
    r.act = 1; r.stage = 2; r.coins = 37; r.hp = 55; r.body.leftArm = 'lost';
    r.visited.add('shop'); r.talismans.push({ id: r.talismans[0]?.id ?? ('x' as any) } as any);
    r.rng.next(); r.rng.next();
    const nextExpected = (() => { const c = new Run(1, 'hard'); (c.rng as any).s = (r.rng as any).s; return c.rng.next(); })();
    saveRun(r, 'market');
    expect(saveInfo()).toMatchObject({ where: 'market', act: 1, stage: 2 });
    const l = loadRun()!;
    expect(l.where).toBe('market');
    expect(l.run.diff.id).toBe('hard');
    expect(l.run.coins).toBe(37);
    expect(l.run.hp).toBe(55);
    expect(l.run.body.leftArm).toBe('lost');
    expect(l.run.visited.has('shop')).toBe(true);
    expect(l.run.market.length).toBe(r.market.length);
    expect(l.run.yokai.id).toBe(r.yokai.id);
    expect(l.run.rng.next()).toBe(nextExpected);
    clearSave();
    expect(saveInfo()).toBeNull();
  });
});
