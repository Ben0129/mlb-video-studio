// 旁白波形：橫軸是影片時間，直線是場景切換點。拖曳直線可微調，其他切點不受影響
import { h, clamp } from '../util.js';
import { timeline, duration } from '../render/engine.js';
import { mediaOf, study } from '../audio/mix.js';
import { moveCut, retime } from '../audio/align.js';

export const cutsChanged = (p) => !!p.voice?.ids && p.voice.ids !== p.scenes.map((s) => s.id).join();
/** 移動場景 i 後面的切點，影片總長不變 */
export function nudge(app, i, by, opt) { app.change((p) => { const d = moveCut(p.scenes.map((s) => s.dur), i, by); [i, i + 1].forEach((k) => retime(p.scenes[k], d[k])); }, opt); }

export function waveStrip(app) {
  const cv = h('canvas', { role: 'img', 'aria-label': '旁白波形與場景切換點' }), pin = h('i', { class: 'pin' }), tip = h('span', { class: 'hint' }), el = h('div', { class: 'wave', hidden: true }, h('div', { class: 'wavebox' }, cv, pin), tip), H = 58; let W = 0, info = null, item = null;
  const X = (t) => (t / Math.max(0.01, duration(app.project))) * W;
  function draw() {
    const v = app.project?.voice, it = app.project && mediaOf(app.project, v?.src); el.hidden = !it; if (!it) return;
    if (it !== item) { item = it; info = null; study(it).then((r) => { if (item === it) { info = r; draw(); } }).catch(() => {}); }
    W = cv.parentNode.clientWidth; if (!W) return; const d = Math.min(2, devicePixelRatio || 1); cv.width = W * d; cv.height = H * d; cv.style.height = H + 'px';
    const x = cv.getContext('2d'), css = getComputedStyle(document.documentElement), col = (n) => css.getPropertyValue(n).trim(); x.scale(d, d); x.fillStyle = col('--slot'); x.fillRect(0, 0, W, H);
    const tl = timeline(app.project), total = duration(app.project), off = (v.start || 0) - (v.in || 0), cur = tl[app.sel]; if (cur) { x.fillStyle = col('--raise'); x.fillRect(X(cur.start), 0, X(cur.end) - X(cur.start), H); }
    if (info) { const top = info.env.reduce((a, b) => Math.max(a, b), 1e-4); x.fillStyle = col('--dim'); for (let px = 0; px < W; px += 2) { const a = (px / W) * total - off, b = ((px + 2) / W) * total - off; if (b < (v.in || 0)) continue; let m = 0; for (let i = Math.max(0, Math.floor(a / info.step)); i < Math.min(info.env.length, Math.ceil(b / info.step)); i++) if (info.env[i] > m) m = info.env[i]; const q = Math.sqrt(m / top) * (H - 22); if (q > 0.5) x.fillRect(px, 17 + (H - 20 - q) / 2, 1.4, Math.max(1, q)); } }
    x.font = '700 13px "Saira Condensed", sans-serif'; x.textBaseline = 'top'; tl.forEach((q) => { const p = X(q.start); if (q.i) { x.fillStyle = col('--lamp'); x.fillRect(p - 1, 0, 2, H); x.beginPath(); x.moveTo(p - 6, H); x.lineTo(p + 6, H); x.lineTo(p, H - 8); x.fill(); } x.fillStyle = q.i === app.sel ? col('--lamp') : col('--dim'); if (X(q.end) - p > 14) x.fillText(String(q.i + 1), p + 5, 3); });
    tip.textContent = cutsChanged(app.project) ? '場景順序或數量改過了，到「聲音字幕」按「重新對齊」。' : '黃線是換場的時刻，左右拖曳可微調；點其他地方會跳到那一刻。'; head();
  }
  function head() { if (!el.hidden) pin.style.transform = `translateX(${X(app.t)}px)`; }
  const near = (e) => { const r = cv.getBoundingClientRect(), px = e.clientX - r.left, lim = e.pointerType === 'touch' ? 16 : 8; return timeline(app.project).slice(1).map((q) => [q.i, Math.abs(X(q.start) - px)]).filter(([, d]) => d <= lim).sort((a, b) => a[1] - b[1])[0]?.[0]; };
  cv.addEventListener('pointermove', (e) => { if (!e.buttons) cv.style.cursor = near(e) ? 'ew-resize' : 'pointer'; });
  cv.addEventListener('pointerdown', (e) => {
    const r = cv.getBoundingClientRect(), i = near(e), T = (ev) => clamp((ev.clientX - r.left) / W) * duration(app.project); e.preventDefault();
    if (!i) { app.seek(T(e)); const k = timeline(app.project).findIndex((q) => app.t < q.end); if (k >= 0 && k !== app.sel) app.select(k, false); return; }
    cv.setPointerCapture(e.pointerId); app.play(false); let first = true; const v = app.project.voice, off = (v.start || 0) - (v.in || 0);
    const move = (ev) => { let t = T(ev); const s = info?.spans.map((q) => q.s + off - 0.15).find((q) => Math.abs(X(q) - X(t)) < 5); if (s != null) t = s; nudge(app, i - 1, t - timeline(app.project)[i].start, { typing: !first }); first = false; app.seek(timeline(app.project)[i].start); };
    const up = () => { cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); if (!first) { app.touch(); app.select(i, false); } }; cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  });
  return { el, draw, head };
}
