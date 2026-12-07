// 맞고(2인 고스톱) 한 판 진행 엔진. 화면과 분리되어 있어 테스트·자동 대전에 그대로 쓴다.
// 0 = 플레이어, 1 = 요괴
import { card } from './cards';
import { Rng } from './rng';
import { scoreCards, DEFAULT_RULES, type ScoreResult, type ScoreRules } from './score';

export type P = 0 | 1;
export type Special = '쪽' | '뻑' | '따닥' | '쓸' | '뻑먹기' | '자뻑' | '흔들기';

export type MatchEvent =
  | { t: 'deal' }
  | { t: 'play'; p: P; card: number }
  | { t: 'flip'; p: P; card: number }
  | { t: 'place'; card: number } // 바닥에 놓임
  | { t: 'capture'; p: P; cards: number[] }
  | { t: 'steal'; from: P; to: P; card: number }
  | { t: 'special'; p: P; kind: Special }
  | { t: 'go'; p: P; n: number; score: number }
  | { t: 'stop'; p: P }
  | { t: 'end'; result: MatchResult };

export interface MatchResult {
  winner: P | null; // null = 나가리
  base: number; // 족보 점수 + 고 보너스
  mult: number;
  multLabels: string[];
  points: number; // base * mult
  score: ScoreResult | null;
}

export interface MatchOptions {
  winScore: number; // 맞고 7점
  winScores?: [number, number]; // 플레이어별로 다를 때 (요괴 능력)
  rules: ScoreRules;
  starter: P;
  // 요괴 특수 능력 등에서 덱을 조작할 때 쓰는 훅
  dealHook?: (m: Match) => void;
}

type Phase = 'play' | 'chooseFlip' | 'goStop' | 'over';

interface Pending {
  p: P;
  played: number;
  playedMatches: number[]; // 낸 패와 같은 월이었던 바닥 패
  pairedWith: number | null; // 낸 패가 짝지은 바닥 패
  placed: boolean; // 낸 패가 바닥에 그냥 놓였는가
  flipped: number;
  options: number[]; // 뒤집은 패가 고를 수 있는 바닥 패 2장
}

export class Match {
  hands: [number[], number[]] = [[], []];
  field: number[] = [];
  pile: number[] = [];
  captured: [number[], number[]] = [[], []];
  goCount: [number, number] = [0, 0];
  goScore: [number, number] = [0, 0]; // 마지막 고 때 점수
  shakes: [number, number] = [0, 0];
  ppeokOwner = new Map<number, P>(); // 월 → 뻑 낸 사람
  turn: P;
  phase: Phase = 'play';
  events: MatchEvent[] = [];
  result: MatchResult | null = null;
  pending: Pending | null = null;
  turnsPlayed = 0;
  opts: MatchOptions;

  constructor(public rng: Rng, opts: Partial<MatchOptions> = {}) {
    this.opts = { winScore: 7, rules: DEFAULT_RULES, starter: 0, ...opts };
    this.turn = this.opts.starter;
    this.deal();
  }

  private deal() {
    for (let tries = 0; tries < 100; tries++) {
      const d = this.rng.shuffle([...Array(48).keys()]);
      this.hands = [d.slice(0, 10), d.slice(10, 20)];
      this.field = d.slice(20, 28);
      this.pile = d.slice(28);
      // 바닥이나 손에 같은 월 4장(총통)이면 다시 섞는다
      const four = (a: number[]) => [...Array(13).keys()].some((m) => a.filter((id) => card(id).month === m).length === 4);
      if (!four(this.field) && !four(this.hands[0]) && !four(this.hands[1])) break;
    }
    this.opts.dealHook?.(this);
    this.events.push({ t: 'deal' });
  }

  sameMonth(id: number, pool = this.field) {
    const m = card(id).month;
    return pool.filter((x) => card(x).month === m);
  }

  score(p: P): ScoreResult {
    return scoreCards(this.captured[p], this.opts.rules);
  }

  // 흔들기 가능: 손에 같은 월 3장이 있고 바닥에 그 월이 없을 때 (첫 번째로 낼 때 선언)
  canShake(p: P, id: number) {
    return this.hands[p].filter((x) => card(x).month === card(id).month).length === 3 && this.sameMonth(id).length === 0;
  }

  // 낸 패가 바닥 2장과 맞을 때 어느 쪽을 먹을지 골라야 한다
  needsChoice(id: number) {
    const ms = this.sameMonth(id);
    return ms.length === 2 ? ms : null;
  }

