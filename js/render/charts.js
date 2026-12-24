// 動畫圖表。t = 場景經過秒數，dur = 場景長度，c = 配色，u = 縮放單位
import { seg, ease, lerp, clamp, mix, alpha, inkOn } from '../util.js';
import { format, metric } from '../data/metrics.js';
import { text, measure, rr, font } from './draw.js';

const N = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const TIME = /^(19|20)\d\d$|^\d{1,2}月$/;

function niceScale(lo, hi, n = 4) {
  if (lo === hi) hi = lo + 1;
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag, step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  const a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step, ticks = [];
  for (let v = a; v <= b + step / 2; v += step) ticks.push(Number(v.toFixed(10)));
  return { lo: a, hi: b, ticks };
}
const label = (row, i) => String(row[i] ?? '');

/** 走勢類圖表：判斷「每一列是一條線」還是「每一欄是一條線」 */
export function orient(ch) {
  const ys = ch.ys.map((i) => ch.columns[i]);
  if (ys.length > 1 && ys.every((c) => TIME.test(c.label))) {
    return { xs: ys.map((c) => c.label), fmt: ch.fmt || (ys[0].fmt === 'auto' ? 'auto' : ys[0].fmt), series: ch.rows.map((r) => ({ name: label(r, ch.x), values: ch.ys.map((i) => N(r[i])) })) };
  }
  return { xs: ch.rows.map((r) => label(r, ch.x)), fmt: ys[0]?.fmt || 'auto', series: ch.ys.map((i) => ({ name: ch.columns[i].label, values: ch.rows.map((r) => N(r[i])) })) };
}

function legend(ctx, items, x, y, maxW, c, u) {
  const px = 26 * u; let cx = x, cy = y;
  for (const [name, col] of items) {
    const w = 34 * u + measure(ctx, name, px, 500) + 30 * u;
    if (cx + w > x + maxW && cx > x) { cx = x; cy += px * 1.6; }
    ctx.fillStyle = col; rr(ctx, cx, cy - px * 0.62, 22 * u, 14 * u, 3 * u); ctx.fill();
    text(ctx, name, cx + 34 * u, cy, px, { color: c.sub, w: 500 });
    cx += w;
  }
  return cy + px * 0.9 - y;
}

function barh(ctx, b, ch, t, dur, c, u) {
  const yi = ch.ys[0], col = ch.columns[yi], low = metric(col.metric)?.low;
  let rows = ch.rows.map((r) => ({ name: label(r, ch.x), v: N(r[yi]) })).filter((r) => r.v != null);
  if (ch.sort !== 'none') rows.sort((p, q) => (low ? p.v - q.v : q.v - p.v));
  rows = rows.slice(0, ch.limit || 10);
  if (!rows.length) return;
  const max = Math.max(...rows.map((r) => Math.abs(r.v)), 1e-9), slot = Math.min(b.h / rows.length, (b.h > b.w ? 190 : 132) * u), top = b.y + (b.h - slot * rows.length) / 2;
  const stack = b.w < 760 * u, px = Math.min(slot * (stack ? 0.32 : 0.4), 42 * u), th = Math.min(slot * (stack ? 0.32 : 0.5), 44 * u);
  const lw = stack ? 0 : Math.min(b.w * 0.34, Math.max(...rows.map((r) => measure(ctx, r.name, px, 700))) + 24 * u);
  const vw = Math.max(...rows.map((r) => measure(ctx, format(r.v, col.fmt), px * 1.25, 800))) + 22 * u, bw = b.w - lw - vw;
  rows.forEach((r, i) => {
    const k = ease.out(seg(t, 0.35 + i * 0.09, 1.25 + i * 0.09)), y = top + slot * i, hot = ch.highlight ? r.name === ch.highlight : false;
    if (k <= 0) return;
    const fill = ch.highlight ? (hot ? c.accent : c.muted) : c.series[0], by = stack ? y + slot * 0.52 : y + (slot - th) / 2, w = (Math.abs(r.v) / max) * bw * k;
    ctx.save(); ctx.globalAlpha *= seg(k, 0, 0.3);
    text(ctx, r.name, b.x + (stack ? 0 : lw - 20 * u), stack ? y + slot * 0.42 : y + slot / 2, px, { color: hot || !ch.highlight ? c.ink : c.sub, w: 700, align: stack ? 'left' : 'right', base: stack ? 'alphabetic' : 'middle', max: stack ? b.w : lw - 20 * u });
    ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(b.x + lw, by, w, th, [0, 5 * u, 5 * u, 0]); ctx.fill();
    text(ctx, format(r.v * (k < 1 ? k : 1), col.fmt), b.x + lw + w + 14 * u, by + th / 2, px * 1.25, { color: c.ink, w: 800, base: 'middle' });
    ctx.restore();
  });
}

