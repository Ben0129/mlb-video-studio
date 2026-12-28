// 本站專屬的轉場。每一種拿到前一景 A、後一景 B 兩張圖和進度 k（0→1），畫出中間的一格
// 規則：k=0 要等於 A、k=1 要等於 B；亂數一律用 rng(seed)，預覽和輸出才會一致
import { seg, ease, lerp, clamp, rng, alpha } from '../util.js';
import { ball } from './draw.js';

export const DIRS = { right: '往右 →', left: '往左 ←', down: '往下 ↓', up: '往上 ↑', center: '由中央往外', dr: '往右下 ↘', dl: '往左下 ↙', ur: '往右上 ↗', ul: '往左上 ↖' };
const VEC = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1], center: [0, 0], dr: [1, 1], dl: [-1, 1], ur: [1, -1], ul: [-1, -1] };
const FOUR = ['right', 'left', 'down', 'up'];

/** 0→1：畫面上這個點多早輪到。方向代表效果往哪邊推進 */
const turn = (dir, x, y, W, H) => (dir === 'center' ? Math.hypot(x - W / 2, y - H / 2) / Math.hypot(W / 2, H / 2) : dir === 'right' ? x / W : dir === 'left' ? 1 - x / W : dir === 'down' ? y / H : 1 - y / H);
const bell = (k) => Math.sin(Math.PI * clamp(k));
/** 以畫面中心縮放、位移後畫出整張圖 */
function zoom(ctx, img, W, H, z = 1, dx = 0, dy = 0) { ctx.drawImage(img, W / 2 - (W * z) / 2 + dx, H / 2 - (H * z) / 2 + dy, W * z, H * z); }

/** 比 ease.inOut 平緩，移動大塊畫面時看得清楚 */
const soft = (k) => ((k = clamp(k)), k * k * (3 - 2 * k));

const LEATHER = '#fbf8ef', STITCH = '#c4302b';

