// 畫面合成：drawFrame(ctx, W, H, project, t, env) 對同一個 t 永遠畫出同一張圖
// 預覽和輸出共用這一個函式，所以看到什麼、輸出就是什麼
import { cuesNow, twoLines } from '../export/subtitles.js';
import { seg, ease, lerp, clamp, rng, alpha, mix } from '../util.js';
import { format } from '../data/metrics.js';
import { findTeam } from '../data/teams.js';
import { resolveTheme } from './theme.js';
import { MIXES, drawMix, mixAt } from './transitions.js';
import { asset, defaultsOf } from './assets.js';
import { drawChart } from './charts.js';
import { ball, text, fit, wrap, measure, rr, jersey, sprite, font } from './draw.js';

export const RATIOS = {
  '16:9': { w: 16, h: 9, name: 'YouTube 橫式' }, '9:16': { w: 9, h: 16, name: 'Shorts・Reels・抖音' }, '1:1': { w: 1, h: 1, name: 'IG 方形貼文' },
  '4:5': { w: 4, h: 5, name: 'IG・FB 直式貼文' }, '21:9': { w: 21, h: 9, name: '電影寬銀幕' },
};
/** 短邊固定為 short，長邊依比例，並確保是偶數（H.264 要求） */
export function sizeOf(ratio, short = 1080) {
  const r = RATIOS[ratio] || RATIOS['16:9'], k = short / Math.min(r.w, r.h), even = (v) => Math.round(v / 2) * 2;
  return { W: even(r.w * k), H: even(r.h * k) };
}
export const SCENES = { title: '標題', player: '球員卡', compare: '雙人對決', stat: '關鍵數字', chart: '圖表', motion: '動畫', text: '重點文字', sketch: '示意圖', outro: '片尾' };
export const TRANSITIONS = { cut: '直接切換', slide: '推移', dip: '淡出淡入', panels: '計分板翻牌', ball: '棒球滾過', chalk: '粉筆斜刷', ...Object.fromEntries(Object.entries(MIXES).map(([k, m]) => [k, m.name])) };
const TD = 0.7;

export function timeline(project) { let t = 0; return project.scenes.map((s, i) => { const r = { scene: s, i, start: t, end: t + s.dur }; t = r.end; return r; }); }
export const duration = (p) => p.scenes.reduce((a, s) => a + s.dur, 0);

function frameOf(W, H) {
  const u = Math.sqrt(W * H) / 1440, r = W / H, tall = r < 0.65, mx = W * (tall ? 0.07 : 0.055), top = H * (tall ? 0.1 : 0.07), bot = H * (tall ? 0.15 : 0.06);
  return { W, H, u, portrait: r < 0.95, wide: r > 1.25, x: mx, y: top, w: W - mx * 2, h: H - top - bot };
}

function backdrop(ctx, f, c, t) {
  const { W, H, u } = f, g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, c.bg); g.addColorStop(1, c.bg2); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (c.texture === 'planks') {
    const n = Math.round(H / (150 * u)), h = H / n;
    for (let i = 0; i <= n; i++) { ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(0, i * h, W, 3 * u); ctx.fillStyle = 'rgba(255,255,255,.045)'; ctx.fillRect(0, i * h + 3 * u, W, 2 * u); }
  } else if (c.texture === 'grid') {
    const s = 120 * u; ctx.strokeStyle = alpha(c.line, 0.55); ctx.lineWidth = Math.max(1, 1.4 * u);
    for (let x = W % s / 2; x < W; x += s) for (let y = H % s / 2 - s; y < H; y += s) { ctx.strokeRect(x, y, s, s); ctx.beginPath(); const q = s * 0.2, cx = x + s / 2, cy = y + s / 2; ctx.moveTo(cx, cy - q); ctx.lineTo(cx + q, cy); ctx.lineTo(cx, cy + q); ctx.lineTo(cx - q, cy); ctx.closePath(); ctx.stroke(); }
  } else if (c.texture === 'chalk') {
    ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.lineWidth = 14 * u; ctx.beginPath(); ctx.moveTo(W * 0.5, H * 1.05); ctx.lineTo(W * 1.1, H * 0.2); ctx.moveTo(W * 0.5, H * 1.05); ctx.lineTo(-W * 0.1, H * 0.2); ctx.stroke();
  } else {
    const r = ctx.createRadialGradient(W * 0.5, -H * 0.1, 0, W * 0.5, -H * 0.1, Math.max(W, H) * 0.85); r.addColorStop(0, alpha(mix(c.bg, '#ffffff', 0.35), 0.55)); r.addColorStop(1, alpha(c.bg, 0)); ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
  }
}