function bar(ctx, b, ch, t, dur, c, u) {
  const rows = ch.rows.slice(0, ch.limit || 12), ys = ch.ys.slice(0, 4), fmt = ch.columns[ys[0]].fmt;
  let top = b.y;
  if (ys.length > 1) top += legend(ctx, ys.map((i, j) => [ch.columns[i].label, c.series[j]]), b.x, b.y + 24 * u, b.w, c, u) + 26 * u;
  const vals = rows.flatMap((r) => ys.map((i) => N(r[i]) ?? 0)), sc = niceScale(Math.min(0, ...vals), Math.max(...vals, 1e-9)), px = 26 * u;
  const all = rows.length * ys.length <= 12, left = all ? 0 : Math.max(...sc.ticks.map((v) => measure(ctx, format(v, fmt), px, 500))) + 16 * u;
  const slot = (b.w - left) / rows.length, two = rows.some((r) => measure(ctx, label(r, ch.x), px, 700) > slot * 0.94), bot = b.y + b.h - (two ? 74 : 44) * u, Y = (v) => lerp(bot, top + 44 * u, (v - sc.lo) / (sc.hi - sc.lo));
  if (!all) for (const v of sc.ticks) { ctx.fillStyle = c.line; ctx.fillRect(b.x + left, Y(v), b.w - left, Math.max(1, 1.5 * u)); text(ctx, format(v, fmt), b.x + left - 12 * u, Y(v), px, { color: c.sub, w: 500, align: 'right', base: 'middle' }); }
  const bw = Math.min((slot * 0.66) / ys.length, 96 * u), gap = 4 * u;
  rows.forEach((r, i) => {
    const cx = b.x + left + slot * (i + 0.5), name = label(r, ch.x), hot = ch.highlight === name;
    ys.forEach((yi, j) => {
      const v = N(r[yi]); if (v == null) return;
      const k = ease.out(seg(t, 0.35 + i * 0.07 + j * 0.05, 1.2 + i * 0.07 + j * 0.05)), x = cx - (bw * ys.length) / 2 + j * bw + gap / 2, y0 = Y(0), y1 = lerp(y0, Y(v), k);
      ctx.fillStyle = ch.highlight && ys.length === 1 ? (hot ? c.accent : c.muted) : c.series[j];
      ctx.beginPath(); ctx.roundRect(x, Math.min(y0, y1), bw - gap, Math.abs(y1 - y0), v >= 0 ? [5 * u, 5 * u, 0, 0] : [0, 0, 5 * u, 5 * u]); ctx.fill();
      if (all && k > 0) text(ctx, format(v * k, fmt), x + (bw - gap) / 2, Math.min(y0, y1) - 12 * u, 34 * u, { color: c.ink, w: 800, align: 'center', max: Math.max(slot / ys.length - 4 * u, bw) });
    });
    let n = name; const lines = two && /[\s·]/.test(n) ? n.split(/[\s·]+(?=\S+$)/) : [n];
    lines.forEach((l, q) => text(ctx, l, cx, bot + (34 + q * 30) * u, px, { color: hot || !ch.highlight ? c.ink : c.sub, w: 700, align: 'center', max: slot * 0.96 }));
  });
  ctx.fillStyle = c.sub; ctx.fillRect(b.x + left, Y(0), b.w - left, Math.max(1, 2 * u));
}

