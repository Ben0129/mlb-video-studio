// 旁白對齊：從錄音找出說話與停頓，決定每個場景該在哪一刻切換。這個檔案只有純計算，沒有瀏覽器功能
import { clamp } from '../util.js';

/** 每 10 毫秒的音量，以及有在說話的區間 */
export function analyse(x, rate) {
  const hop = Math.max(1, Math.round(rate / 100)), n = Math.floor(x.length / hop), env = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0; for (let j = i * hop; j < (i + 1) * hop; j++) a += x[j] * x[j]; env[i] = Math.sqrt(a / hop); }
  const db = Array.from(env, (v) => 20 * Math.log10(v + 1e-6)), sorted = [...db].sort((a, b) => a - b), at = (p) => sorted[Math.min(n - 1, Math.floor(p * n))] ?? -120;
  // 門檻取在環境噪音與說話音量之間，錄音大小聲都適用
  const loud = at(0.95), floor = Math.max(at(0.08), loud - 60), thr = floor + Math.max(6, (loud - floor) * 0.4), spans = [];
  if (loud < -70) return { env, step: hop / rate, spans };
  for (let i = 0; i < n; i++) if (db[i] > thr) { const s = (i * hop) / rate, e = ((i + 1) * hop) / rate, q = spans.at(-1); if (q && s - q.e < 0.2) q.e = e; else spans.push({ s, e }); }
  return { env, step: hop / rate, spans: spans.filter((q) => q.e - q.s > 0.06) };
}
/** 把太碎的說話區間併成一句一句，給語音辨識分段用 */
export function phrases(spans, { gap = 0.35, min = 2.5, max = 14 } = {}) {
  const out = []; for (const q of spans) { const p = out.at(-1); if (p && q.e - p.s <= max && (q.s - p.e < gap || p.e - p.s < min)) p.e = q.e; else out.push({ s: q.s, e: q.e }); } return out;
}
const gapsOf = (spans) => spans.slice(1).map((q, i) => ({ s: spans[i].e, e: q.s }));

/** 不用 AI：假設旁白照著場景順序唸，用每段文字的長度估計切點，再挑最像換段的停頓 */
export function byPauses(weights, spans) {
  const n = weights.length; if (!spans.length) return weights.map(() => null);
  const live = weights.map((w, i) => [w, i]).filter(([w]) => w > 0), use = live.length ? live : weights.map((_, i) => [1, i]), k = use.length, sum = use.reduce((a, [w]) => a + w, 0);
  const talk = []; let acc = 0; for (const q of spans) { acc += q.e - q.s; talk.push(acc); }
  const G = gapsOf(spans), want = []; let c = 0; for (let i = 0; i < k - 1; i++) { c += use[i][0]; want.push((c / sum) * acc); }
  const out = weights.map(() => null), unit = acc / k;
  if (G.length < k - 1) { // 停頓不夠：直接依比例切
    const at = (v) => { let p = 0; for (const q of spans) { const l = q.e - q.s; if (v <= p + l) return q.s + v - p; p += l; } return spans.at(-1).e; };
    use.forEach(([, i], j) => { out[i] = { s: j ? at(want[j - 1]) : spans[0].s, e: j < k - 1 ? at(want[j]) : spans.at(-1).e }; }); return out;
  }
  const cost = (b, g) => ((talk[g] - want[b]) / unit) ** 2 * 3 - Math.min(1.2, G[g].e - G[g].s), D = [], from = [];
  for (let b = 0; b < k - 1; b++) { D.push([]); from.push([]); let best = Infinity, bi = -1; for (let g = 0; g < G.length; g++) { if (b && g && D[b - 1][g - 1] < best) { best = D[b - 1][g - 1]; bi = g - 1; } D[b][g] = b ? best + cost(b, g) : cost(b, g); from[b][g] = bi; } }
  const cut = []; if (k > 1) { let g = D[k - 2].reduce((m, v, i, a) => (v < a[m] ? i : m), 0); for (let b = k - 2; b >= 0; b--) { cut[b] = g; g = from[b][g]; } }
  use.forEach(([, i], j) => { out[i] = { s: j ? G[cut[j - 1]].e : spans[0].s, e: j < k - 1 ? G[cut[j]].s : spans.at(-1).e }; });
  return out;
}

