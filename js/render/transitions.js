// 兩景合成的轉場：前後兩個場景先各畫成一張圖，再依 k（0→1）組合。各種畫法在 mixes.js
// k=0 一定等於前一景、k=1 一定等於後一景，所以接回一般畫面時不會跳動
import { clamp } from '../util.js';
import { DIRS, MIXES } from './mixes.js';

export { DIRS, MIXES };
/** 轉場長度的範圍（秒） */
export const LEN = [0.4, 2];
/** 換場時刻落在轉場的哪個位置。偏前面，揭開後一景時內容才已經進場，不會露出空畫面 */
export const LEAD = 0.3;

/** 場景的轉場設定：沒調過、或專案檔裡的值不合理時，用該轉場的預設值 */
export function mixOptions(s) {
  const m = MIXES[s?.trans]; if (!m) return null; const o = s.tr || {}, num = (v, d, a, b) => (Number.isFinite(v) ? clamp(v, a, b) : d);
  return { dur: num(o.dur, m.def.dur, ...LEN), dir: m.dirs.includes(o.dir) ? o.dir : m.def.dir, power: num(o.power, m.def.power, 0, 1) };
}
/** 實際長度：前後場景太短時自動縮短，同一個場景的進場和退場才不會撞在一起 */
export const mixLength = (from, to) => Math.min(mixOptions(to).dur, from.dur * 0.9, to.dur * 0.9);

/** 時間 t 是否正在兩景合成。轉場跨在換場時刻前後，不改變影片總長 */
export function mixAt(tl, i, t) {
  const cur = tl[i], prev = tl[i - 1], next = tl[i + 1];
  if (prev && MIXES[cur.scene.trans]) { const d = mixLength(prev.scene, cur.scene), lt = t - cur.start; if (lt < d * (1 - LEAD)) return { from: prev, to: cur, k: LEAD + lt / d }; }
  if (next && MIXES[next.scene.trans]) { const d = mixLength(cur.scene, next.scene), left = cur.end - t; if (left < d * LEAD) return { from: cur, to: next, k: LEAD - left / d }; }
  return null;
}

const layers = [];
/** 暫存用畫布，重複使用；尺寸不同時才重設 */
function layer(i, W, H, paint) {
  const c = (layers[i] ||= document.createElement('canvas')); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, W, H); paint(x); return c;
}
/** 畫出轉場的一格。paint(ctx, 場景, 場景內時間) 由引擎提供 */
export function drawMix(ctx, W, H, m, t, c, paint) {
  const { from, to, k } = m, A = layer(0, W, H, (x) => paint(x, from.scene, Math.min(t - from.start, from.scene.dur - 1e-3))), B = layer(1, W, H, (x) => paint(x, to.scene, Math.max(0, t - to.start)));
  ctx.save(); MIXES[to.scene.trans].draw({ ctx, W, H, u: Math.sqrt(W * H) / 1440, k: clamp(k), A, B, c, seed: to.i + 1, ...mixOptions(to.scene) }); ctx.restore();
}
