// 엽전 시장: 요괴 상회 3곳의 주가. 판(한 판)이 끝날 때마다 한 칸 움직인다.
import type { Rng } from './rng';

export interface Company {
  id: string;
  name: string;
  desc: string;
  color: string;
  price: number;
  history: number[];
  drift: number; // 평균 수익률
  vol: number; // 변동성
  nextNews: number; // 다음 틱에 더해질 소문 효과
  rumor: string; // 장터에 떠도는 소문
  rumorTrue: boolean;
}

const RUMORS_UP = [
  '{n}에 큰 손님이 든다더라',
  '{n} 창고에 보물이 들어왔다던데',
  '저승 관리들이 {n} 물건을 사 간대',
  '{n} 주인장 얼굴이 요새 밝아',
];
const RUMORS_DOWN = [
  '{n} 창고에 불이 났다더라',
  '{n} 주인장이 노름빚을 졌다던데',
  '{n} 물건에서 부정 탄 냄새가 난대',
  '저승사자가 {n}를 조사한대',
];

// 장이 열리기 전의 지난 시세 (차트가 비어 보이지 않게). 시드와 무관한 고정 모양.
function pastPrices(price: number, drift: number, vol: number): number[] {
  const out = [price];
  let p = price;
  for (let i = 1; i < 16; i++) {
    const wob = Math.sin(i * 2.3 + price * 1.7) * 0.6 + Math.sin(i * 5.1 + vol * 40) * 0.4;
    p = Math.max(1, p / (1 + drift + wob * vol * 0.7));
    out.unshift(+p.toFixed(1));
  }
  return out;
}

export function newMarket(): Company[] {
  const mk = (id: string, name: string, desc: string, color: string, price: number, drift: number, vol: number): Company =>
    ({ id, name, desc, color, price, history: pastPrices(price, drift, vol), drift, vol, nextNews: 0, rumor: '', rumorTrue: true });
  return [
    mk('bangmang', '도깨비 방망이 공방', '꾸준히 오르는 편. 크게 흔들리지 않는다.', '#d9a441', 10, 0.03, 0.08),
    mk('gumiho', '구미호 상회', '오를 땐 폭등, 떨어질 땐 폭락.', '#e05a7a', 8, 0.01, 0.28),
    mk('jeoseung', '저승 꽃집', '싸고 조용하지만 소문에 민감하다.', '#7fb0ff', 5, 0.015, 0.15),
  ];
}

// 다음 틱 소문 만들기 (장터에 들를 때마다)
export function rollRumors(mkt: Company[], rng: Rng) {
  for (const c of mkt) {
    c.nextNews = 0;
    c.rumor = '';
    if (!rng.chance(0.55)) continue;
    const up = rng.chance(0.5);
    const strength = 0.12 + rng.next() * 0.2;
    // 소문의 70%만 사실
    c.rumorTrue = rng.chance(0.7);
    c.nextNews = (up === c.rumorTrue ? 1 : -1) * strength;
    c.rumor = rng.pick(up ? RUMORS_UP : RUMORS_DOWN).replace('{n}', c.name);
  }
}

export function tick(mkt: Company[], rng: Rng, held: Record<string, number>, pump: number) {
  for (const c of mkt) {
    let r = c.drift + c.vol * rng.normal() + c.nextNews;
    if ((held[c.id] ?? 0) > 0) r += pump;
    // 저승 꽃집은 평균(5)으로 돌아가려는 성질
    if (c.id === 'jeoseung') r += (5 - c.price) * 0.02;
    c.price = Math.max(1, Math.round(c.price * Math.exp(r) * 10) / 10);
    c.history.push(c.price);
    if (c.history.length > 40) c.history.shift();
    c.nextNews = 0;
  }
}

// 내부자부: 다음 틱 방향(소문 효과 + 기본 추세)이 오를 쪽인지
export function insiderHint(c: Company, held: number, pump: number) {
  const exp = c.drift + c.nextNews + (held > 0 ? pump : 0) + (c.id === 'jeoseung' ? (5 - c.price) * 0.02 : 0);
  return exp > 0.02 ? '오를 듯' : exp < -0.02 ? '내릴 듯' : '알 수 없음';
}
