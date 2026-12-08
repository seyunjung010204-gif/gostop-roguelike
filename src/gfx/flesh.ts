// 살과 피부: 절차적 텍스처(색·요철·거칠기), 빚은 머리, 굵기가 변하는 관, 손, 머리카락, 이빨.
// 사람 같지만 어딘가 틀린 몸을 만드는 도구들. 모두 코드로 만든다 (외부 이미지 없음).
import * as THREE from 'three';

// ── 시드 난수와 잡음
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash3 = (x: number, y: number, z: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const fade = (t: number) => t * t * (3 - 2 * t);
export function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf), l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf), zf) * 2 - 1;
}
export function fbm3(x: number, y: number, z: number, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += noise3(x * f, y * f, z * f) * a; f *= 2.03; a *= 0.5; }
  return s;
}
// 이음매 없는 2D 잡음 (텍스처용): 원통 좌표로 감싼다
function tileNoise(u: number, v: number, freq: number, oct: number, seed: number) {
  const a = u * Math.PI * 2;
  return fbm3(Math.cos(a) * freq / 6.28 + seed, Math.sin(a) * freq / 6.28 + seed * 1.7, v * freq * 0.5, oct);
}

// ── 피부 텍스처
export interface SkinOpts {
  seed: number;
  base: string; // 바탕색
  dark: string; // 그늘·멍 색
  vein?: number; // 핏줄 세기
  blood?: number; // 핏자국 정도
  wet?: number; // 젖은 정도 (거칠기 낮춤)
  rough?: number;
  bump?: number; // 요철 세기
  freq?: number; // 요철 크기
  scales?: boolean; // 비늘
  cracks?: number; // 갈라짐 (불빛이 새는)
  crackGlow?: string;
  size?: number;
}
export interface SkinMaps { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture; emissiveMap?: THREE.CanvasTexture }
const skinCache = new Map<string, SkinMaps>();

