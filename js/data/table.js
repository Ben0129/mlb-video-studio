// 表格：讀取（CSV / Excel 貼上 / Markdown / JSON / xlsx）→ 辨識欄位 → 自動校正 → 建議圖表
import { findMetric, metric, format, parseIP } from './metrics.js';
import { findTeam } from './teams.js';

const ROLE = {
  player: ['球員', '姓名', '球員姓名', '選手', 'player', 'name', 'player name', 'last name, first name', 'fullname', 'name_en'],
  name_zh: ['中文名', '中文姓名', 'name_zh'], season: ['球季', '年度', '年份', '年', '賽季', 'season', 'year'], team: ['球隊', '隊伍', 'team', 'tm'],
  number: ['背號', 'number', 'no', '#'], position: ['守位', '位置', '守備位置', 'position', 'pos'], group: ['投打', '類別', 'group'], month: ['月份', '月', 'month'], date: ['日期', 'date'],
};
const nk = (s) => String(s ?? '').normalize('NFKC').trim();
const roleOf = (label) => Object.keys(ROLE).find((r) => ROLE[r].includes(nk(label).toLowerCase())) || null;
const NUMERIC = /^[-+]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?%?$/;
const isNum = (s) => { s = nk(s); return s !== '' && /\d/.test(s) && NUMERIC.test(s); };

function splitCSV(text, d) {
  const rows = [[]]; let cur = '', q = false;
  const push = () => { rows[rows.length - 1].push(cur); cur = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && cur === '') q = true;
    else if (c === d) push();
    else if (c === '\n') { push(); rows.push([]); }
    else if (c !== '\r') cur += c;
  }
  push();
  return rows;
}
/** 任何常見格式的文字 → 二維陣列 */
export function parseText(text) {
  const t = String(text || '').replace(/^\ufeff/, '').trim();
  if (!t) return [];
  if (/^[[{]/.test(t)) {
    try {
      let j = JSON.parse(t);
      if (!Array.isArray(j)) j = Object.values(j).find(Array.isArray) || [j];
      if (Array.isArray(j[0])) return j.map((r) => r.map(nk));
      const cols = [...new Set(j.flatMap((o) => Object.keys(o)))];
      return [cols, ...j.map((o) => cols.map((c) => nk(typeof o[c] === 'object' && o[c] ? JSON.stringify(o[c]) : o[c])))];
    } catch { /* 不是 JSON，當一般文字處理 */ }
  }
  const first = t.split('\n')[0];
  if (/^\s*\|.*\|\s*$/.test(first)) {
    return t.split('\n').filter((l) => l.includes('|') && !/^\s*\|?[\s:|-]+\|?\s*$/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map(nk));
  }
  const d = ['\t', ',', ';', '，'].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0];
  const rows = d[1] > 1 ? splitCSV(t, d[0]) : t.split('\n').map((l) => l.trim().split(/\s{2,}|\s+(?=[-+.]?\d)/));
  return rows.map((r) => r.map(nk)).filter((r) => r.some((c) => c !== ''));
}

/** 讀 .xlsx 的第一個工作表（瀏覽器內建解壓縮，不需要額外套件） */
export async function parseXLSX(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
  let e = buf.byteLength - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('這不是有效的 .xlsx 檔（舊版 .xls 請先另存成 .xlsx 或 CSV）');
  const files = {};
  for (let i = 0, p = dv.getUint32(e + 16, true); i < dv.getUint16(e + 10, true); i++) {
    const n = dv.getUint16(p + 28, true), name = dec.decode(u8.subarray(p + 46, p + 46 + n));
    files[name] = { method: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), off: dv.getUint32(p + 42, true) };
    p += 46 + n + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  const read = async (name) => {
    const f = files[name];
    if (!f) return null;
    const s = f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true), raw = u8.subarray(s, s + f.size);
    const text = f.method === 0 ? dec.decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    return new DOMParser().parseFromString(text, 'application/xml');
  };
  const ss = await read('xl/sharedStrings.xml');
  const strings = ss ? [...ss.getElementsByTagName('si')].map((si) => [...si.getElementsByTagName('t')].filter((t) => t.parentNode.nodeName !== 'rPh').map((t) => t.textContent).join('')) : [];
  const sheet = Object.keys(files).filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f)).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0])[0];
  const doc = sheet && await read(sheet);
  if (!doc) throw new Error('這個 Excel 檔裡沒有工作表');
  const rows = [];
  for (const r of doc.getElementsByTagName('row')) {
    const out = [];
    for (const c of r.getElementsByTagName('c')) {
      const ref = (c.getAttribute('r') || '').replace(/\d/g, '');
      const i = ref ? [...ref].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1 : out.length;
      const v = c.getElementsByTagName('v')[0]?.textContent ?? '', t = c.getAttribute('t');
      out[i] = nk(t === 's' ? strings[+v] : t === 'inlineStr' ? c.getElementsByTagName('t')[0]?.textContent : NUMERIC.test(v) && v.length > 10 ? String(Number(Number(v).toPrecision(12))) : v);
    }
    if (out.some((x) => x)) rows.push(Array.from(out, (x) => x ?? ''));
  }
  return rows;
}

