// 文字 → 分鏡 → 場景。核心原則：AI 只負責敘事與版面，
// 數字只能來自「你寫的文字」或「你的資料庫」；兩邊都找不到的數字會標記出來請你確認
import { arabic } from './numbers.js';
import { uid, clamp } from '../util.js';
import { METRICS, metric, findMetric, readStat, format } from '../data/metrics.js';
import { mentionsIn, zhName } from '../data/names.js';
import { ASSETS, asset, defaultsOf } from '../render/assets.js';
import { SCENES, TRANSITIONS, RATIOS } from '../render/engine.js';
import { MIXES } from '../render/mixes.js';
import { THEMES } from '../render/theme.js';
import { CHARTS } from '../data/table.js';

const S = { type: 'string' }, N = { type: 'number' }, arr = (items) => ({ type: 'array', items }), en = (v) => ({ type: 'string', enum: v });
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const NONE = 'none', FG = ASSETS.filter((a) => !a.back).map((a) => a.id), BG = ASSETS.filter((a) => a.back).map((a) => a.id);

export const SCHEMA = obj({
  title: S, theme: en(Object.keys(THEMES)), ratio: en(Object.keys(RATIOS)),
  scenes: arr(obj({
    type: en(Object.keys(SCENES)), dur: N, trans: en(Object.keys(TRANSITIONS)), title: S, sub: S, body: S, caption: S,
    bg: en([NONE, ...BG]), asset: en([NONE, ...FG]), asset_text: S, asset_value: S,
    players: arr(S), metrics: arr(en(METRICS.map((m) => m.key))), season: { type: 'integer' }, data_from: en([NONE, 'text', 'db_season', 'db_years', 'db_leaders']),
    chart: en([NONE, ...Object.keys(CHARTS)]), highlight: S,
    facts: arr(obj({ name: S, metric: S, value: N, unit: S })),
    shapes: arr(obj({ shape: en(['ball', 'circle', 'rect', 'line', 'arrow', 'arc', 'text']), x: N, y: N, x2: N, y2: N, size: N, color: en(['ink', 'sub', 'accent', 'muted', 'blue', 'red']), text: S, at: N })),
    overlays: arr(obj({ asset: en(FG), text: S, start: N })),
  })),
});

export function buildPrompt(text, { db, ratio, theme, length = 30, season }) {
  const names = [...db.players.values()].slice(0, 300).map((p) => p.name_zh || p.name_en).join('、');
  const system = `你是棒球影片導演，把使用者的文字改編成一支約 ${length} 秒的繁體中文資料影片分鏡（台灣棒球用語）。輸出會直接交給程式繪製成影片。

# 數字規則（最重要）
- 只能使用「使用者文字中出現的數字」或「向資料庫查詢」。不要憑記憶補任何數據、排名、紀錄或日期。
- 使用者文字裡的數據 → data_from 用 "text"，逐筆抄進 facts。打擊率寫成 0.331、百分比 28.5% 寫成 28.5。
- 使用者沒給數字 → 用 db_season（單季）、db_years（逐年）、db_leaders（排行榜）讓程式去查，facts 留空，標題與字幕也不要寫出數字。
- 資料庫目前有的球季：${db.seasons.join('、') || '無（資料庫是空的，請不要使用 db_*）'}${names ? `；球員：${names}` : ''}
- db_leaders 只能用這些球季：${db.rankSeasons.join('、') || '無'}

# 場景 type
- title 開場標題（title 不超過 14 字，用 *星號* 圈出一個重點詞）
- player 單一球員數據卡（players 1 位，metrics 或 facts 最多 6 項）
- compare 兩位球員對決（players 恰好 2 位；facts 的 name 要和 players 相同）
- stat 一個關鍵數字（facts 1 筆；title 說明這是什麼，body 說明為何重要）
- chart 圖表（facts 至少 3 筆，name 是橫軸或項目名稱，metric 是數據名稱）。barh 排行、line 走勢、race 多人多年動態排名、radar 能力輪廓、share 占比、bar 少量比較
- motion 用內建動畫演出一個動作（asset 必填），title 是配合的一句話
- sketch 自己用 shapes 畫示意圖，說明內建動畫沒有的概念（例如守備布陣、球路差異）。座標 0–100，左上為原點；at 是出現秒數；arc 會往上拱
- text 重點金句（body，用 *星號* 強調）
- outro 片尾

# 動畫素材 asset
${ASSETS.map((a) => `${a.id}：${a.name}${a.back ? '（只能當 bg）' : ''}${a.params ? '，可填 ' + Object.entries(a.params).filter(([k]) => k === 'text' || k === 'value').map(([k, v]) => `asset_${k}=${v[0]}`).join('、') : ''}`).join('\n')}

# 數據代碼 metrics
${METRICS.map((m) => `${m.key}=${m.zh}`).join('、')}

# 轉場 trans
- 一般段落用 cut、slide 或 dip。下面的特殊轉場整支影片最多用 2 次，只放在換主題或公布重點之前：
${Object.entries(MIXES).map(([k, m]) => `- ${k}：${m.use}`).join('\n')}

# 節奏
- 4 到 9 個場景。title、motion、stat 約 3–4 秒；chart、compare、player 約 5–7 秒；race 約 8 秒。前 3 秒要有鉤子。
- caption 是畫面下方的字幕旁白，每個場景一到兩句口語短句，要在場景秒數內讀得完（每秒約 5 個字）。
- 相鄰場景類型不要重複，至少用一個 motion 或 sketch。
- 用不到的欄位：文字填 ""、數字填 0、陣列填 []、選項填 "none"。season 沒指定就填 ${season}。`;
  return { system, user: `畫面比例：${ratio}\n風格：${theme}\n\n${text}`, schema: SCHEMA };
}
/** 給沒有 API 金鑰的人：一段可直接貼到任何聊天 AI 的完整指令 */
export const promptForChat = (p) => `${p.system}\n\n# 輸出格式\n只輸出一個 JSON 物件（可放在程式碼區塊），欄位必須符合這份 JSON Schema：\n${JSON.stringify(p.schema)}\n\n# 使用者文字\n${p.user}`;

