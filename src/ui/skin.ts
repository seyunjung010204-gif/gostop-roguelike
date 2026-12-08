// 화면 장식용 질감을 캔버스로 그려 CSS 변수로 넣는다.
// 매끈한 둥근 상자·그라데이션 대신: 그을린 한지, 붓으로 쓱 칠한 단추, 인주 도장, 녹슨 쇠, 핏자국.
type G = CanvasRenderingContext2D;
let s = 1234567;
const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const rr = (a: number, b: number) => a + (b - a) * R();

function canvas(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

function speckle(g: G, w: number, h: number, n: number, dark: string, light: string) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = R() < 0.6 ? dark : light;
    g.globalAlpha = rr(0.05, 0.3);
    g.fillRect(rr(0, w), rr(0, h), rr(0.5, 2.5), rr(0.5, 2.5));
  }
  g.globalAlpha = 1;
}

function fibers(g: G, w: number, h: number, n: number, color: string) {
  g.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    const x = rr(0, w), y = rr(0, h), a = rr(0, Math.PI * 2), l = rr(6, 30);
    g.globalAlpha = rr(0.05, 0.22);
    g.lineWidth = rr(0.4, 1.2);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a + 0.5) * l * 0.5, y + Math.sin(a + 0.5) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  g.globalAlpha = 1;
}

function stains(g: G, w: number, h: number, n: number, color: string, rmax = 60) {
  for (let i = 0; i < n; i++) {
    const x = rr(0, w), y = rr(0, h), r = rr(10, rmax);
    // 물 얼룩: 가장자리만 살짝 진한 불규칙한 번짐 (동그라미 티가 안 나게 여러 겹을 찌그러뜨려 겹친다)
    g.save();
    g.translate(x, y);
    g.rotate(rr(0, 3.14));
    g.scale(1, rr(0.4, 0.9));
    for (let k = 0; k < 3; k++) {
      const rk = r * rr(0.6, 1);
      const ox = rr(-r * 0.3, r * 0.3), oy = rr(-r * 0.3, r * 0.3);
      const gr = g.createRadialGradient(ox, oy, 0, ox, oy, rk);
      gr.addColorStop(0, color);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = rr(0.06, 0.2);
      g.fillStyle = gr;
      g.fillRect(ox - rk, oy - rk, rk * 2, rk * 2);
    }
    g.restore();
  }
  g.globalAlpha = 1;
}

// 가장자리가 찢기고 탄 테두리 경로
function ragged(g: G, w: number, h: number, inset: number, jit: number) {
  g.beginPath();
  const step = 6;
  const pts: [number, number][] = [];
  for (let x = inset; x < w - inset; x += step) pts.push([x, inset + rr(-jit, jit) * (R() < 0.1 ? 2.5 : 1)]);
  for (let y = inset; y < h - inset; y += step) pts.push([w - inset + rr(-jit, jit) * (R() < 0.1 ? 2.5 : 1), y]);
  for (let x = w - inset; x > inset; x -= step) pts.push([x, h - inset + rr(-jit, jit) * (R() < 0.1 ? 2.5 : 1)]);
  for (let y = h - inset; y > inset; y -= step) pts.push([inset + rr(-jit, jit) * (R() < 0.1 ? 2.5 : 1), y]);
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.closePath();
}

// 1. 그을린 한지 판 (border-image, slice 64)
function panelFrame(base = '#18120d') {
  const W = 640, [c, g] = canvas(W, W);
  ragged(g, W, W, 10, 4);
  g.save();
  g.clip();
  g.fillStyle = base;
  g.fillRect(0, 0, W, W);
  stains(g, W, W, 50, 'rgba(70,40,15,1)', 140);
  stains(g, W, W, 30, 'rgba(0,0,0,1)', 100);
  fibers(g, W, W, 2200, '#c8b490');
  speckle(g, W, W, 9000, '#000', '#e8d8b0');
  // 탄 가장자리
  for (let k = 0; k < 4; k++) {
    g.save();
    ragged(g, W, W, 10 + k * 3, 4);
    g.strokeStyle = k < 2 ? '#050302' : 'rgba(90,40,12,0.5)';
    g.lineWidth = k < 2 ? 10 - k * 3 : 3;
    g.globalAlpha = 0.9 - k * 0.15;
    g.stroke();
    g.restore();
  }
  g.restore();
  return c.toDataURL();
}

