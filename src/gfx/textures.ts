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
  // 글자마다 같은 모양이 나오도록 시드
  let sd = 0;
  for (const ch of key) sd = (sd * 31 + ch.charCodeAt(0)) >>> 0;
  const R = () => { sd = (sd * 1103515245 + 12345) >>> 0; return (sd >>> 8) / 16777216; };
  const rr = (a: number, b: number) => a + (b - a) * R();
  const W = 200, H = 320;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  // 찢기고 해진 누런 종이
  g.beginPath();
  const edge: [number, number][] = [];
  for (let x = 4; x < W - 4; x += 8) edge.push([x, 4 + rr(-2, 3)]);
  for (let y = 4; y < H - 4; y += 8) edge.push([W - 4 + rr(-3, 2), y]);
  for (let x = W - 4; x > 4; x -= 8) edge.push([x, H - 4 + rr(-4, 2)]);
  for (let y = H - 4; y > 4; y -= 8) edge.push([4 + rr(-2, 3), y]);
  edge.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.save();
  g.clip();
  g.fillStyle = '#cdb26a';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 14; i++) {
    const x = rr(0, W), y = rr(0, H), r = rr(20, 90);
    const gr = g.createRadialGradient(x, y, r * 0.3, x, y, r);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.9, R() < 0.5 ? 'rgba(120,80,20,0.35)' : 'rgba(240,220,150,0.3)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 900; i++) { g.fillStyle = R() < 0.6 ? `rgba(90,60,10,${rr(0.05, 0.25)})` : `rgba(255,240,200,${rr(0.05, 0.2)})`; g.fillRect(rr(0, W), rr(0, H), rr(0.5, 2), rr(0.5, 2)); }
  // 접힌 자국
  for (const fy of [H * 0.33, H * 0.66]) {
    g.fillStyle = 'rgba(80,50,10,0.18)';
    g.fillRect(0, fy + rr(-3, 3), W, 2);
    g.fillStyle = 'rgba(255,240,200,0.2)';
    g.fillRect(0, fy + 3, W, 1);
  }
  // 가장자리 그을음
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(60,30,5,0.55)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  // 손으로 그은 주사 테두리 (붓이 떨린다)
  const cinnabar = '#a8160e';
  const shaky = (pts: [number, number][], w: number) => {
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = cinnabar;
      g.globalAlpha = rr(0.45, 0.85);
      g.lineWidth = w * rr(0.5, 1);
      g.lineCap = 'round';
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x + rr(-1.2, 1.2), y + rr(-1.2, 1.2)) : g.moveTo(x + rr(-1, 1), y + rr(-1, 1))));
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  const rect = (x0: number, y0: number, x1: number, y1: number): [number, number][] => {
    const out: [number, number][] = [];
    for (let t = 0; t <= 1.001; t += 0.1) out.push([x0 + (x1 - x0) * t, y0]);
    for (let t = 0; t <= 1.001; t += 0.1) out.push([x1, y0 + (y1 - y0) * t]);
    for (let t = 0; t <= 1.001; t += 0.1) out.push([x1 - (x1 - x0) * t, y1]);
    for (let t = 0; t <= 1.001; t += 0.1) out.push([x0, y1 - (y1 - y0) * t]);
    return out;
  };
  shaky(rect(14, 14, W - 14, H - 14), 5);
  shaky(rect(22, 22, W - 22, H - 22), 2);
  // 큰 글자: 번진 주사
  g.save();
  g.translate(100, 118);
  g.rotate(rr(-0.06, 0.06));
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '400 118px "Song Myung", "Nanum Myeongjo", serif';
  for (let k = 0; k < 4; k++) { g.fillStyle = `rgba(150,15,10,${k ? 0.25 : 0.9})`; g.fillText(glyph, rr(-2, 2) * k, rr(-2, 2) * k); }
  g.restore();
  // 부적 문양: 굽이치는 선, 동그라미, 갈고리
  const cx = 100;
  let y = 196;
  const wig: [number, number][] = [];
  for (let i = 0; i < 9; i++) { wig.push([cx + rr(-34, 34), y]); y += 7; }
  shaky(wig, 3);
  shaky([[cx - 40, 214], [cx - 20, 206], [cx, 216], [cx + 20, 206], [cx + 40, 214]], 2.5);
  g.strokeStyle = cinnabar; g.lineWidth = 2.5; g.globalAlpha = 0.8;
  g.beginPath(); g.arc(cx + rr(-20, 20), 238, rr(7, 12), 0, Math.PI * 2); g.stroke();
  g.globalAlpha = 1;
  shaky([[cx - 30, 258], [cx + 30, 258], [cx + 10, 268], [cx + 34, 272]], 2.5);
  // 이름 (먹)
  g.fillStyle = 'rgba(30,15,5,0.85)';
  g.font = '400 22px "Song Myung", "Nanum Myeongjo", serif';
  g.textAlign = 'center';
  g.fillText(label, 100, 296);
  // 효과색: 모서리에 작은 인장
  g.fillStyle = color;
  g.globalAlpha = 0.75;
  g.fillRect(W - 46 + rr(-2, 2), 30, 18, 18);
  g.globalAlpha = 1;
  // 가끔 핏방울
  if (R() < 0.35) {
    g.fillStyle = 'rgba(80,5,5,0.75)';
    const bx = rr(30, 170), by = rr(40, 280);
    g.beginPath(); g.arc(bx, by, rr(3, 7), 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(bx + rr(-18, 18), by + rr(-14, 14), rr(0.6, 2), 0, Math.PI * 2); g.fill(); }
    g.fillRect(bx - 1, by, 2.4, rr(8, 30));
  }
  g.restore();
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
