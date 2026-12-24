// 內建動畫素材庫：全部由程式即時繪製，CC0 授權，可商用、免標註
// draw(ctx, a)：a = { x,y,w,h 繪製範圍, W,H 整個畫面, p 進度 0..1, t 秒, c 配色, u 縮放單位, r 亂數, v 參數 }
import { seg, ease, lerp, clamp, alpha, mix, inkOn } from '../util.js';
import { ball, text, rr, wrap, font, measure } from './draw.js';

const TAU = Math.PI * 2;
const fadeOut = (p, from = 0.88) => 1 - seg(p, from, 1);
const A = (id, name, cat, tags, draw, extra = {}) => ({ id, name, cat, tags, draw, dur: 2.5, ...extra });

function bat(ctx, len) {
  ctx.beginPath(); ctx.moveTo(0, -len * 0.018); ctx.lineTo(len * 0.35, -len * 0.02); ctx.quadraticCurveTo(len * 0.6, -len * 0.045, len * 0.95, -len * 0.05);
  ctx.quadraticCurveTo(len * 1.02, 0, len * 0.95, len * 0.05); ctx.quadraticCurveTo(len * 0.6, len * 0.045, len * 0.35, len * 0.02); ctx.lineTo(0, len * 0.018); ctx.closePath();
  ctx.fillStyle = '#c98e4f'; ctx.fill();
  ctx.fillStyle = '#2b2119'; ctx.fillRect(0, -len * 0.021, len * 0.22, len * 0.042);
  ctx.beginPath(); ctx.arc(0, 0, len * 0.034, 0, TAU); ctx.fillStyle = '#8f5f2e'; ctx.fill();
}
function star(ctx, x, y, r1, r2, n, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, r = i % 2 ? r2 : r1; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath();
}

