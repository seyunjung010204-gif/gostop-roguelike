// 화투 48장 그림을 코드로 그린다 (외부 이미지 없음 → 라이선스 걱정 없음)
// 콘셉트: 검은 옻칠 바탕 위 주홍·금·옥·뼈흰색. 전통 화투 구성을 따르되 어두운 분위기로.
import { DECK, type Card, type Enhance } from '../core/cards';

export const CW = 384, CH = 600; // 텍스처 크기 (비율 0.64, 실제 화투와 비슷)

const C = {
  lacquer: '#151011',
  lacquer2: '#22191a',
  red: '#c4262e',
  red2: '#8f1820',
  gold: '#d9a441',
  gold2: '#f3d27a',
  jade: '#3f8f6b',
  jade2: '#2a5c47',
  bone: '#efe6d2',
  ink: '#0a0707',
  blue: '#2c5d9e',
  purple: '#6b4a9e',
  pink: '#e9a3b4',
  green: '#2f5a33',
  green2: '#4c7d43',
};

type G = CanvasRenderingContext2D;

function rng(seed: number) {
  let s = seed * 9301 + 49297;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

function base(g: G, seed: number) {
  // 옻칠 바탕 + 미세한 결
  const grd = g.createLinearGradient(0, 0, CW, CH);
  grd.addColorStop(0, C.lacquer2);
  grd.addColorStop(1, C.lacquer);
  g.fillStyle = grd;
  g.fillRect(0, 0, CW, CH);
  const r = rng(seed);
  g.globalAlpha = 0.05;
  for (let i = 0; i < 260; i++) {
    g.fillStyle = r() > 0.5 ? '#fff' : '#000';
    g.fillRect(r() * CW, r() * CH, 1 + r() * 2, 1 + r() * 30);
  }
  g.globalAlpha = 1;
}

function frame(g: G, color: string) {
  g.strokeStyle = color;
  g.lineWidth = 6;
  roundRect(g, 14, 14, CW - 28, CH - 28, 18);
  g.stroke();
  g.lineWidth = 1.5;
  g.globalAlpha = 0.6;
  roundRect(g, 24, 24, CW - 48, CH - 48, 12);
  g.stroke();
  g.globalAlpha = 1;
}

export function roundRect(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function circle(g: G, x: number, y: number, r: number, fill: string, stroke?: string, lw = 3) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}

function glow(g: G, color: string, blur: number, fn: () => void) {
  g.save();
  g.shadowColor = color;
  g.shadowBlur = blur;
  fn();
  g.restore();
}

// ── 식물 ─────────────────────────────────────────────
function pine(g: G, s: number) {
  const r = rng(s);
  // 굽은 줄기
  g.strokeStyle = '#3a2a22';
  g.lineWidth = 16;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(90, CH - 40);
  g.bezierCurveTo(60, 420, 220, 360, 170, 220);
  g.stroke();
  // 솔잎 덩어리
  const tufts = [[170, 220], [110, 330], [240, 300], [90, 440], [260, 420]];
  for (const [x, y] of tufts) {
    for (let i = 0; i < 38; i++) {
      const a = -Math.PI + (i / 37) * Math.PI;
      const len = 40 + r() * 26;
      g.strokeStyle = i % 3 ? C.green2 : C.green;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len * 0.55);
      g.stroke();
    }
  }
}

function blossoms(g: G, s: number, color: string, center: string, n: number, area: [number, number, number, number], size = 18) {
  const r = rng(s);
  for (let i = 0; i < n; i++) {
    const x = area[0] + r() * area[2], y = area[1] + r() * area[3];
    const sz = size * (0.7 + r() * 0.6);
    glow(g, color, 10, () => {
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + r();
        circle(g, x + Math.cos(a) * sz * 0.55, y + Math.sin(a) * sz * 0.55, sz * 0.5, color);
      }
    });
    circle(g, x, y, sz * 0.25, center);
  }
}

function branch(g: G, pts: number[][], color = '#2a1d18', w = 10) {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.stroke();
}

