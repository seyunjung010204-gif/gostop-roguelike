// 요괴 9종 (3막 × 3). 모두 한국 민담 속 존재.
import type { AiStyle } from './ai';

export type Ability = 'none' | 'darkness' | 'thief' | 'tough' | 'greedy' | 'fog' | 'swap' | 'seal' | 'drown';

export interface Yokai {
  id: string;
  name: string;
  title: string;
  lore: string;
  hp: number;
  tier: 0 | 1 | 2; // 졸개, 큰 요괴, 우두머리
  abilities: Ability[];
  style: AiStyle;
  eye: string; // 눈빛 색
  body: string; // 몸 색
  shape: 'wisp' | 'shadow' | 'giant' | 'tall' | 'beast' | 'fox' | 'water' | 'serpent' | 'horned';
}

export const ABILITY_TEXT: Record<Ability, string> = {
  none: '',
  darkness: '어둠: 바닥 패 2장이 가려진다',
  thief: '도둑: 판마다 피 1장을 먼저 가져간다',
  tough: '질긴 몸: 네가 이기려면 8점이 필요하다',
  greedy: '탐욕: 고를 자주 부른다 (고박을 노려라)',
  fog: '안개: 네 손패 3장의 그림이 가려진다',
  swap: '바꿔치기: 판이 시작될 때 네 손패 가장 좋은 패를 훔쳐 간다',
  seal: '봉인: 네 마지막 부적이 이 싸움 동안 잠든다',
  drown: '물귀신: 고를 불렀다 지면 목숨을 1개 더 잃는다',
};

export const ACTS = ['저승 장터 어귀', '도깨비 시장', '이무기 궁궐'];

export const YOKAI: Yokai[][] = [
  [
    { id: 'dokkaebibul', name: '도깨비불', title: '길 잃은 불씨', lore: '밤길 나그네를 홀리는 푸른 불. 화투 실력은 서툴다.', hp: 10, tier: 0, abilities: ['none'], style: { aggression: 0.3, skill: 0.55 }, eye: '#7fd0ff', body: '#2a5a8a', shape: 'wisp' },
    { id: 'eodukshini', name: '어둑시니', title: '어둠을 먹는 것', lore: '쳐다볼수록 커지는 어둠. 바닥을 가린다.', hp: 18, tier: 1, abilities: ['darkness'], style: { aggression: 0.4, skill: 0.7 }, eye: '#e0e0ff', body: '#141420', shape: 'shadow' },
    { id: 'dueokshini', name: '두억시니', title: '저승 장터의 문지기', lore: '머리를 짓누르는 거대한 요괴. 남의 피를 빼앗아 간다.', hp: 24, tier: 2, abilities: ['thief'], style: { aggression: 0.5, skill: 0.8 }, eye: '#ff4a3a', body: '#3a1a1a', shape: 'giant' },
  ],
  [
    { id: 'geuseundae', name: '그슨대', title: '키다리 그림자', lore: '올려다볼수록 키가 자란다. 쉽게 쓰러지지 않는다.', hp: 30, tier: 0, abilities: ['tough'], style: { aggression: 0.4, skill: 0.75 }, eye: '#c0ff7a', body: '#1a2416', shape: 'tall' },
    { id: 'jangsanbeom', name: '장산범', title: '흰 털의 흉내쟁이', lore: '사람 목소리를 흉내 낸다. 네 부적 하나를 잠재운다.', hp: 42, tier: 1, abilities: ['seal', 'greedy'], style: { aggression: 0.8, skill: 0.8 }, eye: '#ffd84a', body: '#d9d2c0', shape: 'beast' },
    { id: 'gumiho', name: '구미호', title: '도깨비 시장의 주인', lore: '아홉 꼬리 여우. 판이 시작되면 네 좋은 패를 훔쳐 간다.', hp: 60, tier: 2, abilities: ['swap', 'fog'], style: { aggression: 0.6, skill: 0.88 }, eye: '#ff7ab0', body: '#b04a2a', shape: 'fox' },
  ],
  [
    { id: 'mulgwisin', name: '물귀신', title: '발목을 잡는 손', lore: '함께 가라앉자고 한다. 무리하게 고를 부르면 끌려간다.', hp: 65, tier: 0, abilities: ['drown', 'fog'], style: { aggression: 0.6, skill: 0.85 }, eye: '#7affe0', body: '#1a3a3a', shape: 'water' },
    { id: 'gangcheori', name: '강철이', title: '가뭄을 부르는 짐승', lore: '지나간 자리마다 풀이 마른다. 어둠과 질긴 몸.', hp: 90, tier: 1, abilities: ['darkness', 'tough'], style: { aggression: 0.55, skill: 0.9 }, eye: '#ffb04a', body: '#4a3a2a', shape: 'horned' },
    { id: 'imugi', name: '이무기', title: '용이 되지 못한 것', lore: '천 년을 기다린 뱀. 네 패를 훔치고, 피를 빼앗고, 쉽게 지지 않는다.', hp: 130, tier: 2, abilities: ['swap', 'thief', 'tough'], style: { aggression: 0.65, skill: 0.95 }, eye: '#ff3a3a', body: '#20301a', shape: 'serpent' },
  ],
];
