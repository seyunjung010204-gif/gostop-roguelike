// 1인칭 주인공: 상 모서리를 붙든 내 두 팔. 몸 상태(잃음·요괴 살)에 따라 모습이 바뀐다.
// 그리고 제물을 바치는 장면: 작두로 팔을, 도끼로 다리를 자르고, 요괴 손가락이 눈을 파낸다.
import * as THREE from 'three';
import { skinMaterial, makeHand, taperTube, eyeball, BloodSpray, type Hand } from './flesh';
import { tween, ease } from './tween';
import type { Body, Part } from '../core/body';
import { sfx } from '../audio';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const lerpV = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t);

// ── 재질
let _mats: ReturnType<typeof makeMats> | null = null;
function makeMats() {
  return {
    skin: skinMaterial({ seed: 201, base: '#c49478', dark: '#5a3424', vein: 0.55, blood: 0.35, rough: 0.5, bump: 0.9, sheen: '#ff9a80' }),
    sleeve: skinMaterial({ seed: 202, base: '#a8a090', dark: '#2a2218', blood: 0.7, rough: 0.95, bump: 1.6, freq: 9 }),
    bandage: skinMaterial({ seed: 203, base: '#cfc6b2', dark: '#6a0808', blood: 1.4, rough: 0.9, bump: 1.2, freq: 22 }),
    yokai: skinMaterial({ seed: 204, base: '#4a5048', dark: '#0e100c', vein: 1.1, blood: 0.5, rough: 0.5, scales: true, bump: 1.4, sheen: '#2a4a3a' }),
    ghoul: skinMaterial({ seed: 205, base: '#5a564a', dark: '#14100c', vein: 0.9, blood: 0.7, rough: 0.55, bump: 1.3 }),
    pants: skinMaterial({ seed: 206, base: '#b8b2a2', dark: '#3a3226', blood: 0.5, rough: 0.95, bump: 1.3, freq: 8 }),
    wound: new THREE.MeshPhysicalMaterial({ map: woundTexture(), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, side: THREE.DoubleSide }),
    steel: new THREE.MeshPhysicalMaterial({ color: '#6a625a', metalness: 0.95, roughness: 0.38, clearcoat: 0.3 }),
    wood: skinMaterial({ seed: 207, base: '#4a3020', dark: '#140a04', rough: 0.85, bump: 1.8, freq: 30, blood: 0.4 }),
  };
}
const mats = () => (_mats ??= makeMats());

// 잘린 단면: 붉은 살, 하얀 뼈, 노란 지방
function woundTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d')!;
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, '#5a0006');
  grd.addColorStop(0.55, '#8a0a10');
  grd.addColorStop(0.82, '#b8323a');
  grd.addColorStop(0.9, '#d8b070');
  grd.addColorStop(1, '#c48a6a');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(${40 + Math.random() * 100},0,${Math.random() * 10},${Math.random() * 0.5})`;
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 256, Math.random() * 6, 0, 7);
    g.fill();
  }
  // 뼈
  g.fillStyle = '#e8dcc0';
  g.beginPath(); g.ellipse(118, 124, 30, 24, 0.3, 0, 7); g.fill();
  g.fillStyle = '#a86a5a';
  g.beginPath(); g.ellipse(118, 124, 13, 10, 0.3, 0, 7); g.fill();
  g.fillStyle = '#e0d4b8';
  g.beginPath(); g.ellipse(170, 150, 16, 13, 0, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 핏자국 무늬 (몇 장 만들어 돌려 쓴다)
const _stains: THREE.CanvasTexture[] = [];
export function stainTexture(i: number) {
  if (_stains[i % 5]) return _stains[i % 5];
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d')!;
  const R = (() => { let s = 77 + i * 131; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const blob = (x: number, y: number, r: number, a: number) => {
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(60,0,4,${a})`);
    grd.addColorStop(0.7, `rgba(80,2,6,${a * 0.9})`);
    grd.addColorStop(1, 'rgba(90,4,8,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  };
  for (let k = 0; k < 7; k++) blob(128 + (R() - 0.5) * 60, 128 + (R() - 0.5) * 60, 30 + R() * 50, 0.9);
  for (let k = 0; k < 40; k++) { const a = R() * 6.28, d = 60 + R() * 60; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + R() * 9, 0.95); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  _stains[i % 5] = t;
  return t;
}