export function skinMaps(o: SkinOpts): SkinMaps {
  const key = JSON.stringify(o);
  const hit = skinCache.get(key);
  if (hit) return hit;
  const N = o.size ?? 512;
  const R = rng(o.seed);
  const H = new Float32Array(N * N);
  const base = new THREE.Color(o.base), dark = new THREE.Color(o.dark);
  const col = new Float32Array(N * N * 3);
  const rough = new Float32Array(N * N);
  const glow = new Float32Array(N * N);
  const freq = o.freq ?? 22;
  const sd = o.seed * 0.137;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, i = y * N + x;
      // 큰 얼룩 + 잔주름 + 모공
      const blot = tileNoise(u, v, 4, 3, sd);
      const wrinkle = tileNoise(u, v, freq, 4, sd + 3);
      const pore = tileNoise(u, v, freq * 6, 2, sd + 7);
      let h = wrinkle * 0.6 + pore * 0.25 + blot * 0.3;
      // 핏줄: 능선 잡음
      let vein = 0;
      if (o.vein) {
        const r = 1 - Math.abs(tileNoise(u, v, 9, 3, sd + 11));
        vein = Math.pow(Math.max(0, r), 18) * o.vein;
        h += vein * 0.5;
      }
      // 비늘: 엇갈린 반원
      if (o.scales) {
        const su = u * 64, sv = v * 40 + (Math.floor(u * 64) % 2) * 0.5;
        const fx = su - Math.floor(su) - 0.5, fy = sv - Math.floor(sv) - 0.2;
        const d = Math.sqrt(fx * fx + fy * fy * 1.6);
        h = h * 0.3 + (1 - Math.min(1, d * 1.8)) * 1.2;
      }
      let crack = 0;
      if (o.cracks) {
        const r = 1 - Math.abs(tileNoise(u, v, 7, 3, sd + 19));
        crack = Math.pow(Math.max(0, r), 30) * o.cracks;
        h -= crack * 1.5;
        glow[i] = Math.min(1, crack * 3);
      }
      H[i] = h;
      const m = Math.max(0, Math.min(1, 0.5 + blot * 0.8 + wrinkle * 0.15));
      let r = base.r + (dark.r - base.r) * m, g = base.g + (dark.g - base.g) * m, b = base.b + (dark.b - base.b) * m;
      // 핏줄은 푸르스름한 보라
      r = r * (1 - vein * 0.5) + 0.18 * vein * 0.5; g = g * (1 - vein * 0.6); b = b * (1 - vein * 0.3) + 0.25 * vein * 0.3;
      // 모공 그늘
      const p = Math.max(0, -pore) * 0.25;
      r *= 1 - p; g *= 1 - p; b *= 1 - p;
      if (crack) { r *= 1 - crack; g *= 1 - crack; b *= 1 - crack; }
      col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
      rough[i] = (o.rough ?? 0.62) - (o.wet ?? 0) * 0.45 + wrinkle * 0.08;
    }
  }
  // 핏자국: 점과 흘러내림
  const blood = o.blood ?? 0;
  for (let k = 0; k < blood * 14; k++) {
    const cx = R() * N, cy = N * (0.3 + R() * 0.5), rad = 3 + R() * N * 0.03;
    const drip = R() < 0.6 ? N * (0.05 + R() * 0.2) : 0;
    const dark2 = 0.25 + R() * 0.3;
    for (let y = Math.floor(cy - rad); y < cy + rad + drip; y++) for (let x = Math.floor(cx - rad); x < cx + rad; x++) {
      const xx = ((x % N) + N) % N, yy = Math.min(N - 1, Math.max(0, y));
      const dx = x - cx, dy = y < cy ? y - cy : 0;
      const inBlob = dx * dx + dy * dy < rad * rad * (0.7 + 0.3 * noise3(x * 0.2, y * 0.2, k));
      const inDrip = y > cy && Math.abs(dx) < rad * 0.18 * (1 - (y - cy) / (drip || 1)) && y < cy + drip;
      if (!inBlob && !inDrip) continue;
      const i = yy * N + xx;
      // 가장자리는 옅게 번진다
      const edge = inBlob ? Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / rad) : 1 - (y - cy) / (drip || 1);
      const a = Math.min(1, 0.35 + edge * 1.2) * (0.6 + noise3(x * 0.3, y * 0.3, k + 5) * 0.4);
      col[i * 3] = col[i * 3] * (1 - a * 0.75) + 0.3 * dark2 * a; col[i * 3 + 1] *= 1 - a * 0.88; col[i * 3 + 2] *= 1 - a * 0.9;
      rough[i] = rough[i] * (1 - a) + 0.25 * a;
    }
  }
  const mk = (fill: (d: Uint8ClampedArray, i: number) => void, srgb: boolean) => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const g = cv.getContext('2d')!;
    const img = g.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { fill(img.data, i); img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const bump = (o.bump ?? 1) * 2.2;
  const map = mk((d, i) => { d[i * 4] = Math.pow(col[i * 3], 1 / 2.2) * 255; d[i * 4 + 1] = Math.pow(col[i * 3 + 1], 1 / 2.2) * 255; d[i * 4 + 2] = Math.pow(col[i * 3 + 2], 1 / 2.2) * 255; }, true);
  const normalMap = mk((d, i) => {
    const x = i % N, y = (i / N) | 0;
    const hl = H[y * N + ((x - 1 + N) % N)], hr = H[y * N + ((x + 1) % N)];
    const hu = H[Math.max(0, y - 1) * N + x], hd = H[Math.min(N - 1, y + 1) * N + x];
    let nx = (hl - hr) * bump, ny = (hu - hd) * bump, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    d[i * 4] = (nx * 0.5 + 0.5) * 255; d[i * 4 + 1] = (ny * 0.5 + 0.5) * 255; d[i * 4 + 2] = (nz * 0.5 + 0.5) * 255;
  }, false);
  const roughnessMap = mk((d, i) => { const r = Math.max(0.05, Math.min(1, rough[i])) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = r; }, false);
  const out: SkinMaps = { map, normalMap, roughnessMap };
  if (o.cracks) {
    const gc = new THREE.Color(o.crackGlow ?? '#ff5010');
    out.emissiveMap = mk((d, i) => { d[i * 4] = gc.r * glow[i] * 255; d[i * 4 + 1] = gc.g * glow[i] * 255; d[i * 4 + 2] = gc.b * glow[i] * 255; }, true);
  }
  skinCache.set(key, out);
  return out;
}

