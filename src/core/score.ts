// 맞고 족보 점수 계산
import { card, type Card } from './cards';

export interface ScoreLine { key: string; label: string; points: number }
export interface ScoreResult {
  total: number;
  lines: ScoreLine[];
  gwang: number; // 광 장수
  yeol: number;
  tti: number;
  pi: number; // 피 장수 (쌍피 2로 계산)
  gukjinAsPi: boolean;
}

export interface ScoreRules {
  rainGwangPenalty: boolean; // 비광 포함 3광은 2점
  piPerPoint: number; // 피 몇 장부터 1점 (기본 10)
}
export const DEFAULT_RULES: ScoreRules = { rainGwangPenalty: true, piPerPoint: 10 };

function scoreWith(cards: Card[], gukjinAsPi: boolean, r: ScoreRules): ScoreResult {
  const lines: ScoreLine[] = [];
  const gw = cards.filter((c) => c.kind === 'gwang');
  const yeol = cards.filter((c) => c.kind === 'yeol' && !(c.gukjin && gukjinAsPi));
  const tti = cards.filter((c) => c.kind === 'tti');
  let pi = cards.filter((c) => c.kind === 'pi').reduce((s, c) => s + c.piValue, 0);
  if (gukjinAsPi && cards.some((c) => c.gukjin)) pi += 2;

  // 광
  const g = gw.length;
  if (g === 5) lines.push({ key: 'ogwang', label: '오광', points: 15 });
  else if (g === 4) lines.push({ key: 'sagwang', label: '사광', points: 4 });
  else if (g === 3) {
    const rain = gw.some((c) => c.rain);
    lines.push(rain && r.rainGwangPenalty ? { key: 'bisamgwang', label: '비삼광', points: 2 } : { key: 'samgwang', label: '삼광', points: 3 });
  }
  // 열끗
  if (yeol.filter((c) => c.bird).length === 3) lines.push({ key: 'godori', label: '고도리', points: 5 });
  if (yeol.length >= 5) lines.push({ key: 'yeol', label: `열끗 ${yeol.length}장`, points: yeol.length - 4 });
  // 띠
  const set = (s: string) => tti.filter((c) => c.tti === s).length === 3;
  if (set('hong')) lines.push({ key: 'hongdan', label: '홍단', points: 3 });
  if (set('cheong')) lines.push({ key: 'cheongdan', label: '청단', points: 3 });
  if (set('cho')) lines.push({ key: 'chodan', label: '초단', points: 3 });
  if (tti.length >= 5) lines.push({ key: 'tti', label: `띠 ${tti.length}장`, points: tti.length - 4 });
  // 피
  if (pi >= r.piPerPoint) lines.push({ key: 'pi', label: `피 ${pi}장`, points: pi - r.piPerPoint + 1 });

  return { total: lines.reduce((s, l) => s + l.points, 0), lines, gwang: g, yeol: yeol.length, tti: tti.length, pi, gukjinAsPi };
}

// 국진은 열끗·쌍피 중 점수가 높은 쪽으로 자동 선택
export function scoreCards(ids: number[], r: ScoreRules = DEFAULT_RULES): ScoreResult {
  const cards = ids.map(card);
  const a = scoreWith(cards, false, r);
  if (!cards.some((c) => c.gukjin)) return a;
  const b = scoreWith(cards, true, r);
  return b.total > a.total ? b : a;
}
