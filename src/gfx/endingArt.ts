// 엔딩 장면 그림 (1280×720, 수묵). 주인공의 몸은 실제로 잃은 곳·요괴 살로 메운 곳이 그대로 그려진다.
import { ink, drawYokai, YW, YH } from './yokaiArt';
import { YOKAI } from '../core/yokai';
import type { Body } from '../core/body';
import type { EndingId } from '../core/endings';

type G = CanvasRenderingContext2D;
type P = [number, number];
export const EW = 1280, EH = 720;
const { rr, brush, wash, outline, blood, blob, INK } = ink;

// ── 배경 도구
function sky(g: G, top: string, mid: string, bottom: string) {
  const gr = g.createLinearGradient(0, 0, 0, EH);
  gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(1, bottom);
  g.fillStyle = gr;
  g.fillRect(0, 0, EW, EH);
}
function paper(g: G) {
  for (let i = 0; i < 14000; i++) {
    g.fillStyle = ink.rand() < 0.5 ? `rgba(0,0,0,${rr(0.03, 0.12)})` : `rgba(255,240,220,${rr(0.02, 0.05)})`;
    g.fillRect(rr(0, EW), rr(0, EH), rr(0.5, 2), rr(0.5, 2));
  }
  const v = g.createRadialGradient(EW / 2, EH / 2, EH * 0.3, EW / 2, EH / 2, EW * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.78)');
  g.fillStyle = v;
  g.fillRect(0, 0, EW, EH);
}
function mountains(g: G, y: number, color: string, amp = 90) {
  const pts: P[] = [[0, EH]];
  for (let x = 0; x <= EW; x += 40) pts.push([x, y - Math.abs(Math.sin(x * 0.006 + y)) * amp - rr(0, amp * 0.3)]);
  pts.push([EW, EH]);
  const path = ink.smooth(pts, true);
  wash(g, path, color, 'rgba(0,0,0,1)', [0, y - amp, EW, EH], 0.5);
}
function moon(g: G, x: number, y: number, r: number, color: string) {
  const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r * 3);
  gr.addColorStop(0, color); gr.addColorStop(0.3, color.replace(/[\d.]+\)$/, '0.25)')); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
  g.fillStyle = color;
  g.fill(blob(x, y, r, r, 0.02, 40));
}
function ground(g: G, y: number, color = '#0b0908') {
  const path = new Path2D();
  path.rect(0, y, EW, EH - y);
  wash(g, path, color, 'rgba(0,0,0,1)', [0, y, EW, EH], 0.6);
  brush(g, [[0, y], [EW * 0.5, y + rr(-4, 4)], [EW, y]], 6, INK(0.8), { dry: 0.6, alpha: 0.5 });
}
// 홍살문
function gate(g: G, cx: number, base: number, w: number, h: number, open = 0) {
  const red = '#5a1010';
  for (const sx of [-1, 1]) brush(g, [[cx + sx * w / 2, base], [cx + sx * w / 2, base - h]], 16, red, { dry: 0.3 });
  brush(g, [[cx - w * 0.62, base - h], [cx, base - h - 12], [cx + w * 0.62, base - h]], 18, red, { dry: 0.3 });
  brush(g, [[cx - w * 0.55, base - h * 0.82], [cx + w * 0.55, base - h * 0.82]], 10, red, { dry: 0.4 });
  for (let i = 0; i < 9; i++) {
    const x = cx - w * 0.45 + (i / 8) * w * 0.9;
    brush(g, [[x, base - h * 0.82], [x, base - h - 2]], 4, red, { dry: 0.4, alpha: 0.7 });
  }
  if (open < 1) {
    // 문짝 (열린 정도만큼 벌어진다)
    const gap = (w / 2) * open;
    for (const sx of [-1, 1]) {
      const x0 = cx + sx * gap, x1 = cx + sx * (w / 2);
      const path = new Path2D();
      path.rect(Math.min(x0, x1), base - h * 0.8, Math.abs(x1 - x0), h * 0.8);
      wash(g, path, '#140c0a', 'rgba(0,0,0,1)', [Math.min(x0, x1), base - h, Math.max(x0, x1), base], 0.4);
      outline(g, path, 3);
    }
  }
}

