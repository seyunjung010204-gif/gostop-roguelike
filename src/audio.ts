// 소리는 전부 Web Audio로 합성 (음원 파일 없음 → 라이선스 걱정 없음)
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = localStorage.getItem('muted') === '1';
let drone: { stop: () => void } | null = null;

function ac() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.7;
    // 약간의 잔향
    const conv = ctx.createConvolver();
    conv.buffer = impulse(ctx, 2.2);
    const wet = ctx.createGain();
    wet.gain.value = 0.25;
    master.connect(ctx.destination);
    master.connect(conv);
    conv.connect(wet);
    wet.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function impulse(c: AudioContext, sec: number) {
  const len = c.sampleRate * sec;
  const b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  }
  return b;
}

function noise(c: AudioContext, dur: number) {
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  s.buffer = b;
  return s;
}

function env(c: AudioContext, g: GainNode, t: number, a: number, peak: number, dec: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, when = 0, slide?: number) {
  const c = ac();
  const t = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  env(c, g, t, 0.005, vol, dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function thump(vol: number, freq = 1800, q = 1.2, dur = 0.09, when = 0) {
  const c = ac();
  const t = c.currentTime + when;
  const n = noise(c, dur + 0.05);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  env(c, g, t, 0.002, vol, dur);
  n.connect(f).connect(g).connect(master!);
  n.start(t);
}

function squelch(when = 0) {
  const c = ac();
  const t = c.currentTime + when;
  for (let i = 0; i < 3; i++) {
    const n = noise(c, 0.3);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1400 - i * 300, t + i * 0.07);
    f.frequency.exponentialRampToValueAtTime(180, t + i * 0.07 + 0.2);
    f.Q.value = 8;
    const g = c.createGain();
    env(c, g, t + i * 0.07, 0.01, 0.5 - i * 0.12, 0.2);
    n.connect(f).connect(g).connect(master!);
    n.start(t + i * 0.07);
  }
}

export const sfx = {
  get muted() { return muted; },
  toggleMute() {
    muted = !muted;
    localStorage.setItem('muted', muted ? '1' : '0');
    if (master) master.gain.value = muted ? 0 : 0.7;
    return muted;
  },
  unlock() { ac(); },
  // 화투 '착'
  card(v = 1) { thump(0.5 * v, 2400, 1.5, 0.05); thump(0.35 * v, 300, 1, 0.08); },
  capture(n: number) { for (let i = 0; i < Math.min(n, 4); i++) thump(0.35, 2000 + i * 200, 1.5, 0.05, i * 0.05); },
  steal() { tone(660, 0.12, 'triangle', 0.15); tone(990, 0.18, 'triangle', 0.12, 0.08); },
  coin(n = 1) { for (let i = 0; i < Math.min(n, 8); i++) { tone(2100 + (i % 3) * 300, 0.25, 'sine', 0.08, i * 0.06); tone(3150 + (i % 2) * 200, 0.2, 'sine', 0.04, i * 0.06 + 0.01); } },
  click() { thump(0.2, 3000, 2, 0.03); },
  hover() { thump(0.06, 4000, 3, 0.02); },
  // 고: 징
  gong() {
    const c = ac();
    const t = c.currentTime;
    for (const [f, v] of [[110, 0.35], [167, 0.2], [231, 0.12], [338, 0.08]] as const) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.setValueAtTime(f * 1.02, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.4);
      env(c, g, t, 0.01, v, 2.6);
      o.connect(g).connect(master!);
      o.start(t);
      o.stop(t + 3);
    }
    thump(0.4, 200, 0.7, 0.2);
  },
  // 스톱: 북
  drum() { tone(90, 0.5, 'sine', 0.6, 0, 50); thump(0.3, 150, 0.8, 0.15); },
  special() { tone(523, 0.15, 'square', 0.06); tone(784, 0.25, 'square', 0.06, 0.08); },
  hit(big = false) { tone(big ? 70 : 110, 0.6, 'sawtooth', 0.25, 0, 40); thump(0.6, 400, 0.6, 0.3); },
  // 점수 세기 '틱'
  tick(i: number) { tone(400 + i * 40, 0.06, 'triangle', 0.08); },
  // 쇠날이 살과 뼈를 지나는 소리
  chop() { thump(0.9, 5200, 3, 0.05); tone(1900, 0.25, 'triangle', 0.08, 0, 1200); thump(1, 260, 0.7, 0.22, 0.01); thump(0.7, 900, 2.5, 0.06, 0.04); squelch(0.07); },
  // 질척한 살 소리
  squelch(when = 0) { squelch(when); },
  // 뼈가 꺾이는 소리
  crack() { for (let i = 0; i < 4; i++) thump(0.5, 2600 - i * 300, 6, 0.025, i * 0.018); },
  // 칼날을 들어 올리는 쇳소리
  scrape() { thump(0.25, 6000, 8, 0.6); tone(2600, 0.7, 'sawtooth', 0.015, 0, 3100); },
  // 낮은 심장 박동 (체력이 낮을 때)
  heart() { tone(55, 0.18, 'sine', 0.5, 0, 40); thump(0.25, 90, 1, 0.1); tone(50, 0.2, 'sine', 0.35, 0.22, 38); },
  // 숨을 삼키는 비명 (사람 목소리 비슷한 성대 잡음)
  scream() { const c = ac(); const t = c.currentTime; const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(420, t); o.frequency.linearRampToValueAtTime(760, t + 0.25); o.frequency.linearRampToValueAtTime(380, t + 1.3);
    const lfo = c.createOscillator(); lfo.frequency.value = 7; const lg = c.createGain(); lg.gain.value = 25; lfo.connect(lg).connect(o.frequency);
    const g = c.createGain(); env(c, g, t, 0.05, 0.12, 1.3);
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 900; f1.Q.value = 4;
    const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 2400; f2.Q.value = 6;
    const mix = c.createGain(); o.connect(f1).connect(mix); o.connect(f2).connect(mix); mix.connect(g).connect(master!);
    o.start(t); lfo.start(t); o.stop(t + 1.5); lfo.stop(t + 1.5); },
  laugh() { for (let i = 0; i < 6; i++) tone(180 - i * 8, 0.12, 'sawtooth', 0.08, i * 0.11, 120); },
  lose() { tone(220, 1.2, 'sawtooth', 0.12, 0, 80); tone(110, 1.5, 'sine', 0.2, 0.1, 55); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.12, i * 0.12)); },
  firework(delay = 0) {
    tone(300, 0.6, 'sine', 0.05, delay, 1500);
    const c = ac();
    const t = c.currentTime + delay + 0.6;
    const n = noise(c, 1.4);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(3000, t);
    f.frequency.exponentialRampToValueAtTime(200, t + 1.2);
    const g = c.createGain();
    env(c, g, t, 0.003, 0.5, 1.2);
    n.connect(f).connect(g).connect(master!);
    n.start(t);
    for (let i = 0; i < 8; i++) thump(0.08, 5000, 4, 0.02, delay + 0.8 + Math.random() * 0.8);
  },
  motor(on: boolean) {
    const c = ac();
    if (on && !motorNode) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = 55;
      g.gain.value = 0.03;
      o.connect(g).connect(master!);
      o.start();
      motorNode = { stop: () => { o.stop(); } };
    } else if (!on && motorNode) { motorNode.stop(); motorNode = null; }
  },
  // 바탕에 깔리는 낮은 울림 + 바람
  ambient(on: boolean) {
    if (!on) { drone?.stop(); drone = null; return; }
    if (drone) return;
    const c = ac();
    const g = c.createGain();
    g.gain.value = 0.0001;
    g.gain.exponentialRampToValueAtTime(0.09, c.currentTime + 3);
    g.connect(master!);
    const oscs: OscillatorNode[] = [];
    for (const f of [55, 82.4, 110.5]) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const lfo = c.createOscillator();
      lfo.frequency.value = 0.07 + Math.random() * 0.1;
      const lg = c.createGain();
      lg.gain.value = 1.5;
      lfo.connect(lg).connect(o.frequency);
      o.connect(g);
      o.start(); lfo.start();
      oscs.push(o, lfo);
    }
    const wind = noise(c, 6);
    wind.loop = true;
    const wf = c.createBiquadFilter();
    wf.type = 'bandpass';
    wf.frequency.value = 500;
    wf.Q.value = 0.6;
    const wg = c.createGain();
    wg.gain.value = 0.25;
    wind.connect(wf).connect(wg).connect(g);
    wind.start();
    drone = { stop: () => { g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1); setTimeout(() => { oscs.forEach((o) => o.stop()); wind.stop(); }, 1200); } };
  },
};
let motorNode: { stop: () => void } | null = null;
