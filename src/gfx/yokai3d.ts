// 3D 요괴 9종. 촛불 빛을 실제로 받는 살, 움직이는 턱, 너를 따라오는 눈, 상 위를 두드리는 손가락.
import * as THREE from 'three';
import type { Yokai } from '../core/yokai';
import { sculptHead, addJaw, skinMaterial, teethRow, eyeball, taperTube, makeHand, hairStrands, rng, type FaceOpts, type Hand } from './flesh';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ── 입자 (불꽃·연기·물방울)
export class Particles {
  points: THREE.Points;
  private vel: Float32Array;
  private life: Float32Array;
  private max: number;
  private head = 0;
  private acc = 0;
  constructor(public o: { max: number; color: string; size: number; additive?: boolean; rate: number; spawn: (p: THREE.Vector3, v: THREE.Vector3) => void; life: number; gravity?: number; opacity?: number }) {
    this.max = o.max;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(o.max * 3).fill(-999), 3));
    geo.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(o.max), 1));
    this.vel = new Float32Array(o.max * 3);
    this.life = new Float32Array(o.max);
    const mat = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(o.color) }, size: { value: o.size * 300 }, op: { value: o.opacity ?? 1 } },
      vertexShader: 'attribute float alpha; varying float va; uniform float size; void main(){ va = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * (0.4 + alpha) / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 color; uniform float op; varying float va; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; float a = smoothstep(0.5, 0.0, d) * va * op; gl_FragColor = vec4(color * (1.0 + va), a); }',
      transparent: true, depthWrite: false, blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }
  update(dt: number) {
    const p = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const a = this.points.geometry.attributes.alpha as THREE.BufferAttribute;
    this.acc += this.o.rate * dt;
    const tmpP = new THREE.Vector3(), tmpV = new THREE.Vector3();
    while (this.acc >= 1) {
      this.acc--;
      const i = this.head; this.head = (this.head + 1) % this.max;
      this.o.spawn(tmpP, tmpV);
      p.setXYZ(i, tmpP.x, tmpP.y, tmpP.z);
      this.vel[i * 3] = tmpV.x; this.vel[i * 3 + 1] = tmpV.y; this.vel[i * 3 + 2] = tmpV.z;
      this.life[i] = this.o.life * (0.6 + Math.random() * 0.8);
    }
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { a.setX(i, 0); continue; }
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= (this.o.gravity ?? 0) * dt;
      p.setXYZ(i, p.getX(i) + this.vel[i * 3] * dt, p.getY(i) + this.vel[i * 3 + 1] * dt, p.getZ(i) + this.vel[i * 3 + 2] * dt);
      a.setX(i, Math.max(0, Math.min(1, this.life[i] / this.o.life)));
    }
    p.needsUpdate = true; a.needsUpdate = true;
  }
}

export interface YokaiRig {
  group: THREE.Group;
  head: THREE.Group;
  skins: THREE.MeshPhysicalMaterial[];
  eyes: THREE.Mesh[];
  update(t: number, dt: number, look: THREE.Vector3): void;
  laugh(): void;
  dispose(): void;
}

interface HeadBuild { group: THREE.Group; jawU: { jaw: { value: number } } | null; jaw: THREE.Group; eyes: THREE.Mesh[]; mat: THREE.MeshPhysicalMaterial; size: THREE.Vector3; mouthY: number }

