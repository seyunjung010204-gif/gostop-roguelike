// 한 번의 도전(런) 전체 상태: 목숨, 엽전, 부적, 강화 패, 주식, 진행 막
import { card, DECK, type Enhance } from './cards';
import { Match, type MatchEvent, type P } from './match';
import { Rng } from './rng';
import { DEFAULT_RULES, type ScoreRules } from './score';
import { TALISMANS, talisman, flagsOf, cardSteps, type TalismanState, type ScoreCtx, type ScoreStep, type Rarity } from './talismans';
import { YOKAI, type Yokai } from './yokai';
import { newMarket, rollRumors, tick, type Company } from './market';
import { evalPlay } from './ai';

export interface Fight { yokai: Yokai; hp: number; maxHp: number; hands: number }

export type HandOutcome =
  | { type: 'win'; damage: number; chips: number; mult: number; steps: ScoreStep[]; killed: boolean }
  | { type: 'lose'; lost: number; points: number; reasons: string[] }
  | { type: 'nagari' };

export type ConsumableId = 'candle' | 'inju' | 'okgaru' | 'coinmark';
export const CONSUMABLES: Record<ConsumableId, { name: string; desc: string; price: number; glyph: string; color: string }> = {
  candle: { name: '초 한 자루', desc: '목숨(등불) 1개 회복', price: 3, glyph: '燭', color: '#f3d27a' },
  inju: { name: '금박 인주', desc: '고른 패 하나를 금박 패로 (먹으면 점수 +6)', price: 4, glyph: '金', color: '#d9a441' },
  okgaru: { name: '옥가루', desc: '고른 패 하나를 옥 패로 (먹으면 배수 ×1.5)', price: 5, glyph: '玉', color: '#3f8f6b' },
  coinmark: { name: '엽전 도장', desc: '고른 패 하나를 엽전 패로 (먹을 때마다 엽전 +2)', price: 3, glyph: '錢', color: '#b07a2a' },
};

export type Prize =
  | { kind: 'talisman'; id: string; size: number }
  | { kind: 'consumable'; id: ConsumableId; size: number }
  | { kind: 'coins'; amount: number; size: number }
  | { kind: 'dud'; size: number };

export interface ShopState { talismans: (string | null)[]; consumables: (ConsumableId | null)[]; rerollCost: number }

export interface Firework { x: number; y: number; radius: number; value: number; color: string; label: string; size: 'big' | 'mid' | 'small' }

export class Run {
  rng: Rng;
  act = 0;
  stage = 0;
  lanterns = 4;
  maxLanterns = 4;
  coins = 4;
  talismans: TalismanState[] = [];
  maxTalismans = 5;
  enh: Record<number, Enhance> = {};
  shares: Record<string, number> = {};
  market: Company[] = newMarket();
  fight: Fight | null = null;
  match: Match | null = null;
  handChips = 0;
  handMult = 0;
  nagariMult = 1;
  hiddenField: number[] = [];
  hiddenHand: number[] = [];
  shop: ShopState | null = null;
  prizes: Prize[] = [];
  stats = { wins: 0, handsWon: 0, handsLost: 0, maxDamage: 0, sets: 0, gos: 0, specials: 0, coinsEarned: 0 };
  log: string[] = [];
  private evIndex = 0;

  constructor(seed?: number) {
    this.rng = new Rng(seed);
    rollRumors(this.market, this.rng);
  }

  get yokai(): Yokai { return YOKAI[this.act][this.stage]; }
  get flags() { return flagsOf(this.activeRun()); }
  get finished() { return this.act >= 3; }

  // 봉인당한 부적을 뺀 상태
  private activeRun(): Run {
    if (this.fight?.yokai.abilities.includes('seal') && this.talismans.length) {
      return { ...this, talismans: this.talismans.slice(0, -1) } as Run;
    }
    return this;
  }
  isSealed(i: number) { return !!this.fight?.yokai.abilities.includes('seal') && i === this.talismans.length - 1; }
  activeTalismans() { return this.activeRun().talismans; }

  rules(): ScoreRules {
    let r = { ...DEFAULT_RULES };
    for (const t of this.activeTalismans()) r = talisman(t.id).rules?.(r) ?? r;
    return r;
  }

  startFight() {
    const y = this.yokai;
    this.fight = { yokai: y, hp: y.hp, maxHp: y.hp, hands: 0 };
    this.nagariMult = 1;
  }

