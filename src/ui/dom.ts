// 작은 DOM 도우미
import { sfx } from '../audio';

export const ui = () => document.getElementById('ui')!;

type Attrs = Record<string, unknown> & { class?: string; style?: string; onclick?: (e: MouseEvent) => void };
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs | null = null, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'style') el.setAttribute('style', String(v));
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
      else if (k === 'html') el.innerHTML = String(v);
      else el.setAttribute(k, String(v));
    }
  }
  for (const k of kids) if (k !== null && k !== undefined && k !== false) el.append(k);
  return el;
}

export function button(label: string, onclick: () => void, cls = '') {
  return h('button', { class: `btn ${cls}`, onclick: () => { sfx.click(); onclick(); } }, label);
}

export function clear() { ui().replaceChildren(); }

export function layer(...kids: Node[]) {
  const el = h('div', { class: 'center fade-in' }, ...kids);
  ui().append(el);
  return el;
}

export function toast(msg: string, ms = 1800) {
  const el = h('div', { class: 'toast panel' }, msg);
  ui().append(el);
  setTimeout(() => el.remove(), ms);
}

export function pop(text: string, sub = '', red = false, ms = 1100) {
  const el = h('div', { class: `pop${red ? ' red' : ''}` }, text, sub ? h('small', null, sub) : null);
  ui().append(el);
  setTimeout(() => el.remove(), ms);
  return new Promise<void>((r) => setTimeout(r, ms * 0.7));
}

// 선택지 대화상자 → 고른 값
export function choose<T>(title: string, desc: string, options: { label: string; value: T; cls?: string }[], extra?: Node): Promise<T> {
  return new Promise((resolve) => {
    const box = h('div', { class: 'dialog panel' }, h('h3', null, title), desc ? h('p', null, desc) : null, extra ?? null);
    const row = h('div', { class: 'row' });
    for (const o of options) row.append(button(o.label, () => { wrap.remove(); resolve(o.value); }, o.cls ?? ''));
    box.append(row);
    const wrap = h('div', { class: 'center fade-in', style: 'background: rgba(0,0,0,.45)' }, box);
    ui().append(wrap);
  });
}

// 카드 그림 중 고르기
export function chooseImage<T>(title: string, desc: string, items: { src: string; value: T; label?: string }[], cancel?: string): Promise<T | null> {
  return new Promise((resolve) => {
    const cards = h('div', { class: 'choice-cards' });
    const box = h('div', { class: 'dialog panel' }, h('h3', null, title), h('p', null, desc), cards);
    const wrap = h('div', { class: 'center fade-in', style: 'background: rgba(0,0,0,.5)' }, box);
    for (const it of items) {
      const img = h('img', { src: it.src, title: it.label ?? '' });
      img.addEventListener('click', () => { sfx.click(); wrap.remove(); resolve(it.value); });
      cards.append(h('div', { style: 'text-align:center' }, img, it.label ? h('div', { class: 'muted', style: 'font-size:13px;margin-top:4px' }, it.label) : null));
    }
    if (cancel) box.append(h('div', { class: 'row' }, button(cancel, () => { wrap.remove(); resolve(null); }, 'ghost')));
    ui().append(wrap);
  });
}

// 마우스 올리면 설명
let tipEl: HTMLElement | null = null;
export function tip(el: HTMLElement, title: string, body: string) {
  el.addEventListener('pointerenter', (e) => {
    tipEl?.remove();
    tipEl = h('div', { class: 'tip panel' }, h('b', null, title), body);
    document.body.append(tipEl);
    move(e);
  });
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerleave', () => { tipEl?.remove(); tipEl = null; });
  function move(e: PointerEvent) {
    if (!tipEl) return;
    const x = Math.min(innerWidth - 280, e.clientX + 14), y = Math.min(innerHeight - 120, e.clientY + 14);
    tipEl.style.left = x + 'px';
    tipEl.style.top = y + 'px';
  }
}
export function clearTip() { tipEl?.remove(); tipEl = null; }

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
