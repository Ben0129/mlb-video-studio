// 主程式：專案狀態、預覽播放、場景時間軸
import { h, clone, clamp, uid, kv, download, safeName } from './util.js';
import { drawFrame, timeline, duration, sizeOf, overlayBox, allText, RATIOS, SCENES } from './render/engine.js';
import { asset, defaultsOf } from './render/assets.js';
import { Env } from './render/media.js';
import { Database } from './data/db.js';
import { SOURCE_LABEL } from './data/source.js';
import { defaultSeason } from './data/metrics.js';
import { demoProject, blankProject, newScene } from './demo.js';
import { textPane } from './ui/text.js';
import { playersPane } from './ui/players.js';
import { dataPane } from './ui/data.js';
import { libraryPane } from './ui/library.js';
import { editor } from './ui/edit.js';
import { soundPane } from './ui/sound.js';
import { waveStrip } from './ui/wave.js';
import { exportDialog, addDialog, projectDialog } from './ui/dialogs.js';
import { Player, mix, hasSound } from './audio/mix.js';
import { saveProject, loadProject } from './store.js';

export const app = { project: null, sel: 0, tab: 'text', t: 0, playing: false, db: null, env: new Env(), season: defaultSeason(), undo: [], redo: [], mem: {}, player: new Player(), mute: false };
const $ = {};

// ── 狀態 ──────────────────────────────────────────────
const snap = () => JSON.stringify({ ...app.project, media: undefined });
let lastPush = 0, saveTimer, fontTimer, soundTimer;
/** 修改專案一律走這裡，才能復原與自動儲存。typing=true 時不重建右側欄位，避免游標跳走 */
app.change = (fn, { typing = false } = {}) => {
  const before = snap(), now = performance.now(); fn(app.project);
  if (!typing || now - lastPush > 900) { app.undo.push(before); if (app.undo.length > 80) app.undo.shift(); } lastPush = now; app.redo = [];
  app.sel = clamp(app.sel, 0, Math.max(0, app.project.scenes.length - 1)); app.touch({ typing });
};
app.touch = ({ typing = false } = {}) => {
  app.dirty = true; drawLine(); $.wave?.draw(); if (!typing) drawEdit(); syncTop(); clearTimeout(saveTimer); saveTimer = setTimeout(() => saveProject(app.project).catch(() => app.toast('瀏覽器空間不足，無法自動儲存。請用「專案」下載備份。')), 500);
  app.env.sync(app.project).then((n) => { if (n) app.dirty = true; }); clearTimeout(fontTimer); fontTimer = setTimeout(app.fonts, 250);
  if (app.playing) { clearTimeout(soundTimer); soundTimer = setTimeout(() => app.playing && sound(), 200); }
};
const travel = (from, to) => { if (!from.length) return; to.push(snap()); app.project = { ...JSON.parse(from.pop()), media: app.project.media }; app.sel = clamp(app.sel, 0, app.project.scenes.length - 1); app.touch(); layout(); };
app.load = (p) => { app.project = { ...blankProject(), music: null, ...p, media: p.media || [] }; app.undo = []; app.redo = []; app.sel = 0; app.t = Math.min(1.6, duration(p) / 2); app.touch(); layout(); drawPane(); };
app.saveDb = () => kv.set('db', app.db.local);
app.scene = () => app.project.scenes[app.sel];
/** 用到資料庫的數據時，自動標示來源（使用者已填寫就不動） */
app.cite = (p) => { if (!SOURCE_LABEL) return; if (!p.credit) p.credit = `資料來源：${SOURCE_LABEL}`; else if (/皆為虛構/.test(p.credit)) p.credit = `資料來源：${SOURCE_LABEL}（示範場景為虛構數據）`; };
app.addScene = (s, note = true, fromDb = false) => { app.change((p) => { p.scenes.splice(Math.min(app.sel + 1, p.scenes.length), 0, s); if (fromDb) app.cite(p); }); app.select(Math.min(app.sel + 1, app.project.scenes.length - 1)); if (note) app.toast(`已加入第 ${app.sel + 1} 個場景`); };
app.addOverlay = (id) => {
  const a = asset(id), s = app.scene(); if (!s) return; if (a?.back) { app.change(() => { s.bg = id; }); app.toast(`場景 ${app.sel + 1} 的背景已換成「${a.name}」`); return; }
  const o = { id: uid('o'), asset: id, x: a?.pos?.[0] ?? 0.7, y: a?.pos?.[1] ?? 0.45, scale: 1, start: 0, dur: Math.min(s.dur, a?.dur || s.dur), v: a ? defaultsOf(a) : {} };
  app.change(() => { (s.overlays ||= []).push(o); }); app.toast('已疊加到畫面上，可以直接在預覽上拖曳位置'); app.seek(timeline(app.project)[app.sel].start + Math.min(1, o.dur * 0.6));
};
app.toast = (msg, act) => { const t = h('div', { class: 'toast' }, msg, act && h('button', { onclick: () => { act[1](); t.remove(); } }, act[0])); const box = document.getElementById('toasts'); while (box.children.length > 1) box.firstChild.remove(); box.append(t); setTimeout(() => t.remove(), act ? 8000 : 3800); };
app.fonts = async () => {
  if (!document.fonts?.load) return; const s = allText(app.project), all = [500, 700, 800, 900].flatMap((w) => [document.fonts.load(`${w} 40px "Noto Sans TC"`, s), document.fonts.load(`${w} 40px "Saira Condensed"`, s)]);
  await Promise.race([Promise.allSettled(all), new Promise((r) => setTimeout(r, 5000))]); app.dirty = true;
};
app.ready = async () => { await app.fonts(); await app.env.sync(app.project); };
app.season_ = (y) => { app.season = Number(y); };