function hangingStrands(g: G, s: number, color: string, from: number, to: number, count: number) {
  const r = rng(s);
  for (let i = 0; i < count; i++) {
    const x = 40 + (i / (count - 1)) * (CW - 80) + (r() - 0.5) * 20;
    let y = from;
    const end = to - r() * 120;
    while (y < end) {
      g.fillStyle = color;
      g.strokeStyle = '#6a5a78';
      g.lineWidth = 1.5;
      g.beginPath();
      g.ellipse(x + Math.sin(y / 30) * 6, y, 7, 14, 0.3, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      y += 22;
    }
  }
}

function leaves(g: G, s: number, color: string, n: number, area: [number, number, number, number], w = 14, h = 34) {
  const r = rng(s);
  for (let i = 0; i < n; i++) {
    const x = area[0] + r() * area[2], y = area[1] + r() * area[3];
    g.save();
    g.translate(x, y);
    g.rotate(r() * Math.PI * 2);
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(0, 0, w * (0.6 + r() * 0.5), h * (0.6 + r() * 0.5), 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
}

function irisLeaves(g: G) {
  g.fillStyle = C.green;
  for (let i = 0; i < 9; i++) {
    const x = 50 + i * 36;
    g.beginPath();
    g.moveTo(x - 8, CH - 30);
    g.quadraticCurveTo(x + (i % 2 ? 40 : -40), 300, x + (i % 2 ? 10 : -10), 140 + (i % 3) * 30);
    g.quadraticCurveTo(x + 4, 320, x + 8, CH - 30);
    g.fill();
  }
}

function irisFlowers(g: G, pts: number[][]) {
  for (const [x, y] of pts) {
    glow(g, C.purple, 14, () => {
      g.fillStyle = C.purple;
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.ellipse(x + (k - 1) * 14, y, 10, 26, (k - 1) * 0.5, 0, Math.PI * 2);
        g.fill();
      }
    });
    circle(g, x, y + 8, 5, C.gold);
  }
}

function peony(g: G, x: number, y: number, rad: number) {
  glow(g, C.red, 20, () => {
    for (let ring = 3; ring >= 1; ring--) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + ring;
        circle(g, x + Math.cos(a) * rad * ring * 0.22, y + Math.sin(a) * rad * ring * 0.18, rad * 0.32, ring === 1 ? '#e2414a' : C.red);
      }
    }
  });
  circle(g, x, y, rad * 0.16, C.gold);
}

function clover(g: G, s: number, color: string) {
  const r = rng(s);
  g.strokeStyle = '#3a1d1a';
  g.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const x0 = 40 + i * 60;
    g.beginPath();
    g.moveTo(x0, 40);
    g.quadraticCurveTo(x0 + 60, 200, x0 + 20 + r() * 40, 360);
    g.stroke();
    for (let t = 0; t < 10; t++) {
      const y = 60 + t * 32;
      const x = x0 + (t / 10) * 50 + Math.sin(t) * 6;
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(x + 10, y, 6, 11, 0.8, 0, Math.PI * 2);
      g.ellipse(x - 8, y + 6, 6, 11, -0.8, 0, Math.PI * 2);
      g.fill();
    }
  }
}

function hill(g: G, color = '#231c16', top = 330) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, CH);
  g.lineTo(0, top + 40);
  g.quadraticCurveTo(CW / 2, top - 120, CW, top + 40);
  g.lineTo(CW, CH);
  g.fill();
  g.strokeStyle = 'rgba(217,164,65,0.45)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, top + 40);
  g.quadraticCurveTo(CW / 2, top - 120, CW, top + 40);
  g.stroke();
  // 억새
  g.strokeStyle = '#8a7650';
  g.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    const x = 20 + i * 9;
    g.beginPath();
    g.moveTo(x, top + 60);
    g.lineTo(x + 6, top + 10 + (i % 5) * 8);
    g.stroke();
  }
}

function chrysanthemum(g: G, x: number, y: number, rad: number, color: string) {
  glow(g, color, 16, () => {
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * Math.PI * 2;
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(0, -rad * 0.55, rad * 0.12, rad * 0.45, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  });
  circle(g, x, y, rad * 0.25, '#b05a1a');
}

function maple(g: G, x: number, y: number, sz: number, color: string, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = color;
  g.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + (k - 2) * 0.62;
    g.lineTo(Math.cos(a) * sz, Math.sin(a) * sz);
    g.lineTo(Math.cos(a + 0.31) * sz * 0.45, Math.sin(a + 0.31) * sz * 0.45);
  }
  g.lineTo(0, sz * 0.5);
  g.closePath();
  g.fill();
  g.restore();
}