/** 二維陣列 → 有欄位型別的表格 */
export function toTable(raw, { group } = {}) {
  if (!raw.length) return { columns: [], rows: [] };
  const width = Math.max(...raw.map((r) => r.length));
  const pad = raw.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ''));
  const head = pad[0];
  const known = head.filter((c) => roleOf(c) || findMetric(c)).length;
  const hasHead = known > 0 || (pad.length > 1 && head.filter(isNum).length === 0) || head.every((c, i) => i === 0 || /^(19|20)\d\d$/.test(c));
  const labels = hasHead ? head : head.map((_, i) => (i ? `數值 ${i}` : '項目'));
  const body = hasHead ? pad.slice(1) : pad;
  // 有「防禦率、局數」這類投手專屬欄位時，「三振」「保送」就當投手數據
  const metas = labels.map((l) => findMetric(l));
  const isPitch = group === 'pitching' || (!group && metas.some((m) => m?.group === 'pitching' && !['k', 'pbb'].includes(m.key)));
  const g = isPitch ? 'pitching' : 'hitting';
  const columns = labels.map((label, i) => {
    const role = roleOf(label), m = role ? null : findMetric(label, g);
    const cells = body.map((r) => r[i]).filter((c) => c !== '');
    const looksNum = cells.length > 0 && cells.filter((c) => isNum(c.replace(/[oO]/g, '0').replace(/[lI]/g, '1'))).length / cells.length >= 0.6;
    const type = m || (!role && looksNum) || role === 'season' ? 'number' : 'text';
    const pct = cells.length > 0 && cells.every((c) => c.endsWith('%')), rate = cells.length > 0 && cells.every((c) => /^[01]?\.\d{3}$/.test(c));
    return { label: label || `欄位 ${i + 1}`, type, role, metric: m?.key || null, fmt: m?.fmt || (role === 'season' ? 'year' : pct ? 'pct' : rate ? 'avg' : 'auto') };
  });
  return { columns, rows: body, group: g };
}

let iid = 0;
const issue = (o) => ({ id: ++iid, applied: false, ...o });

/**
 * 自動校正。不會默默改掉資料：每一筆更動都列在 issues，可逐筆復原。
 * level: fixed 已自動修正｜suggest 需要你決定｜warn 只提醒
 */
