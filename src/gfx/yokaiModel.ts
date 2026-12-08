// 실제 3D 모델 요괴 (Sketchfab CC-BY, 블렌더로 다듬음). 뼈대 없는 모델을 셰이더로 움직인다:
// 숨쉬기, 상 너머로 몸을 숙이기, 너를 따라 고개 돌리기, 갑작스런 경련, 해골 턱 딱딱거림.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import type { Yokai } from '../core/yokai';
import { buildYokai, Particles, type YokaiRig } from './yokai3d';
import { skinMaterial, makeHand, taperTube, hairStrands } from './flesh';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// 모델별 배치 (요괴 무리 기준 좌표: 상 윗면 y=-1.9, 바닥 y=-3.1, +z가 플레이어 쪽)
interface Cfg {
  file: string;
  h: number; // 월드 높이
  pos: [number, number, number];
  waist: number; neck: number; // 정규화 높이 (0~1): 허리, 목
  lean: number; // 상 쪽으로 숙이는 기본 각
  headTurn?: number; // 고개 돌림 세기
  jaw?: { y: number; z: number; open: number }; // 턱 (정규화 높이, 경첩 z)
  tint?: string; dark?: number; // 색 보정
  extras?: (r: ExtraCtx) => void;
}
interface ExtraCtx { group: THREE.Group; model: THREE.Group; head: THREE.Group; headOrigin: THREE.Vector3; tick: ((t: number, dt: number) => void)[]; parts: Particles[]; cfg: Cfg; skins: THREE.MeshStandardMaterial[] }

export const MODEL_CFG: Record<Yokai['shape'], Cfg> = {
  wisp: { file: 'wisp', h: 1.25, pos: [0, 0.15, 0.6], waist: -1, neck: 0.45, lean: 0.25, headTurn: 1, jaw: { y: 0.34, z: 0.1, open: 0.35 }, tint: '#c8c4b8', extras: wispFire },
  shadow: { file: 'shadow', h: 4.6, pos: [0, -3.1, -0.2], waist: 0.5, neck: 0.83, lean: 0.35, headTurn: 0.8, dark: 0.9 },
  giant: { file: 'giant', h: 1.9, pos: [0, -0.65, 0.3], waist: -1, neck: 0.3, lean: 0.15, headTurn: 0.7, extras: giantBody },
  tall: { file: 'tall', h: 4.2, pos: [0, -3.1, 0.3], waist: 0.35, neck: 0.68, lean: 0.2, headTurn: 1 },
  beast: { file: 'beast', h: 4.8, pos: [0, -3.1, -0.3], waist: 0.5, neck: 0.8, lean: 0.4, headTurn: 0.9 },
  fox: { file: 'fox', h: 5.0, pos: [0, -3.1, 0.1], waist: 0.5, neck: 0.8, lean: 0.12, headTurn: 0.8, tint: '#a8a0a0', extras: foxLight },
  water: { file: 'water', h: 4.3, pos: [0, -3.1, 0.2], waist: 0.48, neck: 0.8, lean: 0.45, headTurn: 0.9, tint: '#e8f0f0' },
  horned: { file: 'horned', h: 2.0, pos: [0, -0.5, -0.6], waist: -1, neck: 0.5, lean: 0.1, headTurn: 0.8, tint: '#b8a898', extras: hornedFire },
  serpent: { file: 'serpent', h: 4.4, pos: [0, -1.8, -1.4], waist: -1, neck: 0.3, lean: 0.05, headTurn: 0.7, tint: '#7a8a68', dark: 0.55, extras: serpentBody },
};

let loader: GLTFLoader | null = null;
const cache = new Map<string, Promise<GLTF>>();
function load(file: string) {
  if (!loader) {
    const draco = new DRACOLoader();
    draco.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
    loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
  }
  let p = cache.get(file);
  if (!p) {
    p = loader.loadAsync(`${import.meta.env.BASE_URL}models/${file}.glb`);
    cache.set(file, p);
    p.catch(() => cache.delete(file));
  }
  return p;
}
export function preloadYokai(y: Yokai | null | undefined) {
  if (y) load(MODEL_CFG[y.shape].file).catch(() => {});
}