  startHand(): Match {
    const f = this.fight!;
    const y = f.yokai;
    const ab = y.abilities;
    const m = new Match(this.rng, {
      rules: this.rules(),
      starter: (f.hands % 2) as P,
      winScores: [ab.includes('tough') ? 8 : 7, 7],
      dealHook: (mm) => {
        if (ab.includes('thief')) {
          // 요괴가 피 1장을 먼저 가져감 (뒷패에서)
          for (let k = 0; k < 1; k++) {
            const i = mm.pile.findIndex((id) => card(id).kind === 'pi');
            if (i >= 0) mm.captured[1].push(...mm.pile.splice(i, 1));
          }
          // 뒷패가 줄었으니 바닥에서 보충하지 않고 그대로 (요괴의 이점)
        }
        if (ab.includes('swap')) {
          // 플레이어 손패 중 가장 좋은 패와 요괴 손패 중 가장 나쁜 패를 맞바꿈
          const val = (id: number) => ({ gwang: 5, yeol: 3, tti: 2, pi: 1 })[card(id).kind] + (card(id).bird ? 2 : 0);
          const best = [...mm.hands[0]].sort((a, b) => val(b) - val(a))[0];
          const worst = [...mm.hands[1]].sort((a, b) => val(a) - val(b))[0];
          mm.hands[0][mm.hands[0].indexOf(best)] = worst;
          mm.hands[1][mm.hands[1].indexOf(worst)] = best;
          this.log.push(`${y.name}이(가) ${card(best).name}을(를) 훔쳐 갔다`);
        }
      },
    });
    const eyes = this.flags.eyes;
    this.hiddenField = ab.includes('darkness') && !eyes ? this.rng.shuffle([...m.field]).slice(0, 2) : [];
    this.hiddenHand = ab.includes('fog') && !eyes ? this.rng.shuffle([...m.hands[0]]).slice(0, 3) : [];
    this.match = m;
    this.handChips = 0;
    this.handMult = 0;
    this.evIndex = 0;
    return m;
  }

  // 판 진행 중 새 사건 처리 (부적 발동, 엽전 패)
  processEvents(): MatchEvent[] {
    const m = this.match!;
    const evs = m.events.slice(this.evIndex);
    this.evIndex = m.events.length;
    for (const e of evs) {
      if (e.t === 'special' && e.p === 0) {
        this.stats.specials++;
        for (const t of this.activeTalismans()) talisman(t.id).onSpecial?.(e.kind, this, t);
      }
      if (e.t === 'capture' && e.p === 0) {
        for (const id of e.cards) if (this.enh[id] === 'coin') { this.coins += 2; this.stats.coinsEarned += 2; }
      }
      if (e.t === 'capture') {
        this.hiddenField = this.hiddenField.filter((id) => !e.cards.includes(id));
      }
      if (e.t === 'play' && e.p === 0) this.hiddenHand = this.hiddenHand.filter((id) => id !== e.card);
      if (e.t === 'go' && e.p === 0) this.stats.gos++;
    }
    return evs;
  }

  finishHand(): HandOutcome {
    const m = this.match!;
    const r = m.result!;
    const f = this.fight!;
    f.hands++;
    let out: HandOutcome;
    if (r.winner === null) {
      this.nagariMult *= 2;
      out = { type: 'nagari' };
    } else if (r.winner === 0) {
      const ctx: ScoreCtx = { run: this, match: m, result: r, chips: 0, mult: 1, steps: [], specials: {} };
      for (const l of r.score!.lines) { ctx.chips += l.points; ctx.steps.push({ label: l.label, chips: l.points, src: 'base' }); }
      const goBonus = r.base - r.score!.total;
      if (goBonus) { ctx.chips += goBonus; ctx.steps.push({ label: `${m.goCount[0]}고`, chips: goBonus, src: 'base' }); }
      for (const lab of r.multLabels) {
        const x = Number(lab.split('×')[1]);
        ctx.mult *= x;
        ctx.steps.push({ label: lab.split(' ')[0], xmult: x, src: 'base' });
      }
      if (this.nagariMult > 1) { ctx.mult *= this.nagariMult; ctx.steps.push({ label: '나가리', xmult: this.nagariMult, src: 'base' }); }
      if (this.handChips) { ctx.chips += this.handChips; ctx.steps.push({ label: '판 중 부적', chips: this.handChips, src: 'talisman' }); }
      if (this.handMult) { ctx.mult += this.handMult; ctx.steps.push({ label: '판 중 부적', mult: this.handMult, src: 'talisman' }); }
      for (const t of this.activeTalismans()) talisman(t.id).onScore?.(ctx, t);
      cardSteps(ctx);
      const damage = Math.max(1, Math.round(ctx.chips * ctx.mult));
      f.hp = Math.max(0, f.hp - damage);
      this.nagariMult = 1;
      this.stats.handsWon++;
      this.stats.maxDamage = Math.max(this.stats.maxDamage, damage);
      this.stats.sets += r.score!.lines.filter((l) => ['godori', 'hongdan', 'cheongdan', 'chodan', 'samgwang', 'sagwang', 'ogwang', 'bisamgwang'].includes(l.key)).length;
      out = { type: 'win', damage, chips: ctx.chips, mult: ctx.mult, steps: ctx.steps, killed: f.hp <= 0 };
    } else {
      let lost = 1;
      const reasons = ['요괴의 승리'];
      if (m.goCount[0] > 0) {
        if (!this.flags.goBakShield) { lost++; reasons.push('고박'); }
        if (f.yokai.abilities.includes('drown')) { lost++; reasons.push('물귀신'); }
      }
      if (r.points >= 30) { lost++; reasons.push('큰 패배 (30점 이상)'); }
      this.lanterns = Math.max(0, this.lanterns - lost);
      this.nagariMult = 1;
      this.stats.handsLost++;
      for (const t of this.activeTalismans()) talisman(t.id).onHandLost?.(this, t);
      out = { type: 'lose', lost, points: r.points, reasons };
    }
    tick(this.market, this.rng, this.shares, this.flags.pump);
    this.match = null;
    return out;
  }