// ── 預覽 ──────────────────────────────────────────────
app.seek = (t) => { app.t = clamp(t, 0, Math.max(0, duration(app.project) - 0.001)); app.dirty = true; if (app.playing) sound(true); };
app.select = (i, move = true) => { app.sel = i; const q = timeline(app.project)[i]; if (q && move) app.seek(q.start + Math.min(q.scene.dur * 0.62, Math.max(2.4, q.scene.dur - 0.6))); drawLine(); drawEdit(); $.score.children[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
/** 只播一小段（試看轉場）。停在指定場景，右側欄位不會跳走 */
app.peek = (a, b, i) => { app.play(false); app.seek(a); app.until = { t: b, i }; app.play(true); };
app.play = (on = !app.playing) => {
  app.playing = on; if (!on) app.until = null; if (on && app.t >= duration(app.project) - 0.05) app.t = 0; $.play.textContent = on ? '❚❚' : '▶'; $.play.setAttribute('aria-label', on ? '暫停' : '播放');
  if (on) { app.preview?.(); app.player.unlock(); sound(true); } else { app.waiting = false; app.player.stop(); }
};
/** 播放目前專案的聲音。混音沒變就不打斷；等聲音準備好，畫面才開始走 */
let heard = null, turn = 0;
async function sound(restart = false) {
  const my = ++turn; if (app.mute || !hasSound(app.project)) { app.player.stop(); app.waiting = false; return; } if (restart || !app.player.node) app.waiting = true;
  let buf; try { buf = await mix(app.project); } catch { if (my === turn) { app.waiting = false; app.toast('聲音讀取失敗，請重新匯入音樂或錄音'); } return; }
  if (my !== turn || !app.playing) return; if (!restart && buf === heard && app.player.node) return; heard = buf; app.player.start(buf, app.t); app.waiting = false;
}
function layout() {
  if (!$.view || !app.project) return; const { W, H } = sizeOf(app.project.ratio, 1080), cs = getComputedStyle($.view), bw = $.view.clientWidth - parseFloat(cs.paddingLeft) * 2;
  // 手機：預覽區剛好貼合畫面比例，把空間留給編輯欄位
  $.view.style.height = matchMedia('(max-width:1099px)').matches ? Math.min(innerHeight * 0.4, (bw * H) / W) + 8 + 'px' : ''; const bh = $.view.clientHeight - 8, k = Math.min(bw / W, bh / H); if (k <= 0) return;
  const w = Math.floor(W * k), hh = Math.floor(H * k), d = Math.min(2, devicePixelRatio || 1); Object.assign($.canvas.style, { width: w + 'px', height: hh + 'px' }); $.canvas.width = Math.round(w * d); $.canvas.height = Math.round(hh * d); app.dirty = true;
}
let prev = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now; const total = duration(app.project);
  if (app.playing && !app.waiting) { app.t = app.player.live ? app.player.time : app.t + dt; if (app.t >= total) { app.t = total - 0.001; app.play(false); } app.dirty = true; const i = app.until ? app.until.i : timeline(app.project).findIndex((q) => app.t < q.end); if (app.until && app.t >= app.until.t) app.play(false); if (i >= 0 && i !== app.sel) { app.sel = i; drawLine(); drawEdit(); } }
  if (app.dirty && !app.busy) { app.dirty = false; drawFrame($.canvas.getContext('2d'), $.canvas.width, $.canvas.height, app.project, app.t, app.env); $.seek.max = total; $.seek.value = app.t; $.wave.head(); $.time.replaceChildren(app.t.toFixed(1), h('small', {}, ` / ${total.toFixed(1)} 秒`)); }
  requestAnimationFrame(loop);
}
function dragOverlay(e) {
  const s = app.scene(), q = timeline(app.project)[app.sel]; if (!s?.overlays?.length || app.playing) return; const r = $.canvas.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height, lt = app.t - q.start;
  const o = [...s.overlays].reverse().find((v) => { if (asset(v.asset)?.full || lt < v.start || lt > v.start + v.dur) return false; const b = overlayBox(v, r.width, r.height); return px * r.width >= b.x && px * r.width <= b.x + b.w && py * r.height >= b.y && py * r.height <= b.y + b.h; }); if (!o) return;
  e.preventDefault(); $.canvas.setPointerCapture(e.pointerId); const ox = o.x - px, oy = o.y - py; let first = true;
  const move = (ev) => { app.change(() => { o.x = clamp((ev.clientX - r.left) / r.width + ox); o.y = clamp((ev.clientY - r.top) / r.height + oy); }, { typing: !first }); first = false; }, up = () => { $.canvas.removeEventListener('pointermove', move); $.canvas.removeEventListener('pointerup', up); }; $.canvas.addEventListener('pointermove', move); $.canvas.addEventListener('pointerup', up);
}

// ── 場景時間軸（逐局比分表） ────────────────────────────
const titleOf = (s) => (s.title || s.body || s.player?.name_zh || (s.players || []).map((p) => p.name_zh || p.name_en).join(' vs ') || asset(s.asset)?.name || '').replace(/\*/g, '');
let dragFrom = null;
function drawLine() {
  if (!$.score) return; const left = $.score.scrollLeft;
  $.score.replaceChildren(...app.project.scenes.map((s, i) => h('button', {
    class: 'inn', 'aria-current': String(i === app.sel), draggable: 'true', title: `${SCENES[s.type]}：${titleOf(s)}`, onclick: () => app.select(i),
    ondragstart: (e) => { dragFrom = i; e.dataTransfer.effectAllowed = 'move'; }, ondragover: (e) => { e.preventDefault(); e.currentTarget.classList.add('drop'); }, ondragleave: (e) => e.currentTarget.classList.remove('drop'),
    ondrop: (e) => { e.preventDefault(); if (dragFrom == null || dragFrom === i) return drawLine(); const f = dragFrom; dragFrom = null; app.change((p) => { const [m] = p.scenes.splice(f, 1); p.scenes.splice(i, 0, m); }); app.select(i); },
  }, h('b', {}, i + 1), h('span', {}, titleOf(s) || SCENES[s.type]), h('em', {}, s.dur.toFixed(1).replace('.0', '')), s.flags?.length ? h('i', { title: '有需要確認的內容' }) : null)),
  h('button', { class: 'inn add', onclick: () => addDialog(app, newScene) }, '加場景'), h('div', { class: 'inn total' }, h('b', {}, '總秒數'), h('em', {}, duration(app.project).toFixed(1))));
  $.score.scrollLeft = left;
}
app.moveScene = (d) => { const i = app.sel, j = i + d; if (j < 0 || j >= app.project.scenes.length) return; app.change((p) => { const [m] = p.scenes.splice(i, 1); p.scenes.splice(j, 0, m); }); app.select(j); };

// ── 版面 ──────────────────────────────────────────────
const TABS = { text: ['文字生片', textPane], players: ['球員', playersPane], data: ['資料圖表', dataPane], lib: ['動畫素材', libraryPane], sound: ['聲音字幕', soundPane] };
app.go = (tab) => { app.tab = tab; drawPane(); if (matchMedia('(max-width:1099px)').matches) $.side.scrollIntoView({ block: 'nearest' }); };
function drawPane() {
  const ed = app.tab === 'edit'; $.side.classList.toggle('editing', ed);
  $.tabs.replaceChildren(...Object.entries(TABS).map(([k, [n]]) => h('button', { role: 'tab', 'aria-selected': String(app.tab === k), onclick: () => app.go(k) }, n)), h('button', { role: 'tab', class: 'only-m', 'aria-selected': String(ed), onclick: () => app.go('edit') }, '編輯場景'));
  app.cleanup?.(); app.cleanup = null; if (!ed) { $.pane.scrollTop = 0; $.pane.replaceChildren(TABS[app.tab][1](app)); }
}
app.redrawPane = drawPane;
function drawEdit() { if ($.edit) { const y = $.edit.scrollTop; $.edit.replaceChildren(editor(app)); $.edit.scrollTop = y; } }
function syncTop() { if (!$.name) return; if (document.activeElement !== $.name) $.name.value = app.project.title; $.undo.disabled = !app.undo.length; $.redo.disabled = !app.redo.length; [...$.ratios.querySelectorAll('button')].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.r === app.project.ratio))); }