// 셰이더로 몸을 움직이는 값들 (모델 공간, 정규화 높이)
interface Motion { bend: { value: number }; head: { value: THREE.Matrix3 }; breath: { value: number }; jaw: { value: number } }

function inject(mat: THREE.MeshStandardMaterial, cfg: Cfg, u: Motion) {
  const w = cfg.waist.toFixed(3), n = cfg.neck.toFixed(3);
  const jy = (cfg.jaw?.y ?? -9).toFixed(3), jz = (cfg.jaw?.z ?? 0).toFixed(3);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBend = u.bend; sh.uniforms.uHead = u.head; sh.uniforms.uBreath = u.breath; sh.uniforms.uJaw = u.jaw;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uBend; uniform mat3 uHead; uniform float uBreath; uniform float uJaw;
        mat3 rotX(float a){ float c = cos(a), s = sin(a); return mat3(1.0,0.0,0.0, 0.0,c,s, 0.0,-s,c); }
        vec3 bodyMove(vec3 p, out mat3 R) {
          R = mat3(1.0);
          float hy = p.y;
          // 턱: 입선 아래가 경첩을 축으로 벌어진다
          float jw = smoothstep(${jy} + 0.01, ${jy} - 0.03, hy) * step(${jz} - 0.05, p.z);
          vec3 jp = vec3(0.0, ${jy}, ${jz} - 0.25);
          mat3 J = rotX(uJaw * jw);
          p = jw > 0.0 ? J * (p - jp) + jp : p; R = jw > 0.0 ? J * R : R;
          // 숨: 가슴이 부풀었다 꺼진다
          float ch = smoothstep(${w}, ${n}, hy) * (1.0 - smoothstep(${n} - 0.08, ${n}, hy));
          p.xz *= 1.0 + uBreath * ch;
          // 고개
          float hw = smoothstep(${n} - 0.04, ${n} + 0.05, hy);
          vec3 np = vec3(0.0, ${n}, 0.0);
          p = mix(p, uHead * (p - np) + np, hw);
          R = hw > 0.5 ? uHead * R : R;
          // 허리부터 상 쪽으로 숙인다
          float bw = ${cfg.waist < 0 ? '1.0' : `smoothstep(${w}, ${n}, hy)`};
          vec3 wp = vec3(0.0, ${cfg.waist < 0 ? n : w}, 0.0);
          mat3 B = rotX(uBend * bw);
          p = B * (p - wp) + wp; R = B * R;
          return p;
        }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        mat3 mvR; vec3 movedP = bodyMove(position, mvR);
        objectNormal = mvR * objectNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed = movedP;`);
  };
  mat.customProgramCacheKey = () => `yk-${cfg.file}`;
}

export function buildModelYokai(y: Yokai): YokaiRig {
  const cfg = MODEL_CFG[y.shape];
  const group = new THREE.Group();
  const head = new THREE.Group(); // 연출이 참조하는 머리 위치
  group.add(head);
  const skins: THREE.MeshStandardMaterial[] = [];
  const tick: ((t: number, dt: number) => void)[] = [];
  const parts: Particles[] = [];
  const u: Motion = { bend: { value: cfg.lean }, head: { value: new THREE.Matrix3() }, breath: { value: 0 }, jaw: { value: 0 } };
  const model = new THREE.Group();
  model.scale.setScalar(cfg.h);
  model.position.set(...cfg.pos);
  group.add(model);
  head.position.set(cfg.pos[0], cfg.pos[1] + cfg.neck * cfg.h + 0.25 * cfg.h * (cfg.waist < 0 ? 1 : 0.5), cfg.pos[2] + 0.2);
  // 셰이더가 움직이는 고개를 그대로 따라가는 부착점 (귀, 뿔 같은 것)
  const wy = (cfg.waist < 0 ? cfg.neck : cfg.waist) * cfg.h;
  const bendG = new THREE.Group();
  bendG.position.set(cfg.pos[0], cfg.pos[1] + wy, cfg.pos[2]);
  const neckG = new THREE.Group();
  neckG.position.set(0, cfg.neck * cfg.h - wy, 0);
  bendG.add(neckG);
  group.add(bendG);
  const headOrigin = V(cfg.pos[0], cfg.pos[1] + cfg.neck * cfg.h, cfg.pos[2]);
  let fallback: YokaiRig | null = null;
  let ready = false;

  load(cfg.file).then((g) => {
    const scene = g.scene.clone(true);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((mm) => {
        const src = mm as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | undefined;
        // 빛을 안 받는 재질(애니풍 모델에 흔함)은 어두운 방에서 떠 보이므로 빛을 받는 재질로 바꾼다
        const c = !src ? new THREE.MeshStandardMaterial({ color: '#ccc' })
          : (src as THREE.MeshStandardMaterial).isMeshStandardMaterial ? (src as THREE.MeshStandardMaterial).clone()
          : new THREE.MeshStandardMaterial({ map: src.map, color: src.color, transparent: src.transparent, alphaTest: src.alphaTest, side: src.side, opacity: src.opacity, roughness: 0.7, name: src.name });
        if (cfg.tint) c.color.multiply(new THREE.Color(cfg.tint));
        if (cfg.dark) c.color.multiplyScalar(cfg.dark);
        c.envMapIntensity = 0.4;
        inject(c, cfg, u);
        skins.push(c);
        return c;
      });
      m.material = Array.isArray(m.material) ? mats : mats[0];
    });
    model.add(scene);
    cfg.extras?.({ group, model, head: neckG, headOrigin, tick, parts, cfg, skins });
    for (const p of parts) group.add(p.points);
    ready = true;
  }).catch((e) => {
    console.error('yokai model failed', cfg.file, e);
    // 모델을 못 받으면 예전 방식으로라도 보여 준다
    fallback = buildYokai(y);
    group.add(fallback.group);
  });

  // ── 움직임
  let laughT = -10;
  let twitchT = 2 + Math.random() * 4, twitch = 0, twitchDir = 1;
  let yaw = 0, pitch = 0, roll = 0;
  let stepT = 0, held = 0;
  const tmp = new THREE.Vector3();
  const qm = new THREE.Matrix4();
  const update = (t: number, dt: number, look: THREE.Vector3) => {
    if (fallback) { fallback.update(t, dt, look); return; }
    if (!ready) return;
    // 숨: 느리고 가끔 멈춘다
    u.breath.value = (Math.sin(t * 1.2) * 0.5 + 0.5) * 0.025 * (Math.sin(t * 0.21) > -0.7 ? 1 : 0.1);
    // 경련: 예고 없이 고개가 꺾였다 돌아온다
    twitchT -= dt;
    if (twitchT <= 0) { twitch = 1; twitchDir = Math.random() < 0.5 ? -1 : 1; twitchT = 3 + Math.random() * 6; }
    twitch = Math.max(0, twitch - dt * 1.8);
    const tw = twitch > 0.8 ? 1 : twitch / 0.8;
    // 너를 본다. 매끄럽지 않게, 뚝뚝 끊기며 (스톱모션)
    stepT -= dt;
    if (stepT <= 0) {
      stepT = held > 0 ? 0.08 : 0.06 + Math.random() * 0.05;
      held = Math.random() < 0.05 ? 0.6 + Math.random() : Math.max(0, held - 0.1);
      tmp.copy(look);
      model.worldToLocal(tmp);
      const hp = V(0, cfg.neck, 0);
      const dx = tmp.x - hp.x, dy = tmp.y - hp.y, dz = tmp.z - hp.z;
      const k = cfg.headTurn ?? 1;
      const ty = Math.max(-0.6, Math.min(0.6, Math.atan2(dx, dz))) * k;
      const tp = Math.max(-0.5, Math.min(0.35, -Math.atan2(dy, Math.hypot(dx, dz)))) * 0.6 * k;
      const lk = Math.max(0, 1 - (t - laughT) / 1.8);
      if (held <= 0) { yaw += (ty + Math.sin(t * 0.23) * 0.06 - yaw) * 0.35; pitch += (tp - pitch) * 0.35; }
      pitch += -lk * 0.35 * Math.abs(Math.sin(t * 9));
      roll = Math.sin(t * 0.17) * 0.05 + tw * 0.55 * twitchDir + lk * Math.sin(t * 17) * 0.12;
      qm.makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
      u.head.value.setFromMatrix4(qm);
      u.bend.value = cfg.lean + Math.sin(t * 0.3) * 0.03 + lk * -0.15 + tw * 0.06;
      neckG.quaternion.setFromRotationMatrix(qm);
      bendG.rotation.x = u.bend.value;
      if (cfg.jaw) u.jaw.value = cfg.jaw.open * (0.25 + 0.25 * Math.max(0, Math.sin(t * 11)) + lk * 0.9);
      else u.jaw.value = 0;
    }
    group.position.y = Math.sin(t * 0.5) * 0.02;
    for (const p of parts) p.update(dt);
    for (const fn of tick) fn(t, dt);
  };

  return {
    group, head, skins: skins as unknown as THREE.MeshPhysicalMaterial[], eyes: [], update,
    laugh: () => { laughT = performance.now() / 1000; fallback?.laugh(); },
    dispose: () => {
      fallback?.dispose();
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const mt of mats) (mt as THREE.Material).dispose();
        // 모델 기하는 캐시를 공유하므로 지우지 않는다
        if ((o as THREE.Points).isPoints) (o as THREE.Points).geometry.dispose();
      });
    },
  };
}

// ── 덧붙이는 것들
function wispFire(r: ExtraCtx) {
  const h = r.cfg.h, [x, y, z] = r.cfg.pos;
  const fire = new Particles({ max: 600, color: '#3a7aff', size: 0.55, additive: true, rate: 180, life: 1.0, spawn: (p, v) => { const a = Math.random() * 6.28, rr = h * (0.3 + Math.random() * 0.2); p.set(x + Math.cos(a) * rr, y + h * (0.1 + Math.random() * 0.6), z + Math.sin(a) * rr * 0.7); v.set(-Math.cos(a) * 0.2, 1.3 + Math.random(), -Math.sin(a) * 0.1); } });
  r.parts.push(fire);
  const glow = new THREE.PointLight('#3a8aff', 10, 6, 1.5);
  glow.position.set(x, y + h * 0.5, z + h * 0.6);
  r.group.add(glow);
  // 눈구멍 속 불씨
  const em = new THREE.MeshBasicMaterial({ color: '#9fe0ff' });
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), em);
    e.position.set(s * 0.17, 0.58, 0.28);
    r.model.add(e);
  }
  r.tick.push((t) => { glow.intensity = 8 + Math.sin(t * 17) * 3 + Math.random() * 3; r.group.position.y += Math.sin(t * 1.4) * 0.1; });
}

function hornedFire(r: ExtraCtx) {
  const h = r.cfg.h, [x, y, z] = r.cfg.pos;
  const fire = new THREE.PointLight('#ff4a10', 10, 5, 1.4);
  fire.position.set(x, y + h * 0.45, z + h * 0.35);
  r.group.add(fire);
  const emb = new Particles({ max: 300, color: '#ff6a20', size: 0.12, additive: true, rate: 40, life: 2.2, spawn: (p, v) => { p.set(x + (Math.random() - 0.5) * h * 0.5, y + h * (0.2 + Math.random() * 0.4), z + h * 0.2); v.set((Math.random() - 0.5) * 0.3, 0.6 + Math.random(), 0.2); } });
  r.parts.push(emb);
  r.tick.push((t) => { fire.intensity = 8 + Math.sin(t * 23) * 3 + Math.random() * 3; });
}

// 두억시니: 탈 같은 얼굴 뒤로 거대한 검은 몸과 상을 짚은 손
function giantBody(r: ExtraCtx) {
  const [x, y, z] = r.cfg.pos;
  const hide = skinMaterial({ seed: 501, base: '#2a1410', dark: '#050202', vein: 0.6, blood: 0.6, rough: 0.7, bump: 1.8 });
  const hood = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), skinMaterial({ seed: 502, base: '#100c0a', dark: '#000', rough: 0.95, bump: 1.2, freq: 8 }));
  hood.scale.set(1.25, 1.35, 1.1);
  hood.position.set(x, y + 0.9, z - 0.75);
  r.group.add(hood);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), hood.material);
  body.scale.set(2.3, 1.7, 1.2);
  body.position.set(x, y - 1.1, z - 1.0);
  r.group.add(body);
  for (const s of [-1, 1]) {
    const hnd = makeHand(hide, { size: 1.05, long: 1.15, claw: 0.7, nails: '#120a06', seed: 600 + s });
    hnd.group.position.set(s * 1.8, -1.8, 1.3);
    hnd.group.rotation.y = Math.PI + s * 0.25;
    hnd.curl(0.2);
    r.group.add(hnd.group);
    r.group.add(new THREE.Mesh(taperTube([V(s * 1.9, -1.7, 1.75), V(s * 2.5, -0.9, 0.6), V(s * 1.9, 0, -1.0)], (t) => 0.3 + t * 0.2, 30, 14), hide));
    r.tick.push((t) => { hnd.curl([0, 1, 2, 3, 4].map((k) => 0.2 + Math.max(0, Math.sin(t * 5 - k * 0.6 + s)) ** 6 * 0.5 * (Math.sin(t * 0.4 + s) > 0.2 ? 1 : 0))); });
  }
}

// 구미호: 실제 사람 얼굴 위에 흰 여우 귀, 흰 소복, 아홉 꼬리, 가늘고 긴 손
// 애니풍 구미호: 귀·꼬리는 모델에 있다. 얼굴만 초상화처럼 비춘다
function foxLight(r: ExtraCtx) {
  const [x, y, z] = r.cfg.pos;
  const h = r.cfg.h;
  const key = new THREE.SpotLight('#ffe6d2', 2, 8, 0.5, 0.9, 1.2);
  key.position.set(x + 1.0, y + h * 1.0, z + 2.6);
  key.target.position.set(x, y + h * 0.82, z);
  r.group.add(key, key.target);
  const fill = new THREE.PointLight('#8fa0ff', 1.5, 5, 2);
  fill.position.set(x - 1.4, y + h * 0.85, z + 1.2);
  r.group.add(fill);
}

export function foxBody(r: ExtraCtx) {
  const [x, y, z] = r.cfg.pos;
  const h = r.cfg.h;
  // 머리는 칠흑, 피부는 창백하게, 캐미솔은 핏물 밴 흰 비단, 반바지는 검붉게
  for (const m of r.skins) {
    const name = (m.name || '').toLowerCase();
    if (name.includes('hair') || name.includes('skullcap')) m.color.set('#0c0909');
    else if (name.includes('denim')) { m.color.set('#3a0608'); m.map = null; m.needsUpdate = true; }
  }
  // 초상화처럼 얼굴을 비추는 부드러운 빛 (촛불보다 하얗게)
  const key = new THREE.SpotLight('#ffe6d2', 3, 7, 0.45, 0.9, 1.2);
  key.position.set(x + 0.9, y + h * 1.05, z + 2.2);
  key.target.position.set(x, y + h * 0.8, z);
  r.group.add(key, key.target);
  const fill = new THREE.PointLight('#8fa0ff', 1.2, 4, 2);
  fill.position.set(x - 1.2, y + h * 0.85, z + 1.0);
  r.group.add(fill);
  // 여우귀
  const earOut = skinMaterial({ seed: 86, base: '#f2ece2', dark: '#c8b8a0', rough: 0.95, bump: 2.4, freq: 70 });
  const earIn = skinMaterial({ seed: 87, base: '#e8a8a0', dark: '#8a4848', rough: 0.7, bump: 0.6 });
  for (const s of [-1, 1]) {
    const ear = new THREE.Group();
    const og = new THREE.ConeGeometry(0.13, 0.42, 24, 4); og.scale(1, 1, 0.45);
    const ig = new THREE.ConeGeometry(0.09, 0.32, 20, 3); ig.scale(1, 1, 0.3); ig.translate(0, -0.03, 0.025);
    ear.add(new THREE.Mesh(og, earOut), new THREE.Mesh(ig, earIn));
    ear.position.set(x + s * 0.085, y + h * 0.945, z - 0.04);
    ear.rotation.set(-0.15, s * -0.25, s * -0.38);
    ear.position.sub(r.headOrigin);
    r.head.add(ear);
    r.tick.push((t) => { ear.rotation.z = s * -0.38 + Math.max(0, Math.sin(t * 0.9 + s * 2)) ** 20 * s * -0.3; });
  }
  // 허리 아래 붉은 치마 (탁자 뒤로 사라짐)
  const skirt = skinMaterial({ seed: 83, base: '#7a0a10', dark: '#2a0206', rough: 0.6, bump: 1.0, freq: 10, blood: 0.6 });
  const prof = [V(0.02, 0.1, 0), V(0.3, 0.08, 0), V(0.36, -0.2, 0), V(0.5, -0.8, 0), V(0.62, -1.4, 0), V(0.02, -1.4, 0)].map((p) => new THREE.Vector2(p.x, p.y));
  const sk = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), skirt);
  sk.scale.set(1, 1, 0.72);
  sk.position.set(x, y + h * 0.04, z);
  r.group.add(sk);
  // 입가에서 턱으로 흐르는 핏줄기
  const bloodMat = new THREE.MeshStandardMaterial({ color: '#5a0006', roughness: 0.15, metalness: 0.1, emissive: '#1a0002' });
  const fz = z + h * 0.115;
  for (const s of [-1, 1]) {
    const len = s > 0 ? 0.16 : 0.09;
    const o = r.headOrigin;
    r.head.add(new THREE.Mesh(taperTube([V(x + s * 0.046, y + h * 0.757, fz).sub(o), V(x + s * 0.05, y + h * 0.757 - len * 0.5, fz - 0.005).sub(o), V(x + s * 0.048, y + h * 0.757 - len, fz - 0.02).sub(o)], (t) => 0.007 * (1 - t * 0.6), 10, 6), bloodMat));
  }
  // 길게 늘어뜨린 검은 머리 (등 뒤로 허리까지)
  const hair = hairStrands({ count: 1400, color: '#050303', width: 0.01, gravity: 2.2, seed: 82, segs: 12, root: (i, R) => {
    const a = (R() - 0.5) * Math.PI * 1.2;
    const p = V(x + Math.sin(a) * 0.13, y + h * (0.84 + R() * 0.12), z - 0.06 - Math.cos(a) * 0.1);
    return { p, dir: V(Math.sin(a) * 0.3, 0, -0.5), len: 1.0 + R() * 0.5 };
  } });
  r.group.add(hair.mesh);
  r.tick.push((t) => { hair.uniforms.time.value = t; });
  // 꼬리 아홉 (허리 뒤에서 부채꼴로)
  const furMat = skinMaterial({ seed: 84, base: '#f4ead8', dark: '#c8a878', rough: 0.95, bump: 3.2, freq: 70 });
  const tails: THREE.Group[] = [];
  for (let i = 0; i < 9; i++) {
    const tg = new THREE.Group();
    const f = i / 8 - 0.5;
    const sx = Math.sign(f) || 1;
    const a = f * 1.7;
    // 허리 뒤에서 옆으로 흘렀다가 S자로 휘어 오르는 꼬리
    const pts = [V(0, 0, 0), V(Math.sin(a) * 0.7, -0.25, -0.25), V(Math.sin(a) * 1.5, 0.3 + Math.abs(f) * 0.2, -0.5), V(Math.sin(a) * 1.75, 1.2 - Math.abs(f) * 0.6, -0.55), V(Math.sin(a) * 1.5 + sx * 0.35, 1.9 - Math.abs(f) * 0.9, -0.4)];
    tg.add(new THREE.Mesh(taperTube(pts, (t) => 0.34 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.08)) ** 0.6 + 0.03, 48, 16), furMat));
    tg.position.set(x, y + h * 0.03, z - 0.55 - Math.abs(f) * 0.2);
    tg.scale.setScalar(0.65);
    r.group.add(tg);
    tails.push(tg);
  }
  r.tick.push((t) => tails.forEach((tg, i) => { tg.rotation.z = Math.sin(t * 0.8 + i) * 0.1; tg.rotation.x = Math.sin(t * 0.6 + i * 1.3) * 0.07; }));
}

// 이무기: 용머리 뒤로 비늘 덮인 몸이 어둠 속에 똬리를 튼다
function serpentBody(r: ExtraCtx) {
  const [x, y, z] = r.cfg.pos;
  const mat = skinMaterial({ seed: 113, base: '#3a4a2c', dark: '#070c05', scales: true, wet: 0.2, rough: 0.6, bump: 0.9, repeat: [6, 1] });
  const coil = new THREE.Mesh(taperTube([V(x, y + 1.2, z - 0.6), V(x, y + 0.4, z - 1.4), V(x + 2.0, y - 0.4, z - 1.8), V(x + 2.8, y + 1.0, z - 2.6), V(x, y + 2.2, z - 3.2), V(x - 2.8, y + 0.8, z - 2.6), V(x - 2.4, y - 0.8, z - 1.4), V(x, y - 1.2, z - 1.0), V(x + 1.6, y - 1.6, z - 0.6)], (t) => 1.05 * (1 - t * 0.55), 160, 22), mat);
  coil.castShadow = true;
  r.group.add(coil);
  r.tick.push((t) => { coil.rotation.y = Math.sin(t * 0.2) * 0.05; coil.position.y = Math.sin(t * 0.6) * 0.06; });
  // 최종 보스다운 기척: 아래에서 올라오는 핏빛, 등 뒤에서 치는 번개, 흩날리는 불티
  const h = r.cfg.h;
  const under = new THREE.PointLight('#ff1a08', 26, 8, 1.4);
  under.position.set(x, y + h * 0.45, z + 1.8);
  const rim = new THREE.SpotLight('#ff3010', 40, 14, 0.7, 0.8, 1.2);
  rim.position.set(x, y + h * 1.4, z - 3.5);
  rim.target.position.set(x, y + h * 0.6, z);
  const bolt = new THREE.PointLight('#b8c8ff', 0, 13, 1.2);
  bolt.position.set(x + 1.5, y + h * 1.2, z - 9);
  r.group.add(under, rim, rim.target, bolt);
  let next = 4, flash = 0;
  r.tick.push((t, dt) => {
    under.intensity = 22 + Math.sin(t * 1.3) * 8 + Math.sin(t * 7.1) * 2;
    if (t > next) { flash = 1; next = t + 5 + Math.random() * 7; }
    flash = Math.max(0, flash - dt * 2.2);
    // 두 번 갈라지는 번쩍임
    const f = flash > 0.55 ? 1 : flash > 0.35 ? 0.15 : flash;
    bolt.intensity = f * 260;
  });
  const sparks = new Particles({ max: 220, color: '#ff4a14', size: 0.1, additive: true, rate: 26, life: 3.2, spawn: (p, v) => { p.set(x + (Math.random() - 0.5) * 5, y + Math.random() * h * 0.4, z + 0.5 + Math.random()); v.set((Math.random() - 0.5) * 0.2, 0.35 + Math.random() * 0.5, 0.1); } });
  r.parts.push(sparks);
}
