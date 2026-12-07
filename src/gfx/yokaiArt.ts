// 요괴 그림 (투명 배경, 512×768). 어둠 속 실루엣 + 촛불 테두리빛 + 빛나는 눈
import type { Yokai } from '../core/yokai';

export const YW = 512, YH = 768;
type G = CanvasRenderingContext2D;
export interface YokaiDrawing { eyes: { x: number; y: number; r: number }[] }

function body(g: G, y: Yokai, path: () => void) {
  // 몸통: 위는 어둡고 아래·왼쪽에 촛불빛
  const grd = g.createLinearGradient(0, 0, YW, YH);
  grd.addColorStop(0, shade(y.body, -0.6));
  grd.addColorStop(0.6, shade(y.body, -0.3));
  grd.addColorStop(1, shade(y.body, 0.1));
  g.save();
  path();
  g.fillStyle = grd;
  g.fill();
  // 테두리빛
  g.clip();
  g.globalCompositeOperation = 'lighter';
  const rim = g.createRadialGradient(YW * 0.25, YH * 0.95, 20, YW * 0.25, YH * 0.95, YH * 0.7);
  rim.addColorStop(0, 'rgba(255,140,60,0.35)');
  rim.addColorStop(1, 'rgba(255,140,60,0)');
  g.fillStyle = rim;
  g.fillRect(0, 0, YW, YH);
  g.restore();
  g.save();
  path();
  g.strokeStyle = 'rgba(255,150,80,0.25)';
  g.lineWidth = 3;
  g.stroke();
  g.restore();
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  r = f(r); gg = f(gg); b = f(b);
  return `rgb(${r},${gg},${b})`;
}

