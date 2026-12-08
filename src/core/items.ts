// 도구(전투 중 쓰는 물건)와 상태 효과(버프·디버프)
export type EffectId = 'fervor' | 'luck' | 'eagle' | 'iron' | 'regen' | 'bleed' | 'tremor' | 'blur' | 'curse' | 'weak';
export type FoeEffectId = 'impure' | 'greed' | 'sealed';

export const EFFECTS: Record<EffectId, { name: string; desc: string; good: boolean; base: number; glyph: string }> = {
  fervor: { name: '신바람', desc: '이기면 배수 +2', good: true, base: 3, glyph: '흥' },
  luck: { name: '손맛', desc: '이기면 점수 +6', good: true, base: 3, glyph: '복' },
  eagle: { name: '매의 눈', desc: '요괴 손패가 모두 보인다', good: true, base: 2, glyph: '매' },
  iron: { name: '무쇠 몸', desc: '받는 피해 절반', good: true, base: 3, glyph: '쇠' },
  regen: { name: '새살', desc: '판이 끝날 때마다 체력 +8', good: true, base: 3, glyph: '살' },
  bleed: { name: '출혈', desc: '판이 끝날 때마다 체력 -6', good: false, base: 3, glyph: '피' },
  tremor: { name: '떨림', desc: '패를 낼 때 25% 확률로 엉뚱한 패를 낸다', good: false, base: 2, glyph: '떨' },
  blur: { name: '흐린 눈', desc: '손패 3장의 그림이 흐려진다', good: false, base: 2, glyph: '흐' },
  curse: { name: '저주', desc: '이겨도 배수 ×0.6', good: false, base: 2, glyph: '저' },
  weak: { name: '허약', desc: '받는 피해 1.5배', good: false, base: 3, glyph: '약' },
};
export const BUFFS = (Object.keys(EFFECTS) as EffectId[]).filter((k) => EFFECTS[k].good);
export const DEBUFFS = (Object.keys(EFFECTS) as EffectId[]).filter((k) => !EFFECTS[k].good);

export const FOE_EFFECTS: Record<FoeEffectId, { name: string; desc: string; base: number }> = {
  impure: { name: '부정 탐', desc: '요괴가 자주 실수한다', base: 3 },
  greed: { name: '눈먼 욕심', desc: '요괴가 무리하게 고를 부른다', base: 3 },
  sealed: { name: '봉인', desc: '요괴의 특수 능력이 막힌다', base: 2 },
};

export interface Effect { id: EffectId; turns: number }
export interface FoeEffect { id: FoeEffectId; turns: number }

export type ToolId = 'herb' | 'ginseng' | 'makgeolli' | 'mirror' | 'mugwort' | 'salt' | 'yeot' | 'redbean' | 'eomnamu' | 'peach' | 'thunder' | 'flesh' | 'elixir';
export type ToolKind = 'heal' | 'buff' | 'cleanse' | 'hex' | 'attack' | 'restore';

export interface Tool { id: ToolId; name: string; desc: string; kind: ToolKind; price: number; glyph: string; color: string; rarity: number; battleOnly?: boolean; power?: number }

export const TOOLS: Record<ToolId, Tool> = {
  herb: { id: 'herb', name: '약초 한 줌', desc: '체력 30 회복', kind: 'heal', price: 3, glyph: '풀', color: '#6f9a4a', rarity: 1 },
  ginseng: { id: 'ginseng', name: '산삼', desc: '체력 60 회복 + 새살 3판', kind: 'heal', price: 7, glyph: '삼', color: '#d9b26a', rarity: 0.4 },
  makgeolli: { id: 'makgeolli', name: '막걸리 한 사발', desc: '신바람: 이기면 배수 +2 (3판)', kind: 'buff', price: 4, glyph: '술', color: '#e8e0c8', rarity: 0.8, battleOnly: true },
  mirror: { id: 'mirror', name: '청동 거울', desc: '매의 눈: 요괴 손패가 보인다 (2판)', kind: 'buff', price: 5, glyph: '빛', color: '#7fae9e', rarity: 0.6, battleOnly: true },
  mugwort: { id: 'mugwort', name: '쑥뜸', desc: '내게 걸린 디버프를 모두 지운다', kind: 'cleanse', price: 3, glyph: '쑥', color: '#8fae6a', rarity: 0.8 },
  salt: { id: 'salt', name: '소금 한 줌', desc: '요괴가 부정을 탄다: 자주 실수한다 (3판)', kind: 'hex', price: 4, glyph: '소', color: '#e8e8f0', rarity: 0.8, battleOnly: true },
  yeot: { id: 'yeot', name: '찹쌀엿', desc: '요괴 눈이 욕심에 먼다: 무리하게 고를 부른다 (3판)', kind: 'hex', price: 4, glyph: '엿', color: '#c98a3a', rarity: 0.7, battleOnly: true },
  redbean: { id: 'redbean', name: '붉은 팥', desc: '요괴의 특수 능력을 봉인한다 (2판)', kind: 'hex', price: 5, glyph: '팥', color: '#a82a2a', rarity: 0.6, battleOnly: true },
  // 요괴를 직접 치는 물건은 아주 드물다. 쓸 때마다 무작위로 버프나 디버프가 걸린다.
  eomnamu: { id: 'eomnamu', name: '엄나무 가시', desc: '요괴 혼을 15% 찌른다. 쓰면 무엇이 붙을지 모른다', kind: 'attack', price: 9, glyph: '침', color: '#5a7a3a', rarity: 0.12, battleOnly: true, power: 0.15 },
  peach: { id: 'peach', name: '복숭아나무 칼', desc: '요괴 혼을 25% 벤다. 쓰면 무엇이 붙을지 모른다', kind: 'attack', price: 13, glyph: '칼', color: '#e98aa0', rarity: 0.07, battleOnly: true, power: 0.25 },
  thunder: { id: 'thunder', name: '벼락 맞은 대추나무', desc: '요괴 혼을 40% 태운다. 쓰면 무엇이 붙을지 모른다', kind: 'attack', price: 18, glyph: '벼', color: '#f3d27a', rarity: 0.035, battleOnly: true, power: 0.4 },
  flesh: { id: 'flesh', name: '요괴 살점', desc: '잃은 몸 하나를 요괴의 살로 메운다. 능력은 남고 불편은 사라진다. …무엇이 대가일까', kind: 'restore', price: 6, glyph: '살', color: '#8a2a3a', rarity: 0.5 },
  elixir: { id: 'elixir', name: '신선 단약', desc: '잃은 몸 하나를 사람의 몸으로 되돌린다. 그 몸에 깃든 능력도 사라진다', kind: 'restore', price: 14, glyph: '약', color: '#f0c060', rarity: 0.1 },
};
export const tool = (id: ToolId) => TOOLS[id];
export const MAX_TOOLS = 6;
