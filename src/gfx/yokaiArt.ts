// 요괴 그림 (투명 배경, 512×768)
// 수묵 붓질을 흉내 낸다: 마른 붓(갈라진 털 자국), 번지는 먹, 종이 결.
// 매끈한 도형·그라데이션만으로 그리지 않는 것이 핵심.
import type { Yokai } from '../core/yokai';

export const YW = 512, YH = 768;
type G = CanvasRenderingContext2D;
type P = [number, number];
export interface YokaiDrawing { eyes: { x: number; y: number; r: number }[] }

// ── 시드 난수 (요괴마다 늘 같은 그림)
let R = Math.random;
function seed(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  R = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rr = (a: number, b: number) => a + (b - a) * R();

const INK = (a: number) => `rgba(10,7,7,${a})`;

// ── 기본 도구
function bez(p0: P, p1: P, p2: P, p3: P, n = 24): P[] {
  const out: P[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}

// 울퉁불퉁한 덩어리 윤곽
function blob(cx: number, cy: number, rx: number, ry: number, jit = 0.12, n = 48, phase = 0): Path2D {
  const pts: P[] = [];
  const f1 = rr(2, 4), f2 = rr(5, 9), o1 = rr(0, 6), o2 = rr(0, 6);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + phase;
    const k = 1 + jit * (Math.sin(a * f1 + o1) * 0.6 + Math.sin(a * f2 + o2) * 0.4) + rr(-jit, jit) * 0.3;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return smooth(pts, true);
}

function smooth(pts: P[], close = false): Path2D {
  const p = new Path2D();
  const m = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (close) {
    p.moveTo(...m(pts[pts.length - 1], pts[0]));
    for (let i = 0; i < pts.length; i++) p.quadraticCurveTo(pts[i][0], pts[i][1], ...m(pts[i], pts[(i + 1) % pts.length]));
    p.closePath();
  } else {
    p.moveTo(...pts[0]);
    for (let i = 1; i < pts.length - 1; i++) p.quadraticCurveTo(pts[i][0], pts[i][1], ...m(pts[i], pts[i + 1]));
    p.lineTo(...pts[pts.length - 1]);
  }
  return p;
}

// 다각형을 잘게 쪼개 울퉁불퉁하게 (매끈한 도형 티가 안 나게)
function lumpy(pts: P[], jit = 10, sub = 6): Path2D {
  const out: P[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      out.push([a[0] + (b[0] - a[0]) * t + rr(-jit, jit), a[1] + (b[1] - a[1]) * t + rr(-jit, jit)]);
    }
  }
  return smooth(out, true);
}

// 털 달린 꼬리: 곡선을 따라 털 가닥을 수십 개
function furTail(g: G, pts: P[], w: number, dark: string, mid: string, tip: string) {
  brush(g, pts, w * 0.6, dark, { dry: 0.2, taper: 0.7, alpha: 0.9 });
  for (let j = 0; j < 46; j++) {
    const off = rr(-0.5, 0.5) * w, start = Math.floor(rr(0, pts.length * 0.6)), len = Math.floor(rr(6, 16));
    const seg: P[] = [];
    for (let i = start; i < Math.min(pts.length, start + len); i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let nx = -(b[1] - a[1]), ny = b[0] - a[0];
      const L = Math.hypot(nx, ny) || 1;
      const t = i / pts.length;
      const o = off * (1 - t * 0.7) * (1 + (i - start) * 0.04);
      seg.push([pts[i][0] + (nx / L) * o, pts[i][1] + (ny / L) * o]);
    }
    if (seg.length > 2) brush(g, seg, rr(3, 7), start > pts.length * 0.45 ? tip : R() < 0.5 ? mid : dark, { dry: 0.5, taper: 0.9, alpha: rr(0.4, 0.9) });
  }
}

// 마른 붓 한 획: 털마다 따로 긋고, 끝으로 갈수록 먹이 마른다
function brush(g: G, pts: P[], w: number, color: string, opts: { dry?: number; taper?: number; alpha?: number; comp?: GlobalCompositeOperation } = {}) {
  const dry = opts.dry ?? 0.35, taper = opts.taper ?? 0.8, alpha = opts.alpha ?? 0.85;
  const n = Math.max(3, Math.round(w / 1.6));
  g.save();
  g.strokeStyle = color;
  g.lineCap = 'round';
  if (opts.comp) g.globalCompositeOperation = opts.comp;
  for (let k = 0; k < n; k++) {
    const off = (k / (n - 1) - 0.5) * w;
    const bw = rr(0.8, 2.4) * Math.max(1, w / 18);
    const life = rr(0.55, 1) * (1 - dry * 0.3) + dry * 0.3 * R();
    g.lineWidth = bw;
    g.globalAlpha = alpha * rr(0.35, 1);
    g.beginPath();
    let drawing = false;
    for (let i = 0; i < pts.length; i++) {
      const t = i / (pts.length - 1);
      if (t > life + dry * 0.6) break;
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let nx = -(b[1] - a[1]), ny = b[0] - a[0];
      const L = Math.hypot(nx, ny) || 1;
      nx /= L; ny /= L;
      const sc = 1 - taper * t * t;
      const x = pts[i][0] + nx * off * sc + rr(-0.6, 0.6), y = pts[i][1] + ny * off * sc + rr(-0.6, 0.6);
      // 먹이 끊기는 자리
      const skip = R() < dry * t * 0.5;
      if (skip) { drawing = false; continue; }
      if (!drawing) { g.moveTo(x, y); drawing = true; } else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();
}

// 번지는 먹으로 면 채우기
function wash(g: G, path: Path2D, base: string, dark: string, box: [number, number, number, number], amount = 1) {
  const [x0, y0, x1, y1] = box;
  g.save();
  g.fillStyle = base;
  g.fill(path);
  g.clip(path);
  for (let i = 0; i < 70 * amount; i++) {
    const x = rr(x0, x1), y = rr(y0, y1), r = rr(15, 110);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, dark);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = rr(0.04, 0.16);
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 붓결
  g.globalAlpha = 1;
  for (let i = 0; i < 26 * amount; i++) {
    const x = rr(x0, x1), y = rr(y0, y1), len = rr(30, 140), a = rr(-0.5, 0.5) + Math.PI / 2;
    brush(g, [[x, y], [x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5], [x + Math.cos(a) * len, y + Math.sin(a) * len]], rr(6, 22), dark, { dry: 0.8, alpha: rr(0.05, 0.18) });
  }
  g.restore();
}

// 윤곽선: 굵기가 들쭉날쭉한 먹선
function outline(g: G, path: Path2D, w = 3, color = INK(0.85)) {
  g.save();
  g.strokeStyle = color;
  g.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    g.lineWidth = w * rr(0.4, 1.1);
    g.globalAlpha = rr(0.3, 0.7);
    g.setTransform(1, 0, 0, 1, rr(-1.2, 1.2), rr(-1.2, 1.2));
    g.stroke(path);
  }
  g.restore();
}

// 머리카락·털 한 다발
function hair(g: G, x: number, y: number, len: number, angle: number, count: number, spread: number, color: string, opts: { curl?: number; w?: number; alpha?: number } = {}) {
  const curl = opts.curl ?? 0.4;
  for (let i = 0; i < count; i++) {
    const a = angle + rr(-spread, spread);
    const L = len * rr(0.6, 1.1);
    const sx = x + rr(-spread * 40, spread * 40), sy = y + rr(-6, 6);
    const c1 = a + rr(-curl, curl), c2 = a + rr(-curl, curl);
    const pts = bez([sx, sy], [sx + Math.cos(c1) * L * 0.33, sy + Math.sin(c1) * L * 0.33], [sx + Math.cos(c2) * L * 0.66, sy + Math.sin(c2) * L * 0.66], [sx + Math.cos(a) * L, sy + Math.sin(a) * L], 18);
    brush(g, pts, (opts.w ?? 5) * rr(0.5, 1.4), color, { dry: 0.5, taper: 0.9, alpha: opts.alpha ?? rr(0.4, 0.9) });
  }
}

// 갈라진 금
function crack(g: G, x: number, y: number, len: number, a: number, depth = 3, color = INK(0.6)) {
  g.save();
  g.strokeStyle = color;
  g.lineCap = 'round';
  const go = (x: number, y: number, len: number, a: number, d: number, w: number) => {
    let cx = x, cy = y;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(cx, cy);
    const steps = Math.max(3, Math.round(len / 8));
    for (let i = 0; i < steps; i++) {
      a += rr(-0.5, 0.5);
      cx += Math.cos(a) * (len / steps);
      cy += Math.sin(a) * (len / steps);
      g.lineTo(cx, cy);
      if (d > 0 && R() < 0.18) { g.stroke(); go(cx, cy, len * 0.5, a + rr(-1, 1), d - 1, w * 0.6); g.beginPath(); g.moveTo(cx, cy); g.lineWidth = w; }
    }
    g.stroke();
  };
  go(x, y, len, a, depth, 1.6);
  g.restore();
}

// 피: 덩어리 + 튄 방울 + 흘러내림
function blood(g: G, x: number, y: number, s: number, drips = 3) {
  g.save();
  const dark = ['#3a0303', '#5a0606', '#6e0a08', '#4a0404'];
  g.fillStyle = dark[Math.floor(R() * dark.length)];
  g.globalAlpha = 0.9;
  g.fill(blob(x, y, s, s * rr(0.6, 1), 0.35, 20));
  for (let i = 0; i < s * 0.8; i++) {
    const a = rr(0, Math.PI * 2), d = s * rr(1, 3.2);
    g.globalAlpha = rr(0.5, 0.95);
    g.beginPath();
    g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, rr(0.6, s * 0.12), 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < drips; i++) {
    const dx = x + rr(-s * 0.8, s * 0.8), len = rr(s * 1.5, s * 6), w = rr(1.5, s * 0.25);
    g.globalAlpha = 0.85;
    g.fillRect(dx - w / 2, y, w, len);
    g.beginPath();
    g.arc(dx, y + len, w * 0.9, 0, Math.PI * 2);
    g.fill();
  }
  // 마른 피의 가장자리
  g.globalAlpha = 0.5;
  g.strokeStyle = '#1a0000';
  g.lineWidth = 1;
  g.stroke(blob(x, y, s * 1.02, s * 0.8, 0.35, 20));
  g.restore();
}

// 이빨: 사람 이빨처럼 고르지 않게. 빠진 이, 누런 이, 금 간 이
function teeth(g: G, cx: number, cy: number, w: number, h: number, n: number, opts: { lower?: boolean; sharp?: boolean } = {}) {
  const tw = w / n;
  for (let i = 0; i < n; i++) {
    if (R() < 0.08) continue;
    const x = cx - w / 2 + i * tw + rr(-tw * 0.1, tw * 0.1);
    const th = h * rr(0.65, 1.1) * (n > 1 ? 1 - Math.abs(i / (n - 1) - 0.5) * 0.6 : 1);
    const top = opts.lower ? cy - th : cy;
    const gr = g.createLinearGradient(0, top, 0, top + th);
    const yel = rr(0, 1);
    gr.addColorStop(opts.lower ? 1 : 0, yel > 0.6 ? '#8a7a4a' : '#a89a72');
    gr.addColorStop(opts.lower ? 0 : 1, yel > 0.6 ? '#cfc08a' : '#e2d8bc');
    g.fillStyle = gr;
    const p = new Path2D();
    const tip = opts.sharp ? 0.05 : 0.35;
    if (!opts.lower) {
      p.moveTo(x + 1, top);
      p.lineTo(x + tw - 1, top);
      p.quadraticCurveTo(x + tw * (1 - tip * 0.3), top + th * 0.8, x + tw * (0.5 + tip / 2), top + th);
      p.lineTo(x + tw * (0.5 - tip / 2), top + th);
      p.quadraticCurveTo(x + tw * tip * 0.3, top + th * 0.8, x + 1, top);
    } else {
      p.moveTo(x + 1, top + th);
      p.lineTo(x + tw - 1, top + th);
      p.quadraticCurveTo(x + tw * (1 - tip * 0.3), top + th * 0.2, x + tw * (0.5 + tip / 2), top);
      p.lineTo(x + tw * (0.5 - tip / 2), top);
      p.quadraticCurveTo(x + tw * tip * 0.3, top + th * 0.2, x + 1, top + th);
    }
    g.fill(p);
    g.strokeStyle = INK(0.75);
    g.lineWidth = 1.2;
    g.stroke(p);
    if (R() < 0.25) crack(g, x + tw * 0.5, top + th * 0.3, th * 0.5, Math.PI / 2, 0, INK(0.4));
  }
}

// 입: 시커먼 구멍 + 잇몸 + 이빨
function maw(g: G, cx: number, cy: number, w: number, h: number, opts: { n?: number; sharp?: boolean; grin?: number; bloody?: boolean } = {}) {
  const grin = opts.grin ?? 0.2;
  const p = new Path2D();
  p.moveTo(cx - w / 2, cy - h * grin);
  p.bezierCurveTo(cx - w * 0.3, cy - h * 0.5, cx + w * 0.3, cy - h * 0.5, cx + w / 2, cy - h * grin);
  p.bezierCurveTo(cx + w * 0.3, cy + h * 0.6, cx - w * 0.3, cy + h * 0.6, cx - w / 2, cy - h * grin);
  g.save();
  const gr = g.createRadialGradient(cx, cy, 2, cx, cy, w * 0.5);
  gr.addColorStop(0, '#000');
  gr.addColorStop(0.7, '#120303');
  gr.addColorStop(1, '#3a0808');
  g.fillStyle = gr;
  g.fill(p);
  g.clip(p);
  // 잇몸
  g.fillStyle = '#4a0f10';
  g.fillRect(cx - w / 2, cy - h * 0.5, w, h * 0.16);
  g.fillRect(cx - w / 2, cy + h * 0.34, w, h * 0.2);
  const n = opts.n ?? 12;
  teeth(g, cx, cy - h * 0.36, w * 0.92, h * 0.4, n, { sharp: opts.sharp });
  teeth(g, cx, cy + h * 0.38, w * 0.82, h * 0.34, n - 2, { lower: true, sharp: opts.sharp });
  g.restore();
  outline(g, p, 2.5);
  if (opts.bloody) { blood(g, cx - w * 0.38, cy + h * 0.1, 6, 2); blood(g, cx + w * 0.2, cy + h * 0.3, 5, 3); }
}

// 움푹 꺼진 눈구멍
function socket(g: G, x: number, y: number, rx: number, ry: number) {
  g.save();
  const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry) * 1.4);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(0.55, 'rgba(0,0,0,0.92)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fill(blob(x, y, rx * 1.4, ry * 1.4, 0.15, 24));
  g.restore();
}

// 충혈된 눈알 (흰자 + 핏줄 + 아주 작은 눈동자)
function eyeball(g: G, x: number, y: number, w: number, rot = 0, iris = '#1a0a00') {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const p = new Path2D();
  p.moveTo(-w, 0);
  p.quadraticCurveTo(0, -w * 0.7, w, 0);
  p.quadraticCurveTo(0, w * 0.6, -w, 0);
  g.fillStyle = '#cfc4a8';
  g.fill(p);
  g.clip(p);
  const sh = g.createRadialGradient(0, 0, w * 0.2, 0, 0, w);
  sh.addColorStop(0, 'rgba(0,0,0,0)');
  sh.addColorStop(1, 'rgba(90,10,10,0.7)');
  g.fillStyle = sh;
  g.fillRect(-w, -w, w * 2, w * 2);
  g.strokeStyle = 'rgba(140,10,10,0.7)';
  for (let i = 0; i < 6; i++) crack(g, (R() < 0.5 ? -1 : 1) * w, rr(-w * 0.2, w * 0.2), w * 0.7, R() < 0.5 ? 0 : Math.PI, 1, 'rgba(150,20,20,0.6)');
  g.fillStyle = iris;
  g.beginPath();
  g.arc(rr(-w * 0.1, w * 0.1), 0, w * 0.28, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#000';
  g.beginPath();
  g.arc(0, 0, w * 0.1, 0, Math.PI * 2);
  g.fill();
  g.restore();
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const o = new Path2D();
  o.moveTo(-w * 1.1, 0);
  o.quadraticCurveTo(0, -w * 0.8, w * 1.1, 0);
  outline(g, o, 3.5);
  g.restore();
}

// 창백한 피부(얼굴)
function skin(g: G, path: Path2D, box: [number, number, number, number], tone = '#b8ae98', shadow = 'rgba(40,50,40,1)') {
  wash(g, path, tone, shadow, box, 1.2);
  g.save();
  g.clip(path);
  // 아래에서 올라오는 촛불빛
  const [x0, y0, x1, y1] = box;
  const gr = g.createLinearGradient(0, y0, 0, y1);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)');
  gr.addColorStop(0.5, 'rgba(0,0,0,0)');
  gr.addColorStop(1, 'rgba(120,50,20,0.25)');
  g.fillStyle = gr;
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  // 핏줄
  for (let i = 0; i < 5; i++) crack(g, rr(x0, x1), rr(y0, y1), rr(20, 50), rr(0, 6.28), 2, 'rgba(60,70,90,0.25)');
  g.restore();
  outline(g, path, 3);
}

// 마지막 손질: 종이 결, 마른 가장자리, 아래쪽은 어둠으로
function finish(g: G) {
  g.save();
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${rr(0.05, 0.25)})` : `rgba(255,240,220,${rr(0.02, 0.07)})`;
    g.fillRect(rr(0, YW), rr(0, YH), rr(0.5, 2), rr(0.5, 2));
  }
  // 섬유 결
  for (let i = 0; i < 300; i++) {
    const x = rr(0, YW), y = rr(0, YH), a = rr(0, 6.28), l = rr(4, 16);
    g.strokeStyle = `rgba(0,0,0,${rr(0.05, 0.15)})`;
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  // 위 어둠
  const top = g.createLinearGradient(0, 0, 0, YH * 0.25);
  top.addColorStop(0, 'rgba(0,0,0,0.5)');
  top.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = top;
  g.fillRect(0, 0, YW, YH * 0.25);
  g.restore();
  // 마른 가장자리: 군데군데 먹이 안 묻은 자리
  g.save();
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${rr(0.3, 1)})`; g.fillRect(rr(0, YW), rr(0, YH), rr(1, 3), rr(1, 3)); }
  // 아래는 어둠 속으로
  const fade = g.createLinearGradient(0, YH * 0.78, 0, YH);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = fade;
  g.fillRect(0, YH * 0.78, YW, YH * 0.22);
  g.restore();
}