// ── 내 팔
interface ArmBuild { group: THREE.Group; prox: THREE.Group; dist: THREE.Group; hand: Hand | null; cut: THREE.Vector3; dir: THREE.Vector3 }

export class PlayerArms {
  group = new THREE.Group();
  arms: Record<'left' | 'right', ArmBuild | null> = { left: null, right: null };
  private key = '';
  constructor() { this.group.name = 'player-arms'; }

  setBody(b: Body, force = false) {
    const key = `${b.leftArm}|${b.rightArm}`;
    if (key === this.key && !force) return;
    this.key = key;
    for (const side of ['left', 'right'] as const) {
      const old = this.arms[side];
      if (old) this.group.remove(old.group);
      this.arms[side] = buildArm(side === 'left' ? -1 : 1, side === 'left' ? b.leftArm : b.rightArm);
      this.group.add(this.arms[side]!.group);
    }
  }

  update(t: number) {
    for (const side of ['left', 'right'] as const) {
      const a = this.arms[side];
      if (!a?.hand) continue;
      const s = side === 'left' ? 0 : 1.3;
      // 긴장한 손가락: 상을 움켜쥐었다 폈다, 가끔 떨린다
      const shiver = Math.max(0, Math.sin(t * 0.7 + s) - 0.7) * 0.4;
      a.hand.curl([0.25, 0.28, 0.3, 0.32, 0.36].map((c, i) => c + Math.sin(t * 1.3 + i * 0.4 + s) * 0.05 + Math.sin(t * 31 + i) * shiver * 0.08));
      a.group.position.y = Math.sin(t * 0.9 + s) * 0.008;
    }
  }
}

function buildArm(s: number, state: 'ok' | 'lost' | 'yokai'): ArmBuild {
  const M = mats();
  const group = new THREE.Group();
  const prox = new THREE.Group();
  const dist = new THREE.Group();
  group.add(prox, dist);
  const W = V(s * 4.0, 0.15, 3.05); // 손목
  const F = V(s * 4.25, 0.26, 4.35); // 소매 끝
  const E = V(s * 4.7, 0.5, 6.0); // 팔꿈치 (화면 밖)
  const S = V(s * 3.6, 3.0, 8.4); // 어깨
  const cut = lerpV(W, F, 0.45);
  const dir = F.clone().sub(W).normalize();
  const skinM = state === 'yokai' ? M.yokai : M.skin;
  // 소매: 넓은 저고리 소매, 흙과 피에 절었다
  const sleeve = new THREE.Mesh(taperTube([F.clone().add(V(0, 0.02, -0.05)), F.clone().add(V(s * 0.1, 0.1, 0.6)), E, S], (t) => 0.3 + t * 0.25, 40, 18), M.sleeve);
  sleeve.castShadow = true;
  prox.add(sleeve);
  const forearmR = (t: number) => (state === 'yokai' ? 0.15 : 0.13) + t * 0.035;
  // 소매 안쪽에서 잘린 곳까지 (몸통 쪽)
  prox.add(new THREE.Mesh(taperTube([F, cut], (t) => forearmR(1 - t * 0.45), 12, 14), skinM));
  let hand: Hand | null = null;
  if (state === 'lost') {
    // 붕대로 감은 그루터기. 피가 배어 나온다
    const band = new THREE.Mesh(taperTube([lerpV(cut, F, 0.55), cut.clone().add(dir.clone().multiplyScalar(-0.04))], (t) => forearmR(0.6) + 0.035 - t * 0.02, 10, 14), M.bandage);
    prox.add(band);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(forearmR(0.5) + 0.02, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.bandage);
    cap.position.copy(cut).add(dir.clone().multiplyScalar(-0.03));
    cap.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().negate());
    prox.add(cap);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.38, 24), new THREE.MeshStandardMaterial({ map: stainTexture(3), transparent: true, depthWrite: false, roughness: 0.15 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(cut.x, 0.012, cut.z - 0.15);
    prox.add(pool);
  } else {
    dist.add(new THREE.Mesh(taperTube([cut, W], (t) => forearmR(0.55 - t * 0.55), 12, 14), skinM));
    hand = makeHand(skinM, { size: 0.6, long: state === 'yokai' ? 1.35 : 1, claw: state === 'yokai' ? 0.8 : 0, nails: state === 'yokai' ? '#0a0806' : '#b8907a', seed: 300 + s });
    hand.group.position.copy(W).add(V(-s * 0.03, -0.07, -0.3));
    hand.group.rotation.y = s * 0.3;
    hand.group.rotation.z = -s * 0.12;
    dist.add(hand.group);
  }
  return { group, prox, dist, hand, cut, dir };
}