export function parseStoryboard(raw) {
  const s = String(raw || ''), a = s.indexOf('{'), z = s.lastIndexOf('}'); if (a < 0 || z < a) throw new Error('回覆裡找不到分鏡內容。請把 AI 的完整回覆貼進來。');
  let j; try { j = JSON.parse(s.slice(a, z + 1)); } catch { throw new Error('分鏡格式不完整，可能被截斷了。請讓 AI 重新輸出一次。'); }
  if (!Array.isArray(j.scenes) || !j.scenes.length) throw new Error('分鏡裡沒有任何場景，請再試一次。'); return j;
}

const numbersIn = (s) => (String(s || '').normalize('NFKC').replace(/(\d),(?=\d{3})/g, '$1').match(/\d*\.?\d+/g) || []).map(Number);
const same = (a, b) => Math.abs(a - b) < 1e-6 || Math.abs(a - b * 1000) < 1e-6 || Math.abs(a * 1000 - b) < 1e-6 || Math.abs(a - b / 100) < 1e-6 || Math.abs(a - b * 100) < 1e-6;

/** 把分鏡轉成可編輯的場景，並檢查每個數字的出處 */
export function buildScenes(plan, { db, text = '', season }) {
  const known = numbersIn(`${text} ${arabic(text)}`), who = (n) => { const r = db.resolve(n), p = r.player && (r.sure || r.player.id) ? r.player : null; return p ? { ...p } : { id: null, name_en: '', name_zh: String(n) }; };
  const disp = (p) => p.name_zh || p.name_en, pick = (v, set, d) => (v in set ? v : d);
  return plan.scenes.slice(0, 20).map((q, qi) => {
    const flags = [], ok = [...known], yr = Number(q.season) || season, players = (q.players || []).filter(Boolean).map(who), facts = (q.facts || []).filter((f) => f && Number.isFinite(Number(f.value))).map((f) => ({ ...f, value: Number(f.value), m: findMetric(f.metric) }));
    for (const f of facts) if (!known.some((n) => same(n, f.value))) flags.push(`「${f.name || ''} ${f.metric || ''} ${f.value}」不在你的文字裡，請確認`);
    const s = { id: uid(), type: pick(q.type, SCENES, 'text'), dur: clamp(Number(q.dur) || 4, 1.5, 15), trans: qi ? pick(q.trans, TRANSITIONS, 'cut') : 'cut', title: q.title || '', sub: q.sub || '', body: q.body || '', caption: q.caption || '', overlays: [], flags };
    if (asset(q.bg)?.back) s.bg = q.bg;
    const a = asset(q.asset); if (a && !a.back) { s.asset = q.asset; s.v = defaultsOf(a); if (q.asset_text) s.v.text = q.asset_text; if (q.asset_value) s.v.value = q.asset_value; else if ('value' in s.v && a.id === 'radar-gun') s.v.value = ''; if (s.v.value) for (const n of numbersIn(s.v.value)) if (!known.some((k) => same(k, n))) { flags.push(`動畫上的數字 ${n} 不在你的文字裡，請確認`); } }
    for (const o of (q.overlays || []).slice(0, 4)) { const as = asset(o.asset); if (as && !as.back) s.overlays.push({ id: uid('o'), asset: o.asset, x: as.pos?.[0] ?? 0.78, y: as.pos?.[1] ?? 0.3, scale: 1, start: clamp(Number(o.start) || 0, 0, s.dur - 0.5), dur: Math.min(as.dur, s.dur), v: { ...defaultsOf(as), ...(o.text ? { text: o.text } : {}) } }); }

    const group = metric(q.metrics?.[0])?.group === 'pitching' ? 'pitching' : 'hitting', mets = (q.metrics || []).map(metric).filter(Boolean);
    const cell = (p, m) => { const f = facts.find((x) => (x.m?.key === m.key || x.metric === m.zh) && (!x.name || db.resolve(x.name).player?.name_en === p.name_en && p.name_en || x.name === disp(p))); if (f) return f.value; const row = p.id && (db.season(p.id, yr, m.group === 'both' ? undefined : m.group)), v = row ? readStat(row, m.key) : null; if (v != null) ok.push(v, Number(format(v, m.fmt).replace(/[,%]/g, ''))); return v; };
    const metList = (p) => { const own = [...new Map(facts.filter((f) => f.m).map((f) => [f.m.key, f.m])).values()]; return own.length ? own : mets; };

    if (s.type === 'player') { s.player = players[0] || { name_zh: q.title || '球員' }; s.stats = metList().slice(0, 8).map((m) => ({ label: m.zh, fmt: m.fmt, value: cell(s.player, m) })).filter((x) => x.value != null); facts.filter((f) => !f.m).slice(0, 4).forEach((f) => s.stats.push({ label: f.metric || f.name, fmt: f.unit === '%' ? 'pct' : 'auto', value: f.value })); if (!s.stats.length) flags.push(`資料庫沒有 ${disp(s.player)} ${yr} 年的數據`); }
    if (s.type === 'compare') { s.players = [players[0] || { name_zh: '球員 A' }, players[1] || { name_zh: '球員 B' }]; s.items = metList().slice(0, 8).map((m) => ({ label: m.zh, fmt: m.fmt, low: !!m.low, a: cell(s.players[0], m), b: cell(s.players[1], m) })).filter((x) => x.a != null || x.b != null); if (!s.items.length || s.items.some((x) => x.a == null || x.b == null)) flags.push('有些比較數據在文字與資料庫裡都找不到'); }
    if (s.type === 'stat') {
      const f = facts[0], m = f?.m || mets[0]; if (f) { s.value = f.value; s.fmt = f.m?.fmt || (f.unit === '%' ? 'pct' : 'auto'); s.unit = f.unit === '%' ? '' : f.unit || ''; }
      else if (m && players[0]) { s.value = cell(players[0], m); s.fmt = m.fmt; } if (s.value == null) { s.value = ''; flags.push('還沒有數字，請在右側填入'); } if (!s.title) s.title = [players[0] && disp(players[0]), m?.zh].filter(Boolean).join(' ');
    }
    if (s.type === 'chart') {
      const kind = q.chart in CHARTS ? q.chart : 'barh'; let cols = [], rows = [];
      if (facts.length) {
        const heads = [...new Set(facts.map((f) => f.m?.zh || f.metric || '數值'))], names = [...new Set(facts.map((f) => f.name))];
        cols = [{ label: '項目', type: 'text' }, ...heads.map((hd) => { const m = findMetric(hd), f = facts.find((x) => (x.m?.zh || x.metric || '數值') === hd); return { label: hd, type: 'number', metric: m?.key || null, fmt: m?.fmt || (f.unit === '%' ? 'pct' : /^\d{4}$/.test(hd) ? 'auto' : 'auto') }; })];
        rows = names.map((n) => [n, ...heads.map((hd) => facts.find((f) => f.name === n && (f.m?.zh || f.metric || '數值') === hd)?.value ?? null)]);
      } else if (q.data_from === 'db_leaders' && mets[0]) { const L = db.leaders(mets[0].key, yr, 8); cols = [{ label: '球員', type: 'text', role: 'player' }, { label: mets[0].zh, type: 'number', metric: mets[0].key, fmt: mets[0].fmt }]; rows = L.map((x) => [disp(x.player), x.value]); }
      else if (q.data_from === 'db_years' && mets[0]) {
        const P = players.filter((p) => p.id), ys = [...new Set(P.flatMap((p) => db.years(p.id, group).map((r) => r.season)))].sort();
        if (P.length > 1) { cols = [{ label: '球員', type: 'text' }, ...ys.map((y) => ({ label: String(y), type: 'number', fmt: mets[0].fmt }))]; rows = P.map((p) => [disp(p), ...ys.map((y) => readStat(db.season(p.id, y, group), mets[0].key))]); }
        else if (P[0]) { cols = [{ label: '球季', type: 'text', role: 'season' }, ...mets.slice(0, 1).map((m) => ({ label: m.zh, type: 'number', metric: m.key, fmt: m.fmt }))]; rows = ys.map((y) => [String(y), readStat(db.season(P[0].id, y, group), mets[0].key)]); }
      } else if (players.length && mets.length) { cols = [{ label: '球員', type: 'text' }, ...mets.map((m) => ({ label: m.zh, type: 'number', metric: m.key, fmt: m.fmt }))]; rows = players.map((p) => [disp(p), ...mets.map((m) => cell(p, m))]).filter((r) => r.slice(1).some((v) => v != null)); }
      rows.flat().forEach((v) => typeof v === 'number' && ok.push(v)); if (!rows.length) flags.push('文字與資料庫裡都沒有這張圖需要的數據');
      const hp = q.highlight && db.resolve(q.highlight).player, hl = rows.map((r) => r[0]).find((n) => n === q.highlight || (hp && n === disp(hp)));
      s.chart = { kind, columns: cols, rows, x: 0, ys: cols.map((_, i) => i).slice(1), highlight: hl || '', sort: 'desc', limit: 10 };
    }
    if (s.type === 'motion' && !s.asset) { s.asset = 'ball-spin'; s.v = {}; }
    if (s.type === 'sketch') { s.shapes = (q.shapes || []).slice(0, 40); if (!s.shapes.length) { s.type = 'text'; s.body = s.body || s.title; s.title = ''; } }
    if (s.type === 'text' && !s.body) { s.body = s.title || s.caption; s.title = ''; }
    const seen = new Set(); for (const fld of ['title', 'sub', 'body', 'caption']) for (const n of numbersIn(s[fld])) if (n >= 10 || !Number.isInteger(n)) { if (n === yr && String(text).includes(String(yr)) === false) continue; if (!ok.some((k) => same(k, n)) && !seen.has(n)) { seen.add(n); flags.push(`文字中的 ${n} 找不到出處，請確認`); } }
    return s;
  });
}

