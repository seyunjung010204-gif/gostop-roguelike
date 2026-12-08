// 엔딩 13개. 결말은 몸 상태, 요괴화 정도, 도구로 준 피해, 난이도, 마지막 선택에 따라 갈린다.
import { lostCount, yokaiCount, type Body } from './body';
import type { DiffId } from './difficulty';

export type EndingId = 'whole' | 'mended' | 'scarred' | 'husk' | 'halfyokai' | 'boss' | 'guide' | 'hunter' | 'gate' | 'rich' | 'tazza' | 'executed' | 'card';

export interface Ending { id: EndingId; no: number; title: string; good: 'good' | 'bitter' | 'bad' | 'secret'; lines: string[] }

export const ENDINGS: Record<EndingId, Ending> = {
  whole: { id: 'whole', no: 1, title: '온전한 귀환', good: 'good', lines: [
    '궁궐 문을 나서자 새벽닭이 울었다.', '동네 어귀 투전판은 그대로였다. 패도, 사람도.', '손가락을 하나씩 접어 본다. 열 개. 다 있다.', '당신은 다시는 화투를 잡지 않았다.' ] },
  mended: { id: 'mended', no: 2, title: '되찾은 몸', good: 'good', lines: [
    '잃었던 몸은 신선의 단약으로 모두 돌아왔다.', '흉터 하나 없다. 아니, 흉터가 없어서 더 무섭다.', '가끔 없는 팔이 아프다. 분명 붙어 있는데.', '그래도 사람이다. 끝까지 사람으로 돌아왔다.' ] },
  scarred: { id: 'scarred', no: 3, title: '두고 온 것', good: 'bitter', lines: [
    '문을 빠져나왔다. 몸 일부는 장터에 두고.', '사람들은 사고였냐고 묻는다. 당신은 고개만 끄덕인다.', '밤이면 장터 어딘가에서 당신의 몸이 팔려 가는 소리가 들린다.', '살아 돌아왔다. 그거면 됐다. …그렇게 믿기로 했다.' ] },
  husk: { id: 'husk', no: 4, title: '껍데기 귀환', good: 'bad', lines: [
    '돌아온 것은 몸통과 숨뿐이었다.', '사람들은 당신을 알아보지 못했다.', '당신도 거울 속 그것을 알아보지 못했다.', '판돈으로 걸 것이 더는 없다. 그것 하나는 다행이다.' ] },
  halfyokai: { id: 'halfyokai', no: 5, title: '반쪽 요괴', good: 'bitter', lines: [
    '요괴의 살로 메운 몸으로 문을 넘었다.', '이쪽 세상의 햇빛이 그 살을 따갑게 태운다.', '밤마다 그 부분이 혼자 움직인다. 화투패를 찾아서.', '거울 속 당신이 한 박자 늦게 웃는다.' ] },
  boss: { id: 'boss', no: 6, title: '새 주인', good: 'secret', lines: [
    '이무기가 쓰러졌다. 문이 열렸다. 그런데 다리가 움직이지 않는다.', '몸 대부분이 이미 이쪽 것이었다.', '요괴들이 무릎을 꿇는다. “어서 오십시오, 대감님.”', '이제 당신이 왕좌에 앉아 기다린다. 다음에 패를 잘못 뒤집을 인간을.' ] },
  guide: { id: 'guide', no: 7, title: '등불지기', good: 'secret', lines: [
    '문 앞에서 당신은 돌아섰다.', '장터 어귀에서 길 잃은 사람들이 울고 있었다. 예전의 당신처럼.', '사람의 몸으로, 사람의 등불을 들고, 당신은 남았다.', '“따라오세요. 화투는 제가 가르쳐 드릴게요. 살아서 나가는 법도.”' ] },
  hunter: { id: 'hunter', no: 8, title: '요괴 사냥꾼', good: 'secret', lines: [
    '복숭아나무 칼에 마른 피가 겹겹이 앉았다.', '문은 열렸지만 당신은 나가지 않았다. 아직 사냥이 끝나지 않았으니까.', '이제 요괴들이 밤길을 두려워한다.', '장터에 새 소문이 돈다. “판돈 대신 목을 받아 가는 인간이 있다.”' ] },
  gate: { id: 'gate', no: 9, title: '닫힌 문', good: 'bad', lines: [
    '불꽃이 모자랐다. 문은 반만 열렸다가 다시 닫혔다.', '한쪽 몸은 이승에, 한쪽 몸은 저승에.', '문틈에 낀 채로 당신은 새 문지기가 되었다.', '지나가는 자에게 묻는다. “판돈은 있으시오?”' ] },
  rich: { id: 'rich', no: 10, title: '저승 부자', good: 'bitter', lines: [
    '주머니 가득 엽전을 챙겨 나왔다. 요괴 장터에서 번 돈이다.', '집에 와서 주머니를 뒤집었다.', '나온 것은 누런 저승 돈과 마른 나뭇잎뿐이었다.', '그날 밤, 누군가 창을 두드렸다. “빌려준 돈 받으러 왔다.”' ] },
  tazza: { id: 'tazza', no: 11, title: '저승 타짜', good: 'secret', lines: [
    '타짜들의 판에서 살아 나왔다.', '요괴들이 당신의 손을 흉내 내려다 손목을 잃었다.', '저승 장터에 당신 이름이 새겨진 패가 한 장 생겼다.', '이승의 노름꾼들은 그 패를 부적처럼 품고 다닌다.' ] },
  executed: { id: 'executed', no: 12, title: '판돈 없는 자', good: 'bad', lines: [
    '엽전이 다 떨어졌다. 걸 것도 남지 않았다.', '장터 법은 간단하다. 판돈이 없으면, 판돈이 된다.', '다음 날 장터 좌판에 새 물건이 올라왔다.', '값은 엽전 세 닢. 사람 손님이 오면 싸게 준단다.' ] },
  card: { id: 'card', no: 13, title: '패가 된 자', good: 'bad', lines: [
    '피가 다 빠지자 몸이 종이처럼 얇아졌다.', '요괴가 당신을 접어 패 사이에 끼워 넣었다.', '열세 번째 달. 아무도 모르는 월의 패.', '누군가 그 패를 뒤집는 순간, 당신은 그를 이 장터로 부른다.' ] },
};