// ── 화면에 튀는 피 (캔버스 오버레이)
export function screenBlood(side: number, amount = 1) {
  const cv = document.createElement('canvas');
  cv.width = 960; cv.height = 540;
  cv.className = 'gore-screen';
  const g = cv.getContext('2d')!;
  const cx = side < 0 ? 260 : side > 0 ? 700 : 480;
  for (let i = 0; i < 70 * amount; i++) {
    const a = Math.random() * 6.28, d = Math.pow(Math.random(), 1.6) * 420;
    const x = cx + Math.cos(a) * d, y = 220 + Math.sin(a) * d * 0.6, r = 2 + Math.random() * (d < 120 ? 40 : 14);
    const grd = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    grd.addColorStop(0, 'rgba(150,10,14,0.95)');
    grd.addColorStop(0.8, 'rgba(90,0,4,0.92)');
    grd.addColorStop(1, 'rgba(60,0,2,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // 흘러내리는 줄기
  for (let i = 0; i < 14 * amount; i++) {
    const x = cx + (Math.random() - 0.5) * 520, y0 = 120 + Math.random() * 200, len = 60 + Math.random() * 300, w = 2 + Math.random() * 7;
    const grd = g.createLinearGradient(0, y0, 0, y0 + len);
    grd.addColorStop(0, 'rgba(110,0,6,0.95)');
    grd.addColorStop(1, 'rgba(70,0,2,0.9)');
    g.fillStyle = grd;
    g.fillRect(x - w / 2, y0, w, len);
    g.beginPath(); g.arc(x, y0 + len, w * 0.9, 0, 7); g.fill();
  }
  document.body.append(cv);
  requestAnimationFrame(() => cv.classList.add('drip'));
  setTimeout(() => cv.classList.add('gone'), 3800);
  setTimeout(() => cv.remove(), 6500);
}

// 장면 연출에 필요한 무대 기능 (stage.ts가 채운다)
export interface CineHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  arms: PlayerArms;
  blood: BloodSpray;
  bloodFloor: number;
  moveCam(pos: THREE.Vector3, look: THREE.Vector3, ms: number): Promise<void>;
  resetCam(ms: number): Promise<void>;
  flash(color: string, amount: number): void;
  shakeCam(a: number): void;
  stain(x: number, z: number, r: number, y?: number): void;
  yokaiMouth(): THREE.Vector3;
  yokaiLaugh(): void;
}

function ghoulHand(size = 0.9) {
  const h = makeHand(mats().ghoul, { size, long: 1.5, claw: 0.9, nails: '#0e0a06', seed: 77 });
  // 손목에서 어둠 속으로 이어지는 팔
  const fore = new THREE.Mesh(taperTube([V(0, 0, size * 0.45), V(0, 0.05, size * 1.6), V(0, 0.1, size * 3.6)], (t) => size * (0.17 + t * 0.08), 16, 12), mats().ghoul);
  h.group.add(fore);
  return h;
}

// ── 팔: 작두
export async function armCine(st: CineHost, side: 'left' | 'right') {
  const s = side === 'left' ? -1 : 1;
  const arm = st.arms.arms[side];
  if (!arm) return;
  const M = mats();
  const C = arm.cut.clone();
  await st.moveCam(V(s * 2.0, 3.3, 6.6), V(s * 3.8, 0.1, 3.4), 1100);
  // 작두: 나무 받침과 쇠날
  const jak = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 0.55), M.wood);
  base.position.set(C.x - s * 0.15, 0.07, C.z);
  base.castShadow = base.receiveShadow = true;
  const pivot = new THREE.Group();
  pivot.position.set(C.x - s * 1.15, 0.22, C.z);
  const bladeGeo = new THREE.BoxGeometry(2.1, 0.32, 0.035);
  bladeGeo.translate(s * 1.05, 0.12, 0);
  const blade = new THREE.Mesh(bladeGeo, M.steel.clone());
  blade.castShadow = true;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.8, 12), M.wood);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(s * 2.4, 0.2, 0);
  pivot.add(blade, handle);
  pivot.rotation.z = s * 1.1;
  jak.add(base, pivot);
  jak.position.y = 4;
  st.scene.add(jak);
  sfx.drum();
  await tween(500, (k) => { jak.position.y = 4 * (1 - k); }, ease.outCubic);
  sfx.crack();
  st.shakeCam(0.1);
  // 손이 떨린다. 칼날이 천천히 올라간다
  sfx.scrape();
  const h = arm.hand;
  await tween(1500, (k) => {
    pivot.rotation.z = s * (1.1 + k * 0.25);
    if (h) h.curl([0.6, 0.7, 0.8, 0.85, 0.9].map((c) => c * (0.5 + Math.random() * 0.5)));
  }, ease.inOutCubic);
  sfx.heart();
  await sleep(450);
  sfx.heart();
  await sleep(350);
  // 내리친다
  await tween(110, (k) => { pivot.rotation.z = s * 1.35 * (1 - k); }, ease.inCubic);
  sfx.chop();
  sfx.crack();
  sfx.scream();
  st.flash('#8a0000', 1);
  st.shakeCam(0.9);
  (blade.material as THREE.MeshPhysicalMaterial).color.set('#5a2a24');
  st.blood.burst(C.clone().add(V(0, 0.15, 0)), V(-s * 0.2, 1, 0.5), 700, 3.2, 0.6);
  screenBlood(s, 1);
  st.stain(C.x, C.z, 0.9);
  // 잘린 쪽이 떨어져 나가 끌려간다
  const d = arm.dist;
  const p0 = d.position.clone();
  await tween(260, (k) => { d.position.set(p0.x - s * 0.15 * k, p0.y + Math.sin(k * Math.PI) * 0.25, p0.z - 0.2 * k); d.rotation.z = s * 0.3 * k; });
  if (h) h.curl(0.9);
  for (let i = 0; i < 6; i++) {
    st.blood.burst(C.clone().add(V(0, 0.1, 0.05)), V(-s * 0.1, 0.8, -0.3), 120 - i * 15, 2.2 - i * 0.25, 0.4);
    sfx.squelch();
    await sleep(240);
  }
  // 어둠 속에서 무엇이 잘린 팔을 끌어간다
  const g = ghoulHand(0.85);
  g.group.position.set(W0(C, s).x, 0.12, -3.4);
  g.group.rotation.y = Math.PI;
  st.scene.add(g.group);
  g.curl(0.1);
  const grab = d.getWorldPosition(new THREE.Vector3()).add(V(arm.cut.x - s * 0.1, 0, C.z - 0.6));
  await tween(900, (k) => { g.group.position.set(grab.x, 0.12, -3.4 + (grab.z + 0.5 + 3.4) * k); }, ease.outCubic);
  g.curl(0.85);
  sfx.squelch();
  const ds = d.position.clone(), gs = g.group.position.clone();
  let last = 0;
  await tween(1700, (k) => {
    const dz = -k * 6.5;
    d.position.set(ds.x, ds.y, ds.z + dz);
    g.group.position.set(gs.x, gs.y, gs.z + dz);
    if (k - last > 0.1) { last = k; st.stain(C.x - s * 0.1, C.z - 0.5 + dz, 0.35 + Math.random() * 0.15); }
  }, ease.inCubic);
  st.scene.remove(g.group);
  st.yokaiLaugh();
  sfx.laugh();
  await tween(400, (k) => { jak.position.y = k * 5; });
  st.scene.remove(jak);
  await st.resetCam(900);
}
const W0 = (c: THREE.Vector3, s: number) => V(c.x - s * 0.1, 0, c.z);