function line(ctx, b, ch, t, dur, c, u) {
  const o = orient(ch), order = ch.highlight ? [...o.series].sort((p, q) => (q.name === ch.highlight) - (p.name === ch.highlight)) : o.series, S = order.slice(0, 4);
  const vals = S.flatMap((s) => s.values).filter((v) => v != null); if (!vals.length) return;
  const mn = Math.min(...vals), mx = Math.max(...vals), sc = niceScale(mn >= 0 && mn < mx * 0.45 ? 0 : mn - (mx - mn) * 0.15, mx + (mx - mn) * 0.05), px = 26 * u;
  let top = b.y; const multi = S.length > 1;
  if (multi) top += legend(ctx, S.map((s) => [s.name, c.series[o.series.indexOf(s)] || c.muted]), b.x, b.y + 24 * u, b.w, c, u) + 20 * u;
  const left = Math.max(...sc.ticks.map((v) => measure(ctx, format(v, o.fmt), px, 500))) + 20 * u, right = 90 * u, bot = b.y + b.h - 48 * u, n = o.xs.length;
  const X = (i) => b.x + left + (n > 1 ? (i / (n - 1)) * (b.w - left - right) : (b.w - left - right) / 2), Y = (v) => lerp(bot, top + 40 * u, (v - sc.lo) / (sc.hi - sc.lo));
  for (const v of sc.ticks) { ctx.fillStyle = c.line; ctx.fillRect(b.x + left, Y(v), b.w - left, Math.max(1, 1.5 * u)); text(ctx, format(v, o.fmt), b.x + left - 14 * u, Y(v), px, { color: c.sub, w: 500, align: 'right', base: 'middle' }); }
  const every = Math.ceil((Math.max(...o.xs.map((s) => measure(ctx, s, px, 500))) + 18 * u) / ((b.w - left - right) / Math.max(1, n - 1)));
  o.xs.forEach((s, i) => { if ((n - 1 - i) % every === 0) text(ctx, s, X(i), bot + 38 * u, px, { color: c.sub, w: 500, align: 'center' }); });
  const k = ease.inOut(seg(t, 0.4, Math.min(dur * 0.6, 2.6))) * (n - 1), ends = [];
  S.forEach((s) => {
    const col = multi ? c.series[o.series.indexOf(s)] || c.muted : c.series[0], pts = s.values.map((v, i) => (v == null ? null : [X(i), Y(v), v])).map((p, i) => p && [...p, i]).filter(Boolean);
    if (!pts.length) return;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); let end = pts[0];
    for (let q = 1; q < pts.length; q++) { const [x0, y0, , i0] = pts[q - 1], [x1, y1, , i1] = pts[q]; if (k <= i0) break; const f = clamp((k - i0) / (i1 - i0)); ctx.lineTo(lerp(x0, x1, f), lerp(y0, y1, f)); end = [lerp(x0, x1, f), lerp(y0, y1, f), f >= 1 ? pts[q][2] : lerp(pts[q - 1][2], pts[q][2], f)]; }
    ctx.lineWidth = 6 * u; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.stroke();
    if (!multi) { ctx.lineTo(end[0], bot); ctx.lineTo(pts[0][0], bot); ctx.closePath(); ctx.fillStyle = alpha(col, 0.12); ctx.fill(); }
    const best = pts.reduce((p, q) => (q[2] > p[2] ? q : p));
    if (!multi && k >= best[3] && Math.abs(best[0] - end[0]) > 70 * u) { ctx.beginPath(); ctx.arc(best[0], best[1], 9 * u, 0, 7); ctx.fillStyle = col; ctx.fill(); text(ctx, format(best[2], o.fmt), best[0], best[1] - 22 * u, 36 * u, { color: c.ink, w: 800, align: 'center' }); }
    ends.push({ x: end[0], y: end[1], v: end[2], col });
  });
  ends.sort((p, q) => p.y - q.y).reduce((prev, e) => { e.ly = Math.max(e.y, prev + 40 * u); return e.ly; }, -1e9);
  for (const e of ends) { ctx.beginPath(); ctx.arc(e.x, e.y, 13 * u, 0, 7); ctx.fillStyle = c.bg; ctx.fill(); ctx.beginPath(); ctx.arc(e.x, e.y, 9 * u, 0, 7); ctx.fillStyle = e.col; ctx.fill(); text(ctx, format(e.v, o.fmt), e.x + 20 * u, e.ly, 40 * u, { color: c.ink, w: 800, base: 'middle' }); }
}