  get dead() { return this.lanterns <= 0; }

  // 요괴를 쓰러뜨림 → 보상
  winFight(): { reward: number; interest: number; lines: string[] } {
    const y = this.fight!.yokai;
    const reward = 3 + y.tier * 2 + this.act;
    const lines = [`${y.name} 퇴치 +${reward}`];
    const bonus = this.lanterns;
    lines.push(`남은 등불 +${bonus}`);
    const before = this.coins;
    for (const t of this.activeTalismans()) talisman(t.id).onFightWin?.(this, t);
    if (this.coins > before) lines.push(`부적 +${this.coins - before}`);
    const interest = Math.min(Math.floor((this.coins + reward + bonus) / 5), this.flags.interestCap);
    lines.push(`이자 +${interest}`);
    this.coins += reward + bonus + interest;
    this.stats.coinsEarned += reward + bonus + interest;
    this.stats.wins++;
    this.fight = null;
    this.stage++;
    if (this.stage >= 3) { this.stage = 0; this.act++; this.lanterns = this.maxLanterns; lines.push('막을 넘어 등불이 모두 다시 켜졌다'); }
    if (!this.finished) this.enterMarketplace();
    return { reward: reward + bonus, interest, lines };
  }

  // ── 장터 ──
  enterMarketplace() {
    this.shop = { talismans: this.rollTalismans(3), consumables: this.rollConsumables(2), rerollCost: 2 };
    this.prizes = this.rollPrizes();
    rollRumors(this.market, this.rng);
  }

  private rarityRoll(): Rarity {
    const x = this.rng.next();
    return x < 0.62 ? 'common' : x < 0.9 ? 'uncommon' : 'rare';
  }