// ── 不用 AI 的內建規則 ────────────────────────────────
const CUES = [[/全壘打|開轟|轟|紅不讓|homer|英尺|呎/i, 'homerun-arc'], [/三振|K功|奪三振/i, 'strikeout-k'], [/盜壘|跑壘|得分|繞壘/, 'bases'], [/球速|初速|英里|mph/i, 'radar-gun'], [/變化球|滑球|曲球|指叉|速球|先發|投球|投手/, 'pitch-tunnel'], [/打擊|安打|揮棒|打者/, 'bat-swing'], [/冠軍|MVP|賽揚|獎|世界大賽/i, 'trophy'], [/連續|火燙|手感/, 'flame'], [/比分|比數|\d+\s*[比:：]\s*\d+/, 'flip-board']];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORDS = METRICS.flatMap((m) => [m.zh, ...m.alias.filter((a) => a.length > 1 || /[\u4e00-\u9fff]/.test(a)), ...(m.key.length > 2 ? [m.key] : [])].map((w) => [w, m])).filter(([w]) => !/^(年|月)$/.test(w)).sort((a, b) => b[0].length - a[0].length);
const WRE = WORDS.map(([w]) => esc(w)).join('|'), NUM = '((?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?|\\.\\d+)\\s*(%)?';
/** 從一句話抓出「誰、哪項數據、多少」 */
export function extractFacts(line, last = '', people = []) {
  const s = arabic(line.normalize('NFKC')), out = [], taken = [];
  const free = (a, z) => !taken.some(([x, y]) => a < y && z > x), pitch = /投手|防禦率|ERA|WHIP|局|先發|勝投/i.test(s);
  const men = mentionsIn(s, people).map((n) => { const p = people.find((q) => (q.name_en || q.name_zh) === n), zh = [zhName(n), p?.name_zh, n, n.split(' ').pop(), ...(p?.aliases || [])].filter(Boolean).map((k) => s.toLowerCase().indexOf(k.toLowerCase())).filter((i) => i >= 0); return [n, zh.length ? Math.min(...zh) : 0]; }).sort((a, b) => a[1] - b[1]);
  const whoAt = (i) => men.filter(([, p]) => p <= i).at(-1)?.[0] || men[0]?.[0] || last;
  const push = (w, v, pct, i, z) => { const m = findMetric(w, pitch ? 'pitching' : 'hitting'); let x = Number(v.replace(/,/g, '')); if (!m || !Number.isFinite(x) || !free(i, z)) return; if (m.fmt === 'avg' && x >= 100) x /= 1000; if (x < m.ok[0] || x > m.ok[1]) return; taken.push([i, z]); out.push({ name: whoAt(i), metric: m.zh, value: x, unit: pct ? '%' : '', at: i }); };
  for (const m of s.matchAll(new RegExp(`${NUM}\\s*(?:支|分|次|個|場|成|發|記|顆)?\\s*(${WRE})`, 'gi'))) push(m[3], m[1], m[2], m.index, m.index + m[0].length);
  for (const m of s.matchAll(new RegExp(`(${WRE})\\s*(?:率)?(?:為|是|有|達到|達|高達|只有|僅|來到|:|：)?\\s*${NUM}`, 'gi'))) push(m[1], m[2], m[3], m.index, m.index + m[0].length);
  return out.sort((a, b) => a.at - b.at);
}