function paulownia(g: G, s: number) {
  const r = rng(s);
  for (let i = 0; i < 3; i++) {
    const x = 80 + i * 110, y = 380 + r() * 60;
    g.fillStyle = '#1c2a1e';
    g.strokeStyle = '#5f8a5a';
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(x, y, 70, 60, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(x, y + 58); g.lineTo(x, y - 50);
    g.moveTo(x, y); g.lineTo(x - 40, y - 30);
    g.moveTo(x, y); g.lineTo(x + 40, y - 30);
    g.stroke();
  }
  // 오동 꽃대
  for (let i = 0; i < 3; i++) {
    const x = 100 + i * 90;
    for (let k = 0; k < 6; k++) circle(g, x + (k % 2) * 10, 150 + k * 22, 9, C.purple);
  }
}

function willow(g: G, s: number) {
  const r = rng(s);
  g.strokeStyle = '#3f6b3a';
  g.lineWidth = 2.5;
  for (let i = 0; i < 18; i++) {
    const x = 30 + i * 19 + r() * 10;
    g.beginPath();
    g.moveTo(x, 20);
    g.bezierCurveTo(x + 30, 160, x - 20, 300, x + 10 + r() * 20, 420 + r() * 120);
    g.stroke();
  }
}

function rainLines(g: G) {
  g.strokeStyle = 'rgba(180,200,230,0.18)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 60; i++) {
    const x = (i * 53) % CW, y = (i * 97) % CH;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - 8, y + 40);
    g.stroke();
  }
}

// ── 동물·소품 ─────────────────────────────────────────
function bird(g: G, x: number, y: number, sc: number, body: string, wing: string, flip = false) {
  g.save();
  g.translate(x, y);
  g.scale(flip ? -sc : sc, sc);
  glow(g, body, 12, () => {
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(0, 0, 40, 24, -0.2, 0, Math.PI * 2);
    g.fill();
    circle(g, 34, -18, 16, body);
  });
  g.fillStyle = wing;
  g.beginPath();
  g.moveTo(-10, -6);
  g.quadraticCurveTo(10, -50, 30, -10);
  g.quadraticCurveTo(10, 4, -10, -6);
  g.fill();
  g.beginPath();
  g.moveTo(-36, 4);
  g.lineTo(-74, -6);
  g.lineTo(-70, 14);
  g.closePath();
  g.fill();
  g.fillStyle = C.gold;
  g.beginPath();
  g.moveTo(48, -20);
  g.lineTo(62, -16);
  g.lineTo(48, -12);
  g.fill();
  circle(g, 38, -21, 3.5, C.ink);
  g.restore();
}

function crane(g: G) {
  g.save();
  glow(g, C.bone, 18, () => {
    g.fillStyle = C.bone;
    g.beginPath();
    g.ellipse(200, 420, 70, 40, -0.3, 0, Math.PI * 2);
    g.fill();
    // 목
    g.strokeStyle = C.bone;
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(250, 400);
    g.quadraticCurveTo(300, 330, 270, 290);
    g.stroke();
  });
  circle(g, 268, 284, 14, C.bone);
  circle(g, 268, 274, 7, C.red); // 붉은 정수리
  g.fillStyle = C.gold;
  g.beginPath();
  g.moveTo(278, 286);
  g.lineTo(318, 296);
  g.lineTo(278, 294);
  g.fill();
  // 검은 날개 끝
  g.fillStyle = C.ink;
  g.beginPath();
  g.moveTo(150, 420);
  g.quadraticCurveTo(110, 380, 80, 440);
  g.quadraticCurveTo(130, 450, 150, 440);
  g.fill();
  g.strokeStyle = '#2a2a2a';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(190, 455); g.lineTo(180, 540);
  g.moveTo(215, 455); g.lineTo(222, 540);
  g.stroke();
  g.restore();
}