// ── 주인공 (발끝 기준, s = 키의 1/2 정도)
interface FigOpt { back?: boolean; horns?: boolean; lantern?: boolean; sword?: boolean; sit?: boolean; bandage?: boolean; color?: string }
function figure(g: G, x: number, y: number, s: number, body: Body, o: FigOpt = {}) {
  g.save();
  g.translate(x, y);
  const robe = o.color ?? '#cfc6b0';
  const pants = shade(robe, -0.18);
  const lost = (p: keyof Body) => body[p] === 'lost';
  const yk = (p: keyof Body) => body[p] === 'yokai';
  const poly = (pts: P[], fill: string, dark = 'rgba(40,30,20,1)', amt = 0.25) => {
    const path = ink.smooth(pts, true);
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    wash(g, path, fill, dark, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], amt);
    outline(g, path, 2.2);
    return path;
  };
  const sit = !!o.sit;
  const lift = sit ? 0.45 * s : 0; // 앉으면 몸통이 내려온다
  // ── 다리 (바지)
  for (const [p, sx] of [['leftLeg', -1], ['rightLeg', 1]] as [keyof Body, number][]) {
    const hipY = -0.78 * s + lift;
    if (sit) {
      if (lost(p)) { poly([[sx * 0.08 * s, hipY], [sx * 0.3 * s, hipY + 0.05 * s], [sx * 0.42 * s, -0.08 * s], [sx * 0.16 * s, -0.04 * s]], pants); blood(g, sx * 0.42 * s, -0.08 * s, s * 0.05, 1); continue; }
      poly([[sx * 0.06 * s, hipY], [sx * 0.3 * s, hipY], [sx * 0.85 * s, -0.12 * s], [sx * 0.85 * s, 0], [sx * 0.12 * s, 0]], pants);
      g.fillStyle = '#0c0808'; g.fill(blob(sx * 0.92 * s, -0.04 * s, s * 0.08, s * 0.05, 0.1, 12));
      continue;
    }
    if (lost(p)) {
      // 무릎 아래가 없다: 묶은 바짓단 + 피, 지팡이
      poly([[sx * 0.02 * s, hipY], [sx * 0.24 * s, hipY], [sx * 0.22 * s, -0.4 * s], [sx * 0.06 * s, -0.42 * s]], pants);
      brush(g, [[sx * 0.05 * s, -0.42 * s], [sx * 0.22 * s, -0.4 * s]], 5, '#e8e0cc', { dry: 0.4 });
      blood(g, sx * 0.14 * s, -0.38 * s, s * 0.05, 3);
      brush(g, [[sx * 0.5 * s, -1.05 * s], [sx * 0.42 * s, 0]], s * 0.05, '#3a2a18', { dry: 0.15, taper: 0 });
      continue;
    }
    const tone = yk(p) ? '#2a0a10' : pants;
    poly([[sx * 0.02 * s, hipY], [sx * 0.26 * s, hipY], [sx * 0.24 * s, -0.12 * s], [sx * 0.2 * s, -0.05 * s], [sx * 0.07 * s, -0.06 * s]], tone);
    if (yk(p)) {
      for (let i = 0; i < 4; i++) brush(g, [[sx * 0.15 * s, -0.04 * s], [sx * (0.2 + i * 0.05) * s, 0.02 * s]], 3, '#000', { taper: 1 });
    } else {
      // 대님과 신
      brush(g, [[sx * 0.07 * s, -0.12 * s], [sx * 0.24 * s, -0.13 * s]], 4, '#3a2a20', { dry: 0.2 });
      g.fillStyle = '#0c0808'; g.fill(blob(sx * 0.17 * s, -0.02 * s, s * 0.11, s * 0.04, 0.1, 14));
    }
  }
  // ── 두루마기 몸통
  const sh = -1.48 * s + lift, waist = -1.05 * s + lift, hem = sit ? -0.1 * s : -0.5 * s;
  poly([[-0.24 * s, sh], [0.24 * s, sh], [0.3 * s, sh + 0.12 * s], [0.27 * s, waist], [0.44 * s, hem], [0.05 * s, hem + 0.03 * s], [-0.44 * s, hem], [-0.27 * s, waist], [-0.3 * s, sh + 0.12 * s]], robe, 'rgba(60,50,40,1)', 0.35);
  // 깃과 고름
  brush(g, [[-0.08 * s, sh], [0.04 * s, sh + 0.25 * s], [0.12 * s, sh + 0.32 * s]], 4, 'rgba(20,15,12,0.8)', { dry: 0.3 });
  brush(g, [[0.06 * s, sh + 0.3 * s], [0.0, sh + 0.55 * s]], 3, '#6a1818', { dry: 0.2 });
  brush(g, [[0.06 * s, sh + 0.3 * s], [0.12 * s, sh + 0.58 * s]], 3, '#6a1818', { dry: 0.2 });
  if (o.bandage) for (let i = 0; i < 3; i++) brush(g, [[-0.26 * s, sh + 0.2 * s + i * 0.12 * s], [0.26 * s, sh + 0.24 * s + i * 0.12 * s]], 5, 'rgba(245,240,225,0.85)', { dry: 0.5 });
  // ── 팔 (넓은 소매)
  for (const [p, sx] of [['leftArm', -1], ['rightArm', 1]] as [keyof Body, number][]) {
    const a0: P = [sx * 0.24 * s, sh + 0.04 * s];
    const raise = sx > 0 && (o.lantern || o.sword);
    const elbow: P = raise ? [sx * 0.5 * s, sh + 0.28 * s] : [sx * 0.38 * s, sh + 0.42 * s];
    const wrist: P = raise ? [sx * 0.62 * s, sh + (o.sword ? 0.05 : 0.45) * s] : [sx * 0.4 * s, sh + 0.8 * s];
    if (lost(p)) {
      // 빈 소매가 축 늘어져 있다. 끝은 피에 젖었다
      const end: P = [sx * 0.33 * s, sh + 0.55 * s];
      poly([[a0[0], a0[1] - 0.02 * s], [a0[0] + sx * 0.1 * s, a0[1] + 0.05 * s], [end[0] + sx * 0.04 * s, end[1]], [end[0] - sx * 0.06 * s, end[1] + 0.03 * s], [a0[0] - sx * 0.04 * s, a0[1] + 0.1 * s]], shade(robe, -0.08));
      g.save(); g.globalAlpha = 0.85; blood(g, end[0], end[1], s * 0.05, 4); g.restore();
      continue;
    }
    const sleeve = yk(p) ? '#1a0508' : shade(robe, -0.04);
    const nx = -(wrist[1] - a0[1]), ny = wrist[0] - a0[0], nl = Math.hypot(nx, ny) || 1;
    const w0 = 0.08 * s, w1 = 0.13 * s;
    poly([
      [a0[0] + (nx / nl) * w0, a0[1] + (ny / nl) * w0], [elbow[0] + (nx / nl) * w1, elbow[1] + (ny / nl) * w1], [wrist[0] + (nx / nl) * w1, wrist[1] + (ny / nl) * w1],
      [wrist[0] - (nx / nl) * w1, wrist[1] - (ny / nl) * w1], [elbow[0] - (nx / nl) * w1, elbow[1] - (ny / nl) * w1], [a0[0] - (nx / nl) * w0, a0[1] - (ny / nl) * w0],
    ], sleeve);
    const hand: P = [wrist[0] + (wrist[0] - elbow[0]) * 0.25, wrist[1] + (wrist[1] - elbow[1]) * 0.25];
    if (yk(p)) {
      // 요괴의 팔: 소매 밖으로 길고 검은 손가락
      for (let i = 0; i < 4; i++) brush(g, [hand, [hand[0] + sx * rr(4, 14), hand[1] + rr(0.15, 0.3) * s], [hand[0] + sx * rr(10, 24), hand[1] + rr(0.3, 0.42) * s]], 4, '#0a0204', { taper: 0.9, dry: 0.1 });
      g.save(); g.globalAlpha = 0.8; blood(g, hand[0], hand[1] + 0.3 * s, 3, 2); g.restore();
    } else {
      g.fillStyle = '#c4ad90'; g.fill(blob(hand[0], hand[1], s * 0.055, s * 0.06, 0.12, 12));
      outline(g, blob(hand[0], hand[1], s * 0.055, s * 0.06, 0.12, 12), 1.4);
    }
    if (o.lantern && sx > 0) {
      brush(g, [hand, [hand[0], hand[1] + 0.22 * s]], 2, INK(0.9), { taper: 0 });
      const ly = hand[1] + 0.36 * s;
      const gr = g.createRadialGradient(hand[0], ly, 2, hand[0], ly, s * 1.1);
      gr.addColorStop(0, 'rgba(255,200,110,0.6)'); gr.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = gr; g.fillRect(hand[0] - s * 1.1, ly - s * 1.1, s * 2.2, s * 2.2);
      const lb = blob(hand[0], ly, s * 0.11, s * 0.15, 0.05, 20);
      g.fillStyle = '#e8a040'; g.fill(lb); outline(g, lb, 1.5);
    }
    if (o.sword && sx > 0) {
      const tip: P = [hand[0] + 0.25 * s, hand[1] - 0.95 * s];
      brush(g, [hand, tip], s * 0.07, '#8a5a3a', { dry: 0.1, taper: 0.5 });
      g.save(); g.globalAlpha = 0.9; blood(g, (hand[0] + tip[0]) / 2, (hand[1] + tip[1]) / 2, 4, 3); g.restore();
    }
  }
  // ── 목과 머리
  const hy = sh - 0.2 * s;
  g.fillStyle = '#a89478'; g.fillRect(-0.05 * s, sh - 0.08 * s, 0.1 * s, 0.1 * s);
  const head = blob(0, hy, s * 0.14, s * 0.17, 0.05, 30);
  wash(g, head, o.back ? '#141010' : '#b8a48a', 'rgba(40,30,20,1)', [-s * 0.15, hy - s * 0.18, s * 0.15, hy + s * 0.18], 0.3);
  outline(g, head, 2);
  // 머리카락과 상투
  g.fillStyle = '#0a0606';
  if (!o.back) { g.beginPath(); g.ellipse(0, hy - s * 0.08, s * 0.145, s * 0.1, 0, Math.PI, 0); g.fill(); }
  g.fill(blob(0, hy - s * 0.2, s * 0.05, s * 0.05, 0.1, 12));
  if (o.horns) for (const sx of [-1, 1]) brush(g, [[sx * 0.08 * s, hy - 0.12 * s], [sx * 0.18 * s, hy - 0.3 * s], [sx * 0.13 * s, hy - 0.46 * s]], 10, '#0a0606', { taper: 1, dry: 0.1 });
  if (!o.back) {
    for (const [p, sx] of [['leftEye', -1], ['rightEye', 1]] as [keyof Body, number][]) {
      const ex = sx * 0.055 * s, ey = hy + 0.01 * s;
      if (lost(p)) {
        g.fillStyle = '#120000'; g.fill(blob(ex, ey, s * 0.03, s * 0.025, 0.2, 12));
        g.save(); g.globalAlpha = 0.9; blood(g, ex, ey + s * 0.03, 1.6, 2); g.restore();
      } else if (yk(p) || o.horns) {
        const gr = g.createRadialGradient(ex, ey, 0, ex, ey, s * 0.07);
        gr.addColorStop(0, '#ff3a2a'); gr.addColorStop(1, 'rgba(255,0,0,0)');
        g.fillStyle = gr; g.fillRect(ex - s * 0.08, ey - s * 0.08, s * 0.16, s * 0.16);
      } else {
        g.fillStyle = '#0a0606'; g.fillRect(ex - s * 0.022, ey, s * 0.044, s * 0.01);
      }
    }
    brush(g, [[-0.03 * s, hy + 0.09 * s], [0.03 * s, hy + 0.09 * s]], 2, INK(0.7), { taper: 0 });
  }
  g.restore();
}