/** 逐行從下往上滑出的文字區塊；*星號* 包住的字會變成強調色 */
function lines(ctx, s, x, y, w, h, px, c, t, { at = 0.1, weight = 800, color, align = 'left', valign = 'top', step = 0.12, maxLines } = {}) {
  const plain = String(s || '').replace(/\*/g, ''), hot = new Set(); let on = false, n = 0;
  for (const ch of String(s || '')) { if (ch === '*') on = !on; else { if (on) hot.add(n); n += ch.length; } }
  const keep = [...String(s || '').matchAll(/\*([^*]+)\*/g)].map((m) => m[1]).filter((k) => k.length <= 8), f = fit(ctx, plain, w, h, px, { w: weight, maxLines, min: px * 0.3, keep }), y0 = valign === 'middle' ? y + (h - f.h) / 2 : valign === 'bottom' ? y + h - f.h : y; let ptr = 0;
  f.lines.forEach((ln, i) => {
    const k = ease.out(seg(t, at + i * step, at + 0.5 + i * step)); while (ptr < plain.length && ln && plain[ptr] !== ln[0]) ptr++;
    const start = ptr; ptr += ln.length; if (k <= 0) return;
    const ly = y0 + i * f.lh; ctx.save(); ctx.beginPath(); ctx.rect(x - f.px, ly - f.px * 0.12, w + f.px * 2, f.lh * 1.12); ctx.clip();
    ctx.font = font(f.px, weight); let cx = align === 'center' ? x + (w - ctx.measureText(ln).width) / 2 : x; const by = ly + f.px * 0.96 + (1 - k) * f.lh;
    for (let q = 0; q < ln.length;) { const h0 = hot.has(start + q); let e = q + 1; while (e < ln.length && hot.has(start + e) === h0) e++; const run = ln.slice(q, e); text(ctx, run, cx, by, f.px, { w: weight, color: h0 ? c.accent : color || c.ink }); cx += ctx.measureText(run).width; q = e; }
    ctx.restore();
  });
  return { bottom: y0 + f.h, px: f.px, top: y0 };
}

function head(ctx, f, s, c, t) {
  if (!s.title && !s.sub) return f.y;
  const { u } = f, r = lines(ctx, s.title, f.x, f.y, f.w, 190 * u, (f.portrait ? 84 : 76) * u, c, t, { at: 0, maxLines: 2 }); let y = r.bottom;
  if (s.sub) y = lines(ctx, s.sub, f.x, y + 8 * u, f.w, 100 * u, (f.portrait ? 42 : 36) * u, c, t, { at: 0.15, weight: 500, color: c.sub, maxLines: 2 }).bottom;
  const k = ease.out(seg(t, 0.1, 0.7)); ctx.fillStyle = c.line; ctx.fillRect(f.x, y + 22 * u, f.w * k, Math.max(1, 3 * u));
  return y + 52 * u;
}

function drawAsset(ctx, f, c, ref, box, t, dur, v, env, seed = 7) {
  if (String(ref).startsWith('media:')) {
    const m = env.media?.get(ref.slice(6)); if (!m) return;
    if (m.kind === 'lottie') { const total = m.anim.totalFrames; m.anim.goToAndStop(((t * m.anim.frameRate) % total), true); sprite(ctx, m.canvas, box.x, box.y, box.w, box.h); return; }
    const k = ease.out(seg(t, 0, 0.35)); ctx.save(); ctx.globalAlpha *= k; sprite(ctx, m.img, box.x, box.y, box.w, box.h, box.cover ? 'cover' : 'contain'); ctx.restore(); return;
  }
  const a = asset(ref); if (!a) return;
  ctx.save(); a.draw(ctx, { ...box, W: f.W, H: f.H, p: clamp(t / dur), t, dur, c, u: f.u, r: rng(seed), v: { ...defaultsOf(a), ...v } }); ctx.restore();
}

function portraitOf(ctx, p, x, y, w, h, c, env) {
  const img = p.photo && env.photos?.get(p.photo), team = findTeam(p.team);
  if (img) { ctx.save(); rr(ctx, x, y, w, h, Math.min(w, h) * 0.04); ctx.clip(); ctx.fillStyle = c.surface; ctx.fillRect(x, y, w, h); sprite(ctx, img, x, y, w, h, 'cover'); ctx.restore(); return; }
  const s = Math.min(w / 200, h / 220); jersey(ctx, x + (w - 200 * s) / 2, y + (h - 220 * s) / 2, 200 * s, 220 * s, { color: team?.color || c.muted, color2: team?.color2 || '#ffffff', number: p.number, name: team?.abbr || '' });
}
const nameOf = (p) => p.name_zh || p.name_en || p.name || '球員';