function curtain(g: G) {
  for (let i = 0; i < 6; i++) {
    g.fillStyle = i % 2 ? C.bone : C.red;
    g.beginPath();
    g.moveTo(40 + i * 52, 330);
    g.lineTo(92 + i * 52, 330);
    g.quadraticCurveTo(100 + i * 52, 450, 86 + i * 52, 560);
    g.lineTo(46 + i * 52, 560);
    g.quadraticCurveTo(32 + i * 52, 450, 40 + i * 52, 330);
    g.fill();
  }
  g.fillStyle = C.gold;
  g.fillRect(36, 320, 316, 14);
}

function bridge(g: G) {
  g.fillStyle = '#4a3324';
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(60 + i * 75, 470 - i * 30);
    g.rotate(-0.38);
    g.fillRect(0, 0, 90, 22);
    g.restore();
  }
}

function butterflies(g: G) {
  for (const [x, y, s] of [[120, 160, 1], [270, 230, 0.8]] as const) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    glow(g, C.gold2, 16, () => {
      g.fillStyle = C.gold;
      for (const sx of [-1, 1]) {
        g.beginPath(); g.ellipse(sx * 26, -14, 26, 18, sx * 0.5, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(sx * 18, 16, 16, 12, -sx * 0.4, 0, Math.PI * 2); g.fill();
      }
    });
    g.fillStyle = C.ink;
    g.fillRect(-3, -24, 6, 48);
    g.restore();
  }
}

function boar(g: G) {
  g.save();
  g.translate(190, 440);
  glow(g, '#6a3a2a', 14, () => {
    g.fillStyle = '#4a2b22';
    g.beginPath();
    g.ellipse(0, 0, 110, 58, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(98, 12, 46, 34, 0.3, 0, Math.PI * 2);
    g.fill();
  });
  g.fillStyle = '#2a1712';
  for (const x of [-70, -30, 30, 70]) g.fillRect(x, 40, 16, 50);
  g.fillStyle = C.bone;
  g.beginPath(); g.moveTo(132, 26); g.quadraticCurveTo(150, 10, 146, -6); g.lineTo(138, 20); g.fill();
  circle(g, 110, 0, 5, C.red);
  // 등 갈기
  g.strokeStyle = '#1a0e0b';
  g.lineWidth = 4;
  for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(-90 + i * 13, -50); g.lineTo(-84 + i * 13, -70); g.stroke(); }
  g.restore();
}

function moon(g: G, x: number, y: number, r: number) {
  glow(g, C.gold2, 60, () => circle(g, x, y, r, '#f0dca0'));
  g.globalAlpha = 0.15;
  circle(g, x - r * 0.3, y - r * 0.1, r * 0.2, '#b89a5a');
  circle(g, x + r * 0.25, y + r * 0.3, r * 0.15, '#b89a5a');
  g.globalAlpha = 1;
}

function geese(g: G) {
  g.strokeStyle = C.bone;
  g.lineWidth = 5;
  g.lineCap = 'round';
  for (const [x, y] of [[110, 120], [180, 90], [250, 140]]) {
    glow(g, C.bone, 8, () => {
      g.beginPath();
      g.moveTo(x - 26, y - 6);
      g.quadraticCurveTo(x - 10, y - 18, x, y);
      g.quadraticCurveTo(x + 10, y - 18, x + 26, y - 6);
      g.stroke();
    });
  }
}