// 색을 밝게(+)·어둡게(-)
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}


function yokaiSil(g: G, act: number, idx: number, x: number, y: number, h: number, alpha = 1, flip = false) {
  const cv = document.createElement('canvas');
  cv.width = YW; cv.height = YH;
  drawYokai(cv.getContext('2d')!, YOKAI[act][idx]);
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  if (flip) g.scale(-1, 1);
  const w = (h * YW) / YH;
  g.drawImage(cv, -w / 2, -h, w, h);
  g.restore();
}

function hwatuBack(g: G, x: number, y: number, w: number, h: number, rot: number, glyph?: string) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = glyph ? '#e9dcc0' : '#7a1414';
  g.fillRect(-w / 2, -h / 2, w, h);
  g.strokeStyle = '#1a0a0a'; g.lineWidth = 2; g.strokeRect(-w / 2, -h / 2, w, h);
  if (glyph) {
    g.fillStyle = '#8a1a1a';
    g.font = `${w * 0.5}px "Song Myung", serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(glyph, 0, 0);
  }
  g.restore();
}

// ── 장면
export function drawEnding(g: G, id: EndingId, body: Body) {
  ink.seed('ending-' + id);
  g.clearRect(0, 0, EW, EH);
  switch (id) {
    case 'whole':
    case 'mended':
    case 'scarred': {
      sky(g, '#2a2430', id === 'scarred' ? '#6a5a50' : '#b07a4a', '#1a1412');
      moon(g, 900, 380, 70, id === 'scarred' ? 'rgba(220,200,170,1)' : 'rgba(255,214,150,1)');
      mountains(g, 470, '#2a2420', 110);
      mountains(g, 540, '#151010', 70);
      ground(g, 560);
      gate(g, 330, 600, 260, 300, 1);
      // 길
      brush(g, [[640, 720], [720, 620], [860, 570]], 60, 'rgba(90,70,50,0.5)', { dry: 0.6 });
      figure(g, 760, 610, 70, body, { back: true, bandage: id === 'mended' });
      if (id === 'scarred') for (let i = 0; i < 9; i++) blood(g, 700 - i * 30 + rr(-8, 8), 640 + i * 9, rr(2, 5), 0);
      break;
    }
    case 'husk': {
      sky(g, '#0c0a0a', '#151212', '#060505');
      const win = new Path2D(); win.rect(820, 140, 200, 240);
      g.fillStyle = 'rgba(180,180,200,0.18)'; g.fill(win);
      outline(g, win, 6);
      brush(g, [[920, 140], [920, 380]], 6, INK(0.9)); brush(g, [[820, 260], [1020, 260]], 6, INK(0.9));
      g.fillStyle = 'rgba(200,200,220,0.06)';
      g.beginPath(); g.moveTo(820, 380); g.lineTo(1020, 380); g.lineTo(760, 720); g.lineTo(420, 720); g.fill();
      ground(g, 600, '#0a0808');
      figure(g, 560, 640, 120, body, { sit: true, color: '#8a8270' });
      blood(g, 560, 660, 18, 0);
      break;
    }
    case 'halfyokai': {
      sky(g, '#120e10', '#1a1414', '#080606');
      ground(g, 610);
      figure(g, 420, 640, 150, body);
      // 거울
      const fr = new Path2D(); fr.rect(700, 120, 330, 500);
      g.fillStyle = '#1a1214'; g.fill(fr);
      g.save(); g.clip(fr);
      g.fillStyle = 'rgba(120,20,30,0.25)'; g.fillRect(700, 120, 330, 500);
      g.translate(1730, 0); g.scale(-1, 1);
      const yb = { ...body } as Body;
      for (const k of Object.keys(yb) as (keyof Body)[]) if (yb[k] !== 'ok') yb[k] = 'yokai';
      figure(g, 865, 640, 150, yb, { horns: true, color: '#2a1416' });
      g.restore();
      outline(g, fr, 12, '#3a2a18');
      ink.crack(g, 760, 160, 120, 1.0);
      break;
    }
    case 'boss': {
      sky(g, '#1a0406', '#3a0808', '#080202');
      moon(g, 640, 160, 90, 'rgba(200,30,20,1)');
      yokaiSil(g, 2, 2, 640, 520, 520, 0.35);
      ground(g, 560, '#0c0404');
      // 왕좌
      const th = ink.lumpy([[480, 600], [470, 260], [540, 210], [640, 180], [740, 210], [810, 260], [800, 600]], 12, 5);
      wash(g, th, '#160808', 'rgba(0,0,0,1)', [460, 180, 820, 600], 0.6);
      outline(g, th, 4);
      const yb = { ...body } as Body;
      figure(g, 640, 590, 150, yb, { horns: true, color: '#3a0c10' });
      for (let i = 0; i < 6; i++) {
        const x = 140 + i * 200 + (i > 2 ? 60 : -60);
        const bump = blob(x, 680, 70, 34, 0.2, 20);
        wash(g, bump, '#0a0505', 'rgba(0,0,0,1)', [x - 70, 640, x + 70, 720], 0.3);
        g.fillStyle = '#ff4a2a';
        g.fillRect(x - 14, 668, 6, 3); g.fillRect(x + 8, 668, 6, 3);
      }
      break;
    }
    case 'guide': {
      sky(g, '#06080c', '#0e1016', '#040404');
      for (let i = 0; i < 10; i++) { // 장터 등롱
        const x = 80 + i * 130, y = 160 + Math.sin(i) * 30;
        brush(g, [[x, 0], [x, y]], 1.5, INK(0.7));
        const gr = g.createRadialGradient(x, y + 20, 2, x, y + 20, 60);
        gr.addColorStop(0, 'rgba(200,40,30,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - 60, y - 40, 120, 120);
        g.fillStyle = '#6a1a12'; g.fill(blob(x, y + 20, 14, 20, 0.05, 16));
      }
      ground(g, 580);
      figure(g, 900, 640, 130, body, { lantern: true });
      for (let i = 0; i < 4; i++) {
        const x = 720 - i * 140, s = 80 - i * 10;
        g.save(); g.globalAlpha = 0.55 - i * 0.1;
        figure(g, x, 640 - i * 6, s, { leftEye: 'ok', rightEye: 'ok', leftArm: 'ok', rightArm: 'ok', leftLeg: 'ok', rightLeg: 'ok' }, { back: true, color: '#5a5a5a' });
        g.restore();
      }
      break;
    }
    case 'hunter': {
      sky(g, '#140204', '#2a0606', '#050101');
      moon(g, 1000, 170, 80, 'rgba(160,20,20,1)');
      mountains(g, 520, '#100404', 90);
      // 밧줄에 걸린 요괴 머리
      brush(g, [[60, 120], [400, 190], [760, 140]], 3, INK(0.9), { dry: 0.1 });
      for (let i = 0; i < 6; i++) {
        const x = 110 + i * 110, y = 150 + Math.sin(i * 1.3) * 20 + (i * 11) % 30;
        brush(g, [[x, y], [x, y + 40]], 2, INK(0.9));
        const hd = blob(x, y + 70, 30, 34, 0.25, 20);
        wash(g, hd, '#1a0808', 'rgba(0,0,0,1)', [x - 30, y + 36, x + 30, y + 104], 0.3);
        outline(g, hd, 2);
        brush(g, [[x - 14, y + 64], [x - 6, y + 72]], 3, '#ffb0a0'); brush(g, [[x - 6, y + 64], [x - 14, y + 72]], 3, '#ffb0a0');
        brush(g, [[x + 6, y + 64], [x + 14, y + 72]], 3, '#ffb0a0'); brush(g, [[x + 14, y + 64], [x + 6, y + 72]], 3, '#ffb0a0');
        blood(g, x, y + 100, 5, 3);
      }
      ground(g, 580, '#0a0404');
      figure(g, 820, 640, 150, body, { sword: true, color: '#5a4a3a' });
      for (let i = 0; i < 12; i++) blood(g, rr(500, 1200), rr(600, 700), rr(4, 12), 1);
      break;
    }
    case 'gate': {
      sky(g, '#0a0808', '#141010', '#050404');
      ground(g, 640);
      gate(g, 640, 660, 560, 560, 0.08);
      // 문틈 빛
      g.fillStyle = 'rgba(255,230,180,0.45)';
      g.fillRect(622, 220, 36, 440);
      figure(g, 640, 660, 140, body, { color: '#4a4036' });
      g.fillStyle = '#100a0a'; g.fillRect(520, 200, 100, 460);
      blood(g, 610, 420, 10, 6);
      break;
    }
    case 'rich': {
      sky(g, '#100c08', '#1a140c', '#060403');
      ground(g, 600);
      figure(g, 420, 640, 140, body);
      for (let i = 0; i < 40; i++) {
        const x = rr(540, 1160), y = rr(520, 700), r = rr(-1, 1);
        if (ink.rand() < 0.5) { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = '#c9a85a'; g.fillRect(-18, -12, 36, 24); g.fillStyle = '#7a1414'; g.fillRect(-6, -8, 12, 16); g.restore(); }
        else { g.fillStyle = ['#5a3a1a', '#7a5a2a', '#3a2a12'][i % 3]; g.fill(blob(x, y, 14, 7, 0.3, 10)); }
      }
      // 창에 붙은 손
      const win = new Path2D(); win.rect(940, 120, 220, 260);
      g.fillStyle = 'rgba(30,40,60,0.5)'; g.fill(win); outline(g, win, 6);
      ink.hand(g, 1050, 250, 36, -0.1, '#b9c0b0');
      break;
    }
    case 'tazza': {
      sky(g, '#0c0606', '#1a0c0a', '#050303');
      ground(g, 520, '#140a08');
      const table = blob(640, 600, 520, 90, 0.04, 40);
      wash(g, table, '#2a1410', 'rgba(0,0,0,1)', [120, 510, 1160, 690], 0.4);
      outline(g, table, 3);
      figure(g, 640, 540, 120, body);
      const glyphs = ['솔', '매', '벚', '등', '난', '모', '싸', '달', '국', '풍', '똥', '비'];
      for (let i = 0; i < 12; i++) hwatuBack(g, 400 + i * 44, 610 + Math.abs(i - 5.5) * 4, 40, 62, (i - 5.5) * 0.06, glyphs[i]);
      yokaiSil(g, 1, 2, 200, 700, 300, 0.55);
      yokaiSil(g, 2, 2, 1080, 700, 300, 0.55, true);
      break;
    }
    case 'executed': {
      sky(g, '#0a0404', '#120606', '#040202');
      ground(g, 500, '#0c0606');
      // 좌판
      const stall = new Path2D(); stall.rect(300, 420, 680, 40);
      wash(g, stall, '#2a1a10', 'rgba(0,0,0,1)', [300, 420, 980, 460], 0.3); outline(g, stall, 3);
      brush(g, [[320, 120], [320, 440]], 10, INK(0.9)); brush(g, [[960, 120], [960, 440]], 10, INK(0.9));
      brush(g, [[300, 130], [980, 130]], 8, INK(0.9));
      for (let i = 0; i < 6; i++) {
        const x = 380 + i * 105;
        brush(g, [[x, 130], [x, 190]], 2, INK(0.9));
        const meat = blob(x, 240, 22, 50, 0.2, 18);
        wash(g, meat, '#4a0c0c', 'rgba(20,0,0,1)', [x - 22, 190, x + 22, 290], 0.3);
        outline(g, meat, 2);
        blood(g, x, 290, 4, 3);
      }
      // 가격표
      g.save(); g.translate(640, 380); g.rotate(-0.05);
      g.fillStyle = '#d8c8a0'; g.fillRect(-60, -30, 120, 60);
      g.fillStyle = '#7a1010'; g.font = '40px "Song Myung", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('세 닢', 0, 2);
      g.restore();
      blood(g, 640, 600, 60, 0);
      blood(g, 520, 560, 20, 0);
      break;
    }
    case 'card': {
      sky(g, '#0a0606', '#120a08', '#040303');
      for (let i = 0; i < 14; i++) hwatuBack(g, rr(80, 1200), rr(80, 680), 70, 110, rr(-0.8, 0.8));
      g.save(); g.translate(640, 360); g.rotate(-0.04);
      g.fillStyle = '#e4d4b0'; g.fillRect(-170, -270, 340, 540);
      g.fillStyle = '#8a1414'; g.fillRect(-170, -270, 340, 18); g.fillRect(-170, 252, 340, 18);
      g.restore();
      figure(g, 640, 560, 120, body, { color: '#9a8a70' });
      g.fillStyle = '#6a0e0e'; g.font = '44px "Song Myung", serif'; g.textAlign = 'center';
      g.fillText('열세 번째 달', 640, 160);
      blood(g, 720, 580, 14, 4);
      break;
    }
  }
  paper(g);
}