function shell() {
  $.name = h('input', { class: 'name', 'aria-label': '影片名稱', oninput: (e) => app.change((p) => { p.title = e.target.value; }, { typing: true }) });
  $.undo = h('button', { class: 'btn bare', onclick: () => travel(app.undo, app.redo), title: '復原（Ctrl+Z）' }, '復原'); $.redo = h('button', { class: 'btn bare hide-m', onclick: () => travel(app.redo, app.undo), title: '重做（Ctrl+Shift+Z）' }, '重做');
  $.tabs = h('div', { class: 'tabs', role: 'tablist' }); $.pane = h('div', { class: 'pane', role: 'tabpanel' }); $.side = h('aside', { class: 'side' }, $.tabs, $.pane); $.edit = h('aside', { class: 'edit', 'aria-label': '編輯場景' });
  $.canvas = h('canvas', { 'aria-label': '影片預覽', role: 'img', onpointerdown: dragOverlay }); $.view = h('div', { class: 'view' }, $.canvas);
  $.ratios = h('div', { class: 'ratios', role: 'group', 'aria-label': '畫面比例' }, Object.entries(RATIOS).map(([k, r]) => { const m = 20 / Math.max(r.w, r.h); return h('button', { 'data-r': k, title: r.name, onclick: () => { app.change((p) => { p.ratio = k; }); layout(); } }, h('i', { style: { width: r.w * m + 'px', height: r.h * m + 'px' } }), k, h('span', {}, r.name)); }));
  $.play = h('button', { class: 'btn main', 'aria-label': '播放', onclick: () => app.play() }, '▶'); $.seek = h('input', { type: 'range', min: 0, step: 0.01, value: 0, 'aria-label': '播放位置', oninput: (e) => { app.play(false); app.seek(Number(e.target.value)); const i = timeline(app.project).findIndex((q) => app.t < q.end); if (i >= 0 && i !== app.sel) { app.sel = i; drawLine(); drawEdit(); } } }); $.time = h('output', { class: 'time' }); $.mute = h('button', { class: 'btn small bare', 'aria-pressed': 'false', title: '只影響預覽，不影響輸出', onclick: () => { app.mute = !app.mute; $.mute.setAttribute('aria-pressed', String(app.mute)); if (app.playing) sound(true); } }, '靜音'); $.wave = waveStrip(app); $.score = h('div', { class: 'score' });
  document.getElementById('app').replaceChildren(h('div', { class: 'shell' },
    h('header', { class: 'top' }, h('div', { class: 'brand' }, 'MLB 影片製作站'), $.name, $.undo, $.redo, h('div', { class: 'grow' }), h('button', { class: 'btn', onclick: () => projectDialog(app, { demoProject, blankProject }) }, '專案'), h('button', { class: 'btn main', onclick: () => exportDialog(app) }, '輸出影片')),
    $.side, h('main', { class: 'stage' }, $.ratios, $.view, h('div', { class: 'play' }, $.play, $.seek, $.time, $.mute)), h('section', { class: 'line', 'aria-label': '場景時間軸' }, $.score, $.wave.el), $.edit));
  new ResizeObserver(layout).observe($.view); new ResizeObserver(() => $.wave.draw()).observe($.wave.el.parentNode);
  addEventListener('keydown', (e) => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('dialog[open]')) return; if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); app.play(); } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? travel(app.redo, app.undo) : travel(app.undo, app.redo); } });
}
app.savePNG = async () => { await app.ready(); const { W, H } = sizeOf(app.project.ratio, 1080), c = h('canvas', { width: W, height: H }); drawFrame(c.getContext('2d'), W, H, app.project, app.t, app.env); c.toBlob((b) => (b ? download(b, `${safeName(app.project.title)}-封面.png`) : app.toast('無法存成圖片')), 'image/png'); };

/** 網址帶 ?player=球員ID 時，直接打開該球員（資訊站球員頁的「用這位球員做影片」）。只選取，不改動目前的影片 */
function openFromURL() {
  const url = new URL(location.href), id = url.searchParams.get('player'); if (!id) return;
  url.searchParams.delete('player'); history.replaceState(null, '', url); // 重新整理時不再跳一次
  const p = app.db.players.get(id);
  if (p) { const pick = app.db.view(p); app.mem.pl = { q: pick.name_zh || pick.name_en, pick, vs: null, group: null, sel: null, lead: 'hr' }; } else if (!app.db.error) app.toast('資料庫找不到這位球員，請用搜尋找找看');
  app.go('players');
}

(async () => {
  const [saved, local] = await Promise.all([loadProject().catch(() => null), kv.get('db').catch(() => null)]); app.project = saved?.scenes ? saved : demoProject(); app.db = await Database.open(local);
  if (app.db.seasons.length && !app.db.seasons.includes(app.season)) app.season = app.db.seasons[0];
  shell(); app.load(app.project); if (app.db.error) app.toast(`資料庫讀取失敗：${app.db.error}`); openFromURL(); await app.ready(); layout(); requestAnimationFrame(loop); window.__app = app;
})();
export { clone };
