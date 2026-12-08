// 미리 렌더한 절단 컷신 (블렌더) 재생. 못 틀면 false 를 돌려 3D 연출로 넘긴다.
import type { Part } from '../core/body';
import { sfx } from '../audio';
import { screenBlood } from './player3d';

type Cue = [number, () => void];
const FPS = 24;
// 렌더본은 오른팔·오른다리·오른눈 기준. 왼쪽은 좌우를 뒤집어 튼다.
const CUES: Record<'arm' | 'leg' | 'eye', Cue[]> = {
  arm: [
    [20, () => sfx.heart()], [34, () => sfx.heart()],
    [40, () => { sfx.chop(); sfx.scream(); screenBlood(1, 1); }],
    [53, () => sfx.squelch()], [65, () => sfx.squelch()], [70, () => sfx.scrape()],
  ],
  leg: [
    [18, () => sfx.heart()],
    [36, () => { sfx.chop(); sfx.crack(); sfx.scream(); screenBlood(0, 0.6); }],
    [62, () => sfx.heart()],
    [70, () => { sfx.chop(); sfx.crack(); screenBlood(1, 1); }],
    [83, () => sfx.squelch()],
  ],
  eye: [
    [14, () => sfx.heart()], [30, () => sfx.heart()], [44, () => sfx.heart()],
    [52, () => { sfx.squelch(); sfx.scream(); screenBlood(1, 1.2); }],
    [64, () => sfx.squelch()], [80, () => sfx.heart()],
  ],
};

function kindOf(p: Part): { kind: 'arm' | 'leg' | 'eye'; mirror: boolean } {
  const kind = p.endsWith('Arm') ? 'arm' : p.endsWith('Leg') ? 'leg' : 'eye';
  return { kind, mirror: p.startsWith('left') };
}

export function preloadCutscenes() {
  for (const k of ['arm', 'leg', 'eye']) {
    const l = document.createElement('link');
    l.rel = 'preload'; l.as = 'video'; l.href = `${import.meta.env.BASE_URL}cine/${k}.mp4`;
    document.head.append(l);
  }
}

export function playCutscene(p: Part): Promise<boolean> {
  const { kind, mirror } = kindOf(p);
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'cine';
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    if (mirror) v.style.transform = 'scaleX(-1)';
    for (const [ext, type] of [['webm', 'video/webm'], ['mp4', 'video/mp4']]) {
      const s = document.createElement('source');
      s.src = `${import.meta.env.BASE_URL}cine/${kind}.${ext}`; s.type = type;
      v.append(s);
    }
    const skip = document.createElement('div');
    skip.className = 'cine-skip'; skip.textContent = '눌러서 넘기기';
    wrap.append(v, skip);
    document.body.append(wrap);
    const cues = CUES[kind].slice();
    let done = false, started = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      wrap.classList.add('out');
      setTimeout(() => wrap.remove(), 500);
      resolve(ok);
    };
    const tick = () => {
      if (done) return;
      const f = v.currentTime * FPS;
      while (cues.length && cues[0][0] <= f) cues.shift()![1]();
      requestAnimationFrame(tick);
    };
    v.addEventListener('playing', () => { if (!started) { started = true; requestAnimationFrame(tick); } });
    v.addEventListener('ended', () => finish(true));
    v.addEventListener('error', () => { if (!started) finish(false); }, true);
    wrap.addEventListener('click', () => { if (started) finish(true); });
    // 못 불러오면 3D 연출로
    setTimeout(() => { if (!started) finish(false); }, 5000);
    v.play().catch(() => { /* 아래 시간 초과가 처리한다 */ });
  });
}
