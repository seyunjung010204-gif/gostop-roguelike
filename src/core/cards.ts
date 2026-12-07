// 화투 48장 정의
export type Kind = 'gwang' | 'yeol' | 'tti' | 'pi';
export type TtiSet = 'hong' | 'cheong' | 'cho' | null;
export type Enhance = 'gold' | 'jade' | 'coin' | null;

export interface Card {
  id: number; // 0..47, 월*4 + 순서
  month: number; // 1..12
  kind: Kind;
  piValue: number; // 피일 때 몇 장으로 치는지 (쌍피 2)
  tti: TtiSet; // 띠 종류
  bird: boolean; // 고도리 새 (2·4·8월 열끗)
  rain: boolean; // 비광
  gukjin: boolean; // 9월 국진 (열끗 또는 쌍피로 쓸 수 있음)
  name: string;
}

export const MONTH_NAMES = ['', '송학', '매조', '벚꽃', '흑싸리', '난초', '모란', '홍싸리', '공산', '국진', '단풍', '오동', '비'];

type Def = [Kind, Partial<Card>?];
const DEFS: Def[][] = [
  [],
  [['gwang', { name: '송학 광' }], ['tti', { tti: 'hong', name: '송학 홍단' }], ['pi'], ['pi']],
  [['yeol', { bird: true, name: '매조 새' }], ['tti', { tti: 'hong', name: '매조 홍단' }], ['pi'], ['pi']],
  [['gwang', { name: '벚꽃 광' }], ['tti', { tti: 'hong', name: '벚꽃 홍단' }], ['pi'], ['pi']],
  [['yeol', { bird: true, name: '흑싸리 새' }], ['tti', { tti: 'cho', name: '흑싸리 초단' }], ['pi'], ['pi']],
  [['yeol', { name: '난초 다리' }], ['tti', { tti: 'cho', name: '난초 초단' }], ['pi'], ['pi']],
  [['yeol', { name: '모란 나비' }], ['tti', { tti: 'cheong', name: '모란 청단' }], ['pi'], ['pi']],
  [['yeol', { name: '홍싸리 멧돼지' }], ['tti', { tti: 'cho', name: '홍싸리 초단' }], ['pi'], ['pi']],
  [['gwang', { name: '공산 광' }], ['yeol', { bird: true, name: '공산 기러기' }], ['pi'], ['pi']],
  [['yeol', { gukjin: true, name: '국진 술잔' }], ['tti', { tti: 'cheong', name: '국진 청단' }], ['pi'], ['pi']],
  [['yeol', { name: '단풍 사슴' }], ['tti', { tti: 'cheong', name: '단풍 청단' }], ['pi'], ['pi']],
  [['gwang', { name: '오동 광' }], ['pi', { piValue: 2, name: '오동 쌍피' }], ['pi'], ['pi']],
  [['gwang', { rain: true, name: '비 광' }], ['yeol', { name: '비 제비' }], ['tti', { name: '비 띠' }], ['pi', { piValue: 2, name: '비 쌍피' }]],
];

export const DECK: Card[] = [];
for (let m = 1; m <= 12; m++) {
  DEFS[m].forEach(([kind, extra = {}], i) => {
    DECK.push({
      id: (m - 1) * 4 + i,
      month: m,
      kind,
      piValue: kind === 'pi' ? 1 : 0,
      tti: null,
      bird: false,
      rain: false,
      gukjin: false,
      name: `${MONTH_NAMES[m]} ${kind === 'pi' ? '피' : ''}`.trim(),
      ...extra,
    });
  });
}

export const card = (id: number) => DECK[id];
export const KIND_NAME: Record<Kind, string> = { gwang: '광', yeol: '열끗', tti: '띠', pi: '피' };