// ── 다리: 도끼
export async function legCine(st: CineHost, side: 'left' | 'right') {
  const s = side === 'left' ? -1 : 1;
  const M = mats();
  const FY = -1.2;
  const H = V(s * 0.95, FY + 0.45, 9.6), K = V(s * 1.2, FY + 0.32, 7.6), A = V(s * 1.3, FY + 0.18, 5.9);
  const C = lerpV(K, A, 0.38);
  const leg = new THREE.Group();
  const prox = new THREE.Group(), dist = new THREE.Group();
  leg.add(prox, dist);
  prox.add(new THREE.Mesh(taperTube([H, K, C], (t) => 0.36 - t * 0.12, 30, 16), M.pants));
  dist.add(new THREE.Mesh(taperTube([C, lerpV(C, A, 0.85)], (t) => 0.24 - t * 0.05, 12, 16), M.pants));
  dist.add(new THREE.Mesh(taperTube([lerpV(C, A, 0.82), A], () => 0.12, 6, 12), M.skin));
  // 버선 신은 발
  const foot = new THREE.Mesh(taperTube([A.clone().add(V(0, -0.02, 0.1)), A.clone().add(V(0, -0.1, -0.25)), A.clone().add(V(0, -0.12, -0.6)), A.clone().add(V(0, -0.02, -0.82))], (t) => 0.15 - t * 0.07, 16, 12), M.bandage);
  dist.add(foot);
  for (const m of [...prox.children, ...dist.children]) m.castShadow = true;
  st.scene.add(leg);
  const lamp = new THREE.PointLight('#ff9a5a', 40, 9, 1.4);
  lamp.position.set(s * 2.6, 1.0, 7.5);
  st.scene.add(lamp);
  st.bloodFloor = FY;
  await st.moveCam(V(s * 2.8, 2.0, 10.6), V(s * 1.15, FY, 6.8), 1300);
  // 도끼
  const axe = new THREE.Group();
  const piv = V(C.x + s * 1.8, FY + 1.6, C.z);
  axe.position.copy(piv);
  const L = Math.hypot(1.8, 1.6);
  const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, L + 0.3, 10), M.wood);
  hd.position.y = -(L + 0.3) / 2 + 0.3;
  const headGeo = new THREE.BoxGeometry(0.55, 0.42, 0.07);
  headGeo.translate(-0.1, 0, 0);
  const head = new THREE.Mesh(headGeo, M.steel.clone());
  head.position.set(0, -L + 0.05, 0);
  head.rotation.z = Math.PI / 2;
  axe.add(hd, head);
  const hit = -s * 0.844, up = s * 3.0;
  axe.rotation.z = up;
  st.scene.add(axe);
  sfx.scrape();
  await sleep(700);
  sfx.heart();
  await sleep(500);
  // 첫 번째: 뼈에 박힌다
  await tween(150, (k) => { axe.rotation.z = up + (hit - up) * k; }, ease.inCubic);
  sfx.chop(); sfx.crack(); sfx.scream();
  st.flash('#7a0000', 0.9);
  st.shakeCam(0.7);
  st.blood.burst(C.clone().add(V(0, 0.2, 0)), V(s * 0.3, 1, 0), 400, 2.6, 0.5);
  st.stain(C.x, C.z, 0.7, FY + 0.01);
  screenBlood(s, 0.6);
  (head.material as THREE.MeshPhysicalMaterial).color.set('#5a2420');
  await sleep(700);
  // 비틀어 뽑고 다시 든다
  sfx.squelch();
  await tween(500, (k) => { axe.rotation.z = hit + (s * 2.4 - hit) * ease.outCubic(k); });
  await sleep(250);
  await tween(130, (k) => { axe.rotation.z = s * 2.4 + (hit - s * 2.4) * k; }, ease.inCubic);
  sfx.chop(); sfx.crack();
  st.flash('#9a0000', 1);
  st.shakeCam(1);
  st.blood.burst(C.clone().add(V(0, 0.2, 0)), V(s * 0.4, 1.1, -0.2), 800, 3.4, 0.6);
  st.stain(C.x + s * 0.3, C.z, 1.1, FY + 0.012);
  screenBlood(-s, 0.8);
  // 잘린 다리가 상 밑 어둠으로 끌려간다
  await tween(220, (k) => { dist.position.set(-s * 0.1 * k, 0, -0.15 * k); });
  for (let i = 0; i < 4; i++) { st.blood.burst(C.clone().add(V(0, 0.15, 0)), V(0, 0.6, 0.2), 120, 1.8, 0.4); await sleep(200); }
  const g = ghoulHand(1.0);
  g.group.position.set(A.x, FY + 0.15, 2.6);
  g.group.rotation.y = Math.PI;
  st.scene.add(g.group);
  await tween(700, (k) => { g.group.position.z = 2.6 + (A.z - 1.2 - 2.6) * k; }, ease.outCubic);
  g.curl(0.85);
  sfx.squelch();
  const gz = g.group.position.z;
  let last = 0;
  await tween(1500, (k) => {
    dist.position.z = -0.15 - k * 6;
    g.group.position.z = gz - k * 6;
    if (k - last > 0.12) { last = k; st.stain(A.x, A.z - k * 6, 0.4, FY + 0.01); }
  }, ease.inCubic);
  st.scene.remove(g.group);
  st.yokaiLaugh();
  sfx.laugh();
  await sleep(500);
  st.scene.remove(axe, lamp);
  await st.resetCam(1000);
  st.scene.remove(leg);
  st.bloodFloor = 0;
}

