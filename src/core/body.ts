// 몸과 제물. 몸 한 부분을 바치면 체력 상한이 깎이는 대신 특수 능력을 얻고, 그에 맞는 불편이 생긴다.
// 요괴 살점으로 되찾으면 능력은 남고 불편은 사라지지만, 조금씩 요괴가 되어 간다.
// 신선 단약으로 되찾으면 사람 몸으로 돌아오고 능력도 사라진다.
export type Part = 'leftEye' | 'rightEye' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';
export type PartState = 'ok' | 'lost' | 'yokai';

export const PARTS: Part[] = ['leftEye', 'rightEye', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];

export const PART_INFO: Record<Part, { name: string; ability: string; abilityDesc: string; debuff: string; debuffDesc: string }> = {
  leftEye: { name: '왼쪽 눈', ability: '귀신 눈', abilityDesc: '요괴 손패 2장이 늘 보이고, 어둠·안개에 가려진 패도 보인다', debuff: '왼쪽이 보이지 않는다', debuffDesc: '화면 왼쪽이 어둠에 잠긴다' },
  rightEye: { name: '오른쪽 눈', ability: '저승 눈', abilityDesc: '뒷패 맨 윗장이 보인다', debuff: '오른쪽이 보이지 않는다', debuffDesc: '화면 오른쪽이 어둠에 잠긴다' },
  leftArm: { name: '왼팔', ability: '피 묻은 손', abilityDesc: '판을 이기면 점수 +10', debuff: '한 손뿐', debuffDesc: '부적을 1장 덜 지닌다. 흔들기를 할 수 없다' },
  rightArm: { name: '오른팔', ability: '도깨비 손', abilityDesc: '판마다 한 번, 손패 1장을 뒷패 맨 윗장과 몰래 바꾼다', debuff: '손이 떨린다', debuffDesc: '패를 낼 때 가끔 옆의 패를 잘못 낸다' },
  leftLeg: { name: '왼다리', ability: '저승 걸음', abilityDesc: '판을 질 때 30% 확률로 피해를 피한다', debuff: '절뚝거림', debuffDesc: '장터에서 들를 수 있는 곳이 하나 줄어든다' },
  rightLeg: { name: '오른다리', ability: '도깨비 발', abilityDesc: '장터마다 뽑기 1판 공짜, 집게 힘이 세진다', debuff: '기어감', debuffDesc: '장터에서 들를 수 있는 곳이 하나 줄고, 탈출 때 불씨가 2개 적다' },
};

export const PART_HP = 15; // 한 부분을 바치면 깎이는 체력 상한

export type Body = Record<Part, PartState>;
export const newBody = (): Body => ({ leftEye: 'ok', rightEye: 'ok', leftArm: 'ok', rightArm: 'ok', leftLeg: 'ok', rightLeg: 'ok' });

// 바칠 수 있는가: 두 눈을 모두 잃을 수는 없다 (요괴 눈으로 되찾은 눈은 다시 바칠 수 없다)
export function canSacrifice(b: Body, p: Part): boolean {
  if (b[p] !== 'ok') return false;
  if (p === 'leftEye' && b.rightEye === 'lost') return false;
  if (p === 'rightEye' && b.leftEye === 'lost') return false;
  return true;
}
export const sacrificable = (b: Body) => PARTS.filter((p) => canSacrifice(b, p));

// 능력이 살아 있는가 (잃었거나 요괴 살로 메운 부분)
export const hasAbility = (b: Body, p: Part) => b[p] !== 'ok';
// 불편이 있는가 (잃은 채로)
export const hasDebuff = (b: Body, p: Part) => b[p] === 'lost';
export const lostCount = (b: Body) => PARTS.filter((p) => b[p] === 'lost').length;
export const yokaiCount = (b: Body) => PARTS.filter((p) => b[p] === 'yokai').length;