// 2. 붓으로 쓱 칠한 단추 바탕
function stroke(color: string, streak: string) {
  const W = 512, H = 128, [c, g] = canvas(W, H);
  const n = 70;
  for (let k = 0; k < n; k++) {
    const y = 14 + (k / n) * (H - 28) + rr(-2, 2);
    const x0 = rr(6, 40), x1 = W - rr(6, 40);
    g.strokeStyle = R() < 0.18 ? streak : color;
    g.globalAlpha = rr(0.5, 1);
    g.lineWidth = rr(2, 5);
    g.beginPath();
    g.moveTo(x0, y);
    let x = x0;
    while (x < x1) {
      const nx = Math.min(x1, x + rr(20, 60));
      // 먹이 끊기는 자리
      if (R() < 0.06 && nx < x1 - 60) g.moveTo(nx, y + rr(-1, 1));
      else g.lineTo(nx, y + rr(-1.2, 1.2));
      x = nx;
    }
    g.stroke();
  }
  // 양 끝 갈라짐
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 300; i++) {
    const side = R() < 0.5 ? rr(0, 50) : W - rr(0, 50);
    g.globalAlpha = rr(0.3, 1);
    g.fillRect(side, rr(0, H), rr(2, 14), rr(1, 3));
  }
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  speckle(g, W, H, 800, '#000', '#fff');
  return c.toDataURL();
}

// 3. 도장 (칩·배수 칸)
function stamp(color: string) {
  const W = 160, H = 100, [c, g] = canvas(W, H);
  ragged(g, W, H, 6, 2.5);
  g.fillStyle = color;
  g.fill();
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 400; i++) { g.globalAlpha = rr(0.2, 0.9); g.fillRect(rr(0, W), rr(0, H), rr(1, 4), rr(1, 3)); }
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  return c.toDataURL();
}

// 4. 핏자국 (장식 겹)
function bloodSplat(seed: number, w = 400, h = 300) {
  s = seed;
  const [c, g] = canvas(w, h);
  const cx = w * rr(0.3, 0.7), cy = h * rr(0.2, 0.4);
  g.fillStyle = '#4a0505';
  g.globalAlpha = 0.85;
  g.beginPath();
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2, r = rr(16, 34) * (R() < 0.15 ? 1.8 : 1);
    i ? g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8) : g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8);
  }
  g.fill();
  for (let i = 0; i < 70; i++) {
    const a = rr(0, Math.PI * 2), d = rr(30, 150), r = rr(0.8, 6) * (1 - d / 180);
    g.globalAlpha = rr(0.5, 0.9);
    g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.7, Math.max(0.6, r), 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 5; i++) {
    const x = cx + rr(-26, 26), len = rr(30, h - cy - 10), lw = rr(2, 6);
    g.globalAlpha = 0.8;
    g.fillRect(x - lw / 2, cy, lw, len);
    g.beginPath(); g.arc(x, cy + len, lw * 0.9, 0, Math.PI * 2); g.fill();
  }
  // 손가락으로 문댄 자국
  if (R() < 0.7) {
    for (let k = 0; k < 4; k++) {
      g.globalAlpha = 0.25;
      g.strokeStyle = '#3a0303';
      g.lineWidth = 9;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx + 40 + k * 14, cy - 10);
      g.quadraticCurveTo(cx + 80 + k * 14, cy + 40, cx + 70 + k * 16, cy + 110);
      g.stroke();
    }
  }
  return c.toDataURL();
}