  rollTalismans(n: number): string[] {
    const owned = new Set(this.talismans.map((t) => t.id));
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      const r = this.rarityRoll();
      const pool = TALISMANS.filter((t) => !owned.has(t.id) && !out.includes(t.id) && t.rarity === r);
      const any = TALISMANS.filter((t) => !owned.has(t.id) && !out.includes(t.id));
      const pick = pool.length ? this.rng.pick(pool) : any.length ? this.rng.pick(any) : null;
      if (pick) out.push(pick.id);
    }
    return out;
  }

  rollConsumables(n: number): ConsumableId[] {
    const ids = Object.keys(CONSUMABLES) as ConsumableId[];
    return Array.from({ length: n }, () => this.rng.pick(ids));
  }

  talismanPrice(id: string) {
    const base = { common: 5, uncommon: 7, rare: 9 }[talisman(id).rarity];
    return Math.max(1, base - this.flags.shopDiscount);
  }
  consumablePrice(id: ConsumableId) { return Math.max(1, CONSUMABLES[id].price - this.flags.shopDiscount); }
  sellPrice(id: string) { return Math.floor(this.talismanPrice(id) / 2); }

  buyTalisman(slot: number): boolean {
    const id = this.shop?.talismans[slot];
    if (!id || this.talismans.length >= this.maxTalismans) return false;
    const price = this.talismanPrice(id);
    if (this.coins < price) return false;
    this.coins -= price;
    this.talismans.push({ id, counter: 0 });
    this.shop!.talismans[slot] = null;
    return true;
  }

  sellTalisman(i: number) {
    const t = this.talismans[i];
    if (!t) return;
    this.coins += this.sellPrice(t.id);
    this.talismans.splice(i, 1);
  }

  buyConsumable(slot: number): ConsumableId | null {
    const id = this.shop?.consumables[slot];
    if (!id) return null;
    const price = this.consumablePrice(id);
    if (this.coins < price) return null;
    this.coins -= price;
    this.shop!.consumables[slot] = null;
    return id;
  }

  reroll(): boolean {
    if (!this.shop || this.coins < this.shop.rerollCost) return false;
    this.coins -= this.shop.rerollCost;
    this.shop.rerollCost++;
    this.shop.talismans = this.rollTalismans(3);
    return true;
  }

  // 소모품 사용. 패를 골라야 하는 것은 후보 6장을 돌려준다
  consumableChoices(): number[] {
    return this.rng.shuffle(DECK.map((c) => c.id).filter((id) => !this.enh[id])).slice(0, 6);
  }
  applyConsumable(id: ConsumableId, target?: number) {
    if (id === 'candle') { this.lanterns = Math.min(this.maxLanterns, this.lanterns + 1); return; }
    if (target === undefined) return;
    this.enh[target] = id === 'inju' ? 'gold' : id === 'okgaru' ? 'jade' : 'coin';
  }

  // ── 도깨비 뽑기 ──
  clawCost = 2;
  rollPrizes(): Prize[] {
    const out: Prize[] = [];
    for (let i = 0; i < 9; i++) {
      const x = this.rng.next();
      if (x < 0.32) out.push({ kind: 'coins', amount: 2 + this.rng.int(5), size: 0.8 + this.rng.next() * 0.3 });
      else if (x < 0.6) out.push({ kind: 'consumable', id: this.rng.pick(Object.keys(CONSUMABLES) as ConsumableId[]), size: 0.9 });
      else if (x < 0.82) {
        const t = this.rollTalismans(1)[0];
        out.push(t ? { kind: 'talisman', id: t, size: 1.15 } : { kind: 'dud', size: 1 });
      } else out.push({ kind: 'dud', size: 1.1 });
    }
    return out;
  }
  // 뽑은 상품 받기. 부적 칸이 가득이면 엽전으로 바꿔 줌
  takePrize(p: Prize): string {
    if (p.kind === 'coins') { this.coins += p.amount; return `엽전 ${p.amount}닢`; }
    if (p.kind === 'dud') return '꽝! 도깨비가 깔깔 웃는다';
    if (p.kind === 'talisman') {
      if (this.talismans.length >= this.maxTalismans) { const v = this.sellPrice(p.id); this.coins += v; return `${talisman(p.id).name} (자리가 없어 엽전 ${v}닢으로)`; }
      this.talismans.push({ id: p.id, counter: 0 });
      return talisman(p.id).name;
    }
    return CONSUMABLES[p.id].name;
  }

  // ── 엽전 시장 ──
  buyShare(id: string, n = 1): boolean {
    const c = this.market.find((x) => x.id === id)!;
    const cost = Math.ceil(c.price * n);
    if (this.coins < cost) return false;
    this.coins -= cost;
    this.shares[id] = (this.shares[id] ?? 0) + n;
    return true;
  }
  sellShare(id: string, n = 1): boolean {
    const c = this.market.find((x) => x.id === id)!;
    if ((this.shares[id] ?? 0) < n) return false;
    this.shares[id] -= n;
    this.coins += Math.floor(c.price * n);
    return true;
  }
  portfolioValue() {
    return this.market.reduce((s, c) => s + Math.floor(c.price * (this.shares[c.id] ?? 0)), 0);
  }

  // ── 마지막: 불꽃 ──
  fireworks(): Firework[] {
    const list: Firework[] = [];
    const place = () => ({ x: 0.08 + this.rng.next() * 0.84, y: 0.12 + this.rng.next() * 0.6 });
    for (const t of this.talismans) {
      const d = talisman(t.id);
      list.push({ ...place(), radius: 0.2, value: 40, color: d.color, label: d.name, size: 'big' });
    }
    for (const [id, e] of Object.entries(this.enh)) {
      if (!e) continue;
      list.push({ ...place(), radius: 0.15, value: 20, color: e === 'gold' ? '#f3d27a' : e === 'jade' ? '#7fe0b0' : '#d9a441', label: card(+id).name, size: 'mid' });
    }
    for (let i = 0; i < this.stats.sets; i++) list.push({ ...place(), radius: 0.15, value: 15, color: '#e05a7a', label: '족보', size: 'mid' });
    for (let i = 0; i < this.stats.handsWon + 4; i++) list.push({ ...place(), radius: 0.11, value: 6, color: this.rng.pick(['#ff7a4a', '#ffd84a', '#7fd0ff', '#c0ff7a']), label: '불꽃', size: 'small' });
    // 주식은 팔아서 불씨로
    const sparks = 3 + Math.floor(this.portfolioValue() / 15);
    return Object.assign(list, { sparks });
  }

  // 시뮬레이션용: 플레이어 차례를 AI가 대신
  autoPlayerMove() {
    const m = this.match!;
    const opts = m.hands[0].map((id) => ({ id, ...evalPlay(m, 0, id) })).sort((a, b) => b.score - a.score);
    m.play(0, opts[0].id, opts[0].choice, m.canShake(0, opts[0].id));
  }
}