export const ASSETS = [
  // ── 棒球 ─────────────────────────────
  A('ball-spin', '旋轉棒球', '棒球', '球 投球 開場', (ctx, a) => {
    const r = Math.min(a.w, a.h) * 0.42 * ease.back(seg(a.p, 0, 0.25));
    if (r > 0) ball(ctx, a.x + a.w / 2, a.y + a.h / 2, r, a.t * 2.4);
  }),
  A('bat-swing', '揮棒擊球', '棒球', '打擊 揮棒 安打', (ctx, a) => {
    const s = Math.min(a.w, a.h), cx = a.x + a.w * 0.36, cy = a.y + a.h * 0.56, hit = 0.42;
    const ang = lerp(2.75, 0.05, ease.in(seg(a.p, 0.12, hit))) - lerp(0, 1.9, ease.out(seg(a.p, hit, 0.75)));
    const ix = cx + Math.cos(0.05) * s * 0.52, iy = cy + Math.sin(0.05) * s * 0.52;
    for (let i = 4; i > 0; i--) { ctx.save(); ctx.globalAlpha *= 0.09 * seg(a.p, 0.2, 0.4) * fadeOut(a.p, 0.6); ctx.translate(cx, cy); ctx.rotate(ang + i * 0.11); bat(ctx, s * 0.62); ctx.restore(); }
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); bat(ctx, s * 0.62); ctx.restore();
    if (a.p < hit) { const k = seg(a.p, 0, hit); ball(ctx, lerp(a.x + a.w * 1.05, ix, k), lerp(a.y + a.h * 0.42, iy, k), s * 0.05, a.t * 9); }
    else {
      const k = ease.out(seg(a.p, hit, 1));
      ball(ctx, lerp(ix, a.x + a.w * 1.08, k), lerp(iy, a.y - a.h * 0.12, k), s * 0.05 * (1 + k * 0.5), a.t * 12);
      const b = seg(a.p, hit, hit + 0.22);
      if (b < 1) { ctx.save(); ctx.globalAlpha *= 1 - b; star(ctx, ix, iy, s * 0.26 * ease.out(b), s * 0.09 * ease.out(b), 9, 0.3); ctx.fillStyle = a.c.accent; ctx.fill(); ctx.restore(); }
    }
  }),
  A('homerun-arc', '全壘打軌跡', '棒球', '全壘打 飛行 距離 轟', (ctx, a) => {
    const { x, y, w, h, c, u } = a, gy = y + h * 0.88, x0 = x + w * 0.07, x1 = x + w * 0.93, wall = x + w * 0.72, k = ease.inOut(seg(a.p, 0.08, 0.7));
    ctx.fillStyle = alpha(c.muted, 0.35);
    for (let i = 0; i < 5; i++) { rr(ctx, wall + w * 0.015 + i * w * 0.045, gy - h * (0.2 + i * 0.055), w * 0.041, h * (0.2 + i * 0.055), 2); ctx.fill(); }
    ctx.fillStyle = c.accent; ctx.fillRect(wall - w * 0.004, gy - h * 0.17, w * 0.012, h * 0.17);
    ctx.fillStyle = c.line; ctx.fillRect(x, gy, w, Math.max(2, 3 * u));
    const pt = (t) => [lerp(x0, x1, t), gy - h * 0.06 - Math.sin(Math.PI * Math.min(1, t * 0.86)) * h * 0.68];
    ctx.save(); ctx.beginPath();
    for (let i = 0; i <= 60 * k; i++) { const [px, py] = pt(i / 60); ctx[i ? 'lineTo' : 'moveTo'](px, py); }
    ctx.strokeStyle = c.ink; ctx.lineWidth = 5 * u; ctx.setLineDash([3 * u, 15 * u]); ctx.lineCap = 'round'; ctx.stroke(); ctx.restore();
    const [bx, by] = pt(k); ball(ctx, bx, by, 24 * u, a.t * 7);
    const ft = Number(a.v.value) || 0;
    if (ft) {
      const n = Math.round(ft * k), px = Math.min(h * 0.26, w * 0.15);
      const nw = measure(ctx, `${ft}`, px, 800), uw = measure(ctx, '英尺', px * 0.32, 700), lx = x + w * 0.42 - (nw + uw + 12 * u) / 2, ly = gy - h * 0.26;
      text(ctx, `${n}`, lx, ly, px, { color: c.ink, w: 800 });
      text(ctx, '英尺', lx + nw + 12 * u, ly, px * 0.32, { color: c.sub });
      text(ctx, `約 ${Math.round(n * 0.3048)} 公尺`, lx, ly + px * 0.42, px * 0.27, { color: c.sub, w: 500 });
    }
  }, { dur: 3.5, params: { value: ['飛行距離（英尺）', 'number', ''] } }),
  A('pitch-tunnel', '投球進壘', '棒球', '投手 好球帶 球種 球速', (ctx, a) => {
    const { x, y, w, h, c, u } = a, zh = h * 0.6, zw = Math.min(w * 0.42, zh * 0.8), zx = x + w * 0.5 - zw / 2, zy = y + h * 0.24, k = ease.in(seg(a.p, 0.15, 0.55));
    ctx.save(); ctx.globalAlpha *= seg(a.p, 0, 0.12);
    ctx.strokeStyle = c.sub; ctx.lineWidth = 2 * u;
    for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(zx + (zw * i) / 3, zy); ctx.lineTo(zx + (zw * i) / 3, zy + zh); ctx.moveTo(zx, zy + (zh * i) / 3); ctx.lineTo(zx + zw, zy + (zh * i) / 3); ctx.globalAlpha = 0.4; ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.lineWidth = 5 * u; ctx.strokeStyle = c.ink; ctx.strokeRect(zx, zy, zw, zh);
    ctx.restore();
    const pos = (t) => [lerp(x + w * 0.34, zx + zw * 0.8, t) - Math.sin(t * Math.PI) * w * 0.05, lerp(y + h * 0.06, zy + zh * 0.8, t * t), lerp(5 * u, zw * 0.13, t)];
    for (let i = 1; i <= 8; i++) { const t = k - i * 0.06; if (t > 0) { const [px, py, r] = pos(t); ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fillStyle = alpha(c.accent, 0.3 - i * 0.03); ctx.fill(); } }
    if (a.p > 0.12) { const [px, py, r] = pos(k); ball(ctx, px, py, r, a.t * 10 * (1 - seg(a.p, 0.5, 0.56))); }
    const s = ease.out(seg(a.p, 0.58, 0.75));
    if (s > 0 && (a.v.text || a.v.value)) {
      ctx.save(); ctx.globalAlpha *= s;
      const lx = zx + zw + 26 * u, room = x + w - lx, side = room > 120 * u;
      const tx = side ? lx : x + w / 2, al = side ? 'left' : 'center', ty = side ? zy + zh * 0.45 : zy - 20 * u;
      if (a.v.value) text(ctx, `${a.v.value}`, tx, ty, Math.min(120 * u, h * 0.2), { color: c.ink, w: 800, align: al, max: side ? room : w });
      if (a.v.text) text(ctx, a.v.text, tx, side ? ty + 46 * u : zy + zh + 48 * u, 36 * u, { color: c.sub, align: al, max: side ? room : w });
      ctx.restore();
    }
  }, { dur: 3, params: { text: ['球種', 'text', ''], value: ['球速', 'text', ''] } }),
  A('bases', '繞壘得分', '棒球', '跑壘 盜壘 壘包 得分', (ctx, a) => {
    const s = Math.min(a.w, a.h) * 0.36, cx = a.x + a.w / 2, cy = a.y + a.h / 2, P = [[0, s], [s, 0], [0, -s], [-s, 0]].map(([dx, dy]) => [cx + dx, cy + dy]);
    ctx.beginPath(); P.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y)); ctx.closePath(); ctx.fillStyle = alpha(a.c.muted, 0.22); ctx.fill(); ctx.strokeStyle = a.c.ink; ctx.lineWidth = 4 * a.u; ctx.stroke();
    const k = ease.inOut(seg(a.p, 0.08, 0.82)) * 4;
    P.forEach(([x, y], i) => { const on = k >= i + (i ? 0 : 3.98), b = s * 0.17; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = on ? a.c.accent : a.c.ink; ctx.fillRect(-b, -b, b * 2, b * 2); ctx.restore(); });
    const i = Math.min(3, Math.floor(k)), f = k - i, [x0, y0] = P[i], [x1, y1] = P[(i + 1) % 4];
    if (k < 4) { ctx.beginPath(); ctx.arc(lerp(x0, x1, f), lerp(y0, y1, f), s * 0.11, 0, TAU); ctx.fillStyle = a.c.series[2]; ctx.fill(); ctx.lineWidth = 4 * a.u; ctx.strokeStyle = a.c.bg; ctx.stroke(); }
  }, { dur: 3 }),
  A('strikeout-k', '三振 K', '棒球', '三振 奪三振 投手', (ctx, a) => {
    const s = Math.min(a.w, a.h) * 0.76, x = a.x + a.w / 2 - s * 0.34, y = a.y + a.h / 2 - s / 2;
    ctx.save(); if (a.v.looking) { ctx.translate(a.x * 2 + a.w, 0); ctx.scale(-1, 1); }
    ctx.lineCap = 'butt'; ctx.lineWidth = s * 0.17; ctx.strokeStyle = a.c.accent;
    const L = [[[0.09, 0], [0.09, 1], 0, 0.2], [[0.7, 0.02], [0.13, 0.6], 0.2, 0.38], [[0.3, 0.42], [0.72, 1], 0.38, 0.54]];
    for (const [p, q, f, t] of L) { const k = ease.out(seg(a.p, f, t)); if (k > 0) { ctx.beginPath(); ctx.moveTo(x + p[0] * s, y + p[1] * s); ctx.lineTo(x + lerp(p[0], q[0], k) * s, y + lerp(p[1], q[1], k) * s); ctx.stroke(); } }
    ctx.restore();
  }, { params: { looking: ['站著不動被三振（反 K）', 'bool', false] } }),
  A('count-lamps', '好壞球燈號', '棒球', '球數 BSO 計分板', (ctx, a) => {
    const n = String(a.v.text || '3-2-2').match(/\d/g)?.map(Number) || [3, 2, 2], rows = [['B', 4, '#39b54a'], ['S', 3, '#f2c230'], ['O', 3, '#e0432f']], s = Math.min(a.h / 3.4, a.w / 5.6);
    let k = 0; const total = n.slice(0, 3).reduce((p, q) => p + q, 0) || 1;
    rows.forEach(([l, m, col], i) => {
      const y = a.y + a.h / 2 + (i - 1) * s * 1.1, x0 = a.x + a.w / 2 - s * 2.4;
      text(ctx, l, x0, y, s * 0.9, { color: a.c.ink, w: 800, align: 'center', base: 'middle' });
      for (let j = 0; j < m - (i ? 0 : 0); j++) {
        const on = j < (n[i] || 0), lit = on && a.p > 0.1 + (0.55 * k) / total; if (on) k++;
        const cx = x0 + s * (1 + j); ctx.beginPath(); ctx.arc(cx, y, s * 0.36, 0, TAU); ctx.fillStyle = lit ? col : alpha(a.c.ink, 0.14); ctx.fill();
        if (lit) { const g = ctx.createRadialGradient(cx, y, 0, cx, y, s * 0.7); g.addColorStop(0, alpha(col, 0.5)); g.addColorStop(1, alpha(col, 0)); ctx.fillStyle = g; ctx.fillRect(cx - s, y - s, s * 2, s * 2); }
      }
    });
  }, { params: { text: ['球數（壞-好-出局）', 'text', '3-2-2'] } }),
  A('radar-gun', '測速槍', '棒球', '球速 初速 mph', (ctx, a) => {
    const v = Number(a.v.value) || 100, k = ease.out(seg(a.p, 0.05, 0.6)), n = v * k, s = Math.min(a.w / 2.2, a.h), cx = a.x + a.w / 2, cy = a.y + a.h * 0.62;
    ctx.lineWidth = s * 0.055; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.5, Math.PI, TAU); ctx.strokeStyle = alpha(a.c.ink, 0.15); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.5, Math.PI, Math.PI + Math.PI * clamp(n / (v > 110 ? 125 : 110))); ctx.strokeStyle = a.c.accent; ctx.stroke();
    text(ctx, n.toFixed(Number.isInteger(v) ? 0 : 1), cx, cy, s * 0.38, { align: 'center', color: a.c.ink, w: 800 });
    text(ctx, `英里／${(n * 1.60934).toFixed(0)} 公里`, cx, cy + s * 0.15, s * 0.1, { align: 'center', color: a.c.sub, w: 500 });
  }, { params: { value: ['時速（英里）', 'number', 100] } }),
  A('flip-board', '翻牌計分', '棒球', '比分 計分板 數字 翻牌', (ctx, a) => {
    const chars = [...String(a.v.text || '5:3')].slice(0, 10), w = Math.min(a.w / chars.length, a.h * 0.68), h = Math.min(a.h, w * 1.42), x0 = a.x + (a.w - w * chars.length) / 2, y = a.y + (a.h - h) / 2;
    chars.forEach((ch, i) => {
      const x = x0 + i * w, plate = !/[:：\-\s]/.test(ch), k = seg(a.p, 0.05 + i * 0.05, 0.4 + i * 0.05), sp = Math.abs(Math.cos(k * Math.PI * 3)), show = k >= 0.84 || !/\d/.test(ch) ? ch : String((i * 7 + Math.floor(k * 9)) % 10);
      if (plate) { rr(ctx, x + w * 0.05, y, w * 0.9, h, w * 0.07); ctx.fillStyle = a.c.plate; ctx.fill(); }
      ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(1, k < 1 && plate ? Math.max(0.05, sp) : 1);
      text(ctx, show, 0, h * 0.03, h * 0.78, { align: 'center', base: 'middle', w: 800, color: plate ? a.c.plateInk : a.c.ink, max: w * 0.82 }); ctx.restore();
      if (plate) { ctx.fillStyle = alpha(a.c.plateInk, 0.25); ctx.fillRect(x + w * 0.05, y + h / 2 - 1, w * 0.9, Math.max(1, 2 * a.u)); }
    });
  }, { params: { text: ['顯示文字', 'text', '5:3'] } }),
  // ── 慶祝 ─────────────────────────────
  A('confetti', '彩帶紙花', '慶祝', '慶祝 冠軍 勝利', (ctx, a) => {
    const cs = [a.c.accent, ...a.c.series, a.c.ink];
    for (let i = 0; i < 130; i++) {
      const x = a.r(), d = a.r() * 0.45, v = 0.7 + a.r() * 0.7, s = (9 + a.r() * 15) * a.u, ph = a.r() * 6, k = seg(a.p, d, 1) * v * 1.3;
      if (k <= 0) { continue; }
      ctx.save(); ctx.translate(x * a.W + Math.sin(a.t * 2 + ph) * 34 * a.u, -40 * a.u + k * (a.H + 80 * a.u)); ctx.rotate(a.t * 3 + ph); ctx.scale(1, Math.cos(a.t * 6 + ph));
      ctx.fillStyle = cs[i % cs.length]; ctx.fillRect(-s / 2, -s / 4, s, s / 2); ctx.restore();
    }
  }, { full: true, dur: 4 }),
  A('fireworks', '煙火', '慶祝', '慶祝 全壘打 夜空', (ctx, a) => {
    for (let b = 0; b < 6; b++) {
      const cx = lerp(0.12, 0.88, a.r()) * a.W, cy = lerp(0.12, 0.5, a.r()) * a.H, st = b * 0.13, k = seg(a.p, st, st + 0.36), R = lerp(150, 290, a.r()) * a.u, col = [a.c.accent, ...a.c.series][b % 5];
      if (k <= 0 || k >= 1) continue;
      ctx.save(); ctx.globalAlpha *= 1 - k * k; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = 5 * a.u;
      for (let i = 0; i < 22; i++) { const g = (i / 22) * TAU, r1 = R * ease.out(k), r0 = r1 * lerp(0.35, 0.9, k), dy = k * k * 70 * a.u; ctx.beginPath(); ctx.moveTo(cx + Math.cos(g) * r0, cy + Math.sin(g) * r0 + dy); ctx.lineTo(cx + Math.cos(g) * r1, cy + Math.sin(g) * r1 + dy); ctx.stroke(); }
      ctx.restore();
    }
  }, { full: true, dur: 4 }),
  A('starburst', '爆炸星芒', '慶祝', '強調 爆發 轟', (ctx, a) => {
    const s = Math.min(a.w, a.h) / 2, cx = a.x + a.w / 2, cy = a.y + a.h / 2, k = ease.back(seg(a.p, 0, 0.2)) * fadeOut(a.p);
    if (k <= 0) return;
    star(ctx, cx, cy, s * 0.98 * k, s * 0.66 * k, 14, a.t * 0.25); ctx.fillStyle = a.c.accent; ctx.fill();
    if (a.v.text) text(ctx, a.v.text, cx, cy, s * 0.52 * k, { align: 'center', base: 'middle', w: 900, color: a.c.accentInk, max: s * 1.15 * k });
  }, { params: { text: ['文字', 'text', '轟!'] } }),
  A('flame', '手感火燙', '慶祝', '火 熱區 連續安打', (ctx, a) => {
    const s = Math.min(a.w, a.h), cx = a.x + a.w / 2, by = a.y + a.h / 2 + s * 0.46, k = ease.out(seg(a.p, 0, 0.2)) * fadeOut(a.p);
    [['#e0432f', 1, 0], ['#f28a1e', 0.72, 1.7], ['#ffd75e', 0.42, 3.1]].forEach(([col, z, ph]) => {
      const hh = s * 0.92 * z * k * (1 + Math.sin(a.t * 9 + ph) * 0.05), ww = s * 0.36 * z * k, sw = Math.sin(a.t * 6 + ph) * ww * 0.25;
      ctx.beginPath(); ctx.moveTo(cx, by); ctx.bezierCurveTo(cx - ww * 1.7, by - hh * 0.05, cx - ww * 0.9, by - hh * 0.55, cx - ww * 0.35 + sw, by - hh * 0.72); ctx.quadraticCurveTo(cx - ww * 0.1 + sw, by - hh * 0.5, cx + sw * 1.4, by - hh);
      ctx.bezierCurveTo(cx + ww * 0.5, by - hh * 0.7, cx + ww * 1.9, by - hh * 0.25, cx, by); ctx.fillStyle = col; ctx.fill();
    });
  }),
  A('trophy', '獎盃', '慶祝', '冠軍 MVP 獎項', (ctx, a) => {
    const s = Math.min(a.w, a.h) * ease.back(seg(a.p, 0, 0.25)), cx = a.x + a.w / 2, y = a.y + a.h / 2 - s * 0.42;
    if (s <= 0) return;
    const gold = '#e5b23a', dk = '#a97a16';
    ctx.lineWidth = s * 0.045; ctx.strokeStyle = dk;
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + d * s * 0.27, y + s * 0.17, s * 0.13, s * 0.14, 0, 0, TAU); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(cx - s * 0.27, y); ctx.lineTo(cx + s * 0.27, y); ctx.bezierCurveTo(cx + s * 0.27, y + s * 0.34, cx + s * 0.09, y + s * 0.44, cx + s * 0.05, y + s * 0.5); ctx.lineTo(cx + s * 0.05, y + s * 0.66); ctx.lineTo(cx - s * 0.05, y + s * 0.66); ctx.lineTo(cx - s * 0.05, y + s * 0.5); ctx.bezierCurveTo(cx - s * 0.09, y + s * 0.44, cx - s * 0.27, y + s * 0.34, cx - s * 0.27, y); ctx.fillStyle = gold; ctx.fill();
    ctx.save(); ctx.clip(); const gx = lerp(cx - s * 0.6, cx + s * 0.6, (a.t * 0.5) % 1); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.transform(1, 0, -0.4, 1, 0.4 * y, 0); ctx.fillRect(gx, y, s * 0.09, s * 0.7); ctx.restore();
    rr(ctx, cx - s * 0.17, y + s * 0.66, s * 0.34, s * 0.06, 3); ctx.fillStyle = dk; ctx.fill(); rr(ctx, cx - s * 0.22, y + s * 0.72, s * 0.44, s * 0.13, 4); ctx.fillStyle = '#3a2a17'; ctx.fill();
    if (a.v.text) text(ctx, a.v.text, cx, y + s * 0.79, s * 0.08, { align: 'center', base: 'middle', color: '#f6e3ad', max: s * 0.4 });
  }, { params: { text: ['底座文字', 'text', 'MVP'] } }),
  // ── 標示 ─────────────────────────────
  A('lower-third', '下方字卡', '標示', '姓名 字幕 標題', (ctx, a) => {
    const u = a.u, k = ease.out(seg(a.p, 0, 0.18)) * (1 - ease.in(seg(a.p, 0.88, 1))), hh = Math.min(a.h, 120 * u), y = a.y + (a.h - hh) / 2, tw = Math.min(a.w, Math.max(measure(ctx, a.v.text || '標題', hh * 0.44, 800), measure(ctx, a.v.sub || '', hh * 0.26, 500)) + hh * 0.9);
    ctx.save(); ctx.beginPath(); ctx.rect(a.x, y, tw * k, hh); ctx.clip();
    ctx.fillStyle = a.c.plate; ctx.fillRect(a.x, y, tw, hh); ctx.fillStyle = a.c.accent; ctx.fillRect(a.x, y, hh * 0.14, hh);
    const one = !a.v.sub;
    text(ctx, a.v.text || '標題', a.x + hh * 0.36, y + hh * (one ? 0.66 : 0.52), hh * 0.44, { color: a.c.plateInk, w: 800, max: tw - hh * 0.6 });
    if (!one) text(ctx, a.v.sub, a.x + hh * 0.36, y + hh * 0.84, hh * 0.25, { color: a.c.plateInk, w: 500, max: tw - hh * 0.6 });
    ctx.restore();
  }, { box: [0.6, 0.14], pos: [0.36, 0.78], dur: 4, params: { text: ['主文字', 'text', '標題'], sub: ['副文字', 'text', ''] } }),
  A('ticker', '跑馬燈', '標示', '新聞 快訊 文字', (ctx, a) => {
    const hh = 74 * a.u, y = a.y + a.h / 2 - hh / 2, k = ease.out(seg(a.p, 0, 0.1)), s = (a.v.text || '最新消息') + '　　●　　', px = hh * 0.5, w = measure(ctx, s, px, 700);
    ctx.fillStyle = a.c.accent; ctx.fillRect(0, y, a.W * k, hh);
    ctx.save(); ctx.beginPath(); ctx.rect(0, y, a.W * k, hh); ctx.clip();
    for (let x = -((a.t * 170 * a.u) % w); x < a.W; x += w) text(ctx, s, x, y + hh * 0.68, px, { color: a.c.accentInk });
    ctx.restore();
  }, { box: [1, 0.08], pos: [0.5, 0.9], dur: 6, params: { text: ['文字', 'text', '最新消息'] } }),
  A('circle-mark', '手繪圈選', '標示', '圈 重點 強調', (ctx, a) => {
    const k = ease.inOut(seg(a.p, 0, 0.3)) * 6.9; ctx.beginPath();
    for (let i = 0; i <= 80; i++) { const g = -2 + (k * i) / 80, w = 0.46 + 0.015 * Math.sin(g * 2.3) + (g > 4 ? 0.018 : 0); ctx[i ? 'lineTo' : 'moveTo'](a.x + a.w / 2 + Math.cos(g) * a.w * w, a.y + a.h / 2 + Math.sin(g) * a.h * w); }
    ctx.strokeStyle = a.c.accent; ctx.lineWidth = 9 * a.u; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  }, { box: [0.34, 0.24] }),
  A('arrow', '指示箭頭', '標示', '箭頭 指向', (ctx, a) => {
    const k = ease.out(seg(a.p, 0, 0.3)), wob = Math.sin(a.t * 5) * 8 * a.u, x0 = a.x + wob, y0 = a.y + a.h * 0.1, x1 = a.x + a.w * 0.9 + wob, y1 = a.y + a.h * 0.8, q = (t) => { const mx = a.x + a.w * 0.15, my = a.y + a.h * 0.95; return [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * mx + t * t * x1, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * my + t * t * y1]; };
    ctx.strokeStyle = a.c.accent; ctx.lineWidth = 12 * a.u; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); for (let i = 0; i <= 30; i++) ctx[i ? 'lineTo' : 'moveTo'](...q((k * i) / 30)); ctx.stroke();
    if (k > 0.1) { const [px, py] = q(k), [ox, oy] = q(k - 0.08), g = Math.atan2(py - oy, px - ox), l = Math.min(a.w, a.h) * 0.22; ctx.beginPath(); ctx.moveTo(px - Math.cos(g - 0.55) * l, py - Math.sin(g - 0.55) * l); ctx.lineTo(px, py); ctx.lineTo(px - Math.cos(g + 0.55) * l, py - Math.sin(g + 0.55) * l); ctx.stroke(); }
  }, { box: [0.22, 0.2] }),
  A('underline', '粉筆底線', '標示', '底線 強調', (ctx, a) => {
    ctx.strokeStyle = a.c.accent; ctx.lineWidth = 12 * a.u; ctx.lineCap = 'round';
    for (let j = 0; j < 2; j++) { const k = ease.inOut(seg(a.p, j * 0.12, 0.2 + j * 0.12)); if (k <= 0) continue; ctx.beginPath(); for (let i = 0; i <= 30; i++) { const t = (i / 30) * k, x = j ? 1 - t : t; ctx[i ? 'lineTo' : 'moveTo'](a.x + a.w * (0.02 + 0.96 * x), a.y + a.h * (0.35 + j * 0.3) + Math.sin(t * 7 + j) * a.h * 0.05); } ctx.stroke(); }
  }, { box: [0.4, 0.06] }),
  A('stamp', '蓋章', '標示', '印章 認證 紀錄', (ctx, a) => {
    const k = seg(a.p, 0.05, 0.17), z = lerp(2.4, 1, ease.in(k)), s = Math.min(a.w / 2.4, a.h), sh = a.p > 0.17 && a.p < 0.25 ? Math.sin(a.t * 90) * 5 * a.u : 0, tx = a.v.text || '新紀錄';
    if (k <= 0) return;
    ctx.save(); ctx.globalAlpha *= k * fadeOut(a.p); ctx.translate(a.x + a.w / 2 + sh, a.y + a.h / 2); ctx.rotate(-0.14); ctx.scale(z, z);
    const w = Math.min(a.w * 0.94, measure(ctx, tx, s * 0.5, 900) + s * 0.5); ctx.strokeStyle = '#d8402f'; ctx.lineWidth = s * 0.05; rr(ctx, -w / 2, -s * 0.38, w, s * 0.76, s * 0.08); ctx.stroke(); ctx.lineWidth = s * 0.015; rr(ctx, -w / 2 + s * 0.06, -s * 0.32, w - s * 0.12, s * 0.64, s * 0.05); ctx.stroke();
    text(ctx, tx, 0, s * 0.02, s * 0.5, { align: 'center', base: 'middle', w: 900, color: '#d8402f', max: w - s * 0.3 }); ctx.restore();
  }, { box: [0.4, 0.2], params: { text: ['文字', 'text', '新紀錄'] } }),
  A('speech', '對話框', '標示', '說明 旁白 球評', (ctx, a) => {
    const k = ease.back(seg(a.p, 0, 0.18)) * fadeOut(a.p, 0.93); if (k <= 0) return;
    ctx.save(); ctx.translate(a.x + a.w * 0.2, a.y + a.h); ctx.scale(k, k); ctx.translate(-a.x - a.w * 0.2, -a.y - a.h);
    const h = a.h * 0.82; rr(ctx, a.x, a.y, a.w, h, 18 * a.u); ctx.fillStyle = a.c.plate; ctx.fill(); ctx.beginPath(); ctx.moveTo(a.x + a.w * 0.14, a.y + h - 1); ctx.lineTo(a.x + a.w * 0.18, a.y + a.h); ctx.lineTo(a.x + a.w * 0.3, a.y + h - 1); ctx.fill();
    let px = h * 0.4, lines; do { lines = wrap(ctx, a.v.text || '這球太神啦！', px, a.w * 0.88, 700); px *= 0.92; } while (lines.length * px * 1.3 > h * 0.86 && px > 8);
    lines.forEach((l, i) => text(ctx, l, a.x + a.w / 2, a.y + h / 2 + (i - (lines.length - 1) / 2) * px * 1.3, px, { align: 'center', base: 'middle', color: a.c.plateInk })); ctx.restore();
  }, { box: [0.4, 0.24], dur: 3.5, params: { text: ['文字', 'text', '這球太神啦！'] } }),
  // ── 背景 ─────────────────────────────
  A('grass', '割草紋外野', '背景', '草地 外野 背景', (ctx, a) => {
    const n = 9, w = (a.W * 1.6) / n; ctx.save(); ctx.transform(1, 0, -0.35, 1, 0, 0);
    for (let i = 0; i < n + 5; i++) { ctx.fillStyle = i % 2 ? '#2f6b3c' : '#285f35'; ctx.fillRect(((i * w + a.t * 14 * a.u) % (w * (n + 5))) - w, 0, w + 1, a.H); } ctx.restore();
    const g = ctx.createLinearGradient(0, 0, 0, a.H); g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,.3)'); ctx.fillStyle = g; ctx.fillRect(0, 0, a.W, a.H);
  }, { full: true, back: true, dur: 6 }),
  A('stadium-lights', '球場燈光', '背景', '夜場 燈 開場', (ctx, a) => {
    for (const [i, fx] of [0.14, 0.86].entries()) {
      const cx = fx * a.W, cy = a.H * 0.13, k = a.p < 1 ? seg(a.t, 0.15 + i * 0.25, 0.5 + i * 0.25) : 1, s = 26 * a.u;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, a.H * 0.75); g.addColorStop(0, `rgba(255,250,225,${0.42 * k})`); g.addColorStop(1, 'rgba(255,250,225,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, a.W, a.H);
      ctx.fillStyle = alpha(a.c.muted, 0.6); ctx.fillRect(cx - 5 * a.u, cy, 10 * a.u, a.H * 0.3);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) { ctx.beginPath(); ctx.arc(cx + (c - 2) * s * 1.15, cy + (r - 1) * s * 1.15, s * 0.42, 0, TAU); ctx.fillStyle = mix('#4a4a44', '#fffbe8', clamp(k * 1.6 - ((r * 5 + c) % 7) * 0.09)); ctx.fill(); }
    }
  }, { full: true, back: true, dur: 6 }),
  A('dust', '飄浮粉塵', '背景', '粉塵 氣氛', (ctx, a) => {
    for (let i = 0; i < 70; i++) { const x = a.r(), y = a.r(), v = 0.01 + a.r() * 0.03, s = (1.5 + a.r() * 4) * a.u, ph = a.r() * 6; ctx.beginPath(); ctx.arc(((x + a.t * v) % 1) * a.W, ((y - a.t * v * 0.7 + 10) % 1) * a.H, s, 0, TAU); ctx.fillStyle = alpha(a.c.ink, 0.1 + 0.16 * Math.abs(Math.sin(a.t + ph))); ctx.fill(); }
  }, { full: true, back: true, dur: 6 }),
  A('rays', '放射光芒', '背景', '光芒 氣勢 開場', (ctx, a) => {
    const R = Math.hypot(a.W, a.H); ctx.save(); ctx.translate(a.W / 2, a.H * 0.55); ctx.rotate(a.t * 0.08); ctx.fillStyle = alpha(a.c.accent, 0.1);
    for (let i = 0; i < 16; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, (i / 16) * TAU, ((i + 0.5) / 16) * TAU); ctx.fill(); } ctx.restore();
  }, { full: true, back: true, dur: 6 }),
  A('speed-lines', '速度線', '背景', '速度 漫畫 快速球', (ctx, a) => {
    for (let i = 0; i < 46; i++) { const y = a.r() * a.H, l = (0.12 + a.r() * 0.3) * a.W, v = 1.2 + a.r() * 1.6, o = a.r(), x = a.W * 1.2 - (((o + a.t * v) % 1) * (a.W * 1.4 + l)); ctx.fillStyle = alpha(a.c.ink, 0.06 + a.r() * 0.14); ctx.fillRect(x, y, l, (1.5 + a.r() * 4) * a.u); }
  }, { full: true, back: true, dur: 3 }),
  A('crowd', '觀眾波浪', '背景', '觀眾 看台 加油', (ctx, a) => {
    const cols = Math.ceil(a.W / (58 * a.u)), R = 20 * a.u;
    for (let r = 0; r < 4; r++) for (let i = 0; i <= cols; i++) { const jump = Math.max(0, Math.sin(a.t * 2.6 - i * 0.28)) ** 6 * 42 * a.u, x = (i + (r % 2) / 2) * 58 * a.u, y = a.H - (3 - r) * 0 - 130 * a.u + r * 42 * a.u - jump, tone = mix(a.c.muted, a.c.bg2, 0.25 + ((i * 7 + r * 3) % 5) * 0.11); ctx.fillStyle = tone; ctx.beginPath(); ctx.arc(x, y, R * 0.8, 0, TAU); ctx.fill(); rr(ctx, x - R * 1.15, y + R * 0.7, R * 2.3, R * 5, R * 0.8); ctx.fill(); if (jump > 14 * a.u) { ctx.fillRect(x - R * 1.15, y - R * 1.6, R * 0.5, R * 2.8); ctx.fillRect(x + R * 0.65, y - R * 1.6, R * 0.5, R * 2.8); } }
  }, { full: true, back: true, dur: 6 }),
];
const map = new Map(ASSETS.map((a) => [a.id, a]));
export const asset = (id) => map.get(id) || null;
export const CATEGORIES = ['棒球', '慶祝', '標示', '背景'];
export const defaultsOf = (as) => Object.fromEntries(Object.entries(as.params || {}).map(([k, [, , d]]) => [k, d]));
export { inkOn, font };