function sakeCup(g: G) {
  g.save();
  g.translate(190, 420);
  glow(g, C.red, 20, () => {
    g.fillStyle = C.red;
    g.beginPath();
    g.ellipse(0, 0, 90, 30, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(-90, 0);
    g.quadraticCurveTo(0, 110, 90, 0);
    g.fill();
  });
  g.fillStyle = C.gold;
  g.fillRect(-40, 70, 80, 16);
  g.fillStyle = C.gold2;
  g.font = 'bold 54px serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('수', 0, 40);
  g.restore();
}

function deer(g: G) {
  g.save();
  g.translate(180, 430);
  glow(g, '#8a5a32', 14, () => {
    g.fillStyle = '#7a4a26';
    g.beginPath(); g.ellipse(0, 0, 90, 40, -0.1, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(84, -64, 26, 18, -0.6, 0, Math.PI * 2); g.fill();
    g.lineWidth = 22; g.strokeStyle = '#7a4a26';
    g.beginPath(); g.moveTo(60, -20); g.lineTo(80, -60); g.stroke();
  });
  g.fillStyle = C.bone;
  for (let i = 0; i < 7; i++) circle(g, -50 + i * 16, -10 + (i % 2) * 12, 4, C.bone);
  g.strokeStyle = '#3a2412'; g.lineWidth = 9;
  for (const x of [-60, -30, 40, 64]) { g.beginPath(); g.moveTo(x, 30); g.lineTo(x + 4, 100); g.stroke(); }
  // 뿔
  g.strokeStyle = '#d9c7a0'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(80, -80); g.lineTo(70, -130); g.moveTo(74, -110); g.lineTo(52, -126); g.moveTo(90, -80); g.lineTo(104, -128); g.moveTo(100, -110); g.lineTo(122, -122); g.stroke();
  circle(g, 96, -66, 4, C.ink);
  g.restore();
}

function phoenix(g: G) {
  g.save();
  g.translate(190, 220);
  glow(g, C.red, 24, () => {
    g.fillStyle = C.red;
    g.beginPath(); g.ellipse(0, 0, 60, 34, 0.4, 0, Math.PI * 2); g.fill();
    circle(g, 54, -40, 20, C.red);
  });
  // 꼬리 깃
  const cols = [C.gold, C.jade, C.purple, C.gold2];
  for (let i = 0; i < 5; i++) {
    g.strokeStyle = cols[i % 4]; g.lineWidth = 7;
    g.beginPath(); g.moveTo(-40, 10); g.bezierCurveTo(-120, 40 + i * 20, -60, 140 + i * 16, -150 + i * 10, 200 + i * 10); g.stroke();
  }
  g.fillStyle = C.gold; g.beginPath(); g.moveTo(70, -44); g.lineTo(96, -36); g.lineTo(70, -34); g.fill();
  circle(g, 58, -44, 4, C.ink);
  g.restore();
}

function umbrellaMan(g: G) {
  g.save();
  g.translate(190, 330);
  // 우산
  glow(g, C.red, 18, () => {
    g.fillStyle = C.red;
    g.beginPath();
    g.moveTo(-120, 0);
    g.quadraticCurveTo(0, -110, 120, 0);
    g.closePath();
    g.fill();
  });
  g.strokeStyle = C.red2; g.lineWidth = 2;
  for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(0, -52); g.lineTo(i * 38, 0); g.stroke(); }
  g.strokeStyle = '#2a2a2a'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(0, -55); g.lineTo(0, 90); g.stroke();
  // 사람 (도포 실루엣)
  g.fillStyle = '#0b0b10';
  g.strokeStyle = '#3a3a50'; g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-26, 20); g.lineTo(26, 20); g.lineTo(50, 200); g.lineTo(-50, 200); g.closePath();
  g.fill(); g.stroke();
  circle(g, 0, 6, 22, '#d9c7a0');
  g.fillStyle = '#0b0b10';
  g.fillRect(-34, -12, 68, 8); // 갓 테
  g.fillRect(-14, -34, 28, 24);
  g.restore();
}

function swallow(g: G) {
  g.save();
  g.translate(200, 300);
  glow(g, '#5a6a9a', 12, () => {
    g.fillStyle = '#1a2030';
    g.beginPath();
    g.moveTo(-90, -20); g.quadraticCurveTo(0, -40, 90, -60); g.quadraticCurveTo(20, -10, 30, 10);
    g.lineTo(-40, 60); g.lineTo(-20, 10); g.lineTo(-60, 70); g.quadraticCurveTo(-50, 0, -90, -20);
    g.fill();
  });
  circle(g, 70, -50, 6, C.red);
  g.restore();
}

function drum(g: G) {
  g.save();
  g.translate(190, 230);
  glow(g, C.red, 18, () => {
    g.fillStyle = C.red;
    g.beginPath(); g.ellipse(0, 0, 70, 70, 0, 0, Math.PI * 2); g.fill();
  });
  g.fillStyle = C.gold;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 40px "Nanum Myeongjo", serif';
  g.fillText('천둥', 0, 4);
  g.restore();
}

// ── 표식 ─────────────────────────────────────────────
function gwangMark(g: G) {
  glow(g, C.red, 18, () => circle(g, 80, 92, 44, C.red, C.gold, 3));
  g.fillStyle = C.bone;
  g.font = 'bold 54px "Nanum Myeongjo", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('광', 80, 94);
}

