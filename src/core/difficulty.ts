// 난이도 5단계. 요괴 체력·실력, 받는 피해, 버프·디버프 지속 시간이 달라진다.
export type DiffId = 'easy' | 'normal' | 'hard' | 'master' | 'tazza';

export interface Difficulty {
  id: DiffId;
  name: string;
  desc: string;
  hpMul: number; // 요괴 혼(체력) 배수
  dmgMul: number; // 내가 받는 피해 배수
  skillAdd: number; // 요괴 실력 보정 (실수 확률 감소)
  aggrAdd: number;
  foeWin: number; // 요괴가 이기는 점수
  meWin: number; // 내가 이기는 점수
  debuffMul: number; // 내게 걸리는 디버프 지속 배수
  buffMul: number; // 내게 걸리는 버프 지속 배수
  cheat: number; // 요괴의 속임수 (0~1): 내 손패를 엿보고, 밑장을 뺀다
  ante: number[]; // 막별 판돈
  coins: number; // 시작 엽전
  hunt: number; // 사냥꾼 엔딩에 필요한 도구 총 피해
}

export const DIFFS: Difficulty[] = [
  { id: 'easy', name: '쉬움', desc: '요괴가 서툴고 약하다. 처음이라면 여기서.', hpMul: 0.6, dmgMul: 0.55, skillAdd: -0.25, aggrAdd: -0.1, foeWin: 9, meWin: 6, debuffMul: 0.5, buffMul: 1.5, cheat: 0, ante: [1, 1, 2], coins: 8, hunt: 60 },
  { id: 'normal', name: '보통', desc: '어렵지만 해볼 만하다. 실수하면 몸이 남아나지 않는다.', hpMul: 1, dmgMul: 1, skillAdd: 0, aggrAdd: 0, foeWin: 7, meWin: 7, debuffMul: 1, buffMul: 1, cheat: 0, ante: [1, 2, 3], coins: 5, hunt: 100 },
  { id: 'hard', name: '어려움', desc: '요괴가 실수를 잘 하지 않는다. 피해가 크다.', hpMul: 1.3, dmgMul: 1.3, skillAdd: 0.08, aggrAdd: 0.05, foeWin: 7, meWin: 7, debuffMul: 1.4, buffMul: 0.9, cheat: 0.15, ante: [2, 3, 4], coins: 4, hunt: 140 },
  { id: 'master', name: '고수', desc: '요괴가 화투를 잘 친다. 네 패를 읽고, 디버프가 오래 간다.', hpMul: 1.65, dmgMul: 1.7, skillAdd: 0.2, aggrAdd: 0.1, foeWin: 6, meWin: 7, debuffMul: 1.9, buffMul: 0.75, cheat: 0.5, ante: [2, 4, 6], coins: 4, hunt: 190 },
  { id: 'tazza', name: '타짜', desc: '저승 최고의 꾼들. 밑장을 빼고 네 손을 훤히 본다. 살아서 나간 자가 없다.', hpMul: 2.1, dmgMul: 2.2, skillAdd: 0.35, aggrAdd: 0.15, foeWin: 5, meWin: 7, debuffMul: 2.5, buffMul: 0.6, cheat: 1, ante: [3, 5, 8], coins: 3, hunt: 260 },
];

export const diff = (id: DiffId) => DIFFS.find((d) => d.id === id)!;