// ── 눈: 요괴 손가락이 파낸다
export async function eyeCine(st: CineHost, side: 'left' | 'right') {
  const s = side === 'left' ? -1 : 1;
  const cam = st.camera.position.clone();
  const fwd = st.camera.getWorldDirection(new THREE.Vector3());
  const right = new THREE.Vector3().crossVectors(fwd, st.camera.up).normalize();
  const eyeAt = cam.clone().addScaledVector(fwd, 0.35).addScaledVector(right, s * 0.09);
  const g = ghoulHand(0.75);
  const start = st.yokaiMouth().add(V(s * 0.6, -0.6, 1.2));
  g.group.position.copy(start);
  g.curl([0.8, 0, 0.05, 0.9, 0.95]);
  st.scene.add(g.group);
  const aim = (p: THREE.Vector3) => { g.group.position.copy(p); g.group.lookAt(p.clone().sub(eyeAt).add(p)); };
  aim(start);
  sfx.laugh();
  // 천천히, 떨리며 다가온다
  const near = eyeAt.clone().addScaledVector(fwd, 1.3);
  await tween(2200, (k) => {
    const p = lerpV(start, near, k);
    p.x += Math.sin(k * 40) * 0.02; p.y += Math.cos(k * 33) * 0.02;
    aim(p);
    g.curl([0.8, Math.sin(k * 9) * 0.15, 0.05 + Math.sin(k * 7) * 0.1, 0.9, 0.95]);
  }, ease.inOutCubic);
  sfx.heart();
  await sleep(500);
  sfx.heart();
  await sleep(300);
  // 찌른다
  await tween(120, (k) => aim(lerpV(near, eyeAt.clone().addScaledVector(fwd, 0.15), k)), ease.inCubic);
  sfx.squelch(); sfx.scream();
  st.flash('#6a0000', 1);
  st.shakeCam(0.9);
  screenBlood(s, 1.3);
  await sleep(500);
  g.curl([0.8, 0.55, 0.6, 0.9, 0.95]);
  sfx.squelch();
  st.shakeCam(0.5);
  await sleep(400);
  // 뽑아 간다. 손가락 사이에 눈알과 신경줄이 딸려 나온다
  const eye = eyeball(0.11, '#5a3a1a', { sclera: '#e8dcd0', glow: 0 });
  const nerve = new THREE.Mesh(taperTube([V(0, 0, 0.08), V(0.02, -0.06, 0.3), V(-0.03, -0.12, 0.6)], (t) => 0.025 - t * 0.012, 16, 8), new THREE.MeshPhysicalMaterial({ color: '#7a1018', roughness: 0.3, clearcoat: 1 }));
  eye.add(nerve);
  eye.position.set(0, 0.1, -0.85);
  g.group.add(eye);
  const back = g.group.position.clone();
  const mouth = st.yokaiMouth();
  await tween(1300, (k) => aim(lerpV(back, mouth.clone().add(V(0, -0.2, 0.9)), ease.inOutCubic(k))));
  st.yokaiLaugh();
  await sleep(500);
  // 삼킨다
  await tween(300, (k) => { eye.scale.setScalar(1 - k); });
  sfx.squelch(); sfx.crack();
  await sleep(300);
  sfx.squelch(0.15);
  await tween(600, (k) => aim(lerpV(mouth.clone().add(V(0, -0.2, 0.9)), mouth.clone().add(V(s * 1.5, -2, -0.5)), k)));
  st.scene.remove(g.group);
}

export async function sacrificeCine(st: CineHost, p: Part) {
  if (p === 'leftArm') return armCine(st, 'left');
  if (p === 'rightArm') return armCine(st, 'right');
  if (p === 'leftLeg') return legCine(st, 'left');
  if (p === 'rightLeg') return legCine(st, 'right');
  if (p === 'leftEye') return eyeCine(st, 'left');
  return eyeCine(st, 'right');
}