export function correct(table, { db, season } = {}) {
  const t = { ...table, columns: table.columns.map((c) => ({ ...c })), rows: table.rows.map((r) => [...r]) };
  const issues = [];
  const set = (row, col, after, reason, level = 'fixed', extra = {}) => {
    const it = issue({ row, col, before: t.rows[row][col], after, reason, level, ...extra });
    if (level === 'fixed') { t.rows[row][col] = after; it.applied = true; }
    issues.push(it);
  };

  t.columns.forEach((c, i) => {
    const m = metric(c.metric);
    t.rows.forEach((r, ri) => {
      const src = r[i];
      if (src === '' || src == null) { r[i] = c.type === 'number' ? null : ''; return; }
      if (c.type === 'text') {
        if (c.role === 'team') { const tm = findTeam(src); if (tm && tm.zh !== src && tm.abbr !== src) set(ri, i, tm.zh, '球隊名稱統一'); }
        return;
      }
      let s = nk(src), v;
      const fixed = s.replace(/[oO]/g, '0').replace(/[lI]/g, '1').replace(/,/g, '').replace(/%$/, '').replace(/^\+/, '');
      if (!isNum(fixed)) { issues.push(issue({ row: ri, col: i, before: src, after: null, reason: '這格不是數字，畫圖時會略過', level: 'warn' })); r[i] = null; return; }
      v = m?.fmt === 'ip' ? parseIP(fixed) : Number(fixed);
      const typo = /[oOlI]/.test(s);
      r[i] = v;
      if (typo) { r[i] = src; set(ri, i, v, '把字母 O / l 改回數字 0 / 1'); }
      if (!m) return;
      const [lo, hi] = m.ok;
      if (m.fmt === 'avg' && m.key !== 'ops' && m.key !== 'slg' && v > 1) {
        const f = s.endsWith('%') || v < 100 ? v / 100 : v / 1000;
        if (f <= 1 && (v >= 100 || s.endsWith('%'))) { r[i] = v; set(ri, i, Number(f.toFixed(3)), `${m.zh}應該是小數，${s} → ${format(f, 'avg')}`); return; }
        issues.push(issue({ row: ri, col: i, before: v, after: Number((v / 10).toFixed(3)), reason: `${m.zh}不可能大於 1，是不是少了小數點？`, level: v < 10 ? 'suggest' : 'warn' }));
        return;
      }
      if ((m.key === 'ops' || m.key === 'slg') && v >= 100 && v <= hi * 1000) { set(ri, i, v / 1000, `${m.zh}應該是小數，${s} → ${format(v / 1000, 'avg')}`); return; }
      if (m.fmt === 'pct' && v > 0 && v < 1 && !s.endsWith('%')) { set(ri, i, Number((v * 100).toFixed(2)), `${m.zh}換算成百分比`); return; }
      if (v < lo || v > hi) issues.push(issue({ row: ri, col: i, before: v, after: null, reason: `${m.zh} ${format(v, m.fmt)} 超出合理範圍（${lo}–${hi}），請確認`, level: 'warn' }));
    });
  });

  // 球員姓名
  const pi = t.columns.findIndex((c) => c.role === 'player');
  if (pi >= 0 && db) {
    t.rows.forEach((r, ri) => {
      const src = String(r[pi] ?? '').trim();
      if (!src) return;
      const res = db.resolve(src), zh = /[\u4e00-\u9fff]/.test(src);
      if (!res.player) { issues.push(issue({ row: ri, col: pi, before: src, after: null, reason: '名單裡沒有這個名字，會照原文顯示', level: 'warn' })); return; }
      const to = zh ? res.player.name_zh || res.player.name_en : res.player.name_en;
      if (to === src) return;
      set(ri, pi, to, res.sure ? '球員姓名校正' : '有幾位球員都很像，請選一位', res.sure ? 'fixed' : 'suggest', { options: res.options.map((o) => (zh ? o.name_zh || o.name_en : o.name_en)) });
    });
    const seen = new Map(), si = t.columns.findIndex((c) => ['season', 'month', 'date'].includes(c.role));
    t.rows.forEach((r, ri) => {
      const k = r[pi] + '|' + (si >= 0 ? r[si] : '');
      if (r[pi] && seen.has(k)) issues.push(issue({ row: ri, col: pi, before: r[pi], after: null, reason: `和第 ${seen.get(k) + 1} 列重複`, level: 'warn' }));
      else seen.set(k, ri);
    });
  }

  // 彼此矛盾的數據：OPS = 上壘率 + 長打率
  const ix = (k) => t.columns.findIndex((c) => c.metric === k);
  const [o, s, p, a] = ['obp', 'slg', 'ops', 'avg'].map(ix);
  t.rows.forEach((r, ri) => {
    if (o >= 0 && s >= 0 && p >= 0 && r[o] != null && r[s] != null) {
      const sum = Number((r[o] + r[s]).toFixed(3));
      if (r[p] == null) set(ri, p, sum, 'OPS = 上壘率 + 長打率，自動補上');
      else if (Math.abs(sum - r[p]) > 0.0025) set(ri, p, sum, `OPS 與上壘率 + 長打率不符（應為 ${format(sum, 'avg')}）`, 'suggest');
    }
    if (a >= 0 && o >= 0 && r[a] != null && r[o] != null && r[o] < r[a] - 0.03) issues.push(issue({ row: ri, col: o, before: r[o], after: null, reason: '上壘率比打擊率低很多，兩欄可能填反', level: 'warn' }));
  });

  // 和資料庫核對：空格補值、數字不同提出建議
  if (pi >= 0 && db && !db.empty) {
    const si = t.columns.findIndex((c) => c.role === 'season');
    t.rows.forEach((r, ri) => {
      const pl = db.resolve(r[pi]);
      if (!pl.sure || !pl.player?.id) return;
      const row = db.season(pl.player.id, si >= 0 ? r[si] : season, t.group);
      if (!row) return;
      t.columns.forEach((c, i) => {
        if (!c.metric || row[c.metric] == null) return;
        const v = Number(row[c.metric]), f = metric(c.metric).fmt;
        if (r[i] == null) set(ri, i, v, '由資料庫補上');
        else if (format(r[i], f) !== format(v, f)) set(ri, i, v, `資料庫記錄是 ${format(v, f)}`, 'suggest');
      });
    });
  }
  return { table: t, issues };
}