function eye(g: G, x: number, y: number, r: number, color: string) {
  g.save();
  g.shadowColor = color;
  g.shadowBlur = r * 4;
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, r * 1.3, r * 0.75, 0, 0, Math.PI * 2);
  g.fill();
  g.shadowBlur = 0;
  g.fillStyle = '#fff';
  g.beginPath();
  g.ellipse(x, y, r * 0.45, r * 0.35, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#000';
  g.beginPath();
  g.ellipse(x, y, r * 0.15, r * 0.6, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function mouth(g: G, x: number, y: number, w: number, teeth = 6) {
  g.fillStyle = '#0a0000';
  g.beginPath();
  g.moveTo(x - w, y);
  g.quadraticCurveTo(x, y + w * 0.7, x + w, y);
  g.quadraticCurveTo(x, y + w * 0.25, x - w, y);
  g.fill();
  g.fillStyle = '#e8dcc0';
  for (let i = 0; i < teeth; i++) {
    const tx = x - w * 0.8 + (i / (teeth - 1)) * w * 1.6;
    g.beginPath();
    g.moveTo(tx - 6, y + w * 0.12);
    g.lineTo(tx, y + w * 0.32);
    g.lineTo(tx + 6, y + w * 0.12);
    g.fill();
  }
}

export function drawYokai(g: G, y: Yokai): YokaiDrawing {
  g.clearRect(0, 0, YW, YH);
  const eyes: YokaiDrawing['eyes'] = [];
  const E = (x: number, yy: number, r: number) => { eyes.push({ x: x / YW, y: yy / YH, r }); };
  switch (y.shape) {
    case 'wisp': {
      // 푸른 불꽃 덩어리
      for (let i = 0; i < 6; i++) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        const grd = g.createRadialGradient(256, 420, 10, 256, 420, 220 - i * 25);
        grd.addColorStop(0, `rgba(160,220,255,${0.25})`);
        grd.addColorStop(1, 'rgba(20,60,120,0)');
        g.fillStyle = grd;
        g.beginPath();
        g.moveTo(256 + Math.sin(i) * 30, 120 + i * 20);
        g.bezierCurveTo(420, 300, 400, 600, 256, 620);
        g.bezierCurveTo(110, 600, 90, 300, 256 + Math.sin(i) * 30, 120 + i * 20);
        g.fill();
        g.restore();
      }
      E(210, 420, 16); E(300, 420, 16);
      mouth(g, 256, 480, 40, 0);
      break;
    }
    case 'shadow': {
      body(g, y, () => {
        g.beginPath();
        g.moveTo(40, YH);
        g.bezierCurveTo(-20, 400, 120, 80, 256, 90);
        g.bezierCurveTo(400, 80, 540, 400, 470, YH);
        g.closePath();
      });
      // 흐릿한 연기 촉수
      g.strokeStyle = 'rgba(30,30,50,0.8)';
      g.lineWidth = 18;
      for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(80 + i * 60, 300); g.bezierCurveTo(60 + i * 70, 160, 100 + i * 50, 120, 70 + i * 66, 40); g.stroke(); }
      E(200, 300, 14); E(320, 290, 14); E(260, 210, 9); E(150, 380, 7); E(370, 390, 7);
      break;
    }
    case 'giant': {
      body(g, y, () => {
        g.beginPath();
        g.moveTo(0, YH);
        g.lineTo(10, 520);
        g.quadraticCurveTo(40, 360, 150, 330); // 어깨
        g.quadraticCurveTo(130, 160, 256, 130); // 머리
        g.quadraticCurveTo(382, 160, 362, 330);
        g.quadraticCurveTo(472, 360, 502, 520);
        g.lineTo(512, YH);
        g.closePath();
      });
      // 뿔
      g.fillStyle = '#d8c8a0';
      g.beginPath(); g.moveTo(170, 190); g.quadraticCurveTo(120, 100, 150, 40); g.quadraticCurveTo(160, 120, 200, 170); g.fill();
      g.beginPath(); g.moveTo(342, 190); g.quadraticCurveTo(392, 100, 362, 40); g.quadraticCurveTo(352, 120, 312, 170); g.fill();
      E(210, 240, 15); E(302, 240, 15);
      mouth(g, 256, 290, 62, 8);
      break;
    }
    case 'tall': {
      body(g, y, () => {
        g.beginPath();
        g.moveTo(200, YH);
        g.lineTo(220, 260);
        g.quadraticCurveTo(256, 60, 292, 260);
        g.lineTo(312, YH);
        g.closePath();
        // 긴 팔
        g.moveTo(222, 300); g.bezierCurveTo(120, 360, 80, 520, 60, 740); g.lineTo(80, 740); g.bezierCurveTo(110, 540, 150, 400, 226, 340);
        g.moveTo(290, 300); g.bezierCurveTo(392, 360, 432, 520, 452, 740); g.lineTo(432, 740); g.bezierCurveTo(402, 540, 362, 400, 286, 340);
      });
      // 갓
      g.fillStyle = '#050505';
      g.beginPath(); g.ellipse(256, 120, 110, 18, 0, 0, Math.PI * 2); g.fill();
      g.fillRect(218, 60, 76, 60);
      E(240, 170, 9); E(274, 170, 9);
      break;
    }
    case 'beast': {
      body(g, y, () => {
        g.beginPath();
        g.moveTo(30, YH);
        for (let i = 0; i <= 20; i++) {
          const a = Math.PI + (i / 20) * Math.PI;
          const r = 230 + (i % 2 ? 30 : -10);
          g.lineTo(256 + Math.cos(a) * r, 420 + Math.sin(a) * r * 1.2);
        }
        g.lineTo(482, YH);
        g.closePath();
      });
      // 털 결
      g.strokeStyle = 'rgba(255,255,255,0.35)';
      g.lineWidth = 2;
      for (let i = 0; i < 120; i++) { const x = 60 + Math.random() * 390, yy = 180 + Math.random() * 560; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + Math.random() * 10 - 5, yy + 30); g.stroke(); }
      g.fillStyle = '#2a1a10';
      g.beginPath(); g.ellipse(256, 330, 120, 90, 0, 0, Math.PI * 2); g.fill();
      E(210, 310, 15); E(302, 310, 15);
      mouth(g, 256, 370, 50, 6);
      break;
    }
    case 'fox': {
      // 아홉 꼬리
      for (let i = 0; i < 9; i++) {
        const a = Math.PI + 0.15 + (i / 8) * (Math.PI - 0.3);
        g.save();
        g.translate(256, 560);
        g.rotate(a + Math.PI / 2);
        const grd = g.createLinearGradient(0, 0, 0, -420);
        grd.addColorStop(0, shade(y.body, -0.4));
        grd.addColorStop(0.8, shade(y.body, 0.15));
        grd.addColorStop(1, '#fff2e0');
        g.fillStyle = grd;
        g.beginPath();
        g.moveTo(-30, 0);
        g.quadraticCurveTo(-80, -220, 0, -420);
        g.quadraticCurveTo(80, -220, 30, 0);
        g.fill();
        g.restore();
      }
      body(g, y, () => {
        g.beginPath();
        g.moveTo(120, YH);
        g.quadraticCurveTo(110, 450, 180, 380);
        g.lineTo(150, 200); // 귀
        g.lineTo(225, 300);
        g.quadraticCurveTo(256, 290, 287, 300);
        g.lineTo(362, 200);
        g.lineTo(332, 380);
        g.quadraticCurveTo(402, 450, 392, YH);
        g.closePath();
      });
      g.fillStyle = '#f0e0d0';
      g.beginPath(); g.moveTo(200, 400); g.quadraticCurveTo(256, 520, 312, 400); g.quadraticCurveTo(256, 450, 200, 400); g.fill();
      E(215, 370, 12); E(297, 370, 12);
      break;
    }
    case 'water': {
      body(g, y, () => {
        g.beginPath();
        g.moveTo(80, YH);
        g.quadraticCurveTo(100, 300, 256, 220);
        g.quadraticCurveTo(412, 300, 432, YH);
        g.closePath();
      });
      // 젖은 머리카락
      g.strokeStyle = '#050a0a';
      g.lineWidth = 6;
      for (let i = 0; i < 40; i++) { const x = 140 + i * 6; g.beginPath(); g.moveTo(256, 200); g.bezierCurveTo(x, 300, x - 20 + (i % 3) * 20, 500, x - 40 + i, 700); g.stroke(); }
      // 물에서 뻗은 손
      for (const [x, s] of [[70, 1], [440, -1]] as const) {
        g.fillStyle = '#7a9a9a';
        g.save(); g.translate(x, 700); g.scale(s, 1);
        g.beginPath(); g.moveTo(0, 60); g.lineTo(10, -60);
        for (let f = 0; f < 4; f++) { g.lineTo(18 + f * 12, -110 - (f % 2) * 20); g.lineTo(24 + f * 12, -60); }
        g.lineTo(70, 60); g.fill(); g.restore();
      }
      E(225, 330, 10); E(287, 330, 10);
      // 물결
      g.fillStyle = 'rgba(40,90,90,0.6)';
      g.fillRect(0, 690, YW, 80);
      break;
    }
    case 'horned': {
      body(g, y, () => {
        g.beginPath();
        g.moveTo(20, YH);
        g.quadraticCurveTo(0, 400, 140, 330);
        g.quadraticCurveTo(150, 200, 256, 190);
        g.quadraticCurveTo(362, 200, 372, 330);
        g.quadraticCurveTo(512, 400, 492, YH);
        g.closePath();
      });
      g.fillStyle = '#c8a060';
      g.beginPath(); g.moveTo(160, 240); g.bezierCurveTo(60, 200, 40, 90, 90, 30); g.bezierCurveTo(90, 120, 140, 180, 200, 210); g.fill();
      g.beginPath(); g.moveTo(352, 240); g.bezierCurveTo(452, 200, 472, 90, 422, 30); g.bezierCurveTo(422, 120, 372, 180, 312, 210); g.fill();
      // 콧김(불)
      g.save(); g.globalCompositeOperation = 'lighter';
      const fire = g.createRadialGradient(256, 380, 5, 256, 380, 90);
      fire.addColorStop(0, 'rgba(255,200,80,0.8)'); fire.addColorStop(1, 'rgba(255,80,20,0)');
      g.fillStyle = fire; g.fillRect(150, 300, 212, 180); g.restore();
      E(205, 280, 14); E(307, 280, 14);
      break;
    }
    case 'serpent': {
      // 똬리
      for (let i = 4; i >= 0; i--) {
        body(g, y, () => {
          g.beginPath();
          g.ellipse(256, 560 + i * 30, 230 - i * 20, 60, 0, 0, Math.PI * 2);
        });
        // 비늘
        g.strokeStyle = 'rgba(160,200,120,0.18)';
        g.lineWidth = 2;
        for (let k = 0; k < 30; k++) { const x = 60 + k * 13; g.beginPath(); g.arc(x, 560 + i * 30, 8, 0, Math.PI); g.stroke(); }
      }
      body(g, y, () => {
        g.beginPath();
        g.moveTo(190, 560);
        g.bezierCurveTo(150, 420, 330, 360, 280, 220);
        g.quadraticCurveTo(256, 120, 330, 110);
        g.quadraticCurveTo(420, 120, 400, 200);
        g.quadraticCurveTo(380, 260, 330, 250);
        g.bezierCurveTo(380, 380, 300, 470, 320, 560);
        g.closePath();
      });
      // 수염
      g.strokeStyle = '#c8d0a0'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(400, 210); g.bezierCurveTo(460, 240, 470, 320, 500, 340); g.moveTo(330, 230); g.bezierCurveTo(260, 260, 230, 330, 200, 330); g.stroke();
      E(330, 165, 11); E(378, 165, 11);
      break;
    }
  }
  return { eyes };
}

export { eye as drawEye };