// 손 (손가락이 너무 길다)
function hand(g: G, x: number, y: number, s: number, rot: number, tone: string, nails = '#1a1008') {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const palm = blob(0, 0, s * 0.5, s * 0.42, 0.1, 20);
  wash(g, palm, tone, 'rgba(30,30,30,1)', [-s, -s, s, s], 0.3);
  outline(g, palm, 2.5);
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.32 + (i === 0 ? -0.5 : 0);
    const L = s * (i === 0 ? 0.9 : rr(1.4, 1.9));
    const bx = Math.cos(a) * s * 0.42, by = Math.sin(a) * s * 0.36;
    // 마디가 꺾인 손가락
    const k1: P = [bx + Math.cos(a) * L * 0.4, by + Math.sin(a) * L * 0.4];
    const a2 = a + rr(-0.35, 0.35);
    const k2: P = [k1[0] + Math.cos(a2) * L * 0.35, k1[1] + Math.sin(a2) * L * 0.35];
    const a3 = a2 + rr(-0.5, 0.5);
    const tip: P = [k2[0] + Math.cos(a3) * L * 0.25, k2[1] + Math.sin(a3) * L * 0.25];
    const fw = s * 0.13;
    g.strokeStyle = tone;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = fw;
    g.beginPath(); g.moveTo(bx, by); g.lineTo(...k1); g.lineTo(...k2); g.lineTo(...tip); g.stroke();
    brush(g, [[bx, by], k1, k2, tip], fw * 0.9, INK(0.8), { dry: 0.6, alpha: 0.35, taper: 0.4 });
    // 손톱
    g.fillStyle = nails;
    g.beginPath();
    g.moveTo(tip[0] - Math.sin(a3) * fw * 0.4, tip[1] + Math.cos(a3) * fw * 0.4);
    g.lineTo(tip[0] + Math.cos(a3) * fw * 1.8, tip[1] + Math.sin(a3) * fw * 1.8);
    g.lineTo(tip[0] + Math.sin(a3) * fw * 0.4, tip[1] - Math.cos(a3) * fw * 0.4);
    g.fill();
  }
  g.restore();
}