const DRAW = {
  title(ctx, f, s, c, t, env) {
    const { u } = f, has = !!s.asset;
    if (f.portrait) {
      if (has) drawAsset(ctx, f, c, s.asset, { x: f.x, y: f.y, w: f.w, h: f.h * 0.38 }, t, s.dur, s.v, env);
      const y = has ? f.y + f.h * 0.42 : f.y + f.h * 0.12, r = lines(ctx, s.title, f.x, y, f.w, f.h * 0.4, 158 * u, c, t, { weight: 900, valign: has ? 'top' : 'middle' });
      if (s.sub) lines(ctx, s.sub, f.x, r.bottom + 26 * u, f.w, f.h * 0.16, 46 * u, c, t, { at: 0.45, weight: 500, color: c.sub });
    } else {
      const w = has ? f.w * 0.6 : f.w * 0.94; if (has) drawAsset(ctx, f, c, s.asset, { x: f.x + f.w * 0.64, y: f.y + f.h * 0.1, w: f.w * 0.36, h: f.h * 0.76 }, t, s.dur, s.v, env);
      const r = lines(ctx, s.title, f.x, f.y + f.h * 0.1, w, f.h * 0.56, 150 * u, c, t, { weight: 900, valign: 'middle' });
      if (s.sub) lines(ctx, s.sub, f.x, r.bottom + 28 * u, w, f.h * 0.2, 44 * u, c, t, { at: 0.45, weight: 500, color: c.sub });
    }
  },
  player(ctx, f, s, c, t, env) {
    const { u } = f, p = s.player || {}, k = ease.out(seg(t, 0, 0.6)), st = (s.stats || []).slice(0, 8), team = findTeam(p.team);
    const info = [team?.zh || p.team, p.position, p.number && `${p.number} 號`].filter(Boolean).join('・');
    const pw = f.portrait ? f.w * 0.42 : f.w * 0.3, ph = f.portrait ? f.h * 0.27 : f.h * 0.86, px = f.x - (1 - k) * 80 * u;
    ctx.save(); ctx.globalAlpha *= k; portraitOf(ctx, p, px, f.y + (f.portrait ? 0 : f.h * 0.05), pw, ph, c, env); ctx.restore();
    const nx = f.x + pw + 44 * u, nw = f.w - pw - 44 * u, zh = p.name_zh, r = lines(ctx, nameOf(p), nx, f.y + (f.portrait ? ph * 0.1 : f.h * 0.04), nw, (f.portrait ? ph * 0.5 : f.h * 0.22), 120 * u, c, t, { weight: 900, maxLines: 2 });
    let y = r.bottom + 8 * u; if (zh && p.name_en) y = lines(ctx, p.name_en, nx, y, nw, 52 * u, 40 * u, c, t, { at: 0.2, weight: 500, color: c.sub, maxLines: 1 }).bottom;
    if (info) y = lines(ctx, info, nx, y + 6 * u, nw, 60 * u, 34 * u, c, t, { at: 0.28, weight: 500, color: c.sub, maxLines: 1 }).bottom;
    const by = f.portrait ? f.y + ph + 50 * u : y + 34 * u, bx = f.portrait ? f.x : nx, bw = f.portrait ? f.w : nw; let sy = by;
    if (s.sub) { text(ctx, s.sub, bx, by + 26 * u, 32 * u, { color: c.ink, w: 700, max: bw }); sy += 52 * u; }
    const bh = f.y + f.h - sy, cols = st.length <= 3 && bw > 700 * u ? st.length || 1 : st.length <= 4 ? 2 : bw > 900 * u ? 4 : bw > 640 * u ? 3 : 2, rows = Math.ceil(st.length / cols), g = 14 * u, cw = (bw - g * (cols - 1)) / cols, ch = Math.min((bh - g * (rows - 1)) / rows, 230 * u);
    st.forEach((q, i) => plate(ctx, bx + (i % cols) * (cw + g), sy + Math.floor(i / cols) * (ch + g), cw, ch, q, c, u, t - 0.35 - i * 0.08));
    if (!st.length) text(ctx, '資料庫還沒有這位球員的數據', bx, sy + 60 * u, 34 * u, { color: c.sub, w: 500, max: bw });
  },
  compare(ctx, f, s, c, t, env) {
    const { u } = f, [A, B] = [s.players?.[0] || {}, s.players?.[1] || {}], top = s.title ? head(ctx, f, s, c, t) : f.y, ph = Math.min(f.portrait ? f.h * 0.2 : f.h * 0.26, 260 * u), pw = ph * 0.95, k = ease.out(seg(t, 0.1, 0.7)), cx = f.x + f.w / 2;
    [[A, -1, 0], [B, 1, 1]].forEach(([p, d, i]) => {
      const x = d < 0 ? f.x - (1 - k) * 90 * u : f.x + f.w - pw + (1 - k) * 90 * u; ctx.save(); ctx.globalAlpha *= k; portraitOf(ctx, p, x, top, pw, ph, c, env);
      const room = f.w / 2 - pw - 60 * u, tx = d < 0 ? x + pw + 26 * u : x - 26 * u, al = d < 0 ? 'left' : 'right', side = room > 210 * u;
      if (side) { ctx.fillStyle = c.series[i]; ctx.fillRect(d < 0 ? tx : tx - 64 * u, top + ph * 0.2, 64 * u, 10 * u); text(ctx, nameOf(p), tx, top + ph * 0.54, 66 * u, { w: 900, color: c.ink, align: al, max: room }); if (p.team) text(ctx, findTeam(p.team)?.zh || p.team, tx, top + ph * 0.74, 32 * u, { w: 500, color: c.sub, align: al, max: room }); }
      else { ctx.fillStyle = c.series[i]; ctx.fillRect(x, top + ph + 12 * u, pw, 8 * u); text(ctx, nameOf(p), d < 0 ? f.x : f.x + f.w, top + ph + 70 * u, 54 * u, { w: 900, color: c.ink, align: al, max: f.w * 0.47 }); }
      ctx.restore();
      if (!i) f._side = side;
    });
    text(ctx, 'VS', cx, top + ph * 0.6, 72 * u, { w: 900, color: c.accent, align: 'center' });
    const items = (s.items || []).slice(0, 8), y0 = top + ph + (f._side ? 34 : 110) * u, free = f.y + f.h - y0, few = items.length <= 3, rh = Math.min(free / (items.length || 1), (f.portrait ? 190 : few ? 210 : 150) * u), y1 = y0 + (free - rh * items.length) * 0.4, mid = Math.min(f.w * 0.24, 230 * u), px = Math.min(rh * 0.5, (few ? 84 : 64) * u), vw = Math.max(150 * u, px * 2.5);
    items.forEach((q, i) => {
      const y = y1 + rh * (i + 0.5), g = ease.out(seg(t, 0.6 + i * 0.12, 1.4 + i * 0.12)); if (g <= 0) return; const max = Math.max(Math.abs(q.a || 0), Math.abs(q.b || 0), 1e-9), win = q.a == null || q.b == null || q.a === q.b ? 0 : (q.low ? q.a < q.b : q.a > q.b) ? -1 : 1, bw = f.w / 2 - mid / 2 - vw;
      text(ctx, q.label, cx, y, Math.min(rh * 0.32, (few ? 44 : 36) * u), { color: c.sub, w: 500, align: 'center', base: 'middle', max: mid });
      [[q.a, -1, 0], [q.b, 1, 1]].forEach(([v, d, j]) => { const len = bw * (Math.abs(v || 0) / max) * g, x0 = cx + d * (mid / 2), th = Math.min(rh * 0.36, (few ? 48 : 36) * u); ctx.fillStyle = win === d || !win ? c.series[j] : alpha(c.series[j], 0.42); ctx.beginPath(); ctx.roundRect(d < 0 ? x0 - len : x0, y - th / 2, len, th, d < 0 ? [5 * u, 0, 0, 5 * u] : [0, 5 * u, 5 * u, 0]); ctx.fill(); text(ctx, format(v, q.fmt), x0 + d * (len + 16 * u), y, px, { color: win === d || !win ? c.ink : c.sub, w: win === d ? 900 : 500, align: d < 0 ? 'right' : 'left', base: 'middle', max: vw - 10 * u }); });
    });
    if (!items.length) text(ctx, '還沒有可以比較的數據', cx, y0 + 80 * u, 36 * u, { color: c.sub, w: 500, align: 'center' });
  },
  stat(ctx, f, s, c, t, env) {
    const { u } = f, k = ease.out(seg(t, 0.25, 1.5)), v = Number(s.value), num = s.value !== '' && s.value != null && Number.isFinite(v), str = num ? format(v * k, s.fmt || 'auto') : String(s.value || '—');
    if (s.asset) drawAsset(ctx, f, c, s.asset, f.portrait ? { x: f.x, y: f.y, w: f.w, h: f.h * 0.3 } : { x: f.x + f.w * 0.64, y: f.y + f.h * 0.12, w: f.w * 0.36, h: f.h * 0.7 }, t, s.dur, s.v, env);
    const w = s.asset && !f.portrait ? f.w * 0.62 : f.w, top = f.y + f.h * (f.portrait ? (s.asset ? 0.34 : 0.17) : 0.05), hh = f.y + f.h - top;
    let y = lines(ctx, s.title, f.x, top, w, hh * 0.2, 60 * u, c, t, { weight: 700, color: c.sub, maxLines: 2 }).bottom;
    const full = num ? format(v, s.fmt || 'auto') : str; let px = Math.min(430 * u, hh * 0.5); const un = s.unit ? 0.24 : 0, tw = measure(ctx, full, px, 800) + (s.unit ? measure(ctx, s.unit, px * un, 700) + 20 * u : 0); if (tw > w) px *= w / tw;
    ctx.save(); ctx.globalAlpha *= seg(t, 0.15, 0.4); text(ctx, str, f.x - px * 0.02, y + px * 0.86, px, { w: 800, color: c.accent }); if (s.unit) text(ctx, s.unit, f.x + measure(ctx, full, px, 800) + 20 * u, y + px * 0.86, px * un, { color: c.ink }); ctx.restore();
    if (s.body) lines(ctx, s.body, f.x, y + px * 1.02, w, f.y + f.h - y - px * 1.02, 46 * u, c, t, { at: 1, weight: 500 });
  },
  chart(ctx, f, s, c, t) { const y = head(ctx, f, s, c, t); drawChart(ctx, { x: f.x, y, w: f.w, h: f.y + f.h - y }, s.chart, t, s.dur, c, f.u); },
  motion(ctx, f, s, c, t, env) {
    const { u } = f, th = s.title || s.sub ? f.h * (f.portrait ? 0.26 : 0.24) : 0;
    if (s.asset) drawAsset(ctx, f, c, s.asset, { x: f.x, y: f.y, w: f.w, h: f.h - th - 20 * u }, t, s.dur, s.v, env);
    if (th) { const r = lines(ctx, s.title, f.x, f.y + f.h - th, f.w, th * (s.sub ? 0.66 : 1), 92 * u, c, t, { weight: 900, maxLines: 2 }); if (s.sub) lines(ctx, s.sub, f.x, r.bottom + 6 * u, f.w, th * 0.3, 38 * u, c, t, { at: 0.35, weight: 500, color: c.sub }); }
  },
  text(ctx, f, s, c, t) {
    const y = s.title ? head(ctx, f, { title: s.title }, c, t) : f.y; const per = clamp((s.dur - 1.6) / Math.max(1, String(s.body || '').length / 14), 0.12, 0.8);
    lines(ctx, s.body, f.x, y, f.w, f.y + f.h - y, 92 * f.u, c, t, { at: 0.3, step: per, weight: 800, valign: s.title ? 'top' : 'middle' });
  },
  sketch(ctx, f, s, c, t, env) {
    const y = head(ctx, f, s, c, t), b = { x: f.x, y, w: f.w, h: f.y + f.h - y }, u = f.u, X = (v) => b.x + (clamp(v, 0, 100) / 100) * b.w, Y = (v) => b.y + (clamp(v, 0, 100) / 100) * b.h, S = Math.min(b.w, b.h) / 100;
    const col = (n) => ({ ink: c.ink, sub: c.sub, accent: c.accent, muted: c.muted, blue: c.series[1], red: c.series[2], one: c.series[0] }[n] || c.ink);
    (s.shapes || []).slice(0, 40).forEach((q, i) => {
      const k = ease.out(seg(t, Number(q.at) || 0, (Number(q.at) || 0) + 0.6)); if (k <= 0) return; ctx.save(); ctx.fillStyle = ctx.strokeStyle = col(q.color); ctx.lineWidth = 6 * u; ctx.lineCap = ctx.lineJoin = 'round';
      const x = X(q.x), yy = Y(q.y), x2 = X(q.x2), y2 = Y(q.y2);
      if (q.shape === 'line' || q.shape === 'arrow') { const ex = lerp(x, x2, k), ey = lerp(yy, y2, k); ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(ex, ey); ctx.stroke(); if (q.shape === 'arrow') { const g = Math.atan2(y2 - yy, x2 - x), l = 24 * u; ctx.beginPath(); ctx.moveTo(ex - Math.cos(g - 0.5) * l, ey - Math.sin(g - 0.5) * l); ctx.lineTo(ex, ey); ctx.lineTo(ex - Math.cos(g + 0.5) * l, ey - Math.sin(g + 0.5) * l); ctx.stroke(); } }
      else if (q.shape === 'arc') { ctx.beginPath(); const mx = (x + x2) / 2, my = Math.min(yy, y2) - Math.abs(x2 - x) * 0.4; for (let j = 0; j <= 30; j++) { const g = (j / 30) * k; ctx[j ? 'lineTo' : 'moveTo']((1 - g) ** 2 * x + 2 * g * (1 - g) * mx + g * g * x2, (1 - g) ** 2 * yy + 2 * g * (1 - g) * my + g * g * y2); } ctx.stroke(); }
      else if (q.shape === 'rect') { rr(ctx, x, yy, (x2 - x) * k, y2 - yy, 8 * u); ctx.globalAlpha *= 0.9; ctx.fill(); }
      else if (q.shape === 'circle') { ctx.beginPath(); ctx.arc(x, yy, Math.max(1, (q.size || 6) * S * k), 0, 7); ctx.fill(); }
      else if (q.shape === 'ball') ball(ctx, x, yy, Math.max(2, (q.size || 5) * S * k), t * 2);
      else if (q.shape === 'text') { ctx.globalAlpha *= k; text(ctx, q.text, clamp(x, b.x, b.x + b.w), yy + (1 - k) * 20 * u, clamp((q.size || 6) * S, 24 * u, 150 * u), { color: col(q.color), w: 800, align: 'center', base: 'middle', max: Math.max(60 * u, 2 * Math.min(x - b.x, b.x + b.w - x) + 40 * u) }); }
      else if (asset(q.shape)) drawAsset(ctx, f, c, q.shape, { x, y: yy, w: x2 - x, h: y2 - yy }, t - (Number(q.at) || 0), s.dur, { text: q.text }, env, i + 3);
      ctx.restore();
    });
  },
  outro(ctx, f, s, c, t, env, pr) {
    const { u } = f, r = Math.min(f.w, f.h) * 0.13, cy = f.y + f.h * 0.24, k = ease.out(seg(t, 0, 1)); ball(ctx, lerp(-r, f.W / 2, k), cy, r, (1 - k) * -9 + t * 0.4);
    const q = lines(ctx, s.title || '感謝收看', f.x, cy + r + 40 * u, f.w, f.h * 0.28, 120 * u, c, t, { at: 0.5, align: 'center', weight: 900, maxLines: 2 });
    const e = lines(ctx, s.sub, f.x, q.bottom + 14 * u, f.w, 120 * u, 42 * u, c, t, { at: 0.7, align: 'center', weight: 500, color: c.sub }); if (pr.handle) { ctx.save(); ctx.globalAlpha *= seg(t, 0.9, 1.3); text(ctx, pr.handle, f.W / 2, e.bottom + 72 * u, 50 * u, { color: c.accent, align: 'center', max: f.w, plain: true }); ctx.restore(); }
  },
};

