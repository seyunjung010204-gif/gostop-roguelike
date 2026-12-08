// 이어하기: 싸움 직전과 장터에 들어설 때 판 전체를 저장한다.
// 싸움 도중에 끄면 그 싸움의 시작부터 다시 한다.
import { Run } from './run';
import type { DiffId } from './difficulty';

const KEY = 'gostop-save';
const SKIP = new Set(['fight', 'match', 'hiddenField', 'hiddenHand', 'rng', 'diff']);
export type SaveWhere = 'battle' | 'market';

export function saveRun(run: Run, where: SaveWhere) {
  try {
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(run)) {
      if (SKIP.has(k)) continue;
      data[k] = v instanceof Set ? { __set: [...v] } : v;
    }
    localStorage.setItem(KEY, JSON.stringify({ v: 1, where, at: Date.now(), diff: run.diff.id, rng: (run.rng as unknown as { s: number }).s, data }));
  } catch { /* 저장 불가 (저장 공간 없음 등) */ }
}

export function hasSave() { return !!readSave(); }

function readSave(): { where: SaveWhere; at: number; diff: DiffId; rng: number; data: Record<string, unknown> } | null {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return j && j.v === 1 ? j : null;
  } catch { return null; }
}

export function saveInfo() {
  const s = readSave();
  if (!s) return null;
  return { where: s.where, at: s.at, act: (s.data.act as number) ?? 0, stage: (s.data.stage as number) ?? 0 };
}

export function loadRun(): { run: Run; where: SaveWhere } | null {
  const s = readSave();
  if (!s) return null;
  try {
    const run = new Run(1, s.diff);
    for (const [k, v] of Object.entries(s.data)) {
      (run as unknown as Record<string, unknown>)[k] = v && typeof v === 'object' && '__set' in (v as object) ? new Set((v as { __set: unknown[] }).__set) : v;
    }
    (run.rng as unknown as { s: number }).s = s.rng;
    return { run, where: s.where };
  } catch { return null; }
}

export function clearSave() { try { localStorage.removeItem(KEY); } catch { /* */ } }
