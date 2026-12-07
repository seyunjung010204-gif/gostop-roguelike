// 부적: 규칙을 비트는 장비 (최대 5장)
import { card, type Enhance } from './cards';
import type { Match, MatchResult, Special } from './match';
import type { ScoreRules } from './score';
import type { Run } from './run';

export type Rarity = 'common' | 'uncommon' | 'rare';

export interface ScoreStep { label: string; chips?: number; mult?: number; xmult?: number; src: 'base' | 'talisman' | 'card' | 'yokai' }
export interface ScoreCtx {
  run: Run;
  match: Match;
  result: MatchResult;
  chips: number;
  mult: number;
  steps: ScoreStep[];
  specials: Partial<Record<Special, number>>;
}

export interface Talisman {
  id: string;
  name: string;
  glyph: string; // 부적에 쓰는 한자
  color: string;
  rarity: Rarity;
  desc: string;
  rules?: (r: ScoreRules) => ScoreRules;
  onScore?: (c: ScoreCtx, self: TalismanState) => void;
  onSpecial?: (kind: Special, run: Run, self: TalismanState) => void;
  onHandLost?: (run: Run, self: TalismanState) => void;
  onFightWin?: (run: Run, self: TalismanState) => void;
  flags?: Partial<Flags>;
}
export interface TalismanState { id: string; counter: number }
export interface Flags {
  shopDiscount: number;
  interestCap: number;
  grip: number; // 뽑기 집게 힘 보너스
  insider: boolean; // 다음 주가 방향 보기
  pump: number; // 보유 주식 상승 보정
  eyes: boolean; // 어둠·안개 무효
  goBakShield: boolean;
}

const add = (c: ScoreCtx, label: string, s: Omit<ScoreStep, 'label' | 'src'>) => {
  if (s.chips) c.chips += s.chips;
  if (s.mult) c.mult += s.mult;
  if (s.xmult) c.mult *= s.xmult;
  c.steps.push({ label, src: 'talisman', ...s });
};
const capturedBy = (c: ScoreCtx) => c.match.captured[0].map(card);