/** 掛在計分板上的數字牌：先翻牌再定格 */
function plate(ctx, x, y, w, h, q, c, u, t) {
  const k = ease.out(seg(t, 0, 0.5)); if (k <= 0) return;
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(1, k); ctx.translate(-w / 2, -h / 2); rr(ctx, 0, 0, w, h, 8 * u); ctx.fillStyle = c.plate; ctx.fill();
  ctx.fillStyle = alpha(c.plateInk, 0.22); for (const px of [14 * u, w - 14 * u]) { ctx.beginPath(); ctx.arc(px, 14 * u, 4 * u, 0, 7); ctx.fill(); }
  text(ctx, format(Number(q.value) * (t < 0.9 ? ease.out(seg(t, 0, 0.9)) : 1), q.fmt), w / 2, h * 0.63, Math.min(h * 0.58, 130 * u), { w: 800, color: c.plateInk, align: 'center', max: w * 0.86 });
  text(ctx, q.label, w / 2, h * 0.87, Math.min(h * 0.17, 32 * u), { w: 500, color: alpha(c.plateInk, 0.78), align: 'center', max: w * 0.9 }); ctx.restore();
}

/** 字幕：時間表和 SRT 檔共用。同一個場景固定保留最高的那一句，畫面才不會跳動 */
function caption(ctx, f, project, s, c, t) {
  if (project.captions === false) return 0; let from = 0; for (const q of project.scenes) { if (q === s) break; from += q.dur; }
  const here = cuesNow(project).filter((q) => Math.min(q.e, from + s.dur) - Math.max(q.s, from) > 0.3); if (!here.length) return 0;
  const px = (f.portrait ? 44 : 38) * f.u, fold = (q) => twoLines(q.text).split('\n').flatMap((l) => wrap(ctx, l, px, f.w * 0.94, 700)).slice(0, 3), cur = here.find((q) => from + t >= q.s && from + t < q.e), max = Math.max(...here.map((q) => fold(q).length)), lh = px * 1.34, H = max * lh + 24 * f.u, y0 = f.y + f.h - 44 * f.u - H, ls = cur ? fold(cur) : [];
  ls.forEach((l, i) => { const w = measure(ctx, l, px, 700) + 32 * f.u, y = y0 + (max - ls.length + i) * lh; ctx.fillStyle = c.dark ? 'rgba(0,0,0,.62)' : 'rgba(20,36,28,.9)'; ctx.fillRect(f.W / 2 - w / 2, y, w, lh + 0.5); text(ctx, l, f.W / 2, y + lh * 0.72, px, { color: '#fff', align: 'center' }); });
  return H + 14 * f.u;
}

