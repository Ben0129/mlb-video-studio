// AI 設定（文字生片與旁白校準共用）與套用分鏡
import { h } from '../util.js';
import { field, btn, check } from './parts.js';
import { PROVIDERS, listModels } from '../ai/providers.js';
import { buildScenes } from '../ai/storyboard.js';
import { THEMES } from '../render/theme.js';

const KEY = 'mlb-studio-ai';
function load() { let c = {}; try { c = JSON.parse(sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || '{}'); } catch { /* 用預設 */ } return { provider: 'builtin', keys: {}, models: {}, bases: {}, remember: false, length: 30, listen: 'scenes', ...c }; }
export const aiSettings = (app) => (app.mem.ai ||= load());
export function saveAi(c) { try { sessionStorage.setItem(KEY, JSON.stringify(c)); if (c.remember) localStorage.setItem(KEY, JSON.stringify(c)); else localStorage.removeItem(KEY); } catch { /* 無痕模式 */ } }
export const aiConfig = (c, id = c.provider) => { const P = PROVIDERS[id]; return { provider: id, key: (c.keys[id] || '').trim(), model: (c.models[id] ?? P.model ?? '').trim(), base: c.bases[id] || P.base }; };
/** 設定完整、可以直接呼叫的 AI；沒有就回傳 null */
export function readyAi(c, ...ids) { for (const id of ids) { if (!PROVIDERS[id] || id === 'builtin' || id === 'copy') continue; const q = aiConfig(c, id); if (q.model && (q.key || !PROVIDERS[id].key)) return q; } return null; }

/** 金鑰、網址、模型欄位。model 可換成自訂欄位 */
export function aiFields(app, id, { redraw, say, model }) {
  const c = aiSettings(app), P = PROVIDERS[id], out = [];
  if (P.key) out.push(field('API 金鑰', h('input', { type: 'password', autocomplete: 'off', placeholder: P.keyHint, value: c.keys[id] || '', oninput: (e) => { c.keys[id] = e.target.value; saveAi(c); } })), h('div', { class: 'row' }, check('記住在這台裝置', c.remember, (v) => { c.remember = v; saveAi(c); }), h('a', { href: P.keyUrl, target: '_blank', rel: 'noopener', class: 'hint' }, '取得金鑰')), h('p', { class: 'hint' }, '金鑰只存在你的瀏覽器，直接傳給所選的 AI 服務。不要在公用電腦勾選記住。'));
  if (P.base) out.push(field('服務網址', h('input', { value: c.bases[id] || P.base, oninput: (e) => { c.bases[id] = e.target.value; saveAi(c); } })));
  if (model) out.push(model);
  else if (P.key || P.base) { const dl = h('datalist', { id: 'models' }, (app.mem.models?.[id] || []).map((m) => h('option', { value: m }))); out.push(field('模型', h('input', { 'list': 'models', placeholder: '先讀取可用模型，或直接輸入名稱', value: c.models[id] ?? P.model ?? '', oninput: (e) => { c.models[id] = e.target.value; saveAi(c); } })), dl, btn('讀取可用模型', async (e) => { e.target.disabled = true; try { const l = await listModels(aiConfig(c, id)); (app.mem.models ||= {})[id] = l; if (!aiConfig(c, id).model && l[0]) c.models[id] = l[0]; saveAi(c); redraw(); app.toast(`找到 ${l.length} 個模型，點模型欄位可以選擇`); } catch (er) { say(er.message, 'err'); } finally { e.target.disabled = false; } }, 'small')); }
  return out;
}

/** 把 AI 排好的分鏡放進專案 */
export function applyPlan(app, plan, text, keepLook = true) {
  const scenes = buildScenes(plan, { db: app.db, text, season: app.season }), bad = scenes.reduce((a, s) => a + s.flags.length, 0);
  app.change((p) => { p.title = String(plan.title || '未命名影片').replace(/\*/g, ''); p.scenes = scenes; if (!keepLook && THEMES[plan.theme] && plan.theme !== 'team') p.theme = plan.theme; if (/虛構/.test(p.credit)) p.credit = ''; if (p.handle === '@你的頻道') p.handle = ''; if (!app.db.empty && plan.scenes.some((s) => /^db_/.test(s.data_from))) app.cite(p); });
  app.select(0); app.toast(`已產生 ${scenes.length} 個場景${bad ? `，有 ${bad} 處要確認（紅燈的場景）` : ''}`); return scenes;
}