export const TALISMANS: Talisman[] = [
  { id: 'cheongryong', name: '청룡부', glyph: '龍', color: '#3f8f6b', rarity: 'common', desc: '먹은 광 1장마다 배수 +1',
    onScore: (c) => { const n = capturedBy(c).filter((x) => x.kind === 'gwang').length; if (n) add(c, `청룡부 (광 ${n})`, { mult: n }); } },
  { id: 'baekho', name: '백호부', glyph: '虎', color: '#d9d2c0', rarity: 'common', desc: '먹은 열끗 1장마다 점수 +3',
    onScore: (c) => { const n = capturedBy(c).filter((x) => x.kind === 'yeol').length; if (n) add(c, `백호부 (열끗 ${n})`, { chips: n * 3 }); } },
  { id: 'jujak', name: '주작부', glyph: '雀', color: '#c4262e', rarity: 'common', desc: '먹은 띠 1장마다 점수 +3',
    onScore: (c) => { const n = capturedBy(c).filter((x) => x.kind === 'tti').length; if (n) add(c, `주작부 (띠 ${n})`, { chips: n * 3 }); } },
  { id: 'hyeonmu', name: '현무부', glyph: '龜', color: '#2c5d9e', rarity: 'common', desc: '먹은 피 1장마다 점수 +1',
    onScore: (c) => { const n = c.match.score(0).pi; if (n) add(c, `현무부 (피 ${n})`, { chips: n }); } },
  { id: 'godori', name: '고도리부', glyph: '鳥', color: '#d9a441', rarity: 'uncommon', desc: '고도리를 완성하면 배수 ×2',
    onScore: (c) => { if (c.result.score?.lines.some((l) => l.key === 'godori')) add(c, '고도리부', { xmult: 2 }); } },
  { id: 'samdan', name: '삼단부', glyph: '丹', color: '#c4262e', rarity: 'uncommon', desc: '홍단·청단·초단 하나마다 배수 ×1.5',
    onScore: (c) => { const n = c.result.score?.lines.filter((l) => ['hongdan', 'cheongdan', 'chodan'].includes(l.key)).length ?? 0; for (let i = 0; i < n; i++) add(c, '삼단부', { xmult: 1.5 }); } },
  { id: 'bigwang', name: '비광부', glyph: '雨', color: '#5a6a9a', rarity: 'common', desc: '비광이 낀 삼광도 3점. 비광을 먹으면 점수 +8',
    rules: (r) => ({ ...r, rainGwangPenalty: false }),
    onScore: (c) => { if (capturedBy(c).some((x) => x.rain)) add(c, '비광부', { chips: 8 }); } },
  { id: 'pibada', name: '피바다부', glyph: '血', color: '#8f1820', rarity: 'uncommon', desc: '피 8장부터 점수가 난다 (원래 10장)',
    rules: (r) => ({ ...r, piPerPoint: Math.min(r.piPerPoint, 8) }) },
  { id: 'goji', name: '고집부', glyph: '執', color: '#e0703a', rarity: 'common', desc: '고를 부른 횟수마다 배수 +2',
    onScore: (c) => { const g = c.match.goCount[0]; if (g) add(c, `고집부 (${g}고)`, { mult: g * 2 }); } },
  { id: 'mumo', name: '무모부', glyph: '勇', color: '#d9a441', rarity: 'uncommon', desc: '고를 불렀다가 져도 목숨을 1개만 잃는다',
    flags: { goBakShield: true } },
  { id: 'jjok', name: '쪽부', glyph: '吻', color: '#e9a3b4', rarity: 'common', desc: '쪽을 할 때마다 엽전 +2',
    onSpecial: (k, run) => { if (k === '쪽') run.coins += 2; } },
  { id: 'ppeok', name: '뻑부', glyph: '爆', color: '#e0703a', rarity: 'common', desc: '뻑·따닥·뻑먹기 할 때마다 이번 판 점수 +5',
    onSpecial: (k, run) => { if (k === '뻑' || k === '따닥' || k === '뻑먹기' || k === '자뻑') run.handChips += 5; } },
  { id: 'sseul', name: '쓸부', glyph: '掃', color: '#3f8f6b', rarity: 'uncommon', desc: '쓸을 할 때마다 이번 판 배수 +3',
    onSpecial: (k, run) => { if (k === '쓸') run.handMult += 3; } },
  { id: 'heundeul', name: '흔들부', glyph: '震', color: '#6b4a9e', rarity: 'uncommon', desc: '흔들기를 하면 배수 ×1.5 추가',
    onScore: (c) => { for (let i = 0; i < c.match.shakes[0]; i++) add(c, '흔들부', { xmult: 1.5 }); } },
  { id: 'chilseong', name: '칠성부', glyph: '七', color: '#f3d27a', rarity: 'rare', desc: '정확히 7점에서 스톱하면 배수 ×3',
    onScore: (c) => { if (c.result.score?.total === 7 && c.match.goCount[0] === 0) add(c, '칠성부', { xmult: 3 }); } },
  { id: 'eopbo', name: '업보부', glyph: '業', color: '#8f1820', rarity: 'rare', desc: '판을 질 때마다 이 부적 배수 +1 (계속 쌓임)',
    onHandLost: (_r, s) => { s.counter++; },
    onScore: (c, s) => { if (s.counter) add(c, `업보부 (+${s.counter})`, { mult: s.counter }); } },
  { id: 'yeopjeon', name: '엽전부', glyph: '錢', color: '#d9a441', rarity: 'common', desc: '요괴를 이길 때마다 엽전 +3',
    onFightWin: (run) => { run.coins += 3; } },
  { id: 'bokri', name: '복리부', glyph: '利', color: '#d9a441', rarity: 'uncommon', desc: '이자 상한이 5에서 10으로',
    flags: { interestCap: 10 } },
  { id: 'jangsa', name: '장사꾼부', glyph: '商', color: '#3f8f6b', rarity: 'common', desc: '가게 물건이 엽전 1닢 싸다',
    flags: { shopDiscount: 1 } },
  { id: 'jipge', name: '집게부', glyph: '爪', color: '#e9a3b4', rarity: 'common', desc: '도깨비 뽑기 집게 힘이 세진다',
    flags: { grip: 0.35 } },
  { id: 'naebu', name: '내부자부', glyph: '耳', color: '#5a6a9a', rarity: 'uncommon', desc: '엽전 시장에서 다음 주가 방향이 보인다',
    flags: { insider: true } },
  { id: 'jakjeon', name: '작전부', glyph: '謀', color: '#8f1820', rarity: 'rare', desc: '내가 가진 주식이 오를 확률이 높아진다',
    flags: { pump: 0.06 } },
  { id: 'deungbul', name: '등불부', glyph: '燈', color: '#f3d27a', rarity: 'uncommon', desc: '요괴를 이기면 목숨 1개 회복',
    onFightWin: (run) => { run.lanterns = Math.min(run.maxLanterns, run.lanterns + 1); } },
  { id: 'gwisin', name: '귀신눈부', glyph: '眼', color: '#7fe0b0', rarity: 'common', desc: '어둠과 안개에 가려진 패가 보인다',
    flags: { eyes: true } },
  { id: 'geumbak', name: '금박부', glyph: '金', color: '#f3d27a', rarity: 'rare', desc: '금박 패·옥 패 효과가 2배',
    onScore: () => {} },
];

export const talisman = (id: string) => TALISMANS.find((t) => t.id === id)!;

export function flagsOf(run: Run): Flags {
  const f: Flags = { shopDiscount: 0, interestCap: 5, grip: 0, insider: false, pump: 0, eyes: false, goBakShield: false };
  for (const s of run.talismans) {
    const fl = talisman(s.id).flags;
    if (!fl) continue;
    f.shopDiscount += fl.shopDiscount ?? 0;
    f.interestCap = Math.max(f.interestCap, fl.interestCap ?? 0);
    f.grip += fl.grip ?? 0;
    f.insider ||= !!fl.insider;
    f.pump += fl.pump ?? 0;
    f.eyes ||= !!fl.eyes;
    f.goBakShield ||= !!fl.goBakShield;
  }
  return f;
}

// 강화 패 효과
export const ENHANCE_INFO: Record<Exclude<Enhance, null>, { name: string; desc: string }> = {
  gold: { name: '금박', desc: '먹으면 점수 +6' },
  jade: { name: '옥', desc: '먹으면 배수 ×1.5' },
  coin: { name: '엽전', desc: '먹을 때마다 엽전 +2' },
};

export function cardSteps(c: ScoreCtx) {
  const doubled = c.run.talismans.some((t) => t.id === 'geumbak');
  for (const id of c.match.captured[0]) {
    const e = c.run.enh[id];
    if (e === 'gold') { const v = doubled ? 12 : 6; c.chips += v; c.steps.push({ label: `금박 ${card(id).name}`, chips: v, src: 'card' }); }
    if (e === 'jade') { const v = doubled ? 2.25 : 1.5; c.mult *= v; c.steps.push({ label: `옥 ${card(id).name}`, xmult: v, src: 'card' }); }
  }
}