function drawScene(ctx, W, H, project, s, t, env) {
  const f = frameOf(W, H), c = resolveTheme(s.theme || project.theme, project.team);
  ctx.save(); backdrop(ctx, f, c, t);
  if (s.bg) { const a = asset(s.bg); if (a) drawAsset(ctx, f, c, s.bg, { x: 0, y: 0, w: W, h: H }, t, 1e9, {}, env); else drawAsset(ctx, f, c, s.bg, { x: 0, y: 0, w: W, h: H, cover: true }, t + 1, 1e9, {}, env); if (!a) { ctx.fillStyle = alpha(c.bg2, 0.62); ctx.fillRect(0, 0, W, H); } }
  const foot = 44 * f.u, cap = caption(ctx, f, project, s, c, t), body = { ...f, h: f.h - foot - cap };
  (DRAW[s.type] || DRAW.title)(ctx, body, s, c, t, env, project);
  const px = 25 * f.u, fy = f.y + f.h - 6 * f.u, src = s.source ?? project.credit;
  if (src && s.type !== 'outro') text(ctx, src, f.x, fy, px, { color: c.sub, w: 500, max: f.w * 0.66 }); else if (src) text(ctx, src, W / 2, fy, px, { color: c.sub, w: 500, align: 'center', max: f.w });
  if (project.handle && s.type !== 'outro') text(ctx, project.handle, f.x + f.w, fy, px, { color: c.sub, w: 500, align: 'right', max: f.w * 0.3, plain: true });
  (s.overlays || []).forEach((o, i) => {
    const lt = t - (o.start || 0); if (lt < 0 || lt > o.dur) return; const box = overlayBox(o, W, H); ctx.save(); ctx.globalAlpha *= o.opacity ?? 1; drawAsset(ctx, f, o.color ? { ...c, accent: o.color } : c, o.asset, box, lt, o.dur, o.v, env, i * 13 + 5); ctx.restore();
  });
  ctx.restore();
}
/** 疊加素材在畫面上的位置（拖曳時也用同一個計算） */
export function overlayBox(o, W, H) {
  const a = asset(o.asset); if (a?.full) return { x: 0, y: 0, w: W, h: H };
  const b = a?.box, m = Math.min(W, H), w = (b ? b[0] * Math.min(W, H * 1.4) : 0.42 * m) * (o.scale || 1), h = (b ? b[1] * Math.min(H, W * 1.2) : 0.42 * m) * (o.scale || 1);
  // 換比例時不讓素材跑出畫面
  const fit = (p, L, s) => (s >= L * 0.94 ? L / 2 : Math.min(L * 0.97 - s / 2, Math.max(L * 0.03 + s / 2, p * L))) - s / 2;
  return { x: fit(o.x ?? 0.5, W, w), y: fit(o.y ?? 0.5, H, h), w, h };
}