// 얼굴 하나를 짓는다
function buildHead(face: FaceOpts, skin: Parameters<typeof skinMaterial>[0], eye: { color: string; size?: number; slit?: boolean; blind?: boolean; glow?: number; sclera?: string; hollow?: boolean }, teeth: { upper: number; lower: number; len: number; sharp?: number; color?: string } | null): HeadBuild {
  const group = new THREE.Group();
  const geo = sculptHead(face);
  const mat = skinMaterial({ ...skin, vertexColors: true });
  const [sx, sy, sz] = face.scale;
  const my = (face.mouthY ?? -0.38) * sy;
  const pivot = V(0, my + 0.04 * sy, -0.25 * sz);
  const jawU = addJaw(mat, my, pivot);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  // 입속 어둠 (턱이 벌어지면 보인다)
  const cav = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#0e0102', side: THREE.DoubleSide }));
  cav.scale.set(sx * 0.3 * Math.min(1.8, face.mouthWidth ?? 1), sy * 0.16, sz * 0.35);
  cav.position.set(0, my - 0.05 * sy, sz * 0.22);
  group.add(cav);
  const jaw = new THREE.Group();
  jaw.position.copy(pivot);
  group.add(jaw);
  if (teeth) {
    const mw = (face.mouthWidth ?? 1) * 0.32 * sx * 1.6;
    mesh.updateMatrixWorld(true);
    const rc = new THREE.Raycaster(V(0, my + 0.01, 5), V(0, 0, -1));
    const mh = rc.intersectObject(mesh)[0];
    const zf = (mh ? mh.point.z : sz * 0.8) - 0.02 * sz;
    const up = teethRow({ count: teeth.upper, width: mw, len: teeth.len, sharp: teeth.sharp, seed: 11, color: teeth.color, curve: 0.25 * sz });
    up.position.set(0, my + 0.025 * sy, zf);
    group.add(up);
    const lo = teethRow({ count: teeth.lower, width: mw * 0.92, len: teeth.len * 0.8, sharp: teeth.sharp, seed: 23, color: teeth.color, curve: 0.25 * sz, lower: true });
    lo.position.set(0, my - 0.03 * sy - pivot.y, zf - pivot.z - 0.02);
    jaw.add(lo);
  }
  // 눈
  const eyes: THREE.Mesh[] = [];
  const sp = face.socketSpread ?? 0.34, syy = face.socketY ?? 0.16;
  const sockets: [number, number][] = [[-sp, syy], [sp, syy], ...(face.extraEyes ?? [])];
  mesh.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  for (const [ex, ey] of sockets) {
    const dz = Math.sqrt(Math.max(0.05, 1 - ex * ex - ey * ey));
    const r = (eye.size ?? 0.12) * Math.min(sx, sy) * 0.85;
    const e = eyeball(r, eye.color, { slit: eye.slit, blind: eye.blind, glow: eye.glow, sclera: eye.hollow ? '#050202' : eye.sclera });
    // 실제 얼굴 표면을 찾아 눈구멍 속으로 박아 넣는다
    const dir = V(ex * sx, ey * sy, dz * sz).normalize();
    ray.set(dir.clone().multiplyScalar(5), dir.clone().negate());
    const hit = ray.intersectObject(mesh)[0];
    const surf = hit ? hit.point : dir.clone().multiplyScalar(sz * 0.8);
    e.position.copy(surf).addScaledVector(dir, -r * (eye.hollow ? 1.6 : 0.75));
    group.add(e);
    eyes.push(e);
  }
  return { group, jawU, jaw, eyes, mat, size: V(sx, sy, sz), mouthY: my };
}

function cloth(color: string, seed: number) {
  return skinMaterial({ seed, base: color, dark: '#000000', rough: 0.95, bump: 1.6, freq: 10, blood: 0.15 });
}

// 어깨·몸통 (어둠 속으로 사라지는 덩어리)
function torso(mat: THREE.Material, w: number, h: number, d: number, y: number, seed: number) {
  const geo = new THREE.SphereGeometry(1, 48, 32);
  const p = geo.attributes.position as THREE.BufferAttribute;
  const R = rng(seed);
  const ph = R() * 10;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), yy = p.getY(i), z = p.getZ(i);
    const shoulder = yy > 0.3 ? 1 + (yy - 0.3) * -0.9 : 1;
    x *= shoulder; z *= shoulder;
    const f = 1 + Math.sin(x * 9 + ph) * 0.03 + Math.sin(yy * 13 + x * 3) * 0.02; // 옷 주름
    p.setXYZ(i, x * w * f, yy * h, z * d * f);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// 어깨에서 손까지 팔 (소매)
// 몸을 상 쪽으로 숙이게 내리는 양 (손은 상 위에 그대로)
const DROP = new THREE.Vector3(0, 0.85, 0.35);

function arm(mat: THREE.Material, from: THREE.Vector3, elbow: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number) {
  const m = new THREE.Mesh(taperTube([from, elbow, to], (t) => r0 + (r1 - r0) * t, 40, 14), mat);
  m.castShadow = true;
  return m;
}

function horn(mat: THREE.Material, base: THREE.Vector3, dir: number, len: number, curl: number, r: number) {
  const pts = [base, base.clone().add(V(dir * len * 0.35, len * 0.35, 0)), base.clone().add(V(dir * len * 0.6, len * 0.75, -len * 0.1 * curl)), base.clone().add(V(dir * len * (0.5 - curl * 0.3), len * 1.05, -len * 0.3 * curl))];
  const m = new THREE.Mesh(taperTube(pts, (t) => r * (1 - t * 0.92), 48, 12), mat);
  m.castShadow = true;
  return m;
}