export interface EndCtx {
  won: boolean; // 이무기를 쓰러뜨렸는가
  executed?: boolean;
  grade?: string;
  stay?: boolean; // 문 앞에서 남기를 골랐는가
  body: Body;
  corruption: number;
  sacrificed: number;
  itemDamage: number;
  huntGoal: number;
  wealth: number;
  diff: DiffId;
}

export function decideEnding(c: EndCtx): EndingId {
  if (!c.won) return c.executed ? 'executed' : 'card';
  if (c.corruption >= 3) return 'boss';
  if (c.itemDamage >= c.huntGoal) return 'hunter';
  if (c.stay) return 'guide';
  if (c.diff === 'tazza') return 'tazza';
  if (c.grade === 'C') return 'gate';
  if (c.wealth >= 80) return 'rich';
  const lost = lostCount(c.body), yk = yokaiCount(c.body);
  if (lost >= 4) return 'husk';
  if (yk > 0) return 'halfyokai';
  if (lost > 0) return 'scarred';
  if (c.sacrificed > 0) return 'mended';
  return 'whole';
}

// 본 엔딩 기록 (브라우저에 저장)
const KEY = 'gostop-endings';
export function seenEndings(): EndingId[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
}
export function markEnding(id: EndingId) {
  const s = new Set(seenEndings());
  s.add(id);
  try { localStorage.setItem(KEY, JSON.stringify([...s])); } catch { /* 저장 불가 */ }
}