function cover(ctx, kind, k, f, c) { // k: 0→1 蓋上，1→2 揭開
  const { W, H, u } = f;
  if (kind === 'dip') { ctx.fillStyle = alpha(c.bg2, k < 1 ? k : 2 - k); ctx.fillRect(0, 0, W, H); return; }
  if (kind === 'panels') { const n = W > H ? 8 : 5, m = W > H ? 4 : 8; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const d = ((i + j) / (n + m)) * 0.5, q = k < 1 ? ease.out(seg(k, d, d + 0.5)) : 1 - ease.in(seg(k - 1, d, d + 0.5)); if (q <= 0) continue; const w = W / n, h = H / m; const gap = q > 0.98 && k > 0.9 && k < 1.1 ? 0 : 2 * u; ctx.fillStyle = (i + j) % 2 ? c.plate : mix(c.plate, c.bg, 0.035); ctx.fillRect(i * w + gap, j * h + (h * (1 - q)) / 2, w + 1 - gap, h * q + 1); } return; }
  if (kind === 'ball') { const r = H * 0.62, a = k < 1 ? ease.inOut(k) : 1, z = k > 1 ? ease.inOut(k - 1) : 0, x1 = lerp(-r, W + r, a), x0 = lerp(-r, W + r * 1.2, z); ctx.fillStyle = c.accent; ctx.fillRect(x0, 0, Math.max(0, x1 - x0), H); if (k < 1.02) ball(ctx, x1, H / 2, r, (x1 / r) * 1); return; }
  if (kind === 'chalk') { ctx.save(); ctx.strokeStyle = '#f7f5ec'; const D = W + H; ctx.lineWidth = D * 0.105; ctx.lineCap = 'round'; for (let i = 0; i < 9; i++) { const o = (i / 8) * D, q = k < 1 ? ease.out(seg(k, i * 0.06, i * 0.06 + 0.5)) : 1, z = k > 1 ? ease.in(seg(k - 1, i * 0.06, i * 0.06 + 0.5)) : 0; if (q <= z) continue; const P = (g) => [lerp(o, o - H, g) + H * 0.1, lerp(-H * 0.12, H * 1.12, g)]; ctx.beginPath(); ctx.moveTo(...P(z)); ctx.lineTo(...P(q)); ctx.stroke(); } ctx.restore(); }
}