export function skinMaterial(o: SkinOpts & { sheen?: string; clearcoat?: number; emissive?: string; emissiveIntensity?: number; vertexColors?: boolean; repeat?: [number, number] }) {
  const m = skinMaps(o);
  const mat = new THREE.MeshPhysicalMaterial({
    map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, roughness: 1,
    normalScale: new THREE.Vector2(1, 1),
    sheen: o.sheen ? 0.6 : 0, sheenColor: new THREE.Color(o.sheen ?? '#000'), sheenRoughness: 0.6,
    clearcoat: o.clearcoat ?? 0, clearcoatRoughness: 0.25,
    vertexColors: !!o.vertexColors,
  });
  if (o.repeat) for (const t of [m.map, m.normalMap, m.roughnessMap]) t.repeat.set(...o.repeat);
  if (m.emissiveMap) { mat.emissiveMap = m.emissiveMap; mat.emissive = new THREE.Color('#ffffff'); mat.emissiveIntensity = o.emissiveIntensity ?? 2; }
  else if (o.emissive) { mat.emissive = new THREE.Color(o.emissive); mat.emissiveIntensity = o.emissiveIntensity ?? 0.2; }
  return mat;
}

// ── 빚은 머리: 구를 얼굴 모양으로 누르고 당긴다 (+z가 앞)
export interface FaceOpts {
  scale: [number, number, number];
  socketDepth?: number; // 눈구멍 깊이
  socketSpread?: number; // 눈 사이
  socketY?: number;
  socketSize?: number;
  brow?: number;
  nose?: number; // + 코, - 콧구멍만 뚫림
  cheek?: number; // + 광대, - 퀭함
  mouthY?: number;
  mouthWidth?: number; // 1 = 사람, 2 = 귀까지 찢어짐
  mouthDepth?: number;
  jaw?: number; // 턱 내밀기
  chin?: number;
  snout?: number; // 주둥이 (뱀·짐승)
  lump?: number; // 울퉁불퉁
  lumpFreq?: number;
  seed?: number;
  extraEyes?: [number, number][]; // 추가 눈구멍 (x, y 방향)
  gaunt?: number; // 0~1: 해골처럼 꺼진 관자놀이·볼, 좁은 턱, 평평한 얼굴
  lipless?: number; // 0~1: 입술이 말려 올라가 잇몸이 드러난다
  tears?: number; // 0~1: 눈과 입가에서 흘러내린 피
  vline?: number; // 0~1: 갸름한 턱선 (꺼짐 없이)
  makeup?: number; // 0~1: 짙은 눈매, 붉은 입술, 연지곤지
  bloodCorner?: number; // 입꼬리 한쪽에서 흐르는 피 한 줄기
}
const gauss = (d2: number, w: number) => Math.exp(-d2 / (w * w));