export const MIXES = {
  fly: {
    name: '快速球穿越', dirs: [...FOUR, 'center'], def: { dur: 1.1, dir: 'right', power: 0.5 }, use: '球飛向鏡頭後穿越到下一景，適合開場後進入主題',
    draw({ ctx, W, H, u, k, A, B, dir, power }) {
      const R = Math.hypot(W, H) / 2, [dx, dy] = VEC[dir], a = seg(k, 0, 0.5), b = soft(seg(k, 0.5, 1)), full = R * 1.25;
      if (k < 0.5) {
        // 球離得越近，畫面推進和晃動越明顯
        const near = a * a * a, sh = near * power * 26 * u; zoom(ctx, A, W, H, 1 + near * (0.05 + power * 0.2), Math.sin(k * 95) * sh * 0.8, Math.cos(k * 120) * sh * 0.6);
        const at = (q) => { const e = clamp(q) ** 3; return [W / 2 - dx * W * 0.46 * (1 - e), H / 2 - dy * H * 0.46 * (1 - e) - (dy ? 0 : bell(q) * H * 0.12 * (1 - e)), lerp(0, full, e)]; }, n = Math.round(power * 8);
        for (let i = n; i > 0; i--) { const [x, y, r] = at(a - i * 0.022); ctx.fillStyle = alpha(LEATHER, 0.2 * (1 - i / (n + 1))); ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, 7); ctx.fill(); }
        const [x, y, r] = at(a); if (r > 0.5) ball(ctx, x, y, r, a * (3 + power * 9)); return;
      }
      const spin = 3 + power * 9 + b * 2, hole = R * 1.12 * b; ball(ctx, W / 2, H / 2, full * (1 + b * 0.5), spin);
      if (hole <= 24 * u) return;
      ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, hole, 0, 7); ctx.clip(); zoom(ctx, B, W, H, 1 + (1 - b) * (0.08 + power * 0.3)); ctx.restore();
      // 洞口的一圈縫線
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(spin); ctx.strokeStyle = STITCH; ctx.lineCap = 'round'; ctx.lineWidth = 7 * u; ctx.beginPath(); ctx.arc(0, 0, hole + 16 * u, 0, 7); ctx.stroke();
      const m = 40; for (let i = 0; i < m; i++) { const q = (i / m) * Math.PI * 2, p = (d, r) => [Math.cos(q + d) * (hole + r * u), Math.sin(q + d) * (hole + r * u)]; ctx.beginPath(); ctx.moveTo(...p(0.03, 2)); ctx.lineTo(...p(0, 16)); ctx.lineTo(...p(0.03, 34)); ctx.stroke(); }
      ctx.restore();
    },
  },
  slash: {
    name: '揮棒刀光', dirs: ['ur', 'ul', 'dr', 'dl'], def: { dur: 0.9, dir: 'ur', power: 0.5 }, use: '刀光斜切畫面再裂開，適合對決、全壘打、轉折',
    draw({ ctx, W, H, u, k, A, B, dir, power, c, seed }) {
      const [sx, sy] = VEC[dir], ang = Math.atan2(sy * 0.55, sx), L = Math.hypot(W, H), s = ease.inOut(seg(k, 0, 0.34)), o = soft(seg(k, 0.3, 1)), open = (o * L) * 0.72, r = rng(seed);
      const line = (fn) => { ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(ang); fn(); ctx.restore(); };
      if (o <= 0) zoom(ctx, A, W, H); else {
        zoom(ctx, B, W, H, 1 + (1 - o) * (0.04 + power * 0.14));
        for (const d of [-1, 1]) line(() => {
          ctx.translate(0, d * open); ctx.rotate(d * o * power * 0.22); ctx.beginPath(); ctx.rect(-L * 1.5, d < 0 ? -L * 1.5 : 0, L * 3, L * 1.5); ctx.save(); ctx.clip(); ctx.rotate(-ang); ctx.drawImage(A, -W / 2, -H / 2, W, H); ctx.restore();
          ctx.fillStyle = alpha('#ffffff', 0.9 * (1 - o)); ctx.fillRect(-L, d < 0 ? -5 * u : 0, L * 2, 5 * u); // 切口的亮邊
        });
      }
      const fade = 1 - seg(k, 0.34, 0.62); if (fade <= 0) return;
      line(() => {
        ctx.globalCompositeOperation = 'lighter'; const head = lerp(-L * 0.62, L * 0.62, s), tail = -L * 0.62, wide = (10 + power * 46) * u * fade;
        for (const [w, col, a] of [[3.2, c.accent, 0.28], [1.7, c.accent, 0.5], [0.7, '#ffffff', 1]]) { ctx.beginPath(); ctx.moveTo(tail, 0); ctx.quadraticCurveTo(lerp(tail, head, 0.7), -wide * w, head, 0); ctx.quadraticCurveTo(lerp(tail, head, 0.7), wide * w * 0.5, tail, 0); ctx.fillStyle = alpha(col, a * fade); ctx.fill(); }
        // 沿著刀口噴出的火花
        for (let i = 0; i < Math.round(12 + power * 60); i++) { const p = r(), q = seg(k, p * 0.34, p * 0.34 + 0.32), sd = r() < 0.5 ? -1 : 1, v = (0.3 + r()) * (90 + power * 260) * u, x = lerp(-L * 0.6, L * 0.6, p) + q * v * 0.9, y = sd * q * v, z = (3 + r() * 6) * u; if (q <= 0 || q >= 1) continue; ctx.strokeStyle = alpha(i % 3 ? '#ffd98a' : '#ffffff', 1 - q); ctx.lineWidth = z * 0.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - z * 5, y - sd * z * 5); ctx.stroke(); }
      });
      const flash = bell(seg(k, 0.24, 0.44)) * power * 0.7; if (flash > 0) { ctx.fillStyle = alpha('#ffffff', flash); ctx.fillRect(0, 0, W, H); }
    },
  },
  zone: {
    name: '好球帶翻轉', dirs: [...FOUR, 'center'], def: { dur: 1.2, dir: 'right', power: 0.5 }, use: '九宮格逐格翻面，適合數據、圖表、投打分析',
    draw({ ctx, W, H, u, k, A, B, dir, power, c }) {
      ctx.fillStyle = c.bg2; ctx.fillRect(0, 0, W, H); const vert = dir === 'up' || dir === 'down', X = [0, 1, 2, 3].map((i) => Math.round((W * i) / 3)), Y = [0, 1, 2, 3].map((i) => Math.round((H * i) / 3)), gap = seg(k, 0, 0.12) * (1 - seg(k, 0.88, 1)) * (4 + power * 16) * u;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const x = X[i], y = Y[j], w = X[i + 1] - x, h = Y[j + 1] - y, t0 = 0.05 + turn(dir, x + w / 2, y + h / 2, W, H) * 0.42 + (vert ? i : j) * 0.03, q = ease.inOut(seg(k, t0, t0 + 0.38)), img = q < 0.5 ? A : B, f = Math.abs(Math.cos(Math.PI * q)), lift = 1 - bell(q) * power * 0.22, g = gap / 2;
        ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale((vert ? 1 : f) * lift, (vert ? f : 1) * lift); ctx.beginPath(); ctx.rect(-w / 2 + g, -h / 2 + g, w - g * 2, h - g * 2); ctx.clip(); ctx.drawImage(img, x, y, w, h, -w / 2, -h / 2, w, h);
        const dark = bell(q) * 0.5, hit = q >= 1 ? 0 : seg(q, 0.5, 0.62) * (1 - seg(q, 0.62, 1)) * (0.25 + power * 0.65);
        if (dark > 0.01) { ctx.fillStyle = `rgba(0,0,0,${dark})`; ctx.fillRect(-w / 2, -h / 2, w, h); } if (hit > 0) { ctx.fillStyle = alpha(c.accent, hit); ctx.fillRect(-w / 2, -h / 2, w, h); }
        ctx.restore();
      }
      // 好球帶外框
      const a = seg(k, 0, 0.12) * (1 - seg(k, 0.88, 1)); ctx.strokeStyle = alpha('#ffffff', a * 0.85); ctx.lineWidth = (2 + power * 5) * u; ctx.beginPath(); for (const i of [1, 2]) { ctx.moveTo(X[i], 0); ctx.lineTo(X[i], H); ctx.moveTo(0, Y[i]); ctx.lineTo(W, Y[i]); } if (a > 0) ctx.stroke();
    },
  },
  seam: {
    name: '縫線拉開', dirs: FOUR, def: { dur: 1.3, dir: 'right', power: 0.5 }, use: '紅色縫線縫過畫面再像拉鍊一樣拉開，適合換主題',
    draw({ ctx, W, H, u, k, A, B, dir, power, seed }) {
      const side = dir === 'left' || dir === 'right', back = dir === 'left' || dir === 'up', L = side ? W : H, N = side ? H : W, pt = (p, n) => { const q = back ? L - p : p; return side ? [q, N / 2 + n] : [N / 2 + n, q]; };
      const band = (15 + power * 16) * u, lay = ease.inOut(seg(k, 0, 0.3)) * L * 1.05, spread = 0.45 + power * 0.65, h = seg(k, 0.26, 1) ** 1.35 * L * (1 + spread), half = (p) => (N / 2 + band * 3) * clamp((h - p) / (L * spread)) ** (1.15 + power * 1.5);
      zoom(ctx, A, W, H); const M = 60, P = Array.from({ length: M + 1 }, (_, i) => (i / M) * L), path = (d, list) => list.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...pt(p, d * half(p))));
      if (h > 0) {
        ctx.save(); ctx.beginPath(); P.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...pt(p, half(p)))); [...P].reverse().forEach((p) => ctx.lineTo(...pt(p, -half(p)))); ctx.closePath(); ctx.clip(); zoom(ctx, B, W, H);
        for (const [w, a] of [[5, 0.1], [3.4, 0.14], [2.2, 0.2]]) { ctx.lineWidth = band * w; ctx.strokeStyle = `rgba(0,0,0,${a})`; for (const d of [-1, 1]) { ctx.beginPath(); path(d, P); ctx.stroke(); } } ctx.restore(); // 皮革邊緣投在下一景的陰影
      }
      const laid = P.filter((p) => p <= lay); if (laid.length < 2) return;
      ctx.lineJoin = 'round'; ctx.strokeStyle = LEATHER; ctx.lineWidth = band * 2; for (const d of [-1, 1]) { ctx.beginPath(); path(d, laid); ctx.stroke(); }
      const gap = 34 * u; ctx.lineCap = 'round'; ctx.strokeStyle = STITCH; ctx.lineWidth = 6 * u;
      for (let p = gap / 2; p < Math.min(lay, L + gap); p += gap) { const w = half(p); for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(...pt(p, d * (w + (w > 1 ? band * 0.15 : 0)))); ctx.lineTo(...pt(p - gap * 0.55, d * (w + band * 0.8))); ctx.stroke(); } }
      // 拉開處彈飛的線頭
      const r = rng(seed); for (let i = 0; i < Math.round(power * 46); i++) { const p = r() * L, t0 = 0.26 + 0.74 * (p / (L * (1 + spread))) ** (1 / 1.35), q = seg(k, t0, t0 + 0.24), d = r() < 0.5 ? -1 : 1, v = (120 + r() * 320) * u, rot = r() * 6 + q * 9; if (q <= 0 || q >= 1) continue; const [x, y0] = pt(p, d * q * v), y = y0 + q * q * 160 * u, z = 12 * u; ctx.strokeStyle = alpha(STITCH, 1 - q); ctx.beginPath(); ctx.moveTo(x - Math.cos(rot) * z, y - Math.sin(rot) * z); ctx.lineTo(x + Math.cos(rot) * z, y + Math.sin(rot) * z); ctx.stroke(); }
    },
  },
};
