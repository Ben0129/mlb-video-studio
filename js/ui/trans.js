// 特殊轉場的調整欄位：長度、方向、強度
import { h } from '../util.js';
import { field, select, btn } from './parts.js';
import { timeline } from '../render/engine.js';
import { DIRS, LEAD, LEN, MIXES, mixLength, mixOptions } from '../render/transitions.js';

export function transPanel(app, s) {
  const m = MIXES[s.trans]; if (!m) return null;
  const i = app.project.scenes.indexOf(s); if (i < 1) return h('p', { class: 'hint' }, '第一個場景前面沒有畫面，所以不會出現轉場。');
  const from = app.project.scenes[i - 1], note = h('span', { class: 'hint' }), set = (k, v, o) => app.change(() => { s.tr = { ...mixOptions(s), [k]: v }; }, o);
  const check = () => { const want = mixOptions(s).dur, real = mixLength(from, s); note.textContent = real < want - 0.01 ? `前後場景較短，實際長度是 ${real.toFixed(1)} 秒。` : ''; note.hidden = !note.textContent; };
  const slider = (k, label, min, max, step, show) => { const out = h('output', { class: 'time' }, show(mixOptions(s)[k])); return h('label', { class: 'f' }, h('span', { class: 'row' }, h('span', { class: 'fill' }, label), out), h('input', { type: 'range', min, max, step, value: mixOptions(s)[k], oninput: (e) => { const v = Number(e.target.value); set(k, v, { typing: true }); out.textContent = show(v); check(); } })); };
  const watch = () => { const q = timeline(app.project)[i], d = mixLength(from, s); app.peek(q.start - d * LEAD - 0.4, q.start + d * (1 - LEAD) + 0.4, i); };
  check();
  return h('div', { class: 'ov' }, h('div', { class: 'row' }, h('h3', { class: 'fill' }, `轉場：${m.name}`), btn('試看', watch, 'small')),
    h('div', { class: 'two' }, slider('dur', '轉場長度', LEN[0], LEN[1], 0.1, (v) => `${v.toFixed(1)} 秒`), slider('power', '強度', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)),
    field('方向', select(mixOptions(s).dir, m.dirs.map((d) => [d, DIRS[d]]), (v) => set('dir', v))), note, btn('恢復預設', () => app.change(() => { delete s.tr; }), 'small bare'));
}