// 5. 녹슨 쇠 테두리 (단말기, border-image slice 70)
function rustFrame() {
  const W = 360, [c, g] = canvas(W, W);
  g.fillStyle = '#2e1a10';
  g.fillRect(0, 0, W, W);
  stains(g, W, W, 60, 'rgba(140,60,20,1)', 60);
  stains(g, W, W, 40, 'rgba(10,5,2,1)', 40);
  stains(g, W, W, 20, 'rgba(90,80,60,1)', 30);
  speckle(g, W, W, 9000, '#000', '#c0703a');
  // 긁힌 자국
  g.strokeStyle = 'rgba(200,170,140,0.25)';
  for (let i = 0; i < 40; i++) { g.lineWidth = rr(0.5, 1.2); const x = rr(0, W), y = rr(0, W), a = rr(0, 6.28), l = rr(10, 50); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  // 안쪽 움푹 들어간 홈
  const inner = 62;
  g.fillStyle = '#000';
  g.fillRect(inner, inner, W - inner * 2, W - inner * 2);
  const sh = 10;
  for (let k = 0; k < sh; k++) {
    g.strokeStyle = `rgba(0,0,0,${0.5 - k * 0.04})`;
    g.lineWidth = 2;
    g.strokeRect(inner - k * 1.5, inner - k * 1.5, W - (inner - k * 1.5) * 2, W - (inner - k * 1.5) * 2);
  }
  g.strokeStyle = 'rgba(220,150,90,0.25)';
  g.lineWidth = 1.5;
  g.strokeRect(6, 6, W - 12, W - 12);
  // 나사
  for (const [x, y] of [[26, 26], [W - 26, 26], [26, W - 26], [W - 26, W - 26]]) {
    const gr = g.createRadialGradient(x - 3, y - 3, 1, x, y, 10);
    gr.addColorStop(0, '#9a8a70'); gr.addColorStop(1, '#2a1a0a');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, 9, 0, 6.28); g.fill();
    g.strokeStyle = '#100800'; g.lineWidth = 2;
    const a = rr(0, 3);
    g.beginPath(); g.moveTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); g.lineTo(x - Math.cos(a) * 7, y - Math.sin(a) * 7); g.stroke();
    // 나사 주변 녹물
    g.fillStyle = 'rgba(120,50,15,0.5)';
    g.fillRect(x - 2, y + 8, 4, rr(10, 30));
  }
  // 테두리에 묻은 피 (손자국처럼 한 줄)
  g.globalAlpha = 0.7;
  g.fillStyle = '#3a0404';
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    g.ellipse(W - 40 + k * 4, 90 + k * 22, 7, 16, 0.2, 0, 6.28);
    g.fill();
    g.fillRect(W - 42 + k * 4, 100 + k * 22, 3, rr(20, 60));
  }
  g.globalAlpha = 1;
  // 바깥 모서리 거칠게
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 300; i++) { const e = R() < 0.5 ? rr(0, 4) : W - rr(0, 4); R() < 0.5 ? g.fillRect(e, rr(0, W), rr(1, 4), rr(2, 8)) : g.fillRect(rr(0, W), e, rr(2, 8), rr(1, 4)); }
  return c.toDataURL();
}

// 6. 화면 유리에 묻은 얼룩
function grime() {
  const W = 800, H = 500, [c, g] = canvas(W, H);
  stains(g, W, H, 10, 'rgba(110,130,100,1)', 200);
  // 손바닥 얼룩
  g.globalAlpha = 0.12;
  g.fillStyle = '#5a0a0a';
  g.beginPath(); g.ellipse(680, 380, 60, 70, 0.3, 0, 6.28); g.fill();
  for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(640 + k * 26, 290 - Math.abs(k - 1.5) * 10, 11, 36, 0.2, 0, 6.28); g.fill(); }
  g.globalAlpha = 1;
  return c.toDataURL();
}

export function applySkin() {
  const root = document.documentElement.style;
  const set = (k: string, url: string) => root.setProperty(k, `url(${url})`);
  set('--stroke-ink', stroke('#120e0c', '#3a3430'));
  set('--stroke-red', stroke('#8a1610', '#c03020'));
  set('--stroke-ochre', stroke('#b08a3a', '#e0c070'));
  set('--stroke-hp', stroke('#7a0e0a', '#b02018'));
  set('--stamp-blue', stamp('#22365a'));
  set('--stamp-red', stamp('#9a1a12'));
  // 블렌더로 렌더한 질감 (public/ui)
  const ui = (n: string) => new URL(`${import.meta.env.BASE_URL}ui/${n}.webp`, document.baseURI).href;
  set('--frame', ui('frame'));
  set('--frame-red', ui('frame-red'));
  set('--btn', ui('btn'));
  set('--btn-red', ui('btn-red'));
  set('--btn-gold', ui('btn-gold'));
  set('--bar', ui('bar'));
  set('--bar-fill', ui('bar-fill'));
  set('--scroll', ui('scroll'));
  set('--blood1', ui('blood1'));
  set('--blood2', ui('blood2'));
  set('--blood3', ui('blood3'));
  set('--rust', rustFrame());
  set('--grime', grime());
}