  // 패 내기. choice: 바닥에 같은 월 2장이면 먹을 패. shake: 흔들기 선언
  play(p: P, id: number, choice?: number, shake = false) {
    if (this.phase !== 'play' || this.turn !== p) throw new Error('지금은 낼 수 없음');
    const hi = this.hands[p].indexOf(id);
    if (hi < 0) throw new Error('손에 없는 패');
    if (shake && this.canShake(p, id)) {
      this.shakes[p]++;
      this.events.push({ t: 'special', p, kind: '흔들기' });
    }
    this.hands[p].splice(hi, 1);
    this.events.push({ t: 'play', p, card: id });

    const matches = this.sameMonth(id);
    const pend: Pending = { p, played: id, playedMatches: matches, pairedWith: null, placed: false, flipped: -1, options: [] };
    const captures: number[] = [];
    let steal = 0;

    if (matches.length === 0) {
      this.field.push(id);
      pend.placed = true;
      this.events.push({ t: 'place', card: id });
    } else if (matches.length === 1) {
      pend.pairedWith = matches[0];
    } else if (matches.length === 2) {
      const c = choice !== undefined && matches.includes(choice) ? choice : this.bestOf(matches);
      pend.pairedWith = c;
    } else {
      // 뻑 무더기(3장)를 먹음
      captures.push(id, ...matches);
      this.removeField(matches);
      const owner = this.ppeokOwner.get(card(id).month);
      this.events.push({ t: 'special', p, kind: owner === p ? '자뻑' : '뻑먹기' });
      steal += owner === p ? 2 : 1;
      this.ppeokOwner.delete(card(id).month);
    }

    // 뒤집기
    const flipped = this.pile.shift();
    if (flipped === undefined) {
      this.finishCapture(p, captures, steal, pend);
      return;
    }
    pend.flipped = flipped;
    this.events.push({ t: 'flip', p, card: flipped });
    const fm = card(flipped).month;
    const playedMonth = card(id).month;

    if (fm === playedMonth && captures.length === 0) {
      if (pend.placed) {
        // 쪽: 놓은 패를 뒤집은 패로 바로 먹음
        this.removeField([id]);
        captures.push(id, flipped);
        steal += 1;
        this.events.push({ t: 'special', p, kind: '쪽' });
      } else if (matches.length === 1) {
        // 뻑: 셋 다 바닥에 남음
        this.field.push(id, flipped);
        this.ppeokOwner.set(fm, p);
        this.events.push({ t: 'place', card: id }, { t: 'place', card: flipped }, { t: 'special', p, kind: '뻑' });
        pend.pairedWith = null;
      } else if (matches.length === 2) {
        // 따닥: 넷 다 먹음
        captures.push(id, flipped, ...matches);
        this.removeField(matches);
        steal += 1;
        this.events.push({ t: 'special', p, kind: '따닥' });
        pend.pairedWith = null;
      }
      this.finishCapture(p, captures, steal, pend);
      return;
    }

    // 낸 패 짝 확정
    if (pend.pairedWith !== null) {
      captures.push(id, pend.pairedWith);
      this.removeField([pend.pairedWith]);
    }
    // 뒤집은 패 처리
    const fms = this.sameMonth(flipped);
    if (fms.length === 0) {
      this.field.push(flipped);
      this.events.push({ t: 'place', card: flipped });
    } else if (fms.length === 1) {
      captures.push(flipped, fms[0]);
      this.removeField(fms);
    } else if (fms.length === 2) {
      // 고를 것이 있으면 멈춘다
      pend.options = fms;
      this.pending = pend;
      this.pendingCaptures = captures;
      this.pendingSteal = steal;
      this.phase = 'chooseFlip';
      return;
    } else {
      captures.push(flipped, ...fms);
      this.removeField(fms);
      const owner = this.ppeokOwner.get(fm);
      this.events.push({ t: 'special', p, kind: owner === p ? '자뻑' : '뻑먹기' });
      steal += owner === p ? 2 : 1;
      this.ppeokOwner.delete(fm);
    }
    this.finishCapture(p, captures, steal, pend);
  }

  private pendingCaptures: number[] = [];
  private pendingSteal = 0;