export function buildYokai(y: Yokai): YokaiRig {
  const group = new THREE.Group();
  const head = new THREE.Group();
  const skins: THREE.MeshPhysicalMaterial[] = [];
  let eyes: THREE.Mesh[] = [];
  const hands: { h: Hand; base: THREE.Vector3; phase: number; grip?: boolean }[] = [];
  const hairs: { uniforms: { time: { value: number } } }[] = [];
  const parts: Particles[] = [];
  const extra: ((t: number, dt: number) => void)[] = [];
  let jawU: { jaw: { value: number } } | null = null;
  let jawG: THREE.Group | null = null;
  let jawIdle = 0.1, jawChatter = 0;
  let headBase = V(0, 1.5, 0);
  let float = 0;
  const seedN = y.id.length * 31 + y.id.charCodeAt(0);

  const addHands = (mat: THREE.Material, size: number, o: { long?: number; claw?: number; nails?: string; spread?: number; z?: number; sleeve?: THREE.Material; shoulderY?: number; shoulderX?: number; grip?: boolean }) => {
    const sp = o.spread ?? 1.6;
    for (const sx of [-1, 1]) {
      const h = makeHand(mat, { size, long: o.long, claw: o.claw, nails: o.nails, seed: seedN + sx });
      // 상 위 (요괴 쪽 가장자리). 손끝이 플레이어를 향한다
      const base = V(sx * sp, -1.83 + size * 0.1, o.z ?? 1.25);
      h.group.position.copy(base);
      h.group.rotation.y = Math.PI + sx * 0.25;
      if (o.grip) h.group.rotation.x = 0.5;
      h.group.userData.anchor = true;
      group.add(h.group);
      hands.push({ h, base, phase: sx * 1.7 + seedN, grip: o.grip });
      if (o.sleeve) {
        const sh = V(sx * (o.shoulderX ?? 1.1), (o.shoulderY ?? 0.2) - DROP.y, -0.3 + DROP.z);
        const wrist = base.clone().add(V(0, 0.05, -size * 0.35));
        const am = arm(o.sleeve, sh, V(sx * (sp + 0.35), (sh.y + wrist.y) * 0.5 - 0.2, (sh.z + wrist.z) * 0.5 - 0.3), wrist, size * 0.32, size * 0.24);
        am.userData.anchor = true;
        group.add(am);
      }
    }
  };

  switch (y.shape) {
    case 'wisp': {
      // 도깨비불: 그을린 해골 얼굴이 푸른 불 속에 떠 있다. 턱이 덜렁거린다.
      const hb = buildHead({ scale: [0.72, 0.88, 0.78], socketDepth: 0.26, socketSize: 0.2, nose: -0.3, cheek: -0.09, mouthWidth: 1.15, mouthDepth: 0.13, chin: 0.05, lump: 0.025, seed: 3, gaunt: 1, lipless: 1, tears: 0.4 },
        { seed: 31, base: '#2a2624', dark: '#040406', cracks: 0.6, crackGlow: '#3a8cff', rough: 0.9, bump: 2.2, emissiveIntensity: 1.4, blood: 0.3 },
        { color: '#9fe0ff', size: 0.07, hollow: true, glow: 4 }, { upper: 10, lower: 9, len: 0.11, color: '#b8ae96' });
      head.add(hb.group); skins.push(hb.mat); eyes = hb.eyes; jawU = hb.jawU; jawG = hb.jaw; jawChatter = 1; jawIdle = 0.12;
      headBase = V(0, 1.0, 0.6); float = 1;
      const fire = new Particles({ max: 500, color: '#3a7aff', size: 0.5, additive: true, rate: 160, life: 1.1, spawn: (p, v) => { const a = Math.random() * 6.28, r = 0.55 + Math.random() * 0.35; p.set(Math.cos(a) * r, -0.6 + Math.random() * 0.6, Math.sin(a) * r * 0.7).add(head.position); v.set(-Math.cos(a) * 0.15, 1.2 + Math.random(), -Math.sin(a) * 0.1); } });
      parts.push(fire);
      const glow = new THREE.PointLight('#3a8aff', 12, 6, 1.5);
      glow.position.set(0, 0.2, 0.9);
      head.add(glow);
      extra.push((t) => { glow.intensity = 10 + Math.sin(t * 17) * 3 + Math.random() * 3; });
      break;
    }
    case 'shadow': {
      // 어둑시니: 기름처럼 번들거리는 어둠 덩어리, 눈알 열, 세로로 찢어진 아가리
      const extraEyes: [number, number][] = [[-0.55, 0.5], [0.5, 0.55], [-0.1, 0.72], [0.62, 0.05], [-0.68, -0.05], [-0.48, -0.5], [0.45, -0.55], [0.05, 0.42]];
      const hb = buildHead({ scale: [1.9, 2.3, 1.15], socketDepth: 0.1, socketSize: 0.1, socketSpread: 0.22, socketY: 0.18, nose: 0, cheek: 0, mouthY: -0.12, mouthWidth: 0.55, mouthDepth: 0.22, lump: 0.12, lumpFreq: 2.5, seed: 9, extraEyes },
        { seed: 41, base: '#08070a', dark: '#000000', wet: 0.1, rough: 0.85, bump: 1.4, freq: 14, vein: 0.5 },
        { color: '#d02a10', size: 0.09, glow: 0.9, sclera: '#b8ac94' }, { upper: 9, lower: 9, len: 0.2, sharp: 1, color: '#cbbf9a' });
      hb.group.rotation.z = Math.PI / 2 * 0.0;
      head.add(hb.group); skins.push(hb.mat); eyes = hb.eyes; jawU = hb.jawU; jawG = hb.jaw; jawIdle = 0.1;
      headBase = V(0, 0.9, -0.3);
      const smoke = new Particles({ max: 400, color: '#000000', size: 2.2, rate: 60, life: 3, opacity: 0.55, spawn: (p, v) => { p.set((Math.random() - 0.5) * 4, -1 + Math.random() * 3, (Math.random() - 0.5) * 1.5); v.set((Math.random() - 0.5) * 0.3, 0.25, 0.2); } });
      parts.push(smoke);
      addHands(skinMaterial({ seed: 42, base: '#141018', dark: '#000', wet: 0.7, vein: 0.5 }), 0.8, { long: 1.9, claw: 0.6, spread: 2.0 });
      break;
    }
    case 'giant': {
      // 두억시니: 울퉁불퉁한 거대한 머리, 뿔, 귀까지 찢어진 웃음, 상을 짚은 큰 손
      const skin = { seed: 51, base: '#7a6a5a', dark: '#2a1c14', vein: 0.8, blood: 0.6, bump: 1.6, rough: 0.6, sheen: '#7a2010' };
      const hb = buildHead({ scale: [1.3, 1.15, 1.1], socketDepth: 0.16, brow: 0.14, nose: 0.15, cheek: 0.07, mouthWidth: 1.7, mouthDepth: 0.1, jaw: 0.09, chin: 0.07, lump: 0.07, seed: 5, gaunt: 0.45, lipless: 0.7, tears: 0.5 },
        skin, { color: '#ff3a20', size: 0.11, glow: 2.4 }, { upper: 15, lower: 14, len: 0.2, sharp: 0.4, color: '#c8b484' });
      head.add(hb.group); skins.push(hb.mat); eyes = hb.eyes; jawU = hb.jawU; jawG = hb.jaw;
      const hornMat = skinMaterial({ seed: 52, base: '#c8b89a', dark: '#3a2a1a', rough: 0.45, bump: 2, freq: 40 });
      head.add(horn(hornMat, V(-0.75, 0.75, -0.1), -1, 1.1, 1, 0.17), horn(hornMat, V(0.75, 0.75, -0.1), 1, 1.1, 1, 0.17));
      headBase = V(0, 1.45, -0.2);
      const body = torso(cloth('#2a2018', 53), 2.0, 1.6, 1.0, -0.5, 53);
      group.add(body);
      const sk = skinMaterial(skin);
      skins.push(sk);
      addHands(sk, 1.0, { long: 1.1, claw: 0.5, nails: '#1a1008', spread: 1.75, sleeve: sk, shoulderX: 1.5, shoulderY: 0.3 });
      break;
    }
    case 'tall': {
      // 그슨대: 갓을 쓴 키다리. 가면 같은 하얀 얼굴, 텅 빈 눈, 얇게 찢어진 미소
      const hb = buildHead({ scale: [0.56, 1.15, 0.66], socketDepth: 0.26, socketSize: 0.16, nose: -0.12, cheek: 0.04, mouthWidth: 2.1, mouthDepth: 0.07, chin: 0.1, seed: 7, gaunt: 0.85, lipless: 0.35, tears: 1 },
        { seed: 61, base: '#d6d2c6', dark: '#7a7468', rough: 0.4, bump: 0.6, blood: 0.3 },
        { color: '#c0ff7a', size: 0.06, hollow: true, glow: 3.2 }, null);
      head.add(hb.group); skins.push(hb.mat); eyes = hb.eyes; jawU = hb.jawU; jawG = hb.jaw; jawIdle = 0;
      // 갓 (말총이라 비친다)
      const gatMat = new THREE.MeshPhysicalMaterial({ color: '#050404', roughness: 0.6, transparent: true, opacity: 0.88, side: THREE.DoubleSide });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.02, 64, 1, true), gatMat);
      const brimTop = new THREE.Mesh(new THREE.RingGeometry(0.3, 1.35, 64), gatMat);
      brimTop.rotation.x = -Math.PI / 2;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.75, 32), gatMat);
      crown.position.y = 0.38;
      const gat = new THREE.Group();
      gat.add(brim, brimTop, crown);
      gat.position.y = 0.82;
      gat.rotation.x = -0.12;
      head.add(gat);
      headBase = V(0, 2.55, -0.5);
      const robe = cloth('#0e120c', 62);
      group.add(torso(robe, 0.95, 2.6, 0.6, -0.2, 62));
      const sk = skinMaterial({ seed: 63, base: '#cfcabe', dark: '#6a6458', rough: 0.45, vein: 0.5 });
      skins.push(sk);
      addHands(sk, 0.62, { long: 2.2, claw: 0.3, nails: '#0a0806', spread: 1.25, sleeve: robe, shoulderX: 0.7, shoulderY: 1.9, grip: true, z: 1.35 });
      break;
    }
    case 'beast': {
      // 장산범: 흰 털 덤불 한가운데 사람 얼굴이 귀까지 웃고 있다
      const hb = buildHead({ scale: [0.7, 0.86, 0.72], socketDepth: 0.14, nose: 0.07, cheek: 0.05, mouthWidth: 2.2, mouthDepth: 0.11, chin: 0.04, seed: 8, gaunt: 0.55, lipless: 0.9, tears: 0.6 },
        { seed: 71, base: '#cdbfa8', dark: '#6a5a48', rough: 0.55, blood: 0.5, vein: 0.3 },
        { color: '#ffd84a', size: 0.11, glow: 2.4 }, { upper: 22, lower: 20, len: 0.1, color: '#e0d6bc' });
      head.add(hb.group); skins.push(hb.mat); eyes = hb.eyes; jawU = hb.jawU; jawG = hb.jaw;
      const mane = hairStrands({ collide: V(0.72, 0.88, 0.74), count: 3400, color: '#9a927e', width: 0.016, gravity: 2.2, seed: 72, segs: 9, root: (i, R) => {
        const a = R() * Math.PI * 2, b = R() * Math.PI;
        const d = V(Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b) - 0.6).normalize();
        if (d.z > 0.05 && d.y < 0.75) d.z = -d.z; // 얼굴은 비운다
        const p = d.clone().multiplyScalar(0.75).add(V(0, 0, -0.1));
        return { p, dir: V(d.x, 0.25, d.z), len: 1.4 + R() * 1.4 };
      } });
      head.add(mane.mesh); hairs.push(mane);
      headBase = V(0, 1.35, 0.1);
      const fur = hairStrands({ count: 2600, color: '#7a7262', width: 0.02, gravity: 0.9, seed: 73, segs: 8, root: (i, R) => ({ p: V((R() - 0.5) * 2.6, 0.4 + R() * 0.6, (R() - 0.5) * 0.8), dir: V((R() - 0.5), -0.3, 0.3), len: 1.4 + R() }) });
      group.add(fur.mesh); hairs.push(fur);
      group.add(torso(cloth('#2a2620', 74), 1.4, 1.3, 0.8, -0.6, 74));
      const sk = skinMaterial({ seed: 75, base: '#bfb29a', dark: '#4a3e30', vein: 0.6, rough: 0.6 });
      skins.push(sk);
      addHands(sk, 0.62, { long: 1.5, claw: 0.9, nails: '#1a120a', spread: 1.5 });
      break;
    }
    case 'fox': {
      // 구미호: 넋을 빼놓을 만큼 아름다운 얼굴. 입가의 피 한 줄기, 흰 여우 귀, 아홉 꼬리.
      // 웃을 때만 입이 귀밑까지 찢어진다.
      const hb = buildHead({ scale: [0.56, 0.8, 0.64], socketDepth: 0.06, socketSize: 0.15, socketSpread: 0.34, socketY: 0.13, brow: 0.02, nose: 0.055, cheek: 0.04, mouthY: -0.4, mouthWidth: 0.82, mouthDepth: 0.035, chin: 0.05, seed: 6, vline: 1, makeup: 1, bloodCorner: 1 },
        { seed: 81, base: '#f4e4d8', dark: '#dcbcac', rough: 0.36, bump: 0.25, freq: 30, vein: 0.04, blood: 0, sheen: '#ffb8a8', clearcoat: 0.15 },
        { color: '#f0a018', size: 0.16, slit: true, glow: 1.3, sclera: '#f2ebe2' }, { upper: 14, lower: 13, len: 0.06, sharp: 1, color: '#f4efe6' });
      head.add(hb.group); skins.push(hb.mat); eyes = hb.eyes; jawU = hb.jawU; jawG = hb.jaw; jawIdle = 0;
      // 긴 생머리: 얼굴은 가리지 않고 어깨 뒤로 흘러내린다. 이마 앞 가르마.
      const hair = hairStrands({ count: 3400, color: '#060404', width: 0.012, gravity: 2.0, seed: 82, segs: 16, collide: V(0.58, 0.83, 0.66), root: (i, R) => {
        const a = R() * Math.PI * 2, b = R() * 1.45;
        const d = V(Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b)).normalize();
        if (d.z > 0.25 && d.y < 0.72) d.z = -d.z; // 얼굴은 드러낸다
        const p = V(d.x * 0.56, d.y * 0.81, d.z * 0.64);
        // 가르마에서 양옆으로 넘긴다
        return { p, dir: V(d.x + Math.sign(d.x || 1) * 0.4, 0.1, d.z * 0.5 - 0.15), len: 2.6 + R() * 1.0 };
      } });
      head.add(hair.mesh); hairs.push(hair);
      // 흰 여우 귀
      const earOut = skinMaterial({ seed: 86, base: '#f2ece2', dark: '#c8b8a0', rough: 0.95, bump: 2.4, freq: 70 });
      const earIn = skinMaterial({ seed: 87, base: '#e8a8a0', dark: '#8a4848', rough: 0.7, bump: 0.6 });
      for (const sx of [-1, 1]) {
        const ear = new THREE.Group();
        const og = new THREE.ConeGeometry(0.2, 0.55, 24, 4); og.scale(1, 1, 0.45);
        const ig = new THREE.ConeGeometry(0.14, 0.42, 20, 3); ig.scale(1, 1, 0.3); ig.translate(0, -0.03, 0.05);
        ear.add(new THREE.Mesh(og, earOut), new THREE.Mesh(ig, earIn));
        ear.position.set(sx * 0.34, 0.86, -0.12);
        ear.rotation.set(-0.15, sx * -0.25, sx * -0.38);
        head.add(ear);
        extra.push((t) => { ear.rotation.z = sx * -0.38 + Math.max(0, Math.sin(t * 0.9 + sx * 2)) ** 20 * sx * -0.25; });
      }
      headBase = V(0, 1.5, 0.05);
      // 피 젖은 흰 소복 저고리
      group.add(torso(skinMaterial({ seed: 83, base: '#e8e0d2', dark: '#9a9080', rough: 0.95, bump: 1.3, freq: 10, blood: 1.2 }), 0.9, 1.3, 0.55, -0.6, 83));
      // 꼬리 아홉: 은빛 털
      const furMat = skinMaterial({ seed: 84, base: '#efe6d6', dark: '#a89070', rough: 0.95, bump: 3.2, freq: 70 });
      const tails: THREE.Group[] = [];
      for (let i = 0; i < 9; i++) {
        const tg = new THREE.Group();
        const a = (i / 8 - 0.5) * 2.8;
        const pts = [V(0, 0, 0), V(Math.sin(a) * 0.9, 0.8, -0.4), V(Math.sin(a) * 2.0, 1.8, -0.8), V(Math.sin(a) * 2.6 + Math.sin(a * 3) * 0.4, 2.9, -1.0)];
        const m = new THREE.Mesh(taperTube(pts, (t) => 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.12)) + 0.04, 40, 14), furMat);
        tg.add(m);
        tg.position.set(0, -0.9, -0.9);
        group.add(tg);
        tails.push(tg);
      }
      extra.push((t) => tails.forEach((tg, i) => { tg.rotation.z = Math.sin(t * 0.8 + i) * 0.1; tg.rotation.x = Math.sin(t * 0.6 + i * 1.3) * 0.07; }));
      const sk = skinMaterial({ seed: 85, base: '#f2e2d6', dark: '#d0b0a0', rough: 0.4, bump: 0.3 });
      skins.push(sk);
      addHands(sk, 0.42, { long: 1.45, claw: 0.55, nails: '#5a0408', spread: 1.15 });
      break;
    }
    case 'water': {
      // 물귀신: 불어 터진 푸른 살, 젖은 머리카락이 얼굴을 덮는다. 한쪽 눈만 하얗게
      const hb = buildHead({ scale: [0.66, 0.86, 0.7], socketDepth: 0.14, nose: 0.05, cheek: -0.02, mouthWidth: 1.3, mouthDepth: 0.1, lump: 0.04, seed: 4, gaunt: 0.25, lipless: 0.7, tears: 0.5 },
        { seed: 91, base: '#8a9a98', dark: '#2a3a40', vein: 1.2, wet: 0.95, rough: 0.5, clearcoat: 1, blood: 0.2 },
        { color: '#a0b0b0', size: 0.12, blind: true, glow: 0.6, sclera: '#c8ccc4' }, { upper: 11, lower: 10, len: 0.08, color: '#9a9478' });
      head.add(hb.group); skins.push(hb.mat); eyes = hb.eyes; jawU = hb.jawU; jawG = hb.jaw; jawIdle = 0.18;
      const hair = hairStrands({ count: 2800, color: '#030505', width: 0.014, gravity: 1.8, seed: 92, wet: true, segs: 14, collide: V(0.66, 0.86, 0.7), root: (i, R) => {
        const a = (R() - 0.5) * Math.PI * 1.5, b = 0.1 + R() * 0.85;
        const d = V(Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b)).normalize();
        const p = V(d.x * 0.68, d.y * 0.88, d.z * 0.73);
        // 가르마: 가운데 오른쪽은 비워 눈 하나가 보이게
        const front = d.z > 0.2 && d.x > -0.05 && d.x < 0.55;
        return { p, dir: front ? V(1, 0.1, 0.2) : V(d.x, 0.1, Math.max(0.25, d.z)), len: front ? 1.0 + R() * 0.5 : 2.2 + R() * 1.2 };
      } });
      head.add(hair.mesh); hairs.push(hair);
      headBase = V(0, 1.25, 0.2);
      group.add(torso(cloth('#6a6c64', 93), 0.95, 1.3, 0.6, -0.75, 93));
      const sk = skinMaterial({ seed: 94, base: '#8a9a98', dark: '#2a3a40', vein: 1.2, wet: 0.9, clearcoat: 1 });
      skins.push(sk);
      addHands(sk, 0.55, { long: 1.35, claw: 0.2, nails: '#2a3030', spread: 1.3, grip: true, z: 1.45 });
      const drip = new Particles({ max: 300, color: '#1a2a2e', size: 0.07, rate: 25, life: 1.2, gravity: 9, opacity: 0.6, spawn: (p, v) => { p.set((Math.random() - 0.5) * 1.2, 0.2, 0.6 + Math.random() * 0.2).add(head.position); v.set(0, 0, 0); } });
      parts.push(drip);
      break;
    }
    case 'horned': {
      // 강철이: 갈라진 가죽 틈으로 불이 새는 짐승. 아가리 속이 타오른다
      const hb = buildHead({ scale: [1.15, 0.98, 1.35], socketDepth: 0.15, socketY: 0.24, brow: 0.16, nose: -0.15, cheek: 0.08, mouthWidth: 1.5, mouthDepth: 0.12, jaw: 0.06, snout: 0.22, lump: 0.05, seed: 2, gaunt: 0.35, lipless: 1 },
        { seed: 101, base: '#5a4a3a', dark: '#1a120a', cracks: 0.55, crackGlow: '#ff5a10', rough: 0.75, bump: 2.2, emissiveIntensity: 1.1 },
        { color: '#ffb04a', size: 0.1, slit: true, glow: 3.5 }, { upper: 12, lower: 12, len: 0.24, sharp: 1, color: '#b8a070' });
      head.add(hb.group); skins.push(hb.mat); eyes = hb.eyes; jawU = hb.jawU; jawG = hb.jaw; jawIdle = 0.15;
      const hornMat = skinMaterial({ seed: 102, base: '#2a2018', dark: '#000', rough: 0.4, bump: 3, freq: 50 });
      head.add(horn(hornMat, V(-0.8, 0.6, -0.2), -1, 1.6, 0.4, 0.2), horn(hornMat, V(0.8, 0.6, -0.2), 1, 1.6, 0.4, 0.2));
      const fire = new THREE.PointLight('#ff6a10', 14, 4, 1.4);
      fire.position.set(0, hb.mouthY - 0.1, 1.1);
      head.add(fire);
      extra.push((t) => { fire.intensity = 10 + Math.sin(t * 23) * 4 + Math.random() * 4; });
      headBase = V(0, 1.4, 0.1);
      group.add(torso(skinMaterial({ seed: 103, base: '#4a3a2a', dark: '#100a06', cracks: 0.35, crackGlow: '#ff4a10', emissiveIntensity: 0.8 }), 1.8, 1.5, 1.1, -0.6, 103));
      const emb = new Particles({ max: 300, color: '#ff6a20', size: 0.12, additive: true, rate: 50, life: 2, spawn: (p, v) => { p.set((Math.random() - 0.5) * 1.2, hb.mouthY, 1.0).add(head.position); v.set((Math.random() - 0.5) * 0.4, 0.8 + Math.random(), 0.3); } });
      parts.push(emb);
      const sk = skinMaterial({ seed: 104, base: '#3a2a1e', dark: '#0a0604', cracks: 0.35, crackGlow: '#ff4a10', emissiveIntensity: 0.8 });
      skins.push(sk);
      addHands(sk, 0.85, { long: 0.9, claw: 1.4, nails: '#0a0604', spread: 1.7 });
      break;
    }
    case 'serpent':
    default: {
      // 이무기: 비늘 덮인 긴 머리, 갈라진 혀, 뒤에서 똬리를 튼 몸
      const scale = { seed: 111, base: '#3a4a2c', dark: '#070c05', scales: true, wet: 0.2, rough: 0.6, bump: 0.9 };
      const hb = buildHead({ scale: [1.05, 0.78, 1.7], socketDepth: 0.08, socketY: 0.34, socketSpread: 0.42, brow: 0.12, nose: -0.08, cheek: 0.02, mouthY: -0.2, mouthWidth: 1.9, mouthDepth: 0.14, snout: 0.25, seed: 1 },
        scale, { color: '#ff2a1a', size: 0.13, slit: true, glow: 3.2, sclera: '#d8b040' }, { upper: 16, lower: 14, len: 0.22, sharp: 1, color: '#d8d0b0' });
      head.add(hb.group); skins.push(hb.mat); eyes = hb.eyes; jawU = hb.jawU; jawG = hb.jaw; jawIdle = 0.22;
      // 갈라진 혀
      const tongueMat = skinMaterial({ seed: 112, base: '#6a1018', dark: '#200004', wet: 0.9, clearcoat: 1 });
      const tongue = new THREE.Group();
      for (const s of [-1, 1]) tongue.add(new THREE.Mesh(taperTube([V(0, 0, 0), V(0, 0, 0.6), V(s * 0.15, -0.02, 1.0), V(s * 0.3, 0.05, 1.25)], (t) => 0.05 * (1 - t * 0.85), 24, 8), tongueMat));
      tongue.position.set(0, hb.mouthY - 0.05, 0.4);
      hb.jaw.add(tongue);
      extra.push((t) => { const k = Math.max(0, Math.sin(t * 2.3)) ** 8; tongue.position.z = 0.1 + k * 1.3 - 0.4; tongue.scale.setScalar(0.4 + k * 0.6); });
      headBase = V(0, 1.6, 0.4);
      const bodyMat = skinMaterial({ ...scale, seed: 113, repeat: [6, 1] });
      skins.push(bodyMat);
      const coil = new THREE.Mesh(taperTube([V(0, 1.2, -0.3), V(0, 0.2, -0.9), V(1.8, -0.8, -1.2), V(2.6, 0.6, -2.2), V(0, 1.8, -2.8), V(-2.8, 0.4, -2.2), V(-2.2, -1.2, -1.0), V(0, -1.5, -0.6), V(1.6, -1.8, -0.4)], (t) => 0.62 * (1 - t * 0.6), 160, 20), bodyMat);
      coil.castShadow = true;
      group.add(coil);
      break;
    }
  }
  // 상 너머로 몸을 숙여 얼굴을 들이민다
  for (const c of group.children) if (!c.userData.anchor) { c.position.y -= DROP.y; c.position.z += DROP.z; }
  headBase.y -= DROP.y;
  headBase.z += DROP.z + 0.2;
  head.scale.setScalar(1.3);
  head.position.copy(headBase);
  group.add(head);
  for (const p of parts) group.add(p.points);

  // ── 움직임
  let laughT = -10;
  let twitchT = 2 + Math.random() * 4, twitch = 0, twitchDir = 1;
  const lookLocal = new THREE.Vector3();
  const update = (t: number, dt: number, look: THREE.Vector3) => {
    // 숨: 천천히, 가끔 걸린다
    const breath = Math.sin(t * 1.1) * 0.5 + Math.sin(t * 0.37) * 0.5;
    head.position.set(headBase.x + Math.sin(t * 0.31) * 0.05, headBase.y + breath * 0.03 + (float ? Math.sin(t * 1.4) * 0.12 : 0), headBase.z);
    // 경련: 아무 예고 없이 고개가 꺾인다
    twitchT -= dt;
    if (twitchT <= 0) { twitch = 1; twitchDir = Math.random() < 0.5 ? -1 : 1; twitchT = 3 + Math.random() * 6; }
    twitch = Math.max(0, twitch - dt * 2.2);
    const tw = twitch > 0.75 ? (1 - twitch) * 4 : twitch / 0.75;
    // 너를 본다
    lookLocal.copy(look);
    group.worldToLocal(lookLocal);
    const dx = lookLocal.x - head.position.x, dy = lookLocal.y - head.position.y, dz = lookLocal.z - head.position.z;
    const yaw = Math.atan2(dx, dz), pitch = -Math.atan2(dy, Math.hypot(dx, dz));
    head.rotation.y += (Math.max(-0.5, Math.min(0.5, yaw)) + Math.sin(t * 0.23) * 0.08 - head.rotation.y) * Math.min(1, dt * 1.5);
    head.rotation.x += (Math.max(-0.7, Math.min(0.45, pitch)) * 0.85 - head.rotation.x) * Math.min(1, dt * 1.5);
    head.rotation.z = Math.sin(t * 0.17) * 0.06 + tw * 0.38 * twitchDir;
    // 눈알은 머리보다 빨리 따라온다
    for (const e of eyes) e.lookAt(look);
    // 턱
    const lk = Math.max(0, 1 - (t - laughT) / 1.6);
    let jw = jawIdle * (0.75 + 0.25 * Math.sin(t * 0.8)) + lk * (0.55 + Math.sin(t * 38) * 0.12);
    if (jawChatter) jw += Math.max(0, Math.sin(t * 13)) * 0.12 * (0.5 + 0.5 * Math.sin(t * 0.7));
    if (jawU) jawU.jaw.value = jw;
    if (jawG) jawG.rotation.x = jw;
    // 손가락이 상을 두드린다
    for (const hd of hands) {
      const f = [0, 1, 2, 3, 4].map((k) => (hd.grip ? 0.45 : 0.15) + Math.max(0, Math.sin(t * 5 - k * 0.6 + hd.phase)) ** 6 * 0.5 * (Math.sin(t * 0.4 + hd.phase) > 0.2 ? 1 : 0));
      hd.h.curl(f);
      hd.h.group.position.y = hd.base.y + Math.sin(t * 0.6 + hd.phase) * 0.015;
    }
    for (const h of hairs) h.uniforms.time.value = t;
    for (const p of parts) p.update(dt);
    for (const fn of extra) fn(t, dt);
  };

  return {
    group, head, skins, eyes, update,
    laugh: () => { laughT = performance.now() / 1000; },
    dispose: () => {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const mt of mats) (mt as THREE.Material).dispose();
      });
    },
  };
}
