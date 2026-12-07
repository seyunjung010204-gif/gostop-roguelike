import { describe, it, expect } from 'vitest';
import { DECK, card } from '../src/core/cards';
import { scoreCards } from '../src/core/score';
import { Match } from '../src/core/match';
import { Rng } from '../src/core/rng';
import { autoPlay } from '../src/core/ai';

const find = (name: string) => DECK.find((c) => c.name === name)!.id;
const ofMonth = (m: number) => DECK.filter((c) => c.month === m).map((c) => c.id);

describe('덱', () => {
  it('48장, 광 5 · 열끗 9 · 띠 10 · 피 24(쌍피 포함)', () => {
    expect(DECK.length).toBe(48);
    const n = (k: string) => DECK.filter((c) => c.kind === k).length;
    expect([n('gwang'), n('yeol'), n('tti'), n('pi')]).toEqual([5, 9, 10, 24]);
    expect(DECK.filter((c) => c.bird).length).toBe(3);
    expect(DECK.filter((c) => c.piValue === 2).length).toBe(2);
  });
});

describe('족보', () => {
  it('삼광 3점, 비 포함 삼광 2점, 오광 15점', () => {
    expect(scoreCards([find('송학 광'), find('벚꽃 광'), find('공산 광')]).total).toBe(3);
    expect(scoreCards([find('송학 광'), find('벚꽃 광'), find('비 광')]).total).toBe(2);
    expect(scoreCards(DECK.filter((c) => c.kind === 'gwang').map((c) => c.id)).total).toBe(15);
  });
  it('고도리 5점, 홍단 3점', () => {
    expect(scoreCards(DECK.filter((c) => c.bird).map((c) => c.id)).total).toBe(5);
    expect(scoreCards(DECK.filter((c) => c.tti === 'hong').map((c) => c.id)).total).toBe(3);
  });
  it('피 10장 1점, 쌍피는 2장', () => {
    const pis = DECK.filter((c) => c.kind === 'pi' && c.piValue === 1).map((c) => c.id);
    expect(scoreCards(pis.slice(0, 9)).total).toBe(0);
    expect(scoreCards(pis.slice(0, 10)).total).toBe(1);
    expect(scoreCards([...pis.slice(0, 8), find('오동 쌍피')]).total).toBe(1);
  });
  it('국진은 피가 유리하면 쌍피로 계산', () => {
    const pis = DECK.filter((c) => c.kind === 'pi' && c.piValue === 1).map((c) => c.id);
    const r = scoreCards([...pis.slice(0, 8), find('국진 술잔')]);
    expect(r.total).toBe(1);
    expect(r.gukjinAsPi).toBe(true);
  });
});

// 원하는 배치로 판을 세팅
function rig(hand0: number[], field: number[], pile: number[], hand1: number[] = []) {
  const m = new Match(new Rng(1));
  m.hands = [hand0, hand1.length ? hand1 : DECK.map((c) => c.id).filter((id) => ![...hand0, ...field, ...pile].includes(id)).slice(0, 10)];
  m.field = field;
  m.pile = pile;
  m.captured = [[], []];
  m.events = [];
  m.turn = 0;
  return m;
}

