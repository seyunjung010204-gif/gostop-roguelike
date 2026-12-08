// 요괴 인공지능: 눈앞의 이득 + 상대 족보 막기. 성격(aggression)에 따라 고를 부르는 정도가 다르다.
import { card, type Card } from './cards';
import type { Match, P } from './match';

export interface AiStyle {
  aggression: number; // 0~1, 높을수록 고를 자주 부름
  skill: number; // 0~1, 낮으면 가끔 실수
  peek?: number; // 0~1, 상대 손패를 엿보는 정도 (고수·타짜)
}

function cardValue(c: Card, mine: Card[], theirs: Card[]): number {
  let v = 0;
  const has = (pool: Card[], f: (x: Card) => boolean) => pool.filter(f).length;
  if (c.kind === 'gwang') {
    v = 6 + has(mine, (x) => x.kind === 'gwang') * 2;
    if (c.rain) v -= 2;
  } else if (c.kind === 'yeol') {
    v = 3;
    if (c.bird) v += 2 + has(mine, (x) => x.bird) * 3;
    if (c.bird && has(theirs, (x) => x.bird) >= 2) v += 6; // 고도리 막기
  } else if (c.kind === 'tti') {
    v = 2.5;
    if (c.tti) {
      v += has(mine, (x) => x.tti === c.tti) * 2.5;
      if (has(theirs, (x) => x.tti === c.tti) >= 2) v += 6; // 단 막기
    }
  } else {
    const pi = mine.filter((x) => x.kind === 'pi').reduce((s, x) => s + x.piValue, 0);
    v = c.piValue * (1 + (pi >= 7 ? 1 : 0));
  }
  return v;
}

export function evalPlay(m: Match, p: P, id: number): { score: number; choice?: number } {
  const o: P = p === 0 ? 1 : 0;
  const mine = m.captured[p].map(card), theirs = m.captured[o].map(card);
  const c = card(id);
  const ms = m.sameMonth(id);
  if (ms.length === 0) {
    // 바닥에 버림: 귀한 패일수록 손해, 상대가 먹기 쉬운 패일수록 손해
    return { score: -cardValue(c, theirs, mine) * 0.6 };
  }
  if (ms.length === 3) return { score: ms.reduce((s, x) => s + cardValue(card(x), mine, theirs), cardValue(c, mine, theirs)) + 3 };
  const best = ms.length === 2 ? [...ms].sort((a, b) => cardValue(card(b), mine, theirs) - cardValue(card(a), mine, theirs))[0] : ms[0];
  return { score: cardValue(c, mine, theirs) + cardValue(card(best), mine, theirs), choice: best };
}

export function aiPlay(m: Match, p: P, style: AiStyle) {
  const o: P = p === 0 ? 1 : 0;
  const peeking = (style.peek ?? 0) > 0 && Math.random() < style.peek!;
  const theirMonths = new Set(m.hands[o].map((x) => card(x).month));
  const theirs = m.captured[o].map(card);
  const opts = m.hands[p].map((id) => {
    const e = evalPlay(m, p, id);
    if (peeking) {
      // 상대 손패를 엿본다: 상대가 먹을 수 있는 달은 바닥에 버리지 않고, 상대가 노리는 달은 먼저 걷어 간다
      const mo = card(id).month;
      const ms = m.sameMonth(id);
      if (ms.length === 0 && theirMonths.has(mo)) e.score -= 4 + cardValue(card(id), theirs, []) * 0.8;
      if (ms.length > 0 && theirMonths.has(mo)) e.score += 2.5;
    }
    return { id, ...e };
  });
  opts.sort((a, b) => b.score - a.score);
  let pick = opts[0];
  if (opts.length > 1 && Math.random() > style.skill) pick = opts[1];
  const shake = m.canShake(p, pick.id) && style.aggression > 0.4;
  m.play(p, pick.id, pick.choice, shake);
}

export function aiChooseFlip(m: Match) {
  const p = m.pending!.p;
  const o: P = p === 0 ? 1 : 0;
  const mine = m.captured[p].map(card), theirs = m.captured[o].map(card);
  const best = [...m.pending!.options].sort((a, b) => cardValue(card(b), mine, theirs) - cardValue(card(a), mine, theirs))[0];
  m.chooseFlip(best);
}

export function aiGoStop(m: Match, p: P, style: AiStyle) {
  const o: P = p === 0 ? 1 : 0;
  const oppScore = m.score(o).total;
  const left = m.hands[p].length;
  const risky = oppScore >= 4 || left <= 2;
  // 엿보는 요괴는 상대가 거의 못 낼 때만 고를 부른다
  const smart = (style.peek ?? 0) > 0.3 && oppScore <= 2 && left >= 3;
  if (smart && style.aggression > 0.5) m.go(p);
  else if (!risky && Math.random() < style.aggression) m.go(p);
  else m.stop(p);
}

// 양쪽 모두 AI로 한 판 끝까지 (균형 시험용)
export function autoPlay(m: Match, styles: [AiStyle, AiStyle]) {
  let guard = 0;
  while (m.phase !== 'over' && guard++ < 200) {
    if (m.phase === 'play') aiPlay(m, m.turn, styles[m.turn]);
    else if (m.phase === 'chooseFlip') aiChooseFlip(m);
    else if (m.phase === 'goStop') aiGoStop(m, m.turn, styles[m.turn]);
  }
  return m.result!;
}