const grams = (s) => { const t = String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), g = new Set(t); for (let i = 0; i < t.length - 1; i++) g.add(t.slice(i, i + 2)); return g; };
/** 逐字稿的每一句屬於哪個場景：用字詞重疊程度比對，順序不能倒退。回傳每一句的場景編號 */
export function byText(segments, texts) {
  const n = segments.length, k = texts.length; if (!n || !k) return [];
  const T = texts.map(grams), S = segments.map((q) => grams(q.text)), len = texts.map((t) => Math.max(1, String(t || '').length)), sum = len.reduce((a, b) => a + b, 0), D = [], from = [];
  let acc = 0; const mid = len.map((l) => { const m = (acc + l / 2) / sum; acc += l; return m; });
  for (let i = 0; i < n; i++) {
    D.push([]); from.push([]); let best = i ? -Infinity : 0, bi = 0;
    for (let j = 0; j < k; j++) {
      if (i && D[i - 1][j] > best) { best = D[i - 1][j]; bi = j; }
      let hit = 0; for (const g of S[i]) if (T[j].has(g)) hit += g.length; const size = [...S[i]].reduce((a, g) => a + g.length, 0) || 1;
      D[i][j] = best + (hit / size) * 2 - Math.abs((i + 0.5) / n - mid[j]) * 0.5; from[i][j] = bi;
    }
  }
  const out = []; let j = D[n - 1].reduce((m, v, i, a) => (v > a[m] ? i : m), 0); for (let i = n - 1; i >= 0; i--) { out[i] = j; j = from[i][j]; } return out;
}
/** 句子歸屬 → 每個場景的說話範圍 */
export const rangesOf = (assign, segments, count) => Array.from({ length: count }, (_, i) => { const q = segments.filter((_, j) => assign[j] === i); return q.length ? { s: q[0].s, e: q.at(-1).e } : null; });

/** AI 給的時間常差零點幾秒到一秒：把句子之間的邊界貼到錄音裡真正的停頓，越長的停頓越優先 */
export function snap(segments, spans, near = 1) {
  const pick = (v, k) => spans.reduce((m, q) => (Math.abs(q[k] - v) < Math.abs(m - v) ? q[k] : m), Infinity), to = (v, k) => { const q = pick(v, k); return Math.abs(q - v) <= near ? q : v; };
  const out = segments.map((q) => ({ ...q })), G = gapsOf(spans); if (!out.length || !spans.length) return out; out[0].s = to(out[0].s, 's'); out.at(-1).e = to(out.at(-1).e, 'e');
  for (let i = 0; i < out.length - 1; i++) {
    const a = out[i], b = out[i + 1]; if (b.s - a.e > 1.5) { a.e = to(a.e, 'e'); b.s = to(b.s, 's'); continue; }
    const m = (a.e + b.s) / 2, best = G.filter((g) => g.s > a.s + 0.1).map((g) => [g, Math.max(0, g.s - m, m - g.e)]).filter(([, d]) => d <= near).sort(([g, d], [h, f]) => d - Math.min(1, g.e - g.s) * 0.6 - (f - Math.min(1, h.e - h.s) * 0.6))[0]?.[0];
    if (best) { a.e = best.s; b.s = best.e; } else { const c = Math.max(a.s + 0.1, m); if (a.e > c) a.e = c; if (b.s < c) b.s = c; }
  }
  out.forEach((q) => { if (q.e < q.s + 0.2) q.e = q.s + 0.2; }); return out;
}