export function drawFrame(ctx, W, H, project, t, env = {}) {
  const tl = timeline(project); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);
  if (!tl.length) { const c = resolveTheme(project.theme, project.team), f = frameOf(W, H); backdrop(ctx, f, c, 0); text(ctx, '還沒有場景', W / 2, H / 2, 64 * f.u, { color: c.sub, align: 'center' }); return; }
  t = clamp(t, 0, duration(project) - 1e-4); const cur = tl.find((q) => t < q.end) || tl.at(-1), lt = t - cur.start, next = tl[cur.i + 1], kind = cur.scene.trans || 'cut', nk = next?.scene.trans || 'cut', half = TD / 2, f = frameOf(W, H);
  const mx = mixAt(tl, cur.i, t);
  if (mx) {
    drawMix(ctx, W, H, mx, t, resolveTheme(project.theme, project.team), (x, s, st) => drawScene(x, W, H, project, s, st, env)); return;
  }
  if (cur.i && kind === 'slide' && lt < TD * 0.8) {
    const k = ease.inOut(lt / (TD * 0.8)), pv = tl[cur.i - 1]; for (const [s, st, dx] of [[pv.scene, pv.scene.dur - 1e-3, -W * k], [cur.scene, lt, W * (1 - k)]]) { ctx.save(); ctx.beginPath(); ctx.rect(dx, 0, W, H); ctx.clip(); ctx.translate(dx, 0); drawScene(ctx, W, H, project, s, st, env); ctx.restore(); } return;
  }
  drawScene(ctx, W, H, project, cur.scene, lt, env); const th = resolveTheme(project.theme, project.team);
  if (cur.i && lt < half && !['cut', 'slide'].includes(kind) && !MIXES[kind]) cover(ctx, kind, 1 + lt / half, f, th);
  if (next && cur.end - t < half && !['cut', 'slide'].includes(nk) && !MIXES[nk]) cover(ctx, nk, 1 - (cur.end - t) / half, f, th);
}

/** 專案用到的所有文字，讓網頁字型在開始繪製前先載入完成 */
export function allText(project) { return [...new Set(JSON.stringify({ ...project, media: 0, music: 0 }) + '0123456789.%—感謝收看還沒有資料庫這位球員的數據捕手視角其他英尺公里約號')].join(''); }