function ribbon(g: G, color: string, label: string | null) {
  g.save();
  g.translate(CW / 2 + 30, 300);
  g.rotate(-0.12);
  glow(g, color, 16, () => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-44, -170); g.lineTo(44, -170); g.lineTo(44, 150); g.lineTo(0, 120); g.lineTo(-44, 150); g.closePath();
    g.fill();
  });
  g.strokeStyle = C.gold; g.lineWidth = 3;
  g.stroke();
  if (label) {
    g.fillStyle = C.gold2;
    g.font = 'bold 46px "Nanum Myeongjo", serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    [...label].forEach((ch, i) => g.fillText(ch, 0, -100 + i * 58));
  }
  g.restore();
}

function monthTag(g: G, c: Card) {
  const HAN = ['', '1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];
  g.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(g, CW - 92, 34, 58, 46, 10);
  g.fill();
  g.fillStyle = C.gold2;
  g.font = `bold ${c.month >= 10 ? 20 : 26}px "Nanum Myeongjo", serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(HAN[c.month], CW - 63, 58);
}

function kindTag(g: G, c: Card) {
  const label = c.kind === 'gwang' ? '광' : c.kind === 'yeol' ? (c.bird ? '열끗·새' : '열끗') : c.kind === 'tti' ? (c.tti === 'hong' ? '홍단' : c.tti === 'cheong' ? '청단' : c.tti === 'cho' ? '초단' : '띠') : c.piValue === 2 ? '쌍피' : '피';
  const col = c.kind === 'gwang' ? C.red : c.kind === 'yeol' ? C.gold : c.kind === 'tti' ? (c.tti === 'cheong' ? C.blue : C.red2) : '#3a3030';
  g.fillStyle = col;
  roundRect(g, 34, CH - 82, CW - 68, 46, 12);
  g.fill();
  g.fillStyle = C.bone;
  g.font = 'bold 28px "Nanum Myeongjo", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, CW / 2, CH - 58);
}

// ── 월별 그림 ─────────────────────────────────────────
function drawMonth(g: G, c: Card) {
  const s = c.id + 1;
  const i = c.id % 4; // 그 월 안의 순서
  switch (c.month) {
    case 1:
      if (c.kind === 'gwang') { circle(g, 260, 140, 60, C.red2); glow(g, C.red, 30, () => circle(g, 260, 140, 52, C.red)); pine(g, s); crane(g); }
      else { if (i === 3) circle(g, 270, 130, 40, C.red2); pine(g, s); }
      break;
    case 2:
      branch(g, [[30, 520], [120, 380], [200, 300], [330, 180]], '#2a1d18', 12);
      branch(g, [[150, 340], [90, 220]], '#2a1d18', 7);
      blossoms(g, s, C.red, C.gold, 14, [60, 160, 280, 300]);
      if (c.kind === 'yeol') bird(g, 200, 430, 1.2, '#6f8a3a', '#3a4a1e');
      break;
    case 3:
      blossoms(g, s, C.pink, '#b05a6a', 26, [30, 60, 320, 280], 22);
      if (c.kind === 'gwang') curtain(g);
      else blossoms(g, s + 7, '#f0c7d0', '#b05a6a', 10, [40, 330, 300, 160], 16);
      break;
    case 4:
      hangingStrands(g, s, '#2a2233', 40, 520, 9);
      if (c.kind === 'yeol') { moon(g, 120, 470, 46); bird(g, 220, 260, 1, '#2a2a2a', '#111', true); }
      break;
    case 5:
      irisLeaves(g);
      irisFlowers(g, [[110, 170], [260, 210], [190, 120]]);
      if (c.kind === 'yeol') bridge(g);
      break;
    case 6:
      leaves(g, s, C.green, 12, [40, 320, 300, 200], 22, 40);
      peony(g, 190, 260, 110);
      if (c.kind === 'yeol') butterflies(g);
      break;
    case 7:
      clover(g, s, '#a03a3a');
      if (c.kind === 'yeol') boar(g);
      break;
    case 8:
      if (c.kind === 'gwang') moon(g, 190, 200, 110);
      if (c.kind === 'yeol') geese(g);
      hill(g);
      break;
    case 9:
      chrysanthemum(g, 140, 200, 70, '#e0b030');
      chrysanthemum(g, 270, 140, 50, '#d06a2a');
      leaves(g, s, C.green, 8, [50, 300, 280, 200], 16, 30);
      if (c.kind === 'yeol') sakeCup(g);
      break;
    case 10:
      for (let k = 0; k < 9; k++) maple(g, 60 + (k * 97) % 280, 90 + ((k * 61) % 300), 36 + (k % 3) * 10, k % 2 ? C.red : '#d0602a', k);
      if (c.kind === 'yeol') deer(g);
      break;
    case 11:
      paulownia(g, s);
      if (c.kind === 'gwang') phoenix(g);
      if (c.piValue === 2) glow(g, C.gold, 20, () => circle(g, 190, 240, 40, C.gold));
      break;
    case 12:
      rainLines(g);
      willow(g, s);
      if (c.kind === 'gwang') umbrellaMan(g);
      if (c.kind === 'yeol') swallow(g);
      if (c.piValue === 2) drum(g);
      break;
  }
  if (c.kind === 'tti') {
    const col = c.tti === 'cheong' ? C.blue : C.red;
    ribbon(g, col, c.tti === 'hong' ? '홍단' : c.tti === 'cheong' ? '청단' : null);
  }
  if (c.kind === 'gwang') gwangMark(g);
}

// ── 강화 표시 ─────────────────────────────────────────
function enhanceOverlay(g: G, e: Enhance) {
  if (!e) return;
  if (e === 'gold') {
    const grd = g.createLinearGradient(0, 0, CW, CH);
    grd.addColorStop(0, 'rgba(243,210,122,0.0)');
    grd.addColorStop(0.45, 'rgba(243,210,122,0.35)');
    grd.addColorStop(0.55, 'rgba(255,240,190,0.55)');
    grd.addColorStop(1, 'rgba(243,210,122,0.0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, CW, CH);
    frame(g, C.gold2);
  } else if (e === 'jade') {
    g.fillStyle = 'rgba(63,143,107,0.22)';
    g.fillRect(0, 0, CW, CH);
    frame(g, '#7fe0b0');
  } else if (e === 'coin') {
    glow(g, C.gold, 14, () => circle(g, CW - 70, CH - 140, 34, C.gold, '#7a5a20', 4));
    g.fillStyle = '#5a3a10';
    g.fillRect(CW - 82, CH - 152, 24, 24);
  }
}

export function drawCard(g: G, c: Card, enh: Enhance = null) {
  g.save();
  roundRect(g, 0, 0, CW, CH, 26);
  g.clip();
  base(g, c.id + 3);
  drawMonth(g, c);
  frame(g, c.kind === 'gwang' ? C.red : c.kind === 'yeol' ? C.gold : '#5a4440');
  monthTag(g, c);
  kindTag(g, c);
  enhanceOverlay(g, enh);
  g.restore();
}

export function drawBack(g: G) {
  g.save();
  roundRect(g, 0, 0, CW, CH, 26);
  g.clip();
  const grd = g.createRadialGradient(CW / 2, CH / 2, 40, CW / 2, CH / 2, CH * 0.7);
  grd.addColorStop(0, '#9c1c22');
  grd.addColorStop(1, '#4a0a0e');
  g.fillStyle = grd;
  g.fillRect(0, 0, CW, CH);
  // 문양: 구름무늬 반복
  g.strokeStyle = 'rgba(243,210,122,0.25)';
  g.lineWidth = 2;
  for (let y = 40; y < CH; y += 60) {
    for (let x = (y / 60) % 2 ? 0 : 30; x < CW; x += 60) {
      g.beginPath(); g.arc(x, y, 18, Math.PI, 0); g.arc(x + 12, y, 8, Math.PI, 0); g.stroke();
    }
  }
  frame(g, C.gold);
  glow(g, C.gold, 20, () => circle(g, CW / 2, CH / 2, 60, '#2a0508', C.gold, 4));
  g.fillStyle = C.gold2;
  g.font = 'bold 64px "Nanum Myeongjo", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('귀', CW / 2, CH / 2 + 4);
  g.restore();
}

export { DECK };
