// 아주 작은 트윈 도구 (렌더 루프에서 update 호출)
export type Ease = (t: number) => number;
export const ease = {
  linear: (t: number) => t,
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inCubic: (t: number) => t * t * t,
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outBack: (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
  outElastic: (t: number) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
};

interface Tw { t0: number; dur: number; fn: (k: number) => void; ease: Ease; done: () => void }
const list: Tw[] = [];
let now = 0;

export function tweenUpdate(t: number) {
  now = t;
  for (let i = list.length - 1; i >= 0; i--) {
    const tw = list[i];
    const k = Math.min(1, Math.max(0, (t - tw.t0) / tw.dur));
    tw.fn(tw.ease(k));
    if (k >= 1) { list.splice(i, 1); tw.done(); }
  }
}

export function tween(dur: number, fn: (k: number) => void, e: Ease = ease.outCubic, delay = 0): Promise<void> {
  return new Promise((done) => list.push({ t0: now + delay, dur: Math.max(1, dur), fn, ease: e, done }));
}

export const wait = (ms: number) => tween(ms, () => {});
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