/** 套用或復原單筆校正 */
export function toggleIssue(table, it, value) {
  if (value !== undefined) it.after = value;
  it.applied = value !== undefined ? true : !it.applied;
  table.rows[it.row][it.col] = it.applied ? it.after : it.before;
}

export const CHARTS = {
  barh: '橫條排行', bar: '直條比較', line: '折線走勢', race: '動態排名賽', radar: '雷達圖', scatter: '散佈圖', share: '占比圖', zone: '九宮格熱區', table: '數據表',
};

/** 看資料長相推薦圖表，回傳由最適合到可用的清單與理由 */
export function suggest(table) {
  const { columns, rows } = table;
  const nums = columns.map((c, i) => [c, i]).filter(([c]) => c.type === 'number' && c.role !== 'season').map(([, i]) => i);
  const texts = columns.map((c, i) => [c, i]).filter(([c]) => c.type === 'text').map(([, i]) => i);
  const time = columns.findIndex((c) => ['season', 'month', 'date'].includes(c.role));
  const player = columns.findIndex((c) => c.role === 'player');
  const yearCols = nums.filter((i) => /^(19|20)\d\d$|^\d{1,2}月$/.test(columns[i].label));
  const x = player >= 0 ? player : texts[0] ?? (time >= 0 ? time : 0);
  const out = [];
  const add = (kind, why, m) => { if (!out.some((o) => o.kind === kind)) out.push({ kind, why, ...m }); };
  if (!nums.length || !rows.length) return [{ kind: 'table', why: '沒有數字欄位，直接列成表格', x, ys: columns.map((_, i) => i).filter((i) => i !== x) }];
  if (rows.length === 3 && nums.length === 3 && player < 0) add('zone', '3×3 的數字，像好球帶九宮格', { x, ys: nums });
  if (yearCols.length >= 3 && rows.length >= 2) { add('race', '多位球員 × 多個時間點，適合動態排名', { x, ys: yearCols }); add('line', '看每位球員的走勢', { x, ys: yearCols }); }
  const single = player < 0 || new Set(rows.map((r) => r[player])).size === 1;
  if (time >= 0 && rows.length >= 3 && single) add('line', '有時間欄位，看走勢最清楚', { x: time, ys: nums.slice(0, 1) });
  const total = rows.reduce((a, r) => a + (Number(r[nums[0]]) || 0), 0);
  if (nums.length === 1 && rows.length <= 8 && Math.abs(total - 100) < 1.5) add('share', '加起來剛好 100%，適合看占比', { x, ys: nums });
  const mets = nums.filter((i) => columns[i].metric);
  if (rows.length <= 3 && mets.length >= 4) add('radar', '少數球員 × 多項數據，看能力輪廓', { x, ys: mets.slice(0, 7) });
  if (nums.length === 2 && rows.length >= 6) add('scatter', '兩個數字欄位，看相關性', { x, ys: nums });
  add('barh', '比大小、做排行', { x, ys: nums.slice(0, 1) });
  // 只把同一種單位的欄位畫在同一個軸上（全壘打和打擊率不能共用刻度）
  add('bar', '項目少時的直條比較', { x, ys: nums.filter((i) => columns[i].fmt === columns[nums[0]].fmt).slice(0, 3) });
  if (nums.length >= 2 && rows.length >= 3) add('scatter', '兩項數據的分布', { x, ys: nums.slice(0, 2) });
  add('table', '完整列出數字', { x, ys: nums.slice(0, 6) });
  return out;
}
