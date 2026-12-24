// Canvas 繪圖基本功：字體、換行、名牌、棒球
import { clamp, alpha } from '../util.js';

/** 數字用窄體運動字、中文自動落到 Noto Sans TC（沒網路時用系統黑體） */
export const FONT = '"Saira Condensed","Noto Sans TC","PingFang TC","Microsoft JhengHei","WenQuanYi Zen Hei",sans-serif';
export const font = (px, w = 700) => `${w} ${Math.max(1, px).toFixed(1)}px ${FONT}`;

export function measure(ctx, text, px, w = 700) { ctx.font = font(px, w); return ctx.measureText(text).width; }

/** plain：整串用一般黑體，適合帳號名稱（窄體字的 @ 太小） */
export function text(ctx, s, x, y, px, { w = 700, color = '#fff', align = 'left', base = 'alphabetic', max, plain = false } = {}) {
  s = String(s ?? '');
  const set = () => { ctx.font = plain ? font(px, w).replace('"Saira Condensed",', '') : font(px, w); };
  set();
  if (max) { const m = ctx.measureText(s).width; if (m > max) { px *= max / m; set(); } }
  ctx.textAlign = align; ctx.textBaseline = base; ctx.fillStyle = color;
  ctx.fillText(s, x, y);
  return px;
}

const NO_START = '，。、！？；：）」』》…%';
const words = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null;
/** 斷詞：英數字、中文詞、以及 keep 裡的強調詞都不拆開 */
function tokens(s, keep) {
  for (const k of keep) { const i = s.indexOf(k); if (k && i >= 0) return [...tokens(s.slice(0, i), keep), k, ...tokens(s.slice(i + k.length), keep)]; }
  return (s.match(/[A-Za-z0-9.,'’\-+/%:]+|\s+|[\u3400-\u9fff]+|./gu) || []).flatMap((t) => (words && /[\u3400-\u9fff]/.test(t) ? [...words.segment(t)].map((q) => q.segment) : [t]));
}
export function wrap(ctx, s, px, maxW, w = 700, keep = []) {
  ctx.font = font(px, w);
  const out = [];
  for (const para of String(s ?? '').split('\n')) {
    let line = '';
    const toks = tokens(para, keep).flatMap((t) => (ctx.measureText(t).width > maxW ? [...t] : [t]));
    for (const tok of toks.length ? toks : ['']) {
      if (line && ctx.measureText(line + tok).width > maxW && !NO_START.includes(tok)) { out.push(line.trimEnd()); line = tok.trimStart(); } else line += tok;
    }
    out.push(line.trimEnd());
  }
  return out;
}
/** 把文字塞進指定寬高：先換行，放不下再縮字 */
export function fit(ctx, s, maxW, maxH, px, { w = 700, lh = 1.22, min = 12, maxLines = 99, keep = [] } = {}) {
  let lines;
  for (;;) {
    lines = wrap(ctx, s, px, maxW, w, keep);
    const wide = lines.some((l) => { ctx.font = font(px, w); return ctx.measureText(l).width > maxW * 1.02; });
    if ((lines.length * px * lh <= maxH && lines.length <= maxLines && !wide) || px <= min) break;
    px *= 0.93;
  }
  // 平衡各行長度，避免最後一行只剩一兩個字
  if (lines.length > 1 && lines.length <= 5 && !String(s).includes('\n')) {
    let lo = maxW * 0.4, hi = maxW;
    for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (wrap(ctx, s, px, m, w, keep).length <= lines.length) hi = m; else lo = m; }
    lines = wrap(ctx, s, px, hi, w, keep);
  }
  return { lines, px, lh: px * lh, h: lines.length * px * lh };
}

export function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), r); }

/** 帶紅色縫線的棒球；rot 控制滾動 */
export function ball(ctx, cx, cy, r, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(rot);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = '#fbf8ef'; ctx.fill(); ctx.clip();
  ctx.lineWidth = Math.max(1, r * 0.035); ctx.strokeStyle = '#c4302b'; ctx.lineCap = 'round';
  for (const sx of [-1, 1]) {
    const ox = sx * r * 1.28, R = r * 0.92;
    ctx.beginPath(); ctx.arc(ox, 0, R, 0, 7); ctx.stroke();
    for (let i = -6; i <= 6; i++) {
      const a = (sx < 0 ? 0 : Math.PI) + i * 0.135, px = ox + Math.cos(a) * R, py = Math.sin(a) * R, l = r * 0.13;
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + d * l * 0.85, py - l * 0.55); ctx.stroke(); }
    }
  }
  ctx.rotate(-rot);
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.2, 0, 0, r * 1.05);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(40,40,30,.06)'); g.addColorStop(1, 'rgba(40,40,30,.38)');
  ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

/** 沒有照片時畫球衣背號：原創圖形，不使用球隊標誌 */
export function jersey(ctx, x, y, w, h, { color = '#334', color2 = '#fff', number = '', name = '' }) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(w / 200, h / 220);
  ctx.beginPath();
  ctx.moveTo(62, 14); ctx.lineTo(18, 34); ctx.lineTo(0, 92); ctx.lineTo(36, 106); ctx.lineTo(42, 84); ctx.lineTo(40, 214); ctx.quadraticCurveTo(100, 224, 160, 214); ctx.lineTo(158, 84); ctx.lineTo(164, 106); ctx.lineTo(200, 92); ctx.lineTo(182, 34); ctx.lineTo(138, 14); ctx.quadraticCurveTo(100, 40, 62, 14);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = alpha(color2, 0.9);
  ctx.beginPath(); ctx.moveTo(62, 14); ctx.quadraticCurveTo(100, 40, 138, 14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, 86); ctx.lineTo(38, 99); ctx.moveTo(196, 86); ctx.lineTo(162, 99); ctx.stroke();
  if (name) text(ctx, name, 100, 72, 20, { align: 'center', color: '#fff', w: 700, max: 104 });
  text(ctx, number || '—', 100, 166, number ? 96 : 60, { align: 'center', color: '#fff', w: 800, max: 100 });
  ctx.restore();
}

export function sprite(ctx, img, x, y, w, h, mode = 'contain') {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const s = mode === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
  const dw = iw * s, dh = ih * s;
  if (mode === 'cover') { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); }
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) * (mode === 'cover' ? 0.25 : 0.5), dw, dh);
  if (mode === 'cover') ctx.restore();
}
export { clamp };
