// 字幕：畫面上的字幕與 SRT／VTT 檔用同一份時間表，兩邊一定一致
const LINE = 16; // 繁中字幕慣例：一行 16 個全形字，最多兩行
const wide = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null;
const words = (s) => (seg ? [...seg.segment(s)].map((x) => x.segment) : [...s]);
const tidy = (s) => s.trim().replace(/[，、。；,;]+$/, '').trim();
/** 依序把小段併成不超過 max 的大段 */
function pack(parts, max) {
  const out = [];
  for (const p of parts) if (out.length && wide(out.at(-1) + p) <= max) out[out.length - 1] += p; else out.push(p);
  return out;
}
/** 長句切成一次看得完的長度：先看句號，再看逗號，最後才在詞與詞之間切 */
export function splitText(text, max = LINE * 2) {
  const s = String(text || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim(), out = [];
  for (const a of s.split(/(?<=[。！？!?；])/)) {
    if (!a.trim()) continue;
    if (wide(tidy(a)) <= max) { out.push(a); continue; }
    for (const b of pack(a.split(/(?<=[，、,：])/), max)) if (wide(tidy(b)) <= max) out.push(b); else out.push(...pack(words(b), max));
  }
  return out.map(tidy).filter(Boolean);
}
/** 超過一行時折成長度接近的兩行 */
export function twoLines(s) {
  const total = wide(s); if (total <= LINE) return s;
  const parts = words(s); let left = '', best = null;
  for (let i = 0; i < parts.length - 1; i++) {
    left += parts[i]; const d = Math.abs(wide(left) - total / 2) - (/[，、,：\s]$/.test(left) ? 3 : 0), bad = /^[，、。！？,.!?%」）]/.test(parts[i + 1]);
    if (!bad && (!best || d < best.d)) best = { d, left };
  }
  return best ? `${best.left.trim()}\n${s.slice(best.left.length).trim()}` : s;
}
/** 一段文字依字數分配時間 */
function spread(text, s, e) {
  const parts = splitText(text), n = parts.map((p) => Math.max(1, wide(p))), sum = n.reduce((a, b) => a + b, 0); let t = s;
  return parts.map((p, i) => { const q = { s: t, e: (t += ((e - s) * n[i]) / sum), text: p }; return q; });
}

/** 整支影片的字幕時間表（秒）。有錄音就跟著錄音，沒有就用各場景的「字幕」欄位 */
export function cues(project) {
  const total = project.scenes.reduce((a, q) => a + q.dur, 0), v = project.voice; let list = [], t = 0;
  if (v?.cues?.length) { const off = (v.start || 0) - (v.in || 0); list = v.cues.flatMap((c) => spread(c.text, c.s + off, c.e + off)); }
  else for (const q of project.scenes) { if (q.caption) list.push(...spread(q.caption, t, t + q.dur)); t += q.dur; }
  list.forEach((c, i) => { const n = list[i + 1]; if (n && n.s > c.e && n.s - c.e < 0.5) c.e = n.s; }); // 短停頓不讓字幕閃一下
  return list.filter((c) => c.e > 0.05 && c.s < total - 0.05).map((c) => ({ ...c, s: Math.max(0, c.s), e: Math.min(total, c.e) }));
}

let memo = { key: '', list: [] };
/** 每一格畫面都要查字幕，內容沒變就用上次算好的 */
export function cuesNow(project) { const v = project.voice, key = JSON.stringify([project.scenes.map((s) => [s.dur, s.caption]), v && [v.start, v.in, v.cues]]); if (memo.key !== key) memo = { key, list: cues(project) }; return memo.list; }

const two = (n, w = 2) => String(n).padStart(w, '0');
const clock = (t, dot) => { const ms = Math.round(t * 1000); return `${two(Math.floor(ms / 3600000))}:${two(Math.floor(ms / 60000) % 60)}:${two(Math.floor(ms / 1000) % 60)}${dot}${two(ms % 1000, 3)}`; };
export const toSRT = (list) => list.map((c, i) => `${i + 1}\r\n${clock(c.s, ',')} --> ${clock(c.e, ',')}\r\n${twoLines(c.text).replace(/\n/g, '\r\n')}\r\n`).join('\r\n');
export const toVTT = (list) => 'WEBVTT\n\n' + list.map((c) => `${clock(c.s, '.')} --> ${clock(c.e, '.')}\n${twoLines(c.text).replace(/&/g, '&amp;').replace(/</g, '&lt;')}\n`).join('\n');

/** 「01:02.5」「00:01:02,500」「62.5」都看得懂 */
export function parseTime(v) {
  if (typeof v === 'number') return v;
  const p = String(v ?? '').trim().replace(',', '.').replace(/s$/i, '').split(':').map(Number);
  return p.length && p.every(Number.isFinite) ? p.reduce((a, b) => a * 60 + b, 0) : NaN;
}
/** 讀取 SRT 或 VTT */
export function parseSubtitles(text) {
  const out = [];
  for (const b of String(text).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const ls = b.split('\n'), i = ls.findIndex((l) => l.includes('-->')); if (i < 0) continue;
    const [a, z] = ls[i].split('-->').map((x) => parseTime(x.trim().split(/\s+/)[0]));
    const body = ls.slice(i + 1).join(' ').replace(/<[^>]+>|\{\\[^}]*\}/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/([\u3000-\u9fff\uff00-\uffef]) +(?=[\u3000-\u9fff\uff00-\uffef])/g, '$1').trim();
    if (body && z > a) out.push({ s: a, e: z, text: body });
  }
  if (!out.length) throw new Error('讀不到字幕。請使用 .srt 或 .vtt 檔。');
  return out.sort((x, y) => x.s - y.s);
}
