// 文字生片：貼文字 → 分鏡 → 場景 → 樣本影片
import { h, put } from '../util.js';
import { field, select, btn, check } from './parts.js';
import { PROVIDERS, listModels, ask } from '../ai/providers.js';
import { buildPrompt, promptForChat, parseStoryboard, buildScenes, offlinePlan } from '../ai/storyboard.js';
import { THEMES } from '../render/theme.js';
import { TEAMS } from '../data/teams.js';
import { sampleDialog } from './dialogs.js';

const KEY = 'mlb-studio-ai', EXAMPLE = '賈吉和大谷的打擊對決！\n賈吉打擊率 .331、53 轟、114 打點。\n大谷翔平打擊率 .282、55 轟、102 打點。\n大谷那發 450 英尺的全壘打，讓全場都站了起來。\n你覺得誰才是 MVP？';
function loadCfg() { let c = {}; try { c = JSON.parse(sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || '{}'); } catch { /* 用預設 */ } return { provider: 'builtin', keys: {}, models: {}, bases: {}, remember: false, length: 30, ...c }; }
function saveCfg(c) { try { sessionStorage.setItem(KEY, JSON.stringify(c)); if (c.remember) localStorage.setItem(KEY, JSON.stringify(c)); else localStorage.removeItem(KEY); } catch { /* 無痕模式 */ } }