function race(ctx, b, ch, t, dur, c, u) {
  const o = orient(ch), n = o.xs.length; if (n < 2) return barh(ctx, b, ch, t, dur, c, u);
  const pos = clamp((t - 0.6) / Math.max(1, dur - 1.8)) * (n - 1), i = Math.min(n - 2, Math.floor(pos)), f = ease.inOut(clamp((pos - i) * 1.25)), at = (s, j) => s.values[j] ?? 0;
  const rank = (j) => { const r = new Map(); [...o.series].sort((p, q) => at(q, j) - at(p, j)).forEach((s, q) => r.set(s, q)); return r; }, r0 = rank(i), r1 = rank(i + 1);
  const cur = o.series.map((s) => ({ s, v: lerp(at(s, i), at(s, i + 1), f), r: lerp(r0.get(s), r1.get(s), f) })), max = Math.max(...cur.map((q) => q.v), 1e-9), show = Math.min(ch.limit || 8, o.series.length);
  const slot = Math.min(b.h / show, (b.h > b.w ? 180 : 120) * u), px = Math.min(slot * 0.4, 40 * u), lw = Math.min(b.w * 0.32, Math.max(...o.series.map((s) => measure(ctx, s.name, px, 700))) + 24 * u), vw = 130 * u;
  text(ctx, o.xs[Math.round(i + f)], b.x + b.w, b.y + b.h, Math.min(190 * u, b.h * 0.3), { color: alpha(c.ink, 0.2), w: 800, align: 'right' });
  const oneFmt = o.fmt === 'auto' && o.series.every((s) => s.values.every((v) => v == null || Number.isInteger(v))) ? 'int' : o.fmt;
  ctx.save(); ctx.beginPath(); ctx.rect(b.x - 5, b.y - 5, b.w + 10, slot * show + 5); ctx.clip();
  for (const q of cur) {
    if (q.r > show) continue;
    const y = b.y + q.r * slot, hot = ch.highlight === q.s.name, w = (q.v / max) * (b.w - lw - vw) * ease.out(seg(t, 0.1, 0.7)), th = Math.min(slot * 0.62, 56 * u);
    text(ctx, q.s.name, b.x + lw - 18 * u, y + slot / 2, px, { color: hot || !ch.highlight ? c.ink : c.sub, w: 700, align: 'right', base: 'middle', max: lw - 20 * u });
    ctx.fillStyle = ch.highlight ? (hot ? c.accent : c.muted) : c.series[0]; ctx.beginPath(); ctx.roundRect(b.x + lw, y + (slot - th) / 2, Math.max(0, w), th, [0, 6 * u, 6 * u, 0]); ctx.fill();
    text(ctx, format(q.v, oneFmt), b.x + lw + w + 14 * u, y + slot / 2, px * 1.2, { color: c.ink, w: 800, base: 'middle' });
  }
  ctx.restore();
}

