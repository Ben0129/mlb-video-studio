// 資料庫查詢層：合併「資料來源」與「在瀏覽器匯入的資料」，提供搜尋、單季、逐年、排行
import { loadPlayers, loadStats } from './source.js';
import { matchPlayer, KNOWN, key, zhName, exactEnglish } from './names.js';
import { metric, readStat, METRICS, parseIP } from './metrics.js';
import { findTeam } from './teams.js';

const slug = (s) => key(s).replace(/ /g, '-') || String(s).trim();

export class Database {
  constructor(players = [], stats = [], local = { players: [], stats: [] }) {
    this.base = { players, stats };
    this.local = local;
    this.error = null;
    this.rebuild();
  }
  static async open(local) {
    const db = new Database([], [], local || { players: [], stats: [] });
    try {
      const [p, s] = await Promise.all([loadPlayers(), loadStats()]);
      if (!Array.isArray(p) || !Array.isArray(s)) throw new Error('資料格式不是陣列');
      db.base = { players: p, stats: s };
    } catch (e) { db.error = e.message; }
    db.rebuild();
    return db;
  }
  rebuild() {
    this.players = new Map();
    for (const p of [...this.base.players, ...this.local.players]) {
      const id = String(p.id ?? slug(p.name_en || p.name_zh));
      const q = { ...this.players.get(id), ...p, id }, zh = [q.name_zh, q.name_en].find((n) => /[\u4e00-\u9fff]/.test(n || ''));
      // 只有中文名時補上官方英文名，之後中英文都查得到同一個人
      if (zh && (!q.name_en || q.name_en === zh)) q.name_en = exactEnglish(zh) || zh;
      this.players.set(id, q);
    }
    this.stats = new Map();
    for (const r of [...this.base.stats, ...this.local.stats]) {
      const k = [r.player_id, r.season, r.group].join('|');
      this.stats.set(k, { ...this.stats.get(k), ...r, player_id: String(r.player_id), season: Number(r.season) });
    }
    this.rows = [...this.stats.values()];
    this.byName = new Map();
    this.same = new Map(); // 同名的不同球員（例如兩位 Max Muncy），搜尋時要讓使用者選
    for (const p of this.players.values()) for (const n of new Set([p.name_zh, p.name_en, ...(p.aliases || [])])) if (n) {
      if (!this.byName.has(n)) this.byName.set(n, p);
      this.same.set(n, [...(this.same.get(n) || []), p]);
    }
    this.byKey = new Map(this.rows.map((r) => [`${r.player_id}|${r.season}|${r.group}`, r]));
    this.memo = new Map();
    this.list = null;
  }
  get empty() { return this.players.size === 0; }
  get seasons() { return [...new Set(this.rows.map((r) => r.season))].sort((a, b) => b - a); }

  /** 有全聯盟資料、可以排名次的球季。partial 的球季只有部分球員，排出來會誤導 */
  get rankSeasons() { return [...new Set(this.rows.filter((r) => !r.partial).map((r) => r.season))].sort((a, b) => b - a); }

  /** 可比對的名單：資料庫球員優先，再加上內建的中英對照名單 */
  roster() {
    if (this.list) return this.list;
    const list = (this.list = []), seen = new Set();
    for (const p of this.players.values()) {
      for (const n of [p.name_en, p.name_zh, ...(p.aliases || [])].filter(Boolean)) list.push({ id: p.id, fullName: n, player: p, weight: 1 });
      seen.add(key(p.name_en || ''));
    }
    for (const n of KNOWN) if (!seen.has(key(n))) list.push({ id: null, fullName: n, player: null });
    return list;
  }
  /** 名字校正：回傳標準姓名、是否有把握、其他候選 */
  resolve(q) {
    const raw = String(q ?? '').trim();
    if (!this.memo.has(raw)) this.memo.set(raw, this.match(raw));
    return this.memo.get(raw);
  }
  match(raw) {
    const direct = this.byName.get(raw);
    if (direct) { const all = this.same.get(raw).map((p) => this.view(p)); return { player: all[0], sure: all.length === 1, options: all }; }
    const r = matchPlayer(raw, this.roster());
    const conv = (x) => (x.player ? this.view(x.player) : { id: null, name_en: x.fullName, name_zh: zhName(x.fullName) });
    const options = [], ids = new Set();
    for (const o of r.options.map(conv)) { const k = o.id || o.name_en; if (!ids.has(k)) { ids.add(k); options.push(o); } }
    // 同一位球員的中文名與英文名都很像時，不算「無法分辨」
    const sure = r.sure || (options.length === 1 && !!r.best);
    return { player: r.best ? conv(r.best) : null, sure, options };
  }
  /** 補上內建譯名；有同名的人時不補，免得兩個人都變成同一個中文名 */
  view(p) { return { ...p, name_zh: p.name_zh || (this.same.get(p.name_en)?.length > 1 ? '' : zhName(p.name_en || '')) }; }
  search(q, limit = 8) {
    if (!String(q).trim()) return [...this.players.values()].slice(0, limit).map((p) => this.view(p));
    return this.resolve(q).options.slice(0, limit);
  }