// ── 요괴별 그림
export function drawYokai(g: G, y: Yokai): YokaiDrawing {
  g.clearRect(0, 0, YW, YH);
  g.setTransform(1, 0, 0, 1, 0, 0);
  seed(y.id);
  const eyes: YokaiDrawing['eyes'] = [];
  const E = (x: number, yy: number, r: number) => { eyes.push({ x: x / YW, y: yy / YH, r }); };

  switch (y.shape) {
    case 'wisp': {
      // 푸른 불길 속에 떠 있는 해골
      for (let i = 0; i < 70; i++) {
        const off = (R() + R() + R() - 1.5) / 1.5;
        const x = 256 + off * 150, base = rr(520, 640);
        const top = 70 + Math.abs(off) * 260 + rr(0, 80), sway = rr(-60, 60) + off * 40;
        brush(g, bez([x, base], [x + sway * 0.2, base - 120], [x + sway, top + 120], [x + sway * 0.6, top], 30), rr(10, 34), R() < 0.5 ? '#3a7ab0' : '#8ac8f0', { dry: 0.7, taper: 0.95, alpha: rr(0.08, 0.3), comp: 'lighter' });
      }
      const skull = blob(256, 360, 108, 128, 0.06, 40);
      wash(g, skull, '#1c2a33', 'rgba(0,0,0,1)', [140, 220, 372, 500], 0.8);
      g.save(); g.clip(skull);
      g.globalCompositeOperation = 'lighter';
      const rim = g.createRadialGradient(256, 300, 40, 256, 360, 140);
      rim.addColorStop(0, 'rgba(0,0,0,0)');
      rim.addColorStop(1, 'rgba(90,170,230,0.35)');
      g.fillStyle = rim; g.fillRect(100, 200, 312, 320);
      g.restore();
      for (let i = 0; i < 6; i++) crack(g, rr(180, 330), rr(250, 300), rr(30, 70), rr(0.5, 2.6), 2, 'rgba(0,0,0,0.7)');
      socket(g, 212, 350, 34, 30); socket(g, 302, 350, 34, 30);
      // 코 구멍
      g.fillStyle = '#000';
      g.beginPath(); g.moveTo(256, 390); g.lineTo(240, 425); g.lineTo(272, 425); g.closePath(); g.fill();
      // 빠진 턱
      const jaw = new Path2D();
      jaw.moveTo(170, 440); jaw.quadraticCurveTo(256, 560, 342, 440); jaw.lineTo(320, 432); jaw.quadraticCurveTo(256, 520, 192, 432); jaw.closePath();
      wash(g, jaw, '#1c2a33', 'rgba(0,0,0,1)', [160, 420, 350, 560], 0.4);
      outline(g, jaw, 2);
      maw(g, 256, 462, 130, 70, { n: 10 });
      outline(g, skull, 3, 'rgba(120,190,240,0.5)');
      E(212, 352, 6); E(302, 352, 6);
      break;
    }
    case 'shadow': {
      // 눈이 잔뜩 달린 먹 덩어리, 세로로 찢어진 입
      const mass = blob(256, 420, 250, 380, 0.14, 60);
      wash(g, mass, '#0a090c', 'rgba(40,40,60,1)', [0, 40, 512, 768], 1.3);
      for (let i = 0; i < 40; i++) {
        const a = rr(-Math.PI, 0), x = 256 + Math.cos(a) * rr(150, 240), yy = 420 + Math.sin(a) * rr(300, 370);
        hair(g, x, yy, rr(40, 120), a + rr(-0.4, 0.4), 2, 0.2, INK(0.9), { w: 10, curl: 0.6 });
      }
      maw(g, 256, 470, 90, 210, { n: 9, sharp: true, grin: 0 });
      const spots: [number, number, number, number][] = [[200, 250, 22, -0.1], [318, 238, 26, 0.12], [256, 170, 14, 0], [150, 340, 12, -0.5], [370, 340, 15, 0.4], [120, 220, 9, -0.3], [400, 200, 10, 0.3], [180, 560, 10, 0.6], [340, 590, 11, -0.6], [256, 300, 8, 0]];
      for (const [x, yy, w, r] of spots) { socket(g, x, yy, w * 1.2, w * 0.9); eyeball(g, x, yy, w, r, '#2a2a4a'); E(x, yy, Math.max(4, w * 0.25)); }
      blood(g, 230, 600, 7, 4);
      break;
    }
    case 'giant': {
      // 머리가 방 천장을 짓누르는 문지기: 뿔, 갈라진 살, 사람 이빨
      for (const sx of [-1, 1]) {
        const base: P = [256 + sx * 95, 175];
        const pts = bez(base, [256 + sx * 150, 120], [256 + sx * 200, 70], [256 + sx * 170, 10], 30);
        const hp = new Path2D();
        pts.forEach((p, i) => { const w = 34 * (1 - i / pts.length) + 2; i ? hp.lineTo(p[0] - w * 0.5, p[1]) : hp.moveTo(p[0] - w * 0.5, p[1]); });
        [...pts].reverse().forEach((p, i) => { const w = 34 * (i / pts.length) + 2; hp.lineTo(p[0] + w * 0.5, p[1]); });
        hp.closePath();
        wash(g, hp, '#8a7c5c', 'rgba(20,10,0,1)', [0, 0, 512, 200], 0.4);
        for (let i = 0; i < 8; i++) { const p = pts[Math.floor(rr(2, 26))]; brush(g, [[p[0] - 16, p[1]], [p[0], p[1] + 3], [p[0] + 16, p[1]]], 3, INK(0.7), { dry: 0.5 }); }
        outline(g, hp, 3);
      }
      const head = lumpy([[0, 768], [8, 600], [40, 520], [60, 380], [90, 250], [150, 165], [256, 140], [362, 165], [422, 250], [452, 380], [472, 520], [504, 600], [512, 768]], 9, 5);
      skin(g, head, [0, 130, 512, 768], '#5a3a2c', 'rgba(20,5,0,1)');
      g.save(); g.clip(head);
      // 늘어진 볼살과 턱 주름
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) brush(g, bez([256 + sx * (150 + k * 20), 380 + k * 30], [256 + sx * (170 + k * 20), 470 + k * 30], [256 + sx * (140 + k * 10), 560 + k * 20], [256 + sx * (90 + k * 10), 600 + k * 20], 24), 8, INK(0.7), { dry: 0.6, alpha: 0.5 });
      g.restore();
      g.save(); g.clip(head);
      for (let i = 0; i < 30; i++) crack(g, rr(40, 470), rr(160, 700), rr(30, 90), rr(0, 6.28), 3, 'rgba(10,0,0,0.55)');
      // 툭 튀어나온 이마뼈 그림자
      brush(g, bez([120, 280], [180, 250], [330, 250], [392, 280], 30), 40, INK(0.9), { dry: 0.4, taper: 0.3, alpha: 0.7 });
      g.restore();
      socket(g, 196, 312, 40, 30); socket(g, 316, 312, 40, 30);
      eyeball(g, 196, 312, 24, 0.15, '#6a0a00'); eyeball(g, 316, 312, 24, -0.15, '#6a0a00');
      // 코: 뭉개진 콧구멍
      g.fillStyle = '#0a0000';
      g.fill(blob(238, 400, 12, 8, 0.2, 12)); g.fill(blob(274, 400, 12, 8, 0.2, 12));
      brush(g, bez([226, 360], [220, 390], [230, 410], [245, 415], 12), 6, INK(0.6), { dry: 0.5 });
      maw(g, 256, 490, 290, 120, { n: 14, grin: 0.45, bloody: true });
      blood(g, 120, 470, 9, 4); blood(g, 395, 480, 8, 5);
      hand(g, 90, 690, 120, -0.2, '#4a2c22'); hand(g, 422, 690, 120, 0.2, '#4a2c22');
      E(196, 312, 6); E(316, 312, 6);
      break;
    }
    case 'tall': {
      // 갓 쓴 키다리: 하얀 탈 같은 얼굴, 땅까지 늘어진 팔
      const robe = new Path2D();
      robe.moveTo(216, 280); robe.bezierCurveTo(150, 420, 170, 600, 150, 768); robe.lineTo(362, 768); robe.bezierCurveTo(342, 600, 362, 420, 296, 280); robe.closePath();
      wash(g, robe, '#0c0e0b', 'rgba(50,60,40,1)', [140, 280, 370, 768], 0.8);
      for (let i = 0; i < 26; i++) { const x = rr(170, 340); brush(g, bez([x, 300], [x + rr(-10, 10), 450], [x + rr(-20, 20), 600], [x + rr(-30, 30), 768], 30), rr(4, 12), INK(0.9), { dry: 0.6, alpha: 0.3, taper: 0.2 }); }
      for (const sx of [-1, 1]) {
        const sh: P = [256 + sx * 40, 300];
        const el: P = [256 + sx * 150, 470];
        const wr: P = [256 + sx * 170, 690];
        brush(g, bez(sh, [256 + sx * 100, 330], [256 + sx * 150, 400], el, 20), 24, '#0c0e0b', { dry: 0.3, taper: 0.2, alpha: 1 });
        brush(g, bez(el, [256 + sx * 165, 540], [256 + sx * 160, 620], wr, 20), 18, '#0c0e0b', { dry: 0.3, taper: 0.2, alpha: 1 });
        hand(g, wr[0], wr[1] + 30, 70, sx * 0.1 + Math.PI, '#a8a690');
      }
      const face = new Path2D();
      face.moveTo(256, 130); face.bezierCurveTo(310, 132, 318, 200, 312, 260); face.bezierCurveTo(300, 330, 270, 350, 256, 352); face.bezierCurveTo(242, 350, 212, 330, 200, 260); face.bezierCurveTo(194, 200, 202, 132, 256, 130); face.closePath();
      skin(g, face, [190, 120, 322, 360], '#c8c2ae', 'rgba(60,70,60,1)');
      socket(g, 232, 218, 15, 20); socket(g, 282, 218, 15, 20);
      // 눈에서 흘러내리는 먹물
      for (const x of [232, 282]) brush(g, bez([x, 230], [x - 2, 270], [x + 3, 310], [x + rr(-4, 4), 350], 16), 7, INK(0.9), { dry: 0.3, taper: 0.5, alpha: 0.9 });
      // 귀까지 찢어진 입
      const m = new Path2D();
      m.moveTo(206, 282); m.quadraticCurveTo(256, 330, 306, 282); m.quadraticCurveTo(256, 306, 206, 282);
      g.fillStyle = '#060000'; g.fill(m); outline(g, m, 2);
      teeth(g, 256, 290, 70, 10, 10, { sharp: true });
      // 갓
      g.save();
      g.fillStyle = 'rgba(8,8,8,0.92)';
      g.fill(blob(256, 140, 170, 18, 0.03, 40));
      const crown = new Path2D(); crown.moveTo(214, 140); crown.lineTo(222, 50); crown.quadraticCurveTo(256, 40, 290, 50); crown.lineTo(298, 140); crown.closePath();
      g.fill(crown);
      for (let i = 0; i < 60; i++) { const x = rr(90, 420); brush(g, [[x, 136], [x + rr(-4, 4), 146]], 2, 'rgba(120,120,110,0.5)', { alpha: 0.3 }); }
      for (let i = 0; i < 40; i++) { const x = rr(216, 296); brush(g, [[x, 56], [x, 140]], 2, 'rgba(100,100,90,0.6)', { alpha: 0.25, dry: 0.6 }); }
      g.restore();
      brush(g, bez([215, 150], [210, 220], [212, 300], [222, 360], 20), 3, INK(0.9), { dry: 0.2 });
      brush(g, bez([297, 150], [302, 220], [300, 300], [290, 360], 20), 3, INK(0.9), { dry: 0.2 });
      E(232, 220, 4); E(282, 220, 4);
      break;
    }
    case 'beast': {
      // 하얀 털 더미 속에서 사람 얼굴이 웃는다
      const fur = blob(256, 420, 240, 350, 0.1, 50);
      wash(g, fur, '#2e2b26', 'rgba(20,20,15,1)', [0, 60, 512, 768], 0.8);
      for (let i = 0; i < 70; i++) {
        const a = rr(-Math.PI * 0.95, -Math.PI * 0.05);
        hair(g, 256 + Math.cos(a) * 60, 360 + Math.sin(a) * 60, rr(220, 380), a + rr(-0.3, 0.3) + (a + Math.PI / 2) * 0.4 + Math.PI * 0.05, 3, 0.15, R() < 0.7 ? '#d8d2c4' : '#6a645a', { w: 7, curl: 0.5 });
      }
      for (let i = 0; i < 40; i++) hair(g, rr(30, 482), rr(250, 500), rr(180, 300), Math.PI / 2 + rr(-0.3, 0.3), 2, 0.1, R() < 0.75 ? '#cfc8b8' : '#5a544a', { w: 6, curl: 0.3 });
      // 얼굴 구멍
      g.fillStyle = '#050403';
      g.fill(blob(256, 340, 96, 120, 0.12, 30));
      const face = blob(256, 345, 70, 92, 0.05, 30);
      skin(g, face, [180, 250, 330, 440], '#b5aa92', 'rgba(50,40,30,1)');
      socket(g, 230, 320, 13, 10); socket(g, 282, 320, 13, 10);
      eyeball(g, 230, 320, 9, 0.1, '#7a6000'); eyeball(g, 282, 320, 9, -0.1, '#7a6000');
      // 귀밑까지 벌어진 웃음
      maw(g, 256, 392, 150, 46, { n: 18, grin: 0.75 });
      // 털 앞자락이 얼굴을 반쯤 가림
      for (let i = 0; i < 18; i++) hair(g, rr(160, 352), rr(230, 260), rr(80, 180), Math.PI / 2 + rr(-0.2, 0.2), 1, 0.05, '#d8d2c4', { w: 5, curl: 0.2, alpha: 0.7 });
      // 피에 엉긴 털
      for (let i = 0; i < 14; i++) hair(g, rr(120, 400), rr(520, 620), rr(80, 140), Math.PI / 2, 1, 0.1, '#4a0a06', { w: 6, curl: 0.3, alpha: 0.8 });
      blood(g, 200, 560, 10, 4); blood(g, 330, 600, 8, 3);
      E(230, 320, 4); E(282, 320, 4);
      break;
    }
    case 'fox': {
      // 아홉 꼬리
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (i - 4) * 0.3;
        const base: P = [256 + (i - 4) * 10, 640];
        const tip: P = [256 + Math.cos(a) * 330, 600 + Math.sin(a) * 560];
        const pts = bez(base, [base[0] + (i - 4) * 30, 480], [tip[0] - (i - 4) * 10, tip[1] + 140], tip, 40);
        furTail(g, pts, 80, '#2a0e06', '#7a3a1c', '#c8bca0');
      }
      // 저고리
      const coat = new Path2D(); coat.moveTo(120, 768); coat.quadraticCurveTo(140, 520, 256, 470); coat.quadraticCurveTo(372, 520, 392, 768); coat.closePath();
      wash(g, coat, '#cfc6b0', 'rgba(60,50,40,1)', [110, 460, 400, 768], 0.6);
      brush(g, bez([210, 480], [240, 560], [270, 620], [300, 700], 20), 26, '#e8e0cc', { dry: 0.4, taper: 0.1, alpha: 0.8 });
      brush(g, bez([212, 482], [242, 562], [272, 622], [302, 702], 20), 4, INK(0.8), { dry: 0.3, taper: 0.1 });
      outline(g, coat, 3);
      blood(g, 270, 520, 16, 5); blood(g, 220, 600, 9, 3);
      // 머리카락 (가운데 가르마)
      const hairMass = lumpy([[150, 470], [130, 330], [150, 190], [256, 118], [362, 190], [382, 330], [362, 470], [300, 520], [256, 500], [212, 520]], 8, 5);
      wash(g, hairMass, '#080605', 'rgba(60,40,30,1)', [110, 110, 400, 520], 0.6);
      // 여우 귀
      for (const sx of [-1, 1]) { const ear = new Path2D(); ear.moveTo(256 + sx * 60, 150); ear.lineTo(256 + sx * 110, 60); ear.lineTo(256 + sx * 120, 170); ear.closePath(); g.fillStyle = '#0a0605'; g.fill(ear); outline(g, ear, 2); }
      const face = new Path2D(); face.moveTo(256, 190); face.bezierCurveTo(312, 190, 322, 260, 316, 310); face.bezierCurveTo(306, 380, 276, 420, 256, 424); face.bezierCurveTo(236, 420, 206, 380, 196, 310); face.bezierCurveTo(190, 260, 200, 190, 256, 190); face.closePath();
      skin(g, face, [186, 180, 326, 430], '#d2c8b4', 'rgba(70,60,60,1)');
      for (const [x, d] of [[200, -1], [312, 1]] as const) hair(g, x, 180, 300, Math.PI / 2 + d * 0.08, 14, 0.12, INK(0.95), { w: 5, curl: 0.15 });
      // 찢어진 여우 눈
      for (const [x, r] of [[228, 0.3], [284, -0.3]] as const) {
        g.save(); g.translate(x, 292); g.rotate(r);
        const e = new Path2D(); e.moveTo(-26, 6); e.quadraticCurveTo(0, -14, 24, -4); e.quadraticCurveTo(4, 8, -26, 6);
        g.fillStyle = '#100404'; g.fill(e);
        g.fillStyle = '#8a1a2a'; g.beginPath(); g.ellipse(0, 0, 7, 6, 0, 0, 6.28); g.fill();
        g.fillStyle = '#000'; g.fillRect(-1.2, -6, 2.4, 12);
        outline(g, e, 3);
        g.restore();
      }
      brush(g, bez([252, 315], [248, 340], [250, 350], [260, 352], 10), 3, INK(0.5), { dry: 0.5 });
      // 피 묻은 입
      const lips = new Path2D(); lips.moveTo(232, 378); lips.quadraticCurveTo(256, 368, 280, 378); lips.quadraticCurveTo(256, 396, 232, 378);
      g.fillStyle = '#5a0a0a'; g.fill(lips);
      teeth(g, 248, 378, 8, 14, 1, { sharp: true }); teeth(g, 266, 378, 8, 14, 1, { sharp: true });
      outline(g, lips, 2);
      blood(g, 262, 392, 4, 3); blood(g, 244, 396, 3, 2);
      E(228, 292, 4); E(284, 292, 4);
      break;
    }
    case 'water': {
      // 젖은 머리카락이 얼굴을 덮은 물귀신
      const head = blob(256, 300, 120, 150, 0.05, 30);
      skin(g, head, [130, 150, 390, 460], '#8a9a96', 'rgba(20,40,40,1)');
      socket(g, 290, 300, 20, 16);
      eyeball(g, 290, 300, 14, 0.05, '#0a2a2a');
      g.fillStyle = '#020303';
      g.fill(blob(256, 400, 30, 12, 0.3, 16));
      // 머리카락: 위에서 아래로 축 처짐, 한쪽 눈만 보이게
      for (let i = 0; i < 120; i++) {
        const x = rr(110, 400);
        if (x > 270 && x < 312 && R() < 0.85) continue;
        const pts = bez([256 + (x - 256) * 0.4, 150], [x, 220], [x + rr(-20, 20), 450], [x + rr(-40, 40), rr(620, 760)], 30);
        brush(g, pts, rr(4, 12), R() < 0.85 ? '#040506' : '#2a3a40', { dry: 0.3, taper: 0.6, alpha: rr(0.6, 1) });
      }
      // 물에서 솟은 손들
      hand(g, 130, 640, 90, -0.3, '#7a8c88', '#202a20'); hand(g, 390, 620, 100, 0.35, '#7a8c88', '#202a20'); hand(g, 250, 720, 70, 0.05, '#6a7c78', '#202a20');
      // 물방울
      for (let i = 0; i < 40; i++) { const x = rr(100, 420), yy = rr(300, 700); g.fillStyle = `rgba(160,210,210,${rr(0.15, 0.4)})`; g.fillRect(x, yy, 1.5, rr(6, 20)); }
      // 수면
      for (let i = 0; i < 6; i++) brush(g, bez([rr(20, 120), 700 + i * 10], [200, 690 + i * 10], [320, 710 + i * 10], [rr(400, 500), 700 + i * 10], 20), 3, 'rgba(120,180,180,0.5)', { dry: 0.7, alpha: 0.4 });
      blood(g, 150, 560, 6, 4);
      E(290, 300, 5);
      break;
    }
    case 'horned': {
      // 가뭄의 짐승: 말라 갈라진 가죽, 불이 새는 입
      for (let i = 0; i < 40; i++) { const x = rr(60, 450); brush(g, bez([x, 220], [x + rr(-40, 40), 150], [x + rr(-60, 60), 80], [x + rr(-80, 80), 0], 20), rr(10, 30), 'rgba(60,50,40,1)', { dry: 0.8, alpha: 0.12, taper: 0.9 }); }
      for (const sx of [-1, 1]) {
        const pts = bez([256 + sx * 80, 200], [256 + sx * 220, 190], [256 + sx * 250, 110], [256 + sx * 200, 30], 30);
        for (let k = 0; k < 3; k++) brush(g, pts, 40 - k * 8, k ? '#6a5a40' : '#2a2016', { dry: 0.4, taper: 0.9, alpha: 0.9 });
        for (let i = 0; i < 10; i++) { const p = pts[Math.floor(rr(2, 24))]; brush(g, [[p[0] - 14, p[1] - 4], [p[0] + 14, p[1] + 4]], 2, INK(0.8), { dry: 0.3 }); }
      }
      const head = lumpy([[20, 768], [30, 560], [70, 420], [110, 300], [170, 200], [256, 175], [342, 200], [402, 300], [442, 420], [482, 560], [492, 768]], 11, 5);
      skin(g, head, [20, 160, 492, 768], '#4a3a2a', 'rgba(10,5,0,1)');
      g.save(); g.clip(head);
      for (let i = 0; i < 60; i++) crack(g, rr(40, 470), rr(180, 760), rr(20, 60), rr(0, 6.28), 2, 'rgba(0,0,0,0.6)');
      // 드러난 뼈
      g.fillStyle = 'rgba(190,175,140,0.55)';
      g.fill(blob(180, 230, 40, 22, 0.3, 16)); g.fill(blob(350, 420, 30, 40, 0.3, 16));
      g.restore();
      socket(g, 190, 300, 36, 26); socket(g, 322, 300, 36, 26);
      for (const x of [190, 322]) { g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, 300, 0, x, 300, 22); gr.addColorStop(0, 'rgba(255,200,90,0.9)'); gr.addColorStop(1, 'rgba(255,80,0,0)'); g.fillStyle = gr; g.fillRect(x - 22, 278, 44, 44); g.restore(); }
      maw(g, 256, 470, 260, 160, { n: 10, sharp: true, grin: 0.1 });
      g.save(); g.globalCompositeOperation = 'lighter';
      const fire = g.createRadialGradient(256, 480, 0, 256, 480, 90);
      fire.addColorStop(0, 'rgba(255,150,40,0.7)'); fire.addColorStop(1, 'rgba(255,60,0,0)');
      g.fillStyle = fire; g.fillRect(150, 400, 212, 160);
      g.restore();
      blood(g, 160, 520, 8, 4);
      E(190, 300, 6); E(322, 300, 6);
      break;
    }
    case 'serpent': {
      // 똬리 튼 몸
      for (let r = 0; r < 3; r++) {
        const yy = 760 - r * 70;
        const pts = bez([-20, yy], [150, yy - 120], [360, yy + 60], [540, yy - 60], 50);
        brush(g, pts, 110 - r * 15, '#12180e', { dry: 0.15, taper: 0.1, alpha: 1 });
        for (let i = 2; i < pts.length - 2; i += 2) {
          const [x, y2] = pts[i];
          for (let k = -1; k <= 1; k++) brush(g, bez([x - 16, y2 + k * 26], [x - 8, y2 + k * 26 - 10], [x + 8, y2 + k * 26 - 10], [x + 16, y2 + k * 26], 6), 3, 'rgba(120,140,90,0.6)', { dry: 0.5, alpha: 0.4 });
        }
      }
      // 목
      brush(g, bez([256, 620], [200, 500], [300, 420], [256, 330], 40), 120, '#12180e', { dry: 0.1, taper: 0.15, alpha: 1 });
      for (let i = 0; i < 40; i++) { const t = i / 40; const x = 256 + Math.sin(t * 5) * 30, y2 = 620 - t * 290; brush(g, bez([x - 40, y2], [x - 20, y2 - 12], [x + 20, y2 - 12], [x + 40, y2], 8), 3, 'rgba(110,130,80,0.5)', { dry: 0.5, alpha: 0.35 }); }
      // 머리: 정면에서 아가리를 벌림
      const head = new Path2D();
      head.moveTo(256, 120); head.bezierCurveTo(360, 120, 410, 200, 400, 260); head.bezierCurveTo(390, 320, 330, 350, 256, 352); head.bezierCurveTo(182, 350, 122, 320, 112, 260); head.bezierCurveTo(102, 200, 152, 120, 256, 120); head.closePath();
      skin(g, head, [100, 110, 412, 360], '#22301a', 'rgba(0,0,0,1)');
      g.save(); g.clip(head);
      for (let y2 = 130; y2 < 360; y2 += 20) for (let x = 110 + ((y2 / 20) % 2) * 14; x < 410; x += 28) brush(g, bez([x - 13, y2], [x - 6, y2 - 9], [x + 6, y2 - 9], [x + 13, y2], 6), 2.5, 'rgba(140,160,100,0.5)', { dry: 0.5, alpha: 0.4 });
      g.restore();
      // 눈: 세로 동공
      for (const [x, r] of [[190, 0.25], [322, -0.25]] as const) {
        g.save(); g.translate(x, 210); g.rotate(r);
        g.fillStyle = '#7a1008'; g.beginPath(); g.ellipse(0, 0, 22, 13, 0, 0, 6.28); g.fill();
        g.fillStyle = '#000'; g.beginPath(); g.ellipse(0, 0, 3, 12, 0, 0, 6.28); g.fill();
        g.restore();
        outline(g, blob(x, 210, 24, 15, 0.05, 16), 3);
      }
      // 아가리
      maw(g, 256, 330, 230, 150, { n: 7, sharp: true, grin: 0.15, bloody: true });
      // 갈라진 혀
      brush(g, bez([256, 360], [250, 420], [270, 450], [256, 500], 20), 14, '#5a0a0a', { dry: 0.1, taper: 0.4, alpha: 1 });
      brush(g, [[256, 498], [240, 530]], 6, '#5a0a0a', { taper: 0.9, alpha: 1 });
      brush(g, [[256, 498], [272, 530]], 6, '#5a0a0a', { taper: 0.9, alpha: 1 });
      // 수염
      for (const sx of [-1, 1]) brush(g, bez([256 + sx * 130, 270], [256 + sx * 220, 300], [256 + sx * 210, 420], [256 + sx * 250, 560], 40), 5, '#8a8460', { dry: 0.5, taper: 0.9, alpha: 0.8 });
      blood(g, 170, 330, 9, 5); blood(g, 350, 320, 7, 4);
      E(190, 210, 6); E(322, 210, 6);
      break;
    }
  }
  finish(g);
  return { eyes };
}

// 눈빛 스프라이트(가산 혼합): 작고 날카롭게
export function drawEye(g: G, x: number, y: number, r: number, color: string) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y, 0, x, y, r * 2.2);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.12, color);
  gr.addColorStop(0.4, color.length === 7 ? color + '55' : color);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
  g.restore();
}

// 엔딩 그림 등 다른 곳에서도 같은 붓을 쓴다
export const ink = { seed, rr: (a: number, b: number) => rr(a, b), rand: () => R(), brush, wash, outline, blood, blob, smooth, lumpy, hair, hand, eyeball, crack, bez, INK };