export function offlinePlan(text, { db, ratio, theme, season }) {
  const sent = String(text).split(/(?<=[。！？!?])|\n+/).map((s) => s.trim()).filter(Boolean); if (!sent.length) throw new Error('請先輸入要做成影片的文字。');
  const people = [...db.players.values()], base = { dur: 4, trans: 'slide', title: '', sub: '', body: '', caption: '', bg: NONE, asset: NONE, asset_text: '', asset_value: '', players: [], metrics: [], season: Number(text.match(/\b(19|20)\d\d(?=\s*(年|球季|賽季|season))/)?.[0]) || season, data_from: NONE, chart: NONE, highlight: '', facts: [], shapes: [], overlays: [] };
  const zn = (n) => db.byName.get(n)?.name_zh || zhName(n) || n; // 譯名以資料庫為準
  const mk = (o) => ({ ...base, ...o }), strip = (s) => s.replace(/[。！!]+$/, ''), read = (s) => clamp(1.6 + s.length / 5.5, 3.5, 9), scenes = [], men = mentionsIn(text, people), used = new Set();
  const cue = (s) => CUES.find(([re, id]) => re.test(s) && !used.has(id))?.[1], cueOf = (m) => CUES.slice(0, 3).find(([re]) => re.test(m))?.[1] || NONE;
  const first = strip(sent[0]), hook = first.length <= 26 ? first : first.split(/[，,、；]/)[0].slice(0, 26), c0 = cue(text); scenes.push(mk({ type: 'title', title: hook, dur: 3.5, trans: 'cut', asset: 'ball-spin', bg: 'dust', caption: first.length > 26 ? sent[0] : '' }));
  const all = []; let last = ''; const by = sent.map((s) => { const f = extractFacts(s, last, people); const m = mentionsIn(s, people); if (m.length) last = m.at(-1); all.push(...f); return f; });
  const groups = new Map(); for (const f of all) if (f.name) { if (!groups.has(f.metric)) groups.set(f.metric, new Map()); if (!groups.get(f.metric).has(f.name)) groups.get(f.metric).set(f.name, f); }
  const shared = [...groups].filter(([, m]) => m.size >= 2), names = [...new Set(all.map((f) => f.name).filter(Boolean))], done = new Set();
  sent.forEach((s, i) => {
    if (i === 0 && first.length <= 26 && !by[i].length) return; const f = by[i].filter((x) => !done.has(x)), who = mentionsIn(s, people);
    const group = shared.find(([, m]) => m.size >= 3 && [...m.values()].some((x) => f.includes(x))), pair = !group && names.length === 2 && shared.length && f.some((x) => shared.some(([k]) => k === x.metric));
    if (group) { const v = [...group[1].values()]; v.forEach((x) => done.add(x)); scenes.push(mk({ type: 'chart', chart: 'barh', title: `${group[0]}比較`, facts: v.map((x) => ({ ...x, name: zn(x.name) })), data_from: 'text', dur: 6, caption: s, trans: 'panels' })); return; }
    if (pair) { const v = shared.flatMap(([, m]) => [...m.values()]); v.forEach((x) => done.add(x)); scenes.push(mk({ type: 'compare', players: names, facts: v, data_from: 'text', dur: 6, caption: s, trans: 'panels' })); return; }
    if (f.length >= 3) { f.forEach((x) => done.add(x)); scenes.push(mk({ type: 'player', players: [f[0].name || who[0] || ''], facts: f, data_from: 'text', dur: 5.5, caption: s, trans: 'slide' })); return; }
    if (f.length) { const x = f[0]; f.forEach((y) => done.add(y)); scenes.push(mk({ type: 'stat', title: [zn(x.name), x.metric].filter(Boolean).join(' '), facts: [x], data_from: 'text', body: f[1] ? `${f[1].metric} ${format(f[1].value, findMetric(f[1].metric)?.fmt)}` : '', asset: cueOf(x.metric), dur: 4.5, caption: s })); return; }
    if (by[i].length) return;
    const a = cue(s); if (a) used.add(a);
    if (a) { const z = arabic(s), d = z.match(/(\d{3})\s*(?:英尺|呎|ft)/i), sp = z.match(/(\d{2,3}(?:\.\d)?)\s*(?:英里|mph|哩)/i), sc = z.match(/(\d+)\s*[比:：]\s*(\d+)/); if (a === 'flip-board' && !sc || a === 'radar-gun' && !sp) { scenes.push(mk({ type: 'text', body: strip(s), dur: read(s) })); return; } scenes.push(mk({ type: 'motion', asset: a, asset_value: a === 'homerun-arc' ? d?.[1] || '' : sp?.[1] || '', asset_text: sc ? `${sc[1]}:${sc[2]}` : '', title: strip(s).length <= 18 ? strip(s) : '', caption: strip(s).length > 18 ? s : '', dur: read(s), trans: 'ball' })); return; }
    scenes.push(mk({ type: 'text', body: strip(s), dur: read(s), bg: i % 2 ? 'rays' : NONE }));
  });
  if (!all.length && men.length && db.seasons.length) { // 文字沒有數字，但資料庫有
    const yr = db.seasons.includes(base.season) ? base.season : db.seasons[0], ids = men.map((n) => db.resolve(n).player).filter((p) => p?.id), g = ids[0] && db.groups(ids[0].id)[0], M = g === 'pitching' ? ['era', 'w', 'k', 'whip', 'ip', 'k9'] : ['hr', 'avg', 'ops', 'rbi', 'h', 'sb'];
    if (ids.length) scenes.splice(1, 0, mk(ids.length >= 2 ? { type: 'compare', players: men.slice(0, 2), metrics: M, season: yr, data_from: 'db_season', dur: 6, title: '', trans: 'panels' } : { type: 'player', players: [men[0]], metrics: M, season: yr, data_from: 'db_season', dur: 5.5, sub: `${yr} 球季` }));
  }
  if (!all.length && men.length && scenes.length === 1) scenes.push(mk({ type: 'player', players: [men[0]], metrics: ['hr', 'avg', 'ops', 'rbi'], data_from: 'db_season', dur: 5.5 }));
  if (c0 && scenes.length < 3 && !used.has(c0) && !['flip-board', 'radar-gun'].includes(c0)) scenes.push(mk({ type: 'motion', asset: c0, dur: 3.5, trans: 'ball' }));
  scenes.push(mk({ type: 'outro', title: '感謝收看', sub: '追蹤看更多棒球數據', dur: 3, trans: 'dip' }));
  return { title: hook, theme, ratio, scenes };
}