  season(id, season, group) {
    if (group) return this.byKey.get(`${id}|${Number(season)}|${group}`) || null;
    return this.rows.find((r) => r.player_id === String(id) && r.season === Number(season)) || null;
  }
  years(id, group) {
    return this.rows.filter((r) => r.player_id === String(id) && r.group === group).sort((a, b) => a.season - b.season);
  }
  groups(id) { return [...new Set(this.rows.filter((r) => r.player_id === String(id)).map((r) => r.group))]; }
  /** 排行。率值與「越低越好」的數據只排達規定打席／局數的球員（沒有 qualified 標記的匯入資料照排） */
  leaders(key, season, limit = 10) {
    const m = metric(key);
    if (!m) return [];
    const strict = m.low || ['avg', 'pct', 'd2'].includes(m.fmt);
    return this.rows
      .filter((r) => r.season === Number(season) && (m.group === 'both' || r.group === m.group) && !r.partial && !(strict && r.qualified === 0))
      .map((r) => ({ row: r, player: this.view(this.players.get(r.player_id) || { id: r.player_id, name_en: r.player_id }), value: readStat(r, key) }))
      .filter((x) => x.value != null)
      .sort((a, b) => (m.low ? a.value - b.value : b.value - a.value))
      .slice(0, limit);
  }

  /** 把校正後的表格寫進瀏覽器端資料庫。回傳新增的球員數與數據列數 */
  importTable(table, { season, group }) {
    const at = (role) => table.columns.findIndex((c) => c.role === role);
    const pi = at('player'), si = at('season'), ti = at('team'), ni = at('number'), oi = at('position'), zi = at('name_zh'), gi = at('group');
    if (pi < 0) throw new Error('找不到球員姓名欄位，標題請用「球員」或 player');
    let players = 0, stats = 0;
    const names = new Map(), P = new Map(this.local.players.map((p) => [String(p.id), p])), R = new Map(this.local.stats.map((r) => [`${r.player_id}|${r.season}|${r.group}`, r]));
    for (const row of table.rows) {
      const name = String(row[pi] ?? '').trim();
      if (!name) continue;
      // 同一張表可能混用「Judge」和「賈吉」，先統一成英文名再找人
      const chinese = /[\u4e00-\u9fff]/.test(name), en = (chinese && exactEnglish(name)) || name;
      const hit = names.get(en) || this.byName.get(name) || this.byName.get(en);
      const id = hit?.id || slug(en);
      const p = { ...(hit || { id, name_en: en }) };
      if (!p.name_zh && (zi >= 0 || chinese || zhName(name))) p.name_zh = (zi >= 0 && row[zi]) || (chinese ? name : zhName(name));
      if (ti >= 0 && row[ti]) p.team = findTeam(row[ti])?.abbr || String(row[ti]);
      if (ni >= 0 && row[ni] != null && row[ni] !== '') p.number = String(row[ni]);
      if (oi >= 0 && row[oi]) p.position = String(row[oi]);
      if (!hit) players++;
      P.set(id, p);
      names.set(en, p);
      const g = gi >= 0 && /投|pitch/i.test(row[gi]) ? 'pitching' : gi >= 0 && row[gi] ? 'hitting' : group;
      const rec = { player_id: id, season: Number(si >= 0 && row[si] ? row[si] : season), group: g };
      if (p.team) rec.team = p.team;
      table.columns.forEach((c, i) => { if (c.metric && row[i] != null && row[i] !== '') rec[c.metric] = Number(row[i]); });
      R.set(`${id}|${rec.season}|${g}`, rec);
      stats++;
    }
    this.local = { players: [...P.values()], stats: [...R.values()] };
    this.rebuild();
    return { players, stats };
  }
  clearLocal() { this.local = { players: [], stats: [] }; this.rebuild(); }
  /** 匯出成可直接放進 repo data/ 的檔案內容 */
  export() { return { players: [...this.players.values()], stats: this.rows }; }
}

export function templateCSV(group = 'hitting') {
  const cols = METRICS.filter((m) => m.group === group || m.group === 'both').filter((m) => !['iso', 'bbpct', 'kpct', 'kbb', 'k9', 'bb9'].includes(m.key));
  return '\ufeff' + ['球員', '中文名', '球季', '球隊', '背號', '守位', ...cols.map((m) => m.zh)].join(',') + '\n';
}
export { parseIP };