function radar(ctx, b, ch, t, dur, c, u) {
  const ys = ch.ys.slice(0, 8), rows = ch.rows.slice(0, 3), n = ys.length; if (n < 3) return bar(ctx, b, ch, t, dur, c, u);
  // 各項數據單位不同：有定義的指標用「聯盟常見範圍」換算，其餘用本表最大值
  const norm = (v, i) => { if (v == null) return 0; const m = metric(ch.columns[i].metric); if (m) { const [a, z] = m.common; const k = (v - a) / (z - a); return clamp(m.low ? 1 - k : k, 0.04, 1.08); } const mx = Math.max(...ch.rows.map((r) => Math.abs(N(r[i]) || 0)), 1e-9); return clamp(v / mx, 0.04, 1); };
  let top = b.y; const multi = rows.length > 1; if (multi) top += legend(ctx, rows.map((r, i) => [label(r, ch.x), c.series[i]]), b.x, b.y + 24 * u, b.w, c, u) + 10 * u;
  const R = Math.min(b.w * 0.33, (b.y + b.h - top) * 0.36), cx = b.x + b.w / 2, cy = top + (b.y + b.h - top) * 0.5 - 6 * u, P = (i, k) => { const g = -Math.PI / 2 + (i / n) * Math.PI * 2; return [cx + Math.cos(g) * R * k, cy + Math.sin(g) * R * k]; };
  ctx.lineWidth = Math.max(1, 1.5 * u); ctx.strokeStyle = c.line;
  for (const k of [0.25, 0.5, 0.75, 1]) { ctx.beginPath(); for (let i = 0; i <= n; i++) ctx[i ? 'lineTo' : 'moveTo'](...P(i % n, k)); ctx.stroke(); }
  for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(...P(i, 1)); ctx.stroke(); }
  rows.forEach((r, j) => {
    const g = ease.out(seg(t, 0.4 + j * 0.25, 1.4 + j * 0.25)), col = c.series[j]; ctx.beginPath(); ys.forEach((yi, i) => ctx[i ? 'lineTo' : 'moveTo'](...P(i, norm(N(r[yi]), yi) * g))); ctx.closePath();
    ctx.fillStyle = alpha(col, 0.2); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 5 * u; ctx.lineJoin = 'round'; ctx.stroke();
    ys.forEach((yi, i) => { const [x, y] = P(i, norm(N(r[yi]), yi) * g); ctx.beginPath(); ctx.arc(x, y, 7 * u, 0, 7); ctx.fillStyle = col; ctx.fill(); });
  });
  ys.forEach((yi, i) => {
    const [x, y] = P(i, 1.2), dx = x - cx, al = Math.abs(dx) < R * 0.2 ? 'center' : dx > 0 ? 'left' : 'right', px = 28 * u, room = al === 'center' ? b.w : al === 'left' ? b.x + b.w - x : x - b.x, up = y < cy - R * 0.9 ? -16 * u : 0;
    text(ctx, ch.columns[yi].label, x, y + up - 4 * u, px, { color: c.sub, w: 500, align: al, max: room });
    text(ctx, rows.map((r) => format(N(r[yi]), ch.columns[yi].fmt)).join(' / '), x, y + up + 32 * u, px * 1.2, { color: c.ink, w: 800, align: al, max: room });
  });
}

function scatter(ctx, b, ch, t, dur, c, u) {
  const [xi, yi] = ch.ys; if (yi == null) return barh(ctx, b, ch, t, dur, c, u);
  const pts = ch.rows.map((r) => ({ n: label(r, ch.x), x: N(r[xi]), y: N(r[yi]) })).filter((p) => p.x != null && p.y != null); if (!pts.length) return;
  const cx = ch.columns[xi], cy = ch.columns[yi], ex = (k) => { const v = pts.map((p) => p[k]), a = Math.min(...v), z = Math.max(...v), d = (z - a) * 0.08 || 1; return niceScale(a - d, z + d); }, sx = ex('x'), sy = ex('y'), px = 25 * u;
  const left = Math.max(...sy.ticks.map((v) => measure(ctx, format(v, cy.fmt), px, 500))) + 18 * u, bot = b.y + b.h - 84 * u, top = b.y + 46 * u, X = (v) => lerp(b.x + left, b.x + b.w - 20 * u, (v - sx.lo) / (sx.hi - sx.lo)), Y = (v) => lerp(bot, top, (v - sy.lo) / (sy.hi - sy.lo));
  sy.ticks.forEach((v) => { ctx.fillStyle = c.line; ctx.fillRect(b.x + left, Y(v), b.w - left, Math.max(1, 1.5 * u)); text(ctx, format(v, cy.fmt), b.x + left - 12 * u, Y(v), px, { color: c.sub, w: 500, align: 'right', base: 'middle' }); });
  sx.ticks.forEach((v) => text(ctx, format(v, cx.fmt), X(v), bot + 34 * u, px, { color: c.sub, w: 500, align: 'center' }));
  text(ctx, `${cy.label} ↑`, b.x, b.y + 20 * u, px, { color: c.ink }); text(ctx, `${cx.label} →`, b.x + b.w, bot + 74 * u, px, { color: c.ink, align: 'right' });
  const top5 = new Set([...pts].sort((p, q) => (q.x - sx.lo) / (sx.hi - sx.lo) + (q.y - sy.lo) / (sy.hi - sy.lo) - (p.x - sx.lo) / (sx.hi - sx.lo) - (p.y - sy.lo) / (sy.hi - sy.lo)).slice(0, 5)), used = [];
  pts.forEach((p, i) => { const k = ease.back(seg(t, 0.4 + (i / pts.length) * 0.8, 0.8 + (i / pts.length) * 0.8)); if (k <= 0) return; const hot = p.n === ch.highlight, r = (hot ? 17 : 12) * u * k; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), r + 3 * u, 0, 7); ctx.fillStyle = c.bg; ctx.fill(); ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), r, 0, 7); ctx.fillStyle = ch.highlight ? (hot ? c.accent : c.muted) : c.series[0]; ctx.fill(); });
  const a = seg(t, 1.5, 1.9);
  if (a > 0) for (const p of [...pts].sort((q) => (q.n === ch.highlight ? -1 : 1))) {
    if (p.n !== ch.highlight && !top5.has(p)) continue;
    const w = measure(ctx, p.n, px * 1.05, 700), flip = X(p.x) + 24 * u + w > b.x + b.w, x = flip ? X(p.x) - 24 * u - w : X(p.x) + 24 * u, y = Y(p.y);
    if (used.some((q) => x < q[0] + q[2] && x + w > q[0] && Math.abs(y - q[1]) < px * 1.1)) continue;
    used.push([x, y, w]); ctx.save(); ctx.globalAlpha *= a; text(ctx, p.n, x, y, px * 1.05, { color: c.ink, base: 'middle' }); ctx.restore();
  }
}

