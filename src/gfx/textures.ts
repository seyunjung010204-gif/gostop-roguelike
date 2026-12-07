// 캔버스로 만드는 텍스처들 (카드, 담요, 나무, 부적)
import * as THREE from 'three';
import { DECK, type Enhance } from '../core/cards';
import { drawCard, drawBack, CW, CH, roundRect } from './cardArt';

const cache = new Map<string, THREE.Texture>();
let maxAniso = 8;
export function setAniso(n: number) { maxAniso = n; }

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

export function cardTexture(id: number, enh: Enhance = null) {
  const key = `c${id}${enh ?? ''}`;
  if (!cache.has(key)) cache.set(key, canvasTex(CW, CH, (g) => drawCard(g, DECK[id], enh)));
  return cache.get(key)!;
}
export function backTexture() {
  if (!cache.has('back')) cache.set('back', canvasTex(CW, CH, drawBack));
  return cache.get('back')!;
}
// 안개·어둠으로 가려진 카드 앞면
export function veiledTexture() {
  if (!cache.has('veil')) cache.set('veil', canvasTex(CW, CH, (g) => {
    g.save(); roundRect(g, 0, 0, CW, CH, 26); g.clip();
    const grd = g.createRadialGradient(CW / 2, CH / 2, 10, CW / 2, CH / 2, CH * 0.6);
    grd.addColorStop(0, '#2a2a3a'); grd.addColorStop(1, '#07070c');
    g.fillStyle = grd; g.fillRect(0, 0, CW, CH);
    g.globalAlpha = 0.35;
    for (let i = 0; i < 40; i++) { g.fillStyle = '#8a8aa8'; g.beginPath(); g.arc(Math.random() * CW, Math.random() * CH, 20 + Math.random() * 60, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
    g.fillStyle = '#c8c8e0'; g.font = 'bold 120px "Nanum Myeongjo", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('?', CW / 2, CH / 2);
    g.restore();
  }));
  return cache.get('veil')!;
}
export function clearCardCache() {
  for (const [k, t] of cache) if (k.startsWith('c')) { t.dispose(); cache.delete(k); }
}

// 군용 담요 느낌의 모직 깔개 (고스톱 하면 담요)
export function blanketTexture() {
  return canvasTex(1024, 1024, (g) => {
    g.fillStyle = '#1d2a1f';
    g.fillRect(0, 0, 1024, 1024);
    const img = g.getImageData(0, 0, 1024, 1024);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 26;
      d[i] += n; d[i + 1] += n * 1.1; d[i + 2] += n * 0.9;
    }
    g.putImageData(img, 0, 0);
    // 모직 결
    g.globalAlpha = 0.06;
    for (let i = 0; i < 4000; i++) {
      g.strokeStyle = Math.random() > 0.5 ? '#000' : '#6a7a5a';
      g.beginPath();
      const x = Math.random() * 1024, y = Math.random() * 1024;
      g.moveTo(x, y); g.lineTo(x + Math.random() * 8 - 4, y + Math.random() * 8 - 4);
      g.stroke();
    }
    g.globalAlpha = 1;
    // 가장자리 붉은 줄
    g.strokeStyle = 'rgba(120,20,24,0.55)';
    g.lineWidth = 18;
    g.strokeRect(40, 40, 944, 944);
    g.lineWidth = 4;
    g.strokeRect(70, 70, 884, 884);
  });
}

export function woodTexture() {
  return canvasTex(1024, 512, (g) => {
    g.fillStyle = '#1a0f0a';
    g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 220; i++) {
      const y = Math.random() * 512;
      g.strokeStyle = `rgba(${60 + Math.random() * 40},${30 + Math.random() * 20},${15},${0.15 + Math.random() * 0.2})`;
      g.lineWidth = 1 + Math.random() * 3;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= 1024; x += 64) g.lineTo(x, y + Math.sin(x / 90 + i) * 6);
      g.stroke();
    }
  });
}

// 창호지 문 (배경)
export function paperDoorTexture() {
  return canvasTex(1024, 512, (g) => {
    g.fillStyle = '#2a2218';
    g.fillRect(0, 0, 1024, 512);
    const grd = g.createRadialGradient(512, 200, 10, 512, 256, 520);
    grd.addColorStop(0, 'rgba(200,160,100,0.35)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 1024, 512);
    g.strokeStyle = '#0c0806';
    g.lineWidth = 10;
    for (let x = 0; x <= 1024; x += 85) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
    for (let y = 0; y <= 512; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  });
}

// 부적 그림 (가게·HUD용 이미지 URL)
const talismanUrlCache = new Map<string, string>();
export function talismanImage(glyph: string, color: string, label: string) {
  const key = glyph + color + label;
  if (talismanUrlCache.has(key)) return talismanUrlCache.get(key)!;
  const cv = document.createElement('canvas');
  cv.width = 200; cv.height = 320;
  const g = cv.getContext('2d')!;
  // 누런 한지
  const grd = g.createLinearGradient(0, 0, 0, 320);
  grd.addColorStop(0, '#e8cf7a'); grd.addColorStop(1, '#c9a850');
  g.fillStyle = grd;
  g.fillRect(0, 0, 200, 320);
  g.globalAlpha = 0.12;
  for (let i = 0; i < 300; i++) { g.fillStyle = '#6a4a10'; g.fillRect(Math.random() * 200, Math.random() * 320, 2, 2); }
  g.globalAlpha = 1;
  g.strokeStyle = '#a01818';
  g.lineWidth = 5;
  g.strokeRect(10, 10, 180, 300);
  g.lineWidth = 2;
  g.strokeRect(18, 18, 164, 284);
  // 주사로 쓴 글자
  g.fillStyle = '#b01a1a';
  g.font = 'bold 120px "Nanum Brush Script", "Nanum Myeongjo", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = color;
  g.shadowBlur = 12;
  g.fillText(glyph, 100, 130);
  g.shadowBlur = 0;
  // 부적 문양
  g.strokeStyle = '#b01a1a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(100, 200); g.lineTo(100, 270);
  g.moveTo(70, 220); g.quadraticCurveTo(100, 240, 130, 220);
  g.moveTo(60, 250); g.quadraticCurveTo(100, 275, 140, 250);
  g.stroke();
  g.fillStyle = '#5a1010';
  g.font = 'bold 26px "Nanum Myeongjo", serif';
  g.fillText(label, 100, 292);
  const url = cv.toDataURL();
  talismanUrlCache.set(key, url);
  return url;
}

export function cardImage(id: number, enh: Enhance = null) {
  const cv = document.createElement('canvas');
  cv.width = CW; cv.height = CH;
  drawCard(cv.getContext('2d')!, DECK[id], enh);
  return cv.toDataURL();
}