describe('특수 상황', () => {
  it('쪽: 바닥에 없는 월을 내고 같은 월을 뒤집으면 둘 다 먹고 피를 뺏는다', () => {
    const [a, b] = ofMonth(3);
    const m = rig([a], [ofMonth(1)[2]], [b]);
    m.captured[1] = [ofMonth(5)[2]];
    m.play(0, a);
    expect(m.captured[0]).toEqual(expect.arrayContaining([a, b, ofMonth(5)[2]]));
    expect(m.events.some((e) => e.t === 'special' && e.kind === '쪽')).toBe(true);
  });
  it('뻑: 하나 먹으려다 같은 월이 뒤집히면 셋 다 바닥에 남는다', () => {
    const [a, b, c] = ofMonth(4);
    const m = rig([a], [b], [c]);
    m.play(0, a);
    expect(m.field).toEqual(expect.arrayContaining([a, b, c]));
    expect(m.captured[0]).toEqual([]);
    expect(m.ppeokOwner.get(4)).toBe(0);
  });
  it('뻑 무더기를 남이 먹으면 뻑먹기, 피 1장', () => {
    const [a, b, c, d] = ofMonth(4);
    const m = rig([ofMonth(9)[2]], [a, b, c], [ofMonth(10)[3]], [d, ...ofMonth(11).slice(1)]);
    m.ppeokOwner.set(4, 0);
    m.captured[0] = [ofMonth(6)[2]];
    m.turn = 1;
    m.play(1, d);
    expect(m.captured[1]).toEqual(expect.arrayContaining([a, b, c, d, ofMonth(6)[2]]));
  });
  it('따닥: 바닥 같은 월 2장에 내고 같은 월을 뒤집으면 4장 모두', () => {
    const [a, b, c, d] = ofMonth(6);
    const m = rig([a], [b, c], [d]);
    m.play(0, a, b);
    expect(m.captured[0]).toEqual(expect.arrayContaining([a, b, c, d]));
    expect(m.events.some((e) => e.t === 'special' && e.kind === '따닥')).toBe(true);
  });
  it('뒤집은 패가 바닥 2장과 맞으면 고르기를 기다린다', () => {
    const [x] = ofMonth(1);
    const [a, b, c] = ofMonth(7);
    const m = rig([x], [a, b], [c, ofMonth(8)[3]]);
    m.play(0, x);
    expect(m.phase).toBe('chooseFlip');
    m.chooseFlip(b);
    expect(m.captured[0]).toEqual(expect.arrayContaining([c, b]));
    expect(m.field).toContain(a);
  });
  it('쓸: 바닥을 비우면 피를 뺏는다', () => {
    const [a, b] = ofMonth(2);
    const m = rig([a], [b], [ofMonth(5)[0], ofMonth(5)[1]]);
    m.field = [b];
    m.pile = [ofMonth(5)[0], ofMonth(9)[3]];
    m.field.push(ofMonth(5)[1]);
    m.captured[1] = [ofMonth(12)[3]];
    m.play(0, a);
    expect(m.field.length).toBe(0);
    expect(m.events.some((e) => e.t === 'special' && e.kind === '쓸')).toBe(true);
    expect(m.captured[0]).toContain(ofMonth(12)[3]);
  });
});

describe('고/스톱과 배수', () => {
  it('7점 이상이면 고/스톱을 묻고, 스톱하면 점수 계산', () => {
    const gw = DECK.filter((c) => c.kind === 'gwang' && !c.rain).map((c) => c.id);
    const m = rig([ofMonth(5)[0], ofMonth(6)[0]], [ofMonth(5)[1]], [ofMonth(9)[3], ofMonth(10)[3]]);
    m.captured[0] = [...gw]; // 사광 4점
    m.captured[0].push(...DECK.filter((c) => c.tti === 'cho').map((c) => c.id).filter((id) => card(id).month !== 5)); // 초단 2장
    m.captured[0].push(DECK.find((c) => c.name === '난초 초단')!.id);
    m.field = [ofMonth(5)[3]];
    m.play(0, ofMonth(5)[0]);
    expect(m.phase).toBe('goStop');
    m.stop(0);
    expect(m.result!.winner).toBe(0);
    expect(m.result!.points).toBeGreaterThanOrEqual(7);
  });
});

describe('자동 대전', () => {
  it('1000판이 오류 없이 끝나고 48장이 보존된다', () => {
    let wins = [0, 0, 0];
    for (let s = 1; s <= 1000; s++) {
      const m = new Match(new Rng(s), { starter: (s % 2) as 0 | 1 });
      const r = autoPlay(m, [{ aggression: 0.5, skill: 0.9 }, { aggression: 0.5, skill: 0.9 }]);
      const all = [...m.hands[0], ...m.hands[1], ...m.field, ...m.pile, ...m.captured[0], ...m.captured[1]];
      expect(new Set(all).size).toBe(48);
      wins[r.winner === null ? 2 : r.winner]++;
    }
    // 같은 실력이면 승률이 비슷해야 한다
    expect(Math.abs(wins[0] - wins[1])).toBeLessThan(150);
  });
});