export function textPane(app) {
  const c = (app.mem.ai ||= loadCfg()), mem = (app.mem.text ||= { text: '', reply: '' }), root = h('div', { class: 'stack' }), P = PROVIDERS[c.provider] || PROVIDERS.builtin;
  const redraw = () => root.replaceWith(textPane(app)), msg = h('div', { 'aria-live': 'polite' }), say = (t, cls = 'hint') => msg.replaceChildren(t ? h('p', { class: cls }, t) : '');
  const cfg = () => ({ provider: c.provider, key: (c.keys[c.provider] || '').trim(), model: (c.models[c.provider] ?? P.model ?? '').trim(), base: c.bases[c.provider] || P.base }), opts = () => ({ db: app.db, ratio: app.project.ratio, theme: app.project.theme, length: c.length, season: app.season });
  const lookBox = h('div', {}, look(app));
  const apply = (plan, keepLook) => {
    const scenes = buildScenes(plan, { db: app.db, text: mem.text, season: app.season }), bad = scenes.reduce((a, s) => a + s.flags.length, 0);
    app.change((p) => { p.title = String(plan.title || '未命名影片').replace(/\*/g, ''); p.scenes = scenes; if (!keepLook && THEMES[plan.theme] && plan.theme !== 'team') p.theme = plan.theme; if (/虛構/.test(p.credit)) p.credit = ''; if (p.handle === '@你的頻道') p.handle = ''; if (!app.db.empty && plan.scenes.some((s) => /^db_/.test(s.data_from))) app.cite(p); }); app.select(0); lookBox.replaceChildren(look(app));
    app.toast(`已產生 ${scenes.length} 個場景${bad ? `，有 ${bad} 處要確認（紅燈的場景）` : ''}`); return scenes;
  };
  let ctl = null;
  const run = async (video) => {
    if (!mem.text.trim()) { say('請先在上面輸入文字，或按「填入範例」。', 'err'); return; }
    try {
      if (c.provider === 'builtin') apply(offlinePlan(mem.text, opts()), true);
      else { ctl = new AbortController(); go.forEach((b) => { b.disabled = true; }); stop.hidden = false; const t0 = Date.now(), tick = setInterval(() => say(`AI 正在編排分鏡…（${Math.round((Date.now() - t0) / 1000)} 秒）`), 500); try { apply(parseStoryboard(await ask(cfg(), buildPrompt(mem.text, opts()), ctl.signal)), true); } finally { clearInterval(tick); } }
      say(''); if (video) sampleDialog(app);
    } catch (e) { say(e.name === 'AbortError' ? '已取消。' : e.message, e.name === 'AbortError' ? 'hint' : 'err'); } finally { go.forEach((b) => { b.disabled = false; }); stop.hidden = true; ctl = null; }
  };
  const go = [btn('產生分鏡並輸出樣本影片', () => run(true), 'main wide'), btn('只產生分鏡', () => run(false), 'wide')], stop = btn('取消', () => ctl?.abort(), 'wide'); stop.hidden = true;

  const ai = [];
  if (P.note) ai.push(h('p', { class: 'hint' }, P.note));
  if (P.key) ai.push(field('API 金鑰', h('input', { type: 'password', autocomplete: 'off', placeholder: P.keyHint, value: c.keys[c.provider] || '', oninput: (e) => { c.keys[c.provider] = e.target.value; saveCfg(c); } })), h('div', { class: 'row' }, check('記住在這台裝置', c.remember, (v) => { c.remember = v; saveCfg(c); }), h('a', { href: P.keyUrl, target: '_blank', rel: 'noopener', class: 'hint' }, '取得金鑰')), h('p', { class: 'hint' }, '金鑰只存在你的瀏覽器，直接傳給所選的 AI 服務。不要在公用電腦勾選記住。'));
  if (P.base) ai.push(field('服務網址', h('input', { value: c.bases[c.provider] || P.base, oninput: (e) => { c.bases[c.provider] = e.target.value; saveCfg(c); } })));
  if (P.key || P.base) { const dl = h('datalist', { id: 'models' }, (app.mem.models?.[c.provider] || []).map((m) => h('option', { value: m }))); ai.push(field('模型', h('input', { 'list': 'models', placeholder: '先讀取可用模型，或直接輸入名稱', value: c.models[c.provider] ?? P.model ?? '', oninput: (e) => { c.models[c.provider] = e.target.value; saveCfg(c); } })), dl, btn('讀取可用模型', async (e) => { e.target.disabled = true; try { const l = await listModels(cfg()); (app.mem.models ||= {})[c.provider] = l; if (!cfg().model && l[0]) c.models[c.provider] = l[0]; saveCfg(c); redraw(); app.toast(`找到 ${l.length} 個模型，點模型欄位可以選擇`); } catch (er) { say(er.message, 'err'); } finally { e.target.disabled = false; } }, 'small')); }

  const actions = c.provider !== 'copy' ? [msg, ...go, stop] : [
    h('p', {}, '1. 複製指令，貼到你平常用的聊天 AI。'), btn('複製指令', async () => { if (!mem.text.trim()) return say('請先輸入文字。', 'err'); const t = promptForChat(buildPrompt(mem.text, opts())); try { await navigator.clipboard.writeText(t); app.toast('已複製，貼到聊天 AI 送出即可'); } catch { say('瀏覽器不允許複製，請手動選取下方內容。', 'err'); msg.append(h('textarea', { class: 'in', readonly: true }, t)); } }, 'wide'),
    h('p', {}, '2. 把 AI 的完整回覆貼回這裡。'), h('textarea', { class: 'in', placeholder: '{ "title": … }', value: mem.reply, oninput: (e) => { mem.reply = e.target.value; } }), msg,
    btn('套用分鏡並輸出樣本影片', () => { try { apply(parseStoryboard(mem.reply), true); say(''); sampleDialog(app); } catch (e) { say(e.message, 'err'); } }, 'main wide')];

  put(root, 
    h('div', { class: 'row' }, h('h2', { class: 'fill' }, '把文字變成影片'), btn('填入範例', () => { mem.text = EXAMPLE; redraw(); }, 'small bare')),
    h('textarea', { class: 'in big', 'aria-label': '影片文字', placeholder: '貼上新聞、球評、逐字稿或自己寫的重點。文字裡的數據會變成圖表。', value: mem.text, oninput: (e) => { mem.text = e.target.value; } }),
    field('用哪個 AI', select(c.provider, Object.entries(PROVIDERS).map(([k, v]) => [k, v.name]), (v) => { c.provider = v; saveCfg(c); redraw(); })),
    ...ai, c.provider === 'builtin' ? '' : field('影片長度', select(c.length, [[15, '約 15 秒'], [30, '約 30 秒'], [60, '約 60 秒'], [90, '約 90 秒']], (v) => { c.length = Number(v); saveCfg(c); })), ...actions, lookBox);
  return root;
}

function look(app) {
  const p = app.project, box = h('div', { class: 'stack sect' });
  const draw = () => box.replaceChildren(h('h3', {}, '整支影片的外觀'), h('div', { class: 'two' }, field('風格', select(p.theme, Object.entries(THEMES).map(([k, t]) => [k, t.name]), (v) => { app.change((q) => { q.theme = v; if (v === 'team' && !q.team) q.team = 'NYY'; }); box.replaceWith(look(app)); })), app.project.theme === 'team' ? field('球隊', select(app.project.team, TEAMS.map((t) => [t.abbr, t.zh]), (v) => app.change((q) => { q.team = v; }))) : field('頻道名稱', h('input', { value: app.project.handle, placeholder: '@你的頻道', oninput: (e) => app.change((q) => { q.handle = e.target.value; }, { typing: true }) }))),
    field('資料來源（顯示在畫面左下角）', h('input', { value: app.project.credit, placeholder: '例如：資料來源：自建資料庫', oninput: (e) => app.change((q) => { q.credit = e.target.value; }, { typing: true }) })));
  draw(); return box;
}