function share(ctx, b, ch, t, dur, c, u) {
  const yi = ch.ys[0]; let items = ch.rows.map((r) => ({ n: label(r, ch.x), v: Math.max(0, N(r[yi]) || 0) })).filter((q) => q.v > 0).sort((p, q) => q.v - p.v);
  if (items.length > 5) items = [...items.slice(0, 4), { n: '其他', v: items.slice(4).reduce((p, q) => p + q.v, 0), rest: true }];
  const tot = items.reduce((p, q) => p + q.v, 0); if (!tot) return;
  const wide = b.w > b.h * 1.25, R = Math.min(wide ? b.w * 0.24 : b.w * 0.34, wide ? b.h * 0.46 : b.h * 0.29), cx = wide ? b.x + b.w * 0.27 : b.x + b.w / 2, cy = wide ? b.y + b.h / 2 : b.y + R + 6 * u, k = ease.inOut(seg(t, 0.3, 1.5));
  const color = (q, i) => (q.rest || i > 3 ? c.muted : c.series[i]); let g = -Math.PI / 2;
  items.forEach((q, i) => { const d = (q.v / tot) * Math.PI * 2 * k; ctx.beginPath(); ctx.arc(cx, cy, R, g, g + d); ctx.arc(cx, cy, R * 0.6, g + d, g, true); ctx.closePath(); ctx.fillStyle = color(q, i); ctx.fill(); ctx.strokeStyle = c.bg; ctx.lineWidth = 5 * u; ctx.stroke(); g += d; });
  const pct = (v) => ((v / tot) * 100).toFixed(1).replace(/\.0$/, '') + '%';
  text(ctx, pct(items[0].v * k), cx, cy + R * 0.08, R * 0.38, { color: c.ink, w: 800, align: 'center' }); text(ctx, items[0].n, cx, cy + R * 0.32, R * 0.16, { color: c.sub, w: 500, align: 'center', max: R });
  const lx = wide ? b.x + b.w * 0.58 : b.x + b.w * 0.08, lw = wide ? b.w * 0.42 : b.w * 0.84, ly = wide ? b.y : cy + R + 30 * u, lh = Math.min((b.y + b.h - ly) / items.length, 92 * u), y0 = wide ? b.y + (b.h - lh * items.length) / 2 : ly, px = Math.min(lh * 0.44, 40 * u);
  items.forEach((q, i) => { const a = seg(t, 0.7 + i * 0.15, 1.1 + i * 0.15), y = y0 + lh * (i + 0.5); ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = color(q, i); rr(ctx, lx, y - px * 0.4, px * 0.8, px * 0.8, 4 * u); ctx.fill(); text(ctx, q.n, lx + px * 1.3, y, px, { color: c.ink, w: 500, base: 'middle', max: lw * 0.62 }); text(ctx, pct(q.v), lx + lw, y, px * 1.2, { color: c.ink, w: 800, align: 'right', base: 'middle' }); ctx.restore(); });
}