export function sculptHead(o: FaceOpts, seg = 128) {
  const geo = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const hole = new Uint8Array(pos.count);
  const sp = o.socketSpread ?? 0.34, sy = o.socketY ?? 0.16, ss = o.socketSize ?? 0.17;
  const my = o.mouthY ?? -0.38, mw = (o.mouthWidth ?? 1) * 0.32;
  const seed = o.seed ?? 1;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const front = Math.max(0, v.z);
    let r = 1;
    let shade = 1; // 정점 색: 오목한 곳은 어둡게
    let red = 0;
    // 눈구멍
    const sockets: [number, number][] = [[-sp, sy], [sp, sy], ...(o.extraEyes ?? [])];
    for (const [ex, ey] of sockets) {
      const d2 = (v.x - ex) ** 2 + (v.y - ey) ** 2 * 1.4;
      const g = gauss(d2, ss) * front;
      r -= g * (o.socketDepth ?? 0.12);
      shade -= g * 0.9;
    }
    // 눈썹뼈
    r += gauss((Math.abs(v.x) - sp) ** 2 * 0.5 + (v.y - sy - 0.14) ** 2 * 6, 0.16) * front * (o.brow ?? 0.04);
    // 코
    const nz = o.nose ?? 0.08;
    const nd = v.x * v.x * 9 + (v.y + 0.04) ** 2 * 2.2;
    if (nz >= 0) r += gauss(nd, 0.32) * front * nz;
    else { const g = gauss(v.x * v.x * 6 + (v.y + 0.08) ** 2 * 5, 0.12) * front; r += nz * g; shade -= g * 0.9; }
    // 광대
    r += gauss((Math.abs(v.x) - 0.45) ** 2 + (v.y + 0.04) ** 2 * 3, 0.2) * front * (o.cheek ?? 0.03);
    // 입: 가로로 길게 패인 골. 넓으면 볼까지 찢어진다
    const mx = Math.abs(v.x) / mw;
    const curve = my + mx * mx * 0.06 * (o.mouthWidth ?? 1); // 양끝이 올라가 웃는 꼴
    const md = (v.y - curve) ** 2 * 260 + Math.max(0, mx - 1) ** 2 * 30;
    const mg = gauss(md, 1) * Math.max(0, v.z + 0.25);
    r -= mg * (o.mouthDepth ?? 0.09);
    shade -= mg * 0.95;
    // 진짜로 뚫린 입 (턱이 벌어지면 안이 보인다)
    if (v.z > 0.15 && mx < 0.98 && Math.abs(v.y - curve) < 0.028 + (1 - mx) * 0.012) hole[i] = 1;
    // 입술 붉은기
    red += gauss((v.y - curve) ** 2 * 120 + Math.max(0, mx - 1) ** 2 * 20, 1) * 0.5 * front;
    // 턱·주둥이
    if (v.y < my) r += (o.jaw ?? 0) * front * Math.min(1, (my - v.y) * 2.5);
    r += gauss(v.x * v.x * 4 + (v.y + 0.78) ** 2 * 8, 0.3) * front * (o.chin ?? 0.03);
    if (o.snout) r += o.snout * Math.pow(front, 3) * gauss(v.y * v.y * 2, 0.6);
    // 해골 같은 얼굴: 관자놀이와 볼이 꺼지고 광대가 튀어나온다
    const G = o.gaunt ?? 0;
    if (G) {
      const tg = gauss((Math.abs(v.x) - 0.8) ** 2 + (v.y - 0.22) ** 2 * 2 + (v.z - 0.45) ** 2, 0.22);
      r -= G * 0.09 * tg; shade -= tg * G * 0.35;
      const cg = gauss((Math.abs(v.x) - 0.5) ** 2 * 1.6 + (v.y + 0.3) ** 2 * 3, 0.22) * front;
      r -= G * 0.13 * cg; shade -= cg * G * 0.55;
      r += G * 0.06 * gauss((Math.abs(v.x) - 0.52) ** 2 * 2 + (v.y + 0.04) ** 2 * 10, 0.16) * front;
      // 눈구멍 가장자리가 날카롭게: 더 깊고 넓게
      for (const [ex, ey] of sockets) {
        const g2 = gauss((v.x - ex) ** 2 + (v.y - ey) ** 2 * 1.2, ss * 1.25) * front;
        r -= g2 * G * 0.08; shade -= g2 * G * 0.5;
      }
    }
    // 입술이 말려 올라가 이와 잇몸이 드러난다
    const LP = o.lipless ?? 0;
    if (LP) {
      const lg = gauss((v.y - curve) ** 2 * 40 + Math.max(0, mx - 1) ** 2 * 12, 1) * front;
      r -= lg * LP * 0.06; red += lg * LP * 0.9; shade -= lg * LP * 0.3;
    }
    // 화장: 눈꼬리를 길게 뺀 아이라인, 붉은 눈두덩, 연지곤지, 붉은 입술
    let ink = 0;
    const MK = o.makeup ?? 0;
    if (MK) {
      for (const ex of [-sp, sp]) {
        const ax = Math.abs(v.x) - Math.abs(ex), side = Math.sign(v.x) === Math.sign(ex) ? 1 : 0;
        // 윗눈꺼풀 선: 눈 위쪽 호, 바깥으로 치켜 올라간다
        const lineY = sy + ss * 0.55 - ax * ax * 2.2 + Math.max(0, ax) * 0.35;
        ink = Math.max(ink, side * gauss((v.y - lineY) ** 2 * 1, 0.018) * gauss(ax * ax, ss * 1.25) * front);
        red += side * gauss((v.y - sy - ss * 0.8) ** 2 + (ax - 0.05) ** 2 * 0.6, 0.1) * 0.35 * MK * front;
      }
      red += gauss((Math.abs(v.x) - 0.42) ** 2 + (v.y + 0.12) ** 2, 0.075) * 1.4 * MK * front; // 연지
      red += gauss(v.x * v.x + (v.y - 0.55) ** 2, 0.045) * 1.6 * MK * front; // 곤지
      red += gauss((v.y - curve) ** 2 * 40 + Math.max(0, mx - 0.85) ** 2 * 60, 1) * 1.2 * MK * front; // 입술
      ink *= MK;
    }
    // 피눈물과 입가의 피
    let gore = 0;
    if (o.bloodCorner) {
      const cx2 = mw * 0.8, wob = Math.sin(v.y * 31) * 0.01;
      if (v.y < my + 0.01) gore = Math.max(gore, gauss((v.x - cx2 - wob - (my - v.y) * 0.05) ** 2, 0.016) * Math.max(0, 1 - (my - v.y) / 0.5) * front * o.bloodCorner);
    }
    if (o.tears) {
      for (const [ex, ey] of [[-sp, sy], [sp, sy]] as const) {
        const wob = Math.sin(v.y * 23 + ex * 9) * 0.012;
        if (v.y < ey) gore = Math.max(gore, gauss((v.x - ex * 1.02 - wob) ** 2, 0.025 + (ey - v.y) * 0.01) * Math.max(0, 1 - (ey - v.y) / 0.75) * front);
      }
      for (const c of [-1, 1]) {
        const cx2 = c * mw * 0.9, wob = Math.sin(v.y * 19 + c) * 0.015;
        if (v.y < my) gore = Math.max(gore, gauss((v.x - cx2 - wob) ** 2, 0.03) * Math.max(0, 1 - (my - v.y) / 0.6) * front);
      }
      gore = Math.min(1, gore * 1.4) * o.tears;
    }
    gore = Math.min(1, gore);
    // 울퉁불퉁
    if (o.lump) r += fbm3(v.x * (o.lumpFreq ?? 3) + seed, v.y * (o.lumpFreq ?? 3), v.z * (o.lumpFreq ?? 3), 4) * o.lump;
    let px = v.x * r, py = v.y * r, pz = v.z * r;
    const VL = o.vline ?? 0;
    if (VL) {
      const low = Math.min(1, Math.max(0, (0.0 - v.y) / 0.95));
      px *= 1 - VL * 0.42 * low * low;
      pz *= 1 - VL * 0.1 * low;
      if (v.z > 0) pz *= 1 - VL * 0.12 * front;
      if (v.y > 0.2) px *= 1 + VL * 0.04;
    }
    if (G) {
      const low = Math.min(1, Math.max(0, (-0.05 - v.y) / 0.9));
      px *= 1 - G * 0.34 * low * low; // 턱으로 갈수록 좁다
      if (v.z > 0) pz *= 1 - G * 0.2 * front * (1 - low * 0.4); // 얼굴은 평평하게
      if (v.z < 0 && v.y > -0.3) pz *= 1 + G * 0.2; // 뒤통수가 길다
      if (v.y > 0.3) px *= 1 + G * 0.06; // 정수리가 넓다
    }
    pos.setXYZ(i, px * o.scale[0], py * o.scale[1], pz * o.scale[2]);
    shade = Math.max(0.04, Math.min(1, shade));
    red = Math.min(1, red);
    const dk = 1 - ink * 0.92;
    colors[i * 3] = Math.min(1, shade + red * 0.4) * (1 - gore * 0.45) * dk;
    colors[i * 3 + 1] = shade * (1 - red * 0.62) * (1 - gore * 0.95) * dk;
    colors[i * 3 + 2] = shade * (1 - red * 0.55) * (1 - gore * 0.95) * dk;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const ix = geo.index!.array;
  const keep: number[] = [];
  for (let t = 0; t < ix.length; t += 3) if (!(hole[ix[t]] && hole[ix[t + 1]] && hole[ix[t + 2]]) && !(hole[ix[t]] + hole[ix[t + 1]] + hole[ix[t + 2]] >= 2)) keep.push(ix[t], ix[t + 1], ix[t + 2]);
  geo.setIndex(keep);
  geo.computeVertexNormals();
  return geo;
}

