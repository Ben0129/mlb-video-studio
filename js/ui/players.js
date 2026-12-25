// 球員：搜尋（自動校正名字）、帶出數據、加入影片；以及資料庫管理
import { h, download, uid, put } from '../util.js';
import { field, select, btn } from './parts.js';
import { METRICS, metric, readStat, format } from '../data/metrics.js';
import { templateCSV } from '../data/db.js';
import { findTeam } from '../data/teams.js';
import { fromChinese, key } from '../data/names.js';

const nm = (p) => p.name_zh || p.name_en, HIT = ['hr', 'avg', 'obp', 'slg', 'ops', 'rbi', 'h', 'r', 'sb', 'bb', 'so', 'iso', 'war', 'wrcplus', 'ev', 'barrel'], PIT = ['era', 'w', 'l', 'ip', 'k', 'whip', 'sv', 'hld', 'k9', 'bb9', 'kbb', 'oba', 'war', 'velo'];
const card = (p) => ({ name_zh: p.name_zh || '', name_en: p.name_en || '', number: p.number || '', team: p.team || '', position: p.position || '', photo: p.photo || '' });

export function playersPane(app) {
  const m = (app.mem.pl ||= { q: '', pick: null, vs: null, group: null, sel: null, lead: 'hr' }), db = app.db, root = h('div', { class: 'stack' }), redraw = () => root.replaceWith(playersPane(app));
  const results = h('div', { class: 'list' }), detail = h('div', { class: 'stack' });
  const search = () => {
    const q = m.q.trim(), list = db.search(q); results.replaceChildren(); if (!q && !list.length) return;
    if (!list.length) { put(results, h('p', { class: 'hint' }, `找不到「${q}」。換個寫法試試，中文、英文、只打姓都可以。`)); return; }
    const r = q ? db.resolve(q) : null, best = r?.player; if (r?.sure && best && ![best.name_zh, best.name_en].includes(q)) put(results, h('p', { class: 'ok' }, `「${q}」→ ${nm(best)}${best.name_zh && best.name_en && best.name_zh !== best.name_en ? `（${best.name_en}）` : ''}`));
    for (const p of list) put(results, h('button', { class: 'who', 'aria-pressed': String(m.pick && (m.pick.id || m.pick.name_en) === (p.id || p.name_en)), onclick: () => { m.pick = p; m.sel = null; m.group = null; redraw(); } }, h('span', {}, nm(p), h('small', {}, [p.name_zh && p.name_en !== p.name_zh ? p.name_en : '', findTeam(p.team)?.zh || p.team, p.position].filter(Boolean).join('・'))), h('small', {}, p.id && db.groups(p.id).length ? '有數據' : '尚無數據')));
  };
  put(root, h('h2', {}, '找球員'), h('input', { class: 'in', type: 'search', placeholder: '大谷、shohei otani、A. Judge…', 'aria-label': '搜尋球員', value: m.q, oninput: (e) => { m.q = e.target.value; search(); } }), results, detail); search();

  if (m.pick) {
    const p = m.pick, groups = p.id ? db.groups(p.id) : []; m.group = groups.includes(m.group) ? m.group : groups[0] || 'hitting'; const years = p.id ? db.years(p.id, m.group).map((r) => r.season) : [], yr = years.includes(app.season) ? app.season : years.at(-1), row = yr && db.season(p.id, yr, m.group), keys = (m.group === 'pitching' ? PIT : HIT).filter((k) => row && readStat(row, k) != null);
    put(detail, h('div', { class: 'row sect' }, h('h2', { class: 'fill' }, nm(p)), btn('關閉', () => { m.pick = null; redraw(); }, 'small bare')));
    if (!row) put(detail, h('p', {}, '資料庫還沒有這位球員的數據。匯入後，這裡會自動帶出打擊或投球成績。'), h('div', { class: 'row' }, btn('去匯入資料', () => app.go('data'), 'main'), btn('先加一張空白球員卡', () => app.addScene({ id: uid(), type: 'player', dur: 5, trans: 'slide', title: '', sub: '', caption: '', overlays: [], player: card(p), stats: [{ label: '全壘打', fmt: 'int', value: 0 }, { label: '打擊率', fmt: 'avg', value: 0 }] }))));
    else {
      m.sel ||= new Set(keys.slice(0, 6)); const chosen = () => keys.filter((k) => m.sel.has(k)), mk = (o) => app.addScene({ id: uid(), trans: 'slide', title: '', sub: '', caption: '', overlays: [], ...o }, true, true);
      put(detail, h('div', { class: 'two' }, field('球季', select(yr, years.slice().reverse().map((y) => [y, y]), (v) => { app.season = Number(v); redraw(); })), groups.length > 1 ? field('類別', select(m.group, [['hitting', '打擊'], ['pitching', '投球']], (v) => { m.group = v; m.sel = null; redraw(); })) : null),
        h('p', { class: 'hint' }, '點選要放進影片的數據'), h('div', { class: 'chips' }, keys.map((k) => h('button', { class: 'btn small', 'aria-pressed': String(m.sel.has(k)), onclick: (e) => { m.sel.has(k) ? m.sel.delete(k) : m.sel.add(k); e.currentTarget.setAttribute('aria-pressed', String(m.sel.has(k))); } }, `${metric(k).zh} ${format(readStat(row, k), metric(k).fmt)}`))),
        btn('加入球員卡', () => mk({ type: 'player', dur: 5, sub: `${yr} 球季`, player: card(p), stats: chosen().slice(0, 8).map((k) => ({ label: metric(k).zh, fmt: metric(k).fmt, value: readStat(row, k) })) }), 'main wide'),
        years.length > 1 ? btn(`加入逐年走勢（${metric(chosen()[0] || keys[0]).zh}）`, () => { const k = chosen()[0] || keys[0], mm = metric(k); mk({ type: 'chart', dur: 6, title: `${nm(p)} 逐年${mm.zh}`, chart: { kind: 'line', x: 0, ys: [1], sort: 'none', limit: 20, highlight: '', columns: [{ label: '球季', type: 'text', role: 'season' }, { label: mm.zh, type: 'number', metric: k, fmt: mm.fmt }], rows: years.map((y) => [String(y), readStat(db.season(p.id, y, m.group), k)]) } }); }, 'wide') : null);
      if (m.vs && m.vs.id !== p.id && db.season(m.vs.id, yr, m.group)) { const q = m.vs, r2 = db.season(q.id, yr, m.group); put(detail, btn(`加入對決：${nm(q)} vs ${nm(p)}`, () => mk({ type: 'compare', dur: 6, sub: '', players: [card(q), card(p)], items: chosen().slice(0, 7).map((k) => ({ label: metric(k).zh, fmt: metric(k).fmt, low: !!metric(k).low, a: readStat(r2, k), b: readStat(row, k) })) }), 'wide')); }
      put(detail, btn(m.vs?.id === p.id ? '已設為對決對象，再選另一位球員' : '設為對決對象', () => { m.vs = p; redraw(); }, 'wide'));
    }
  }
  if (db.rankSeasons.length) {
    const seasons = db.rankSeasons, yr = seasons.includes(app.season) ? app.season : seasons[0], keys = METRICS.filter((x) => db.leaders(x.key, yr, 1).length); if (!keys.some((k) => k.key === m.lead)) m.lead = keys[0]?.key; const mm = metric(m.lead), top = mm ? db.leaders(m.lead, yr, 10) : [];
    if (mm) put(root, h('div', { class: 'stack sect' }, h('h2', {}, '排行榜'), h('div', { class: 'two' }, field('數據', select(m.lead, keys.map((k) => [k.key, k.zh]), (v) => { m.lead = v; redraw(); })), field('球季', select(yr, seasons.map((s) => [s, s]), (v) => { app.season = Number(v); redraw(); }))), h('div', { class: 'list' }, top.slice(0, 5).map((x, i) => h('div', { class: 'row' }, h('span', { class: 'fill' }, `${i + 1}. ${nm(x.player)}`), h('b', { class: 'time' }, format(x.value, mm.fmt))))), db.rows.some((r) => r.qualified === 0) && (mm.low || ['avg', 'pct', 'd2'].includes(mm.fmt)) ? h('p', { class: 'hint' }, '只排達規定打席或規定局數的球員') : null, btn(`加入前 ${top.length} 名排行圖`, () => app.addScene({ id: uid(), type: 'chart', dur: 6, trans: 'panels', title: `${yr} ${mm.zh}排行榜`, sub: '', caption: '', overlays: [], chart: { kind: 'barh', x: 0, ys: [1], sort: 'desc', limit: 10, highlight: '', columns: [{ label: '球員', type: 'text', role: 'player' }, { label: mm.zh, type: 'number', metric: mm.key, fmt: mm.fmt }], rows: top.map((x) => [nm(x.player), x.value]) } }, true, true), 'wide')));
  }
  const saveJSON = (name, data) => download(new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }), name);
  put(root, h('div', { class: 'stack sect' }, h('h2', {}, '我的資料庫'), h('div', { class: 'count' }, h('div', {}, h('b', {}, db.players.size), '位球員'), h('div', {}, h('b', {}, db.rows.length), '筆球季數據'), h('div', {}, h('b', {}, db.seasons.length), '個球季')),
    db.error ? h('p', { class: 'err' }, `讀取資料來源時發生問題：${db.error}`) : null, db.empty ? h('p', {}, '資料庫目前是空的。可以先匯入 Excel 或 CSV；之後要接自己的資料庫，照 docs/database.md 改一個檔案就好。') : null,
    h('div', { class: 'row' }, btn('匯入資料', () => app.go('data'), db.empty ? 'main' : ''), btn('打擊範本', () => download(new Blob([templateCSV('hitting')], { type: 'text/csv' }), '打擊數據範本.csv')), btn('投球範本', () => download(new Blob([templateCSV('pitching')], { type: 'text/csv' }), '投球數據範本.csv'))),
    db.empty ? null : h('details', {}, h('summary', {}, '備份與清除'), h('div', { class: 'stack tight' }, h('p', { class: 'hint' }, '匯入的資料存在這個瀏覽器。下載兩個檔案放進 repo 的 data 資料夾，其他人打開網站也看得到。'), h('div', { class: 'row' }, btn('下載 players.json', () => saveJSON('players.json', db.export().players), 'small'), btn('下載 stats.json', () => saveJSON('stats.json', db.export().stats), 'small')), btn('清除這個瀏覽器匯入的資料', () => { const old = db.local; db.clearLocal(); app.saveDb(); m.pick = null; redraw(); app.toast('已清除匯入的資料', ['復原', () => { db.local = old; db.rebuild(); app.saveDb(); app.redrawPane(); }]); }, 'small')))));
  return root;
}
export { fromChinese, key };