function zone(ctx, b, ch, t, dur, c, u) {
  const flat = ch.ys.length >= 3 ? ch.rows.slice(0, 3).flatMap((r) => ch.ys.slice(0, 3).map((i) => N(r[i]))) : ch.rows.slice(0, 9).map((r) => N(r[ch.ys[0]])), fmt = ch.columns[ch.ys[0]].fmt, ok = flat.filter((v) => v != null); if (!ok.length) return;
  const lo = Math.min(...ok), hi = Math.max(...ok), h = Math.min(b.h * 0.86, b.w / 0.84), w = h * 0.84, x = b.x + (b.w - w) / 2, y = b.y + (b.h * 0.9 - h) / 2, cw = w / 3, hh = h / 3;
  flat.forEach((v, i) => { const k = ease.back(seg(t, 0.3 + i * 0.09, 0.8 + i * 0.09)); if (k <= 0) return; const cx = x + (i % 3) * cw + cw / 2, cy = y + Math.floor(i / 3) * hh + hh / 2, f = v == null ? 0 : (v - lo) / (hi - lo || 1), col = mix(c.surface, c.dark ? c.accent : c.series[0], 0.08 + f * 0.88); ctx.fillStyle = col; rr(ctx, cx - (cw / 2 - 4 * u) * k, cy - (hh / 2 - 4 * u) * k, (cw - 8 * u) * k, (hh - 8 * u) * k, 6 * u); ctx.fill(); text(ctx, format(v, fmt), cx, cy, Math.min(hh * 0.34, 70 * u) * k, { color: inkOn(col, '#14241c', '#ffffff'), w: 800, align: 'center', base: 'middle', max: cw * 0.84 }); });
  text(ctx, '捕手視角', b.x + b.w / 2, y + h + 38 * u, 25 * u, { color: c.sub, w: 500, align: 'center' });
}

function table(ctx, b, ch, t, dur, c, u) {
  const rows = ch.rows.slice(0, ch.limit || 10), cols = [ch.x, ...ch.ys.slice(0, b.w < 1000 * u ? 4 : 7)], rh = Math.min(b.h / (rows.length + 1), 92 * u), top = b.y + (b.h - rh * (rows.length + 1)) / 2, px = Math.min(rh * 0.42, 38 * u), first = Math.min(b.w * 0.38, Math.max(...rows.map((r) => measure(ctx, label(r, ch.x), px, 700)), 60 * u) + 50 * u), cw = (b.w - first) / (cols.length - 1 || 1);
  const X = (j) => (j ? b.x + first + cw * (j - 0.5) : b.x + 18 * u);
  cols.forEach((ci, j) => text(ctx, ch.columns[ci].label, X(j), top + rh * 0.6, px * 0.78, { color: c.sub, w: 500, align: j ? 'center' : 'left', max: j ? cw * 0.94 : first }));
  rows.forEach((r, i) => {
    const k = ease.out(seg(t, 0.35 + i * 0.09, 0.8 + i * 0.09)), y = top + rh * (i + 1), hot = ch.highlight === label(r, ch.x); if (k <= 0) return;
    ctx.save(); ctx.globalAlpha *= k; ctx.fillStyle = hot ? c.accent : c.surface; rr(ctx, b.x, y + 3 * u, b.w, rh - 6 * u, 4 * u); ctx.fill();
    cols.forEach((ci, j) => { const raw = r[ci], cc = ch.columns[ci]; text(ctx, cc.type === 'number' ? format(N(raw), cc.fmt) : raw || '—', X(j), y + rh / 2, px * (j ? 1.1 : 1), { color: hot ? c.accentInk : c.ink, w: j ? 800 : 700, align: j ? 'center' : 'left', base: 'middle', max: j ? cw * 0.92 : first - 24 * u }); });
    ctx.restore();
  });
}

const KINDS = { barh, bar, line, race, radar, scatter, share, zone, table };
export function drawChart(ctx, box, ch, t, dur, c, u) {
  const ok = ch?.rows?.length && ch.ys?.length && ch.ys.every((i) => ch.columns[i]);
  if (!ok) { text(ctx, '這張圖還沒有資料', box.x + box.w / 2, box.y + box.h / 2, 40 * u, { color: c.sub, align: 'center', w: 500 }); return; }
  (KINDS[ch.kind] || barh)(ctx, box, ch, t, dur, c, u);
}
export { font };