// 아래턱 움직임: 입선 아래 정점을 턱 축으로 돌린다 (셰이더에서)
export function addJaw(mat: THREE.Material, mouthY: number, pivot: THREE.Vector3) {
  const u = { jaw: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.jaw = u.jaw;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float jaw;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float jw = smoothstep(${(mouthY + 0.005).toFixed(3)}, ${(mouthY - 0.05).toFixed(3)}, position.y) * step(-0.2, position.z);
        float ja = jaw * jw;
        mat3 jr = mat3(1.0,0.0,0.0, 0.0,cos(ja),sin(ja), 0.0,-sin(ja),cos(ja));
        objectNormal = mix(objectNormal, jr * objectNormal, jw);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 jp = vec3(${pivot.x.toFixed(3)}, ${pivot.y.toFixed(3)}, ${pivot.z.toFixed(3)});
        transformed = mix(transformed, jr * (transformed - jp) + jp, jw);`);
  };
  mat.customProgramCacheKey = () => 'jaw' + mouthY.toFixed(3) + pivot.y.toFixed(3);
  return u;
}

// ── 이빨: 고르지 않고 누렇고 금 간
export function teethRow(opts: { count: number; width: number; len: number; curve?: number; lower?: boolean; sharp?: number; seed: number; color?: string; z?: number }) {
  const R = rng(opts.seed);
  const g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({ color: opts.color ?? '#d8c8a0', roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.4, sheenColor: new THREE.Color('#ffe8c0') });
  const dark = new THREE.MeshStandardMaterial({ color: '#3a2a1a', roughness: 0.8 });
  for (let i = 0; i < opts.count; i++) {
    if (R() < 0.08) continue; // 빠진 이
    const t = opts.count === 1 ? 0.5 : i / (opts.count - 1);
    const x = (t - 0.5) * opts.width;
    const edge = Math.abs(t - 0.5) * 2;
    const len = opts.len * (0.6 + R() * 0.6) * (1 - edge * 0.3) * (edge > 0.6 && opts.sharp ? 1.5 : 1);
    const w = (opts.width / opts.count) * (0.45 + R() * 0.25);
    const geo = new THREE.CylinderGeometry(w * (opts.sharp ? 0.08 : 0.35), w * 0.5, len, 7, 1);
    geo.translate(0, -len / 2, 0);
    const m = new THREE.Mesh(geo, R() < 0.15 ? dark : mat);
    const z = (opts.z ?? 0) - edge * edge * (opts.curve ?? 0.15);
    m.position.set(x, 0, z);
    m.rotation.z = (R() - 0.5) * 0.35;
    m.rotation.x = (R() - 0.5) * 0.25;
    if (opts.lower) m.rotation.x += Math.PI;
    g.add(m);
  }
  return g;
}

// ── 눈알: 핏발 선 흰자, 홍채는 요괴 빛
const eyeTexCache = new Map<string, THREE.CanvasTexture[]>();
export function eyeball(radius: number, iris: string, opts: { slit?: boolean; blind?: boolean; glow?: number; sclera?: string } = {}) {
  const key = iris + JSON.stringify(opts);
  let tex = eyeTexCache.get(key);
  if (!tex) {
    const N = 256;
    const mk = (emissive: boolean) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = N;
      const g = cv.getContext('2d')!;
      // 구 UV: 정면(+z)은 u=0.25 → 홍채를 그 자리에 (lookAt이 +z를 대상으로 돌린다)
      g.fillStyle = emissive ? '#000' : (opts.sclera ?? '#d8cfb8'); g.fillRect(0, 0, N, N);
      const cx = N * 0.25, cy = N * 0.5;
      if (!emissive) {
        const R = rng(iris.length * 7 + 3);
        for (let i = 0; i < 40; i++) { // 핏발
          g.strokeStyle = `rgba(${140 + R() * 60},10,10,${0.3 + R() * 0.5})`; g.lineWidth = 0.6 + R();
          let x = R() * N, y = R() < 0.5 ? 0 : N; g.beginPath(); g.moveTo(x, y);
          for (let k = 0; k < 8; k++) { x += (cx - x) * 0.18 + (R() - 0.5) * 14; y += (cy - y) * 0.18 + (R() - 0.5) * 14; g.lineTo(x, y); }
          g.stroke();
        }
        const shade = g.createRadialGradient(cx, cy, N * 0.1, cx, cy, N * 0.5);
        shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(60,20,10,0.6)');
        g.fillStyle = shade; g.fillRect(0, 0, N, N);
      }
      if (!opts.blind) {
        const ir = g.createRadialGradient(cx, cy, 2, cx, cy, N * 0.13);
        const c = new THREE.Color(iris);
        ir.addColorStop(0, emissive ? `rgba(${c.r * 255},${c.g * 255},${c.b * 255},1)` : iris);
        ir.addColorStop(0.7, emissive ? `rgba(${c.r * 160},${c.g * 160},${c.b * 160},1)` : iris);
        ir.addColorStop(1, emissive ? 'rgba(0,0,0,1)' : '#100804');
        g.fillStyle = ir;
        g.beginPath(); g.ellipse(cx, cy, N * 0.13, N * 0.26, 0, 0, 7); g.fill();
        g.fillStyle = '#000';
        g.beginPath();
        if (opts.slit) g.ellipse(cx, cy, N * 0.015, N * 0.2, 0, 0, 7); else g.ellipse(cx, cy, N * 0.04, N * 0.08, 0, 0, 7);
        g.fill();
      } else if (!emissive) {
        g.fillStyle = 'rgba(200,210,215,0.85)'; g.beginPath(); g.ellipse(cx, cy, N * 0.12, N * 0.24, 0, 0, 7); g.fill();
      }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    tex = [mk(false), mk(true)];
    eyeTexCache.set(key, tex);
  }
  const mat = new THREE.MeshPhysicalMaterial({ map: tex[0], emissiveMap: tex[1], emissive: new THREE.Color('#ffffff'), emissiveIntensity: opts.glow ?? 1.6, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 24), mat);
  return m;
}

// ── 굵기가 변하는 관 (뿔, 꼬리, 뱀 몸, 손가락)
export function taperTube(points: THREE.Vector3[], radius: (t: number) => number, segs = 64, radial = 16) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(segs, false);
  const verts: number[] = [], uvs: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const r = radius(t);
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const nx = Math.cos(a), ny = Math.sin(a);
      verts.push(p.x + r * (nx * N.x + ny * B.x), p.y + r * (nx * N.y + ny * B.y), p.z + r * (nx * N.z + ny * B.z));
      uvs.push(j / radial, t);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// ── 손: 손바닥 + 마디 셋 손가락. curl(0~1)로 오므린다
export interface Hand { group: THREE.Group; fingers: THREE.Group[][]; curl: (amount: number[] | number) => void; mat: THREE.Material }
export function makeHand(mat: THREE.Material, o: { size: number; long?: number; nails?: string; claw?: number; seed?: number }) {
  const R = rng(o.seed ?? 5);
  const s = o.size;
  const group = new THREE.Group();
  const palmGeo = new THREE.SphereGeometry(1, 24, 16);
  palmGeo.scale(s * 0.48, s * 0.14, s * 0.55);
  const palm = new THREE.Mesh(palmGeo, mat);
  palm.castShadow = true;
  group.add(palm);
  const nailMat = new THREE.MeshPhysicalMaterial({ color: o.nails ?? '#2a1a10', roughness: 0.3, clearcoat: 0.8 });
  const fingers: THREE.Group[][] = [];
  const long = o.long ?? 1;
  for (let f = 0; f < 5; f++) {
    const thumb = f === 0;
    const root = new THREE.Group();
    const x = thumb ? -s * 0.5 : (-0.28 + (f - 1) * 0.19) * s;
    root.position.set(x, 0, thumb ? s * 0.05 : -s * 0.5);
    root.rotation.y = thumb ? 0.9 : (f - 2.5) * -0.06;
    group.add(root);
    const segs: THREE.Group[] = [];
    let parent: THREE.Object3D = root;
    const L = s * (thumb ? 0.3 : [0, 0.42, 0.48, 0.45, 0.34][f]) * long * (0.92 + R() * 0.16);
    const w = s * (thumb ? 0.1 : 0.075);
    for (let k = 0; k < 3; k++) {
      const seg = new THREE.Group();
      const len = L * [0.45, 0.33, 0.26][k];
      const geo = new THREE.CapsuleGeometry(w * (1 - k * 0.12), len, 4, 10);
      geo.rotateX(Math.PI / 2);
      geo.translate(0, 0, -len / 2);
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      seg.add(m);
      if (k > 0) seg.position.z = -[0.45, 0.33, 0.26][k - 1] * L;
      parent.add(seg);
      segs.push(seg);
      parent = seg;
      if (k === 2) {
        const clawLen = w * (1.2 + (o.claw ?? 0) * 4);
        const ng = new THREE.ConeGeometry(w * 0.8, clawLen, 8);
        ng.rotateX(-Math.PI / 2);
        ng.translate(0, w * 0.35, -len - clawLen * 0.35);
        const nail = new THREE.Mesh(ng, nailMat);
        seg.add(nail);
      }
    }
    fingers.push(segs);
  }
  const curl = (a: number[] | number) => {
    fingers.forEach((segs, f) => {
      const v = Array.isArray(a) ? a[f] ?? 0 : a;
      segs.forEach((sg, k) => { sg.rotation.x = -v * (k === 0 ? 0.9 : 1.2); });
    });
  };
  return { group, fingers, curl, mat } as Hand;
}

// ── 머리카락: 얇은 띠 수천 가닥, 끝으로 갈수록 흔들림
export function hairStrands(o: { count: number; root: (i: number, R: () => number) => { p: THREE.Vector3; dir: THREE.Vector3; len: number }; gravity?: number; width?: number; color?: string; seed?: number; wet?: boolean; segs?: number; collide?: THREE.Vector3 }) {
  const R = rng(o.seed ?? 9);
  const segs = o.segs ?? 10;
  const pos: number[] = [], tAttr: number[] = [], phase: number[] = [], idx: number[] = [];
  let vi = 0;
  for (let i = 0; i < o.count; i++) {
    const { p, dir, len } = o.root(i, R);
    const w = (o.width ?? 0.012) * (0.6 + R() * 0.8);
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(w);
    if (side.lengthSq() < 1e-8) side.set(w, 0, 0);
    const cur = p.clone(), d = dir.clone().normalize();
    const ph = R() * 6.28;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      pos.push(cur.x - side.x * (1 - t), cur.y - side.y * (1 - t), cur.z - side.z * (1 - t), cur.x + side.x * (1 - t), cur.y + side.y * (1 - t), cur.z + side.z * (1 - t));
      tAttr.push(t, t); phase.push(ph, ph);
      // 중력과 엉킴
      d.y -= (o.gravity ?? 0.25) * (1 / segs) * 2;
      d.x += (R() - 0.5) * 0.15; d.z += (R() - 0.5) * 0.15;
      d.normalize();
      cur.addScaledVector(d, len / segs);
      // 머리에 걸쳐 흘러내린다 (머리 속을 뚫지 않게)
      if (o.collide) {
        const c = o.collide;
        const q = Math.hypot(cur.x / c.x, cur.y / c.y, cur.z / c.z);
        if (q < 1.04) cur.multiplyScalar(1.04 / q);
      }
      if (k < segs) { idx.push(vi, vi + 2, vi + 1, vi + 1, vi + 2, vi + 3); }
      vi += 2;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('ht', new THREE.Float32BufferAttribute(tAttr, 1));
  geo.setAttribute('hp', new THREE.Float32BufferAttribute(phase, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({ color: o.color ?? '#0a0808', roughness: o.wet ? 0.45 : 0.7, sheen: 0.35, sheenColor: new THREE.Color(o.wet ? '#2a3438' : '#3a3028'), side: THREE.DoubleSide, clearcoat: o.wet ? 0.25 : 0, clearcoatRoughness: 0.5 });
  const u = { time: { value: 0 }, amp: { value: o.wet ? 0.02 : 0.05 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.htime = u.time; sh.uniforms.hamp = u.amp;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ht; attribute float hp; uniform float htime; uniform float hamp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.x += sin(htime * 1.3 + hp) * hamp * ht * ht; transformed.z += cos(htime * 0.9 + hp * 1.7) * hamp * ht * ht;');
  };
  mat.customProgramCacheKey = () => 'hair';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return { mesh, uniforms: u };
}

// ── 피 입자: 튀고 떨어지는 방울
export class BloodSpray {
  points: THREE.Points;
  private vel: Float32Array;
  private life: Float32Array;
  private n: number;
  private head = 0;
  constructor(max = 2500) {
    this.n = max;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3).fill(-999), 3));
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#5a0000', size: 0.05, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false }));
    this.points.frustumCulled = false;
  }
  burst(at: THREE.Vector3, dir: THREE.Vector3, n: number, speed = 3, spread = 0.6) {
    const p = this.points.geometry.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < n; k++) {
      const i = this.head; this.head = (this.head + 1) % this.n;
      p.setXYZ(i, at.x, at.y, at.z);
      const sp = speed * (0.3 + Math.random());
      this.vel[i * 3] = (dir.x + (Math.random() - 0.5) * spread * 2) * sp;
      this.vel[i * 3 + 1] = (dir.y + (Math.random() - 0.5) * spread * 2) * sp;
      this.vel[i * 3 + 2] = (dir.z + (Math.random() - 0.5) * spread * 2) * sp;
      this.life[i] = 1.5 + Math.random() * 1.5;
    }
    p.needsUpdate = true;
  }
  update(dt: number, floorY = 0) {
    const p = this.points.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 9.8 * dt;
      let y = p.getY(i) + this.vel[i * 3 + 1] * dt;
      if (y < floorY) { y = floorY + 0.002; this.vel[i * 3] *= 0.2; this.vel[i * 3 + 1] = 0; this.vel[i * 3 + 2] *= 0.2; }
      p.setXYZ(i, p.getX(i) + this.vel[i * 3] * dt, y, p.getZ(i) + this.vel[i * 3 + 2] * dt);
      if (this.life[i] <= 0) p.setXYZ(i, -999, -999, -999);
    }
    p.needsUpdate = true;
  }
}