  chooseFlip(choice: number) {
    if (this.phase !== 'chooseFlip' || !this.pending) throw new Error('고를 것이 없음');
    const pend = this.pending;
    const c = pend.options.includes(choice) ? choice : pend.options[0];
    const caps = [...this.pendingCaptures, pend.flipped, c];
    this.removeField([c]);
    this.pending = null;
    this.phase = 'play';
    this.finishCapture(pend.p, caps, this.pendingSteal, pend);
  }

  private finishCapture(p: P, captures: number[], steal: number, _pend: Pending) {
    if (captures.length) {
      this.captured[p].push(...captures);
      this.events.push({ t: 'capture', p, cards: captures });
    }
    // 쓸: 바닥을 싹 쓸면 피 한 장 (마지막 턴 제외)
    if (this.field.length === 0 && captures.length && this.pile.length > 0) {
      steal += 1;
      this.events.push({ t: 'special', p, kind: '쓸' });
    }
    for (let i = 0; i < steal; i++) this.stealPi(p);
    this.turnsPlayed++;
    this.afterTurn(p);
  }

  private stealPi(to: P) {
    const from: P = to === 0 ? 1 : 0;
    const pis = this.captured[from].filter((id) => card(id).kind === 'pi').sort((a, b) => card(a).piValue - card(b).piValue);
    const id = pis[0];
    if (id === undefined) return;
    this.captured[from].splice(this.captured[from].indexOf(id), 1);
    this.captured[to].push(id);
    this.events.push({ t: 'steal', from, to, card: id });
  }

  private removeField(ids: number[]) {
    this.field = this.field.filter((x) => !ids.includes(x));
  }

  private afterTurn(p: P) {
    const s = this.score(p).total;
    const need = this.opts.winScores ? this.opts.winScores[p] : this.opts.winScore;
    if (s >= need && s > this.goScore[p]) {
      if (this.hands[p].length === 0) {
        this.stop(p); // 마지막 패면 자동 스톱
        return;
      }
      this.phase = 'goStop';
      this.turn = p;
      return;
    }
    this.nextTurn(p);
  }

  private nextTurn(p: P) {
    const o: P = p === 0 ? 1 : 0;
    if (this.hands[0].length === 0 && this.hands[1].length === 0) {
      this.end(null);
      return;
    }
    this.turn = this.hands[o].length ? o : p;
    this.phase = 'play';
  }

  go(p: P) {
    if (this.phase !== 'goStop' || this.turn !== p) throw new Error('고 불가');
    this.goCount[p]++;
    this.goScore[p] = this.score(p).total;
    this.events.push({ t: 'go', p, n: this.goCount[p], score: this.goScore[p] });
    this.nextTurn(p);
  }

  stop(p: P) {
    this.events.push({ t: 'stop', p });
    this.end(p);
  }

  private end(winner: P | null) {
    this.phase = 'over';
    if (winner === null) {
      this.result = { winner: null, base: 0, mult: 1, multLabels: [], points: 0, score: null };
    } else {
      const loser: P = winner === 0 ? 1 : 0;
      const sc = this.score(winner);
      const lsc = this.score(loser);
      const g = this.goCount[winner];
      let base = sc.total;
      const multLabels: string[] = [];
      let mult = 1;
      if (g === 1) base += 1;
      if (g === 2) base += 2;
      if (g >= 3) { base += 2; mult *= 2 ** (g - 2); multLabels.push(`${g}고 ×${2 ** (g - 2)}`); }
      if (sc.lines.some((l) => l.key === 'pi') && lsc.pi <= 7) { mult *= 2; multLabels.push('피박 ×2'); }
      if (sc.gwang >= 3 && lsc.gwang === 0) { mult *= 2; multLabels.push('광박 ×2'); }
      if (sc.yeol >= 7) { mult *= 2; multLabels.push('멍박 ×2'); }
      if (this.goCount[loser] > 0) { mult *= 2; multLabels.push('고박 ×2'); }
      for (let i = 0; i < this.shakes[winner]; i++) { mult *= 2; multLabels.push('흔들기 ×2'); }
      this.result = { winner, base, mult, multLabels, points: base * mult, score: sc };
    }
    this.events.push({ t: 'end', result: this.result });
  }

  // 같은 월 2장 중 가치가 높은 쪽 (자동 선택용)
  bestOf(ids: number[]) {
    const v = (id: number) => ({ gwang: 4, yeol: 3, tti: 2, pi: 1 })[card(id).kind] + card(id).piValue * 0.5;
    return [...ids].sort((a, b) => v(b) - v(a))[0];
  }
}
