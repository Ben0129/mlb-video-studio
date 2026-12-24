// 資料圖表：貼上 / 上傳 → 自動校正 → 選圖表 → 加入影片
import { h, uid, clone, put } from '../util.js';
import { field, select, btn, pickFile } from './parts.js';
import { parseText, parseXLSX, toTable, correct, toggleIssue, suggest, CHARTS } from '../data/table.js';
import { format, metric } from '../data/metrics.js';
import { drawFrame, sizeOf } from '../render/engine.js';

/** 明顯超出範圍的打擊率（例如 291、3.02）照原樣顯示，不補零 */
const disp = (v, fmt) => (fmt === 'avg' && Math.abs(v) > 2 ? String(v) : format(v, fmt));
const SAMPLE = '球員,全壘打,打擊率,上壘率,長打率,OPS\n林示範,5O,291,.402,.610,\n陳範例,49,.318,.421,.626,1.047\n王測試,44,3.02,.377,.571,.948\n張樣本,41,.264,.351,.533,.884';
export function dataPane(app) {
  const m = (app.mem.data ||= { raw: '', table: null, issues: [], kind: 'barh', x: 0, ys: [1], title: '', highlight: '', editing: null }), root = h('div', { class: 'stack' }), redraw = () => root.replaceWith(dataPane(app));
  const ingest = (rows, name) => {
    if (!rows.length) { app.toast('沒有讀到資料。第一列請放欄位名稱，例如：球員、全壘打。'); return; }
    const r = correct(toTable(rows), { db: app.db, season: app.season }); Object.assign(m, { table: r.table, issues: r.issues, sug: suggest(r.table), title: m.editing ? m.title : name || '' }); const s = m.sug[0]; if (!m.editing) Object.assign(m, { kind: s.kind, x: s.x, ys: s.ys, highlight: '' }); redraw();
  };
  const open = async (files) => { const f = files[0]; if (!f) return; try { const rows = /\.xlsx$/i.test(f.name) ? await parseXLSX(await f.arrayBuffer()) : parseText(await f.text()); m.raw = ''; ingest(rows, f.name.replace(/\.\w+$/, '')); } catch (e) { app.toast(e.message); } };

  if (!m.table) {
    const ta = h('textarea', { class: 'in big', 'aria-label': '資料', placeholder: '從 Excel 或 Google 試算表複製後貼上，也可以貼 CSV、Markdown 表格、JSON。\n\n球員,全壘打,打擊率\n大谷翔平,55,.282', value: m.raw, oninput: (e) => { m.raw = e.target.value; } });
    put(root, h('h2', {}, '把資料變成圖表'), ta, btn('校正並產生圖表', () => ingest(parseText(m.raw)), 'main wide'), h('div', { class: 'row' }, btn('上傳 Excel／CSV', async () => open(await pickFile('.xlsx,.csv,.tsv,.txt,.json,.md'))), btn('試試範例資料', () => { m.raw = SAMPLE; ingest(parseText(SAMPLE), '全壘打排行'); }, 'bare')), h('p', { class: 'hint' }, '會自動校正球員姓名、打錯的數字、漏掉的小數點，並用資料庫補上缺的欄位。每一筆修改都會列出來，可以改回去。'));
    root.addEventListener('dragover', (e) => e.preventDefault()); root.addEventListener('drop', (e) => { e.preventDefault(); open([...e.dataTransfer.files]); }); return root;
  }
  const t = m.table, colName = (i) => t.columns[i]?.label || '', nums = t.columns.map((c, i) => i).filter((i) => t.columns[i].type === 'number' && i !== m.x);
  const chart = () => ({ kind: m.kind, columns: clone(t.columns), rows: clone(t.rows), x: m.x, ys: m.kind === 'scatter' ? m.ys.slice(0, 2) : m.ys, sort: m.sort || 'desc', limit: 10, highlight: m.highlight });
  // 圖表預覽
  const { W, H } = sizeOf(app.project.ratio === '21:9' ? '16:9' : app.project.ratio, 540), cv = h('canvas', { width: W, height: H, role: 'img', 'aria-label': '圖表預覽', style: { width: '100%', 'max-height': '300px', 'object-fit': 'contain', display: 'block' } });
  let t0 = performance.now(), raf; const paint = () => { const s = Math.min(5, (performance.now() - t0) / 1000); drawFrame(cv.getContext('2d'), W, H, { ...app.project, scenes: [{ id: 'x', type: 'chart', dur: 5, title: m.title, chart: chart() }] }, s, app.env); if (s < 4.9) raf = requestAnimationFrame(paint); }; const replay = () => { cancelAnimationFrame(raf); t0 = performance.now(); paint(); }; app.cleanup = () => cancelAnimationFrame(raf);

  const todo = m.issues.filter((i) => i.level === 'suggest' && !i.applied).length, done = m.issues.filter((i) => i.applied).length;
  const show = (it, v) => { const c = t.columns[it.col]; return v == null || v === '' ? '空白' : typeof v === 'number' ? disp(v, c.fmt) : String(v); };
  // 同一欄、同一種提醒合併成一則，避免名單外的球員洗版
  const list = []; for (const it of m.issues) { const g = it.level === 'warn' && list.find((x) => x[0].level === 'warn' && x[0].col === it.col && x[0].reason === it.reason); if (g) g.push(it); else list.push([it]); }
  const fixes = list.map((g) => [g[0], g]).map(([it, g]) => h('div', { class: `fix ${it.level}${it.level !== 'warn' && !it.applied && it.level === 'fixed' ? ' off' : ''}` }, h('div', { class: 'hint' }, `第 ${g.map((x) => x.row + 1).join('、')} 列「${colName(it.col)}」`), h('div', { class: 'chg' }, it.level === 'warn' ? g.map((x) => show(x, x.before)).join('、') : [h('s', {}, show(it, it.before)), ' → ', show(it, it.after)]), h('div', {}, it.reason), it.level === 'warn' ? null : h('div', { class: 'row' }, it.options?.length > 1 ? select(it.after, it.options.map((o) => [o, o]), (v) => { toggleIssue(t, it, v); redraw(); }, { class: 'in' }) : null, btn(it.applied ? '改回原本的' : '套用', () => { toggleIssue(t, it); redraw(); }, 'small'))));
  const grid = h('div', { class: 'grid' }, h('table', {}, h('thead', {}, h('tr', {}, t.columns.map((c) => h('th', {}, c.label)), h('th', {}))), h('tbody', {}, t.rows.map((r, ri) => h('tr', {}, r.map((v, ci) => h('td', {}, h('input', { 'aria-label': `第 ${ri + 1} 列 ${colName(ci)}`, value: v == null ? '' : typeof v === 'number' ? disp(v, t.columns[ci].fmt).replace(/[,%]|^—$/g, '') : v, onchange: (e) => { const s = e.target.value.trim(); r[ci] = t.columns[ci].type === 'number' ? (s === '' || !Number.isFinite(Number(s)) ? null : Number(s)) : s; replay(); } }))), h('td', { class: 'x' }, h('button', { 'aria-label': `刪除第 ${ri + 1} 列`, onclick: () => { t.rows.splice(ri, 1); m.issues = m.issues.filter((i) => i.row !== ri).map((i) => ({ ...i, row: i.row > ri ? i.row - 1 : i.row })); redraw(); } }, '✕')))))));
  const pickKind = (k) => { const s = m.sug?.find((q) => q.kind === k); m.kind = k; if (s) { m.x = s.x; m.ys = s.ys; } redraw(); };
  put(root, h('div', { class: 'row' }, h('h2', { class: 'fill' }, m.editing ? '編輯圖表資料' : '資料圖表'), btn('換一份資料', () => { m.table = null; m.editing = null; redraw(); }, 'small bare')),
    m.issues.length ? h('details', { open: todo > 0 || list.length < 4 }, h('summary', {}, `自動校正：已修正 ${done} 處${todo ? `，${todo} 處要你決定` : ''}`), h('div', { class: 'list' }, fixes)) : m.editing ? null : h('p', { class: 'ok' }, '資料檢查完成，沒有發現問題。'),
    grid, cv,
    m.sug?.[0] ? h('p', { class: 'hint' }, `建議用「${CHARTS[m.sug[0].kind]}」：${m.sug[0].why}`) : null,
    h('div', { class: 'chips' }, Object.entries(CHARTS).map(([k, n]) => h('button', { class: 'btn small', 'aria-pressed': String(m.kind === k), onclick: () => pickKind(k) }, n))),
    field('圖表標題', h('input', { value: m.title, oninput: (e) => { m.title = e.target.value; paint(); } })),
    h('div', { class: 'two' }, field('項目名稱欄', select(m.x, t.columns.map((c, i) => [i, c.label]), (v) => { m.x = Number(v); m.ys = m.ys.filter((y) => y !== m.x); redraw(); })), field('強調', select(m.highlight, [['', '不強調'], ...[...new Set(t.rows.map((r) => String(r[m.x])))].map((n) => [n, n])], (v) => { m.highlight = v; replay(); }))),
    h('div', { class: 'stack tight' }, h('span', { class: 'hint' }, ['barh', 'share'].includes(m.kind) ? '要畫的數據（選一項）' : m.kind === 'scatter' ? '橫軸與縱軸（依點選順序，選兩項）' : '要畫的數據'), h('div', { class: 'chips' }, nums.map((i) => h('button', { class: 'btn small', 'aria-pressed': String(m.ys.includes(i)), onclick: () => { if (['barh', 'share'].includes(m.kind)) m.ys = [i]; else m.ys = m.ys.includes(i) ? m.ys.filter((y) => y !== i) : m.kind === 'scatter' ? [...m.ys, i].slice(-2) : [...m.ys, i].sort((a, b) => a - b); redraw(); } }, colName(i))))),
    m.kind === 'radar' ? h('p', { class: 'hint' }, '雷達圖每一軸會依聯盟常見範圍換算，越外圈代表表現越好。') : m.kind === 'bar' && new Set(m.ys.map((i) => t.columns[i].fmt)).size > 1 ? h('p', { class: 'err' }, '單位不同的數據（例如全壘打和打擊率）共用同一個刻度會失真，建議改用雷達圖或數據表。') : null,
    btn(m.editing ? '更新場景' : '加入影片', () => { if (!m.ys.length) { app.toast('請至少選一項數據'); return; } if (m.editing) { const s = app.project.scenes.find((q) => q.id === m.editing); if (s) { app.change(() => { s.chart = chart(); s.title = m.title; }); app.toast('圖表已更新'); m.editing = null; m.table = null; redraw(); return; } } app.addScene({ id: uid(), type: 'chart', dur: m.kind === 'race' ? 9 : 6, trans: 'panels', title: m.title, sub: '', caption: '', overlays: [], chart: chart() }); }, 'main wide'),
    t.columns.some((c) => c.role === 'player') && t.columns.some((c) => c.metric) ? h('div', { class: 'stack tight sect' }, h('h3', {}, '存進我的資料庫'), h('p', { class: 'hint' }, '存進去之後，文字生片和球員頁都能直接帶出這些數據。'), h('div', { class: 'row' }, t.columns.some((c) => c.role === 'season') ? null : field('球季', h('input', { type: 'number', value: app.season, style: { width: '96px' }, oninput: (e) => { app.season = Number(e.target.value) || app.season; } })), btn(`存入${t.group === 'pitching' ? '投球' : '打擊'}數據`, () => { try { const r = app.db.importTable(t, { season: app.season, group: t.group }); app.saveDb(); app.toast(`已存入 ${r.stats} 筆數據（新增 ${r.players} 位球員）`); } catch (e) { app.toast(e.message); } }))) : null);
  requestAnimationFrame(replay); return root;
}
export { metric };