/** 換場順序不能倒退：保留最長的一串，其餘在前後場景之間，依 hint（文字比對的結果）決定 */
export function inOrder(assign, hint = assign) {
  const n = assign.length, best = Array(n).fill(1), prev = Array(n).fill(-1); let top = 0; if (!n) return [];
  for (let i = 0; i < n; i++) { for (let j = 0; j < i; j++) if (assign[j] <= assign[i] && best[j] + 1 > best[i]) { best[i] = best[j] + 1; prev[i] = j; } if (best[i] > best[top]) top = i; }
  const keep = new Set(); for (let i = top; i >= 0; i = prev[i]) keep.add(i); let low = 0;
  return assign.map((a, i) => { if (keep.has(i)) return (low = a); let k = i; while (k < n && !keep.has(k)) k++; return (low = clamp(hint[i], low, k < n ? assign[k] : Infinity)); });
}
/** 改變場景長度，疊加動畫與示意圖的時間點等比例跟著走 */
export function retime(s, dur) { const k = dur / (s.dur || dur); if (Math.abs(k - 1) > 1e-6) { (s.overlays || []).forEach((o) => { o.start = (o.start || 0) * k; o.dur = o.dur * k; }); (s.shapes || []).forEach((q) => { q.at = (Number(q.at) || 0) * k; }); } s.dur = dur; }

const LEAD = 0.15, r2 = (v) => Math.round(v * 100) / 100;
/**
 * 決定場景長度。ranges[i] 是第 i 個場景在錄音裡的說話範圍（秒），沒有旁白就是 null
 * @returns {{durs:number[], start:number, in:number, notes:string[]}} start：旁白從影片第幾秒開始；in：略過錄音開頭幾秒空白
 */
export function fit(durs, ranges, tail = 0.6) {
  const out = [...durs], notes = [], talk = ranges.map((r, i) => (r ? i : -1)).filter((i) => i >= 0); if (!talk.length) return { durs: out, start: 0, in: 0, notes: ['錄音裡找不到說話聲'] };
  const first = talk[0], last = talk.at(-1), start = out.slice(0, first).reduce((a, b) => a + b, 0), cutIn = Math.max(0, ranges[first].s - 0.3);
  let t = cutIn;
  talk.forEach((i, j) => {
    const nx = talk[j + 1], end = nx == null ? ranges[i].e + tail : Math.max(ranges[i].e + 0.02, ranges[nx].s - LEAD), room = Math.max(0.3, end - t), quiet = []; for (let q = i + 1; q < (nx ?? i + 1); q++) quiet.push(q);
    // 中間沒有旁白的場景，和前一個場景共用這段時間
    const want = quiet.reduce((a, q) => a + durs[q], 0), give = quiet.length ? Math.min(room * 0.6, Math.max(want * 0.5, room - (ranges[i].e - t))) : 0;
    out[i] = r2(room - give); quiet.forEach((q) => { out[q] = r2((give * durs[q]) / want); }); t = end;
  });
  out.forEach((d, i) => { out[i] = Math.max(0.5, d); if (out[i] < 1.2) notes.push(`場景 ${i + 1} 只有 ${out[i].toFixed(1)} 秒，可能看不清楚`); if (out[i] > 15) notes.push(`場景 ${i + 1} 有 ${Math.round(out[i])} 秒，建議拆成兩個場景`); });
  ranges.forEach((r, i) => { if (!r && i > first && i < last) notes.push(`場景 ${i + 1} 沒有對應的旁白，和前一個場景共用時間`); });
  return { durs: out, start: r2(start), in: r2(cutIn), notes };
}
/** 移動第 i 個切點（場景 i 與 i+1 之間），影片總長不變 */
export function moveCut(durs, i, by, min = 0.5) { const d = clamp(by, min - durs[i], durs[i + 1] - min), out = [...durs]; out[i] = r2(durs[i] + d); out[i + 1] = r2(durs[i] + durs[i + 1] - out[i]); return out; }
