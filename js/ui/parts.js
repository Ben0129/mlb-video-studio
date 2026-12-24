import { h } from '../util.js';
/** 有標籤的欄位 */
export const field = (label, control) => h('label', { class: 'f' }, label, control);
export const select = (value, options, onchange, props = {}) => { const s = h('select', { ...props, onchange: (e) => onchange(e.target.value) }, options.map(([v, n]) => h('option', { value: String(v) }, n))); s.value = String(value ?? ''); return s; };
export const check = (label, value, onchange) => h('label', { class: 'c' }, h('input', { type: 'checkbox', checked: !!value, onchange: (e) => onchange(e.target.checked) }), label);
export const btn = (label, onclick, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick }, label);
export const pickFile = (accept, multiple = false) => new Promise((ok) => { const i = h('input', { type: 'file', accept, multiple }); i.onchange = () => ok([...i.files]); i.oncancel = () => ok([]); i.click(); });
export function modal(title, ...body) { const d = h('dialog', { 'aria-label': title }, h('div', { class: 'stack' }, h('div', { class: 'row' }, h('h2', { class: 'fill' }, title), btn('關閉', () => d.close(), 'small bare')), ...body)); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); return d; }
