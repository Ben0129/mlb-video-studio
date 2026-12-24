// 對話框：輸出影片、樣本、加場景、專案檔案
import { h, download, safeName } from '../util.js';
import { field, select, check, btn, modal, pickFile } from './parts.js';
import { exportVideo } from '../export/video.js';
import { cues, toSRT } from '../export/subtitles.js';
import { hasSound } from '../audio/mix.js';
import { packProject, unpackProject } from '../store.js';
import { RATIOS, SCENES, sizeOf, duration } from '../render/engine.js';

const mb = (b) => (b.size / 1048576).toFixed(b.size > 1e7 ? 0 : 1) + ' MB';
async function render(app, ratio, opt, bar, ctl) { app.play(false); app.busy = true; try { await app.ready(); return await exportVideo(app.project, { ratio, ...opt, env: app.env, signal: ctl.signal, onProgress: (k) => { bar.style.width = (k * 100).toFixed(1) + '%'; } }); } finally { app.busy = false; app.dirty = true; } }

export function exportDialog(app) {
  const st = (app.mem.out ||= { ratios: new Set([app.project.ratio]), short: 1080, fps: 30, srt: false }), subs = cues(app.project); if (!app.project.scenes.length) { app.toast('先加入場景才能輸出'); return; } if (st.ratios.size <= 1) st.ratios = new Set([app.project.ratio]);
  const bad = app.project.scenes.map((s, i) => (s.flags?.length ? i + 1 : 0)).filter(Boolean), out = h('div', { class: 'list' }), go = btn('開始輸出', run, 'main wide'), stop = btn('取消輸出', () => ctl?.abort(), 'wide'); stop.hidden = true; let ctl;
  const dims = {}, sizes = () => Object.keys(RATIOS).forEach((r) => { const { W, H } = sizeOf(r, st.short); dims[r].textContent = `${RATIOS[r].name}，${W}×${H}`; });
  const opts = Object.keys(RATIOS).map((r) => h('label', { class: 'opt' }, h('input', { type: 'checkbox', checked: st.ratios.has(r), onchange: (e) => { e.target.checked ? st.ratios.add(r) : st.ratios.delete(r); } }), h('span', {}, r, (dims[r] = h('small', {}))))); sizes();
  const d = modal('輸出影片', bad.length ? h('div', { class: 'flag' }, `場景 ${bad.join('、')} 還有數字沒確認出處，建議先檢查。`) : null, h('div', { class: 'list' }, opts), h('div', { class: 'two' }, field('畫質', select(st.short, [[720, '720p，檔案小'], [1080, '1080p，建議'], [1440, '1440p，高畫質']], (v) => { st.short = Number(v); sizes(); })), field('流暢度', select(st.fps, [[30, '每秒 30 格'], [60, '每秒 60 格']], (v) => { st.fps = Number(v); }))), subs.length ? check('同時下載字幕檔（SRT）', st.srt, (v) => { st.srt = v; }) : null, h('p', { class: 'hint' }, hasSound(app.project) ? '影片會包含配樂與旁白。' : '這支影片沒有聲音，可以到「聲音字幕」加入配樂或旁白。'), h('p', { class: 'hint' }, '可以一次勾選多種比例，版面會依比例重新排列，不是直接裁切。輸出時請保持這個分頁開啟。'), go, stop, out, btn('把目前畫面存成封面圖', () => app.savePNG(), 'bare')); d.addEventListener('close', () => ctl?.abort());
  async function run() {
    if (!st.ratios.size) { app.toast('請至少選一種比例'); return; } ctl = new AbortController(); go.disabled = true; stop.hidden = false; out.replaceChildren(); if (st.srt && subs.length) download(new Blob(['\ufeff' + toSRT(cues(app.project))], { type: 'application/x-subrip' }), `${safeName(app.project.title)}.srt`);
    for (const r of Object.keys(RATIOS).filter((x) => st.ratios.has(x))) {
      const bar = h('i'), line = h('div', { class: 'stack tight' }, h('span', {}, `正在輸出 ${r}…`), h('div', { class: 'bar' }, bar)); out.append(line);
      try { const v = await render(app, r, { short: st.short, fps: st.fps }, bar, ctl), name = `${safeName(app.project.title)}-${r.replace(':', 'x')}.${v.ext}`; line.replaceChildren(h('div', { class: 'opt' }, h('span', { class: 'fill' }, `${r} 完成`, h('small', {}, `${v.W}×${v.H}，${v.ext.toUpperCase()}，${mb(v.blob)}`)), btn('下載', () => download(v.blob, name), 'main'))); if (v.ext !== 'mp4') line.append(h('p', { class: 'hint' }, '這個瀏覽器不支援 H.264，已改用 WebM 格式。要上傳 IG 建議改用 Chrome 或 Edge 輸出。')); else if (v.audio === 'opus') line.append(h('p', { class: 'hint' }, '這個瀏覽器無法編碼 AAC，聲音改用 Opus，部分 iPhone 可能沒有聲音。')); download(v.blob, name); } catch (e) { line.replaceChildren(h('p', { class: e.name === 'AbortError' ? 'hint' : 'err' }, `${r}：${e.message}`)); if (e.name === 'AbortError') break; }
    }
    go.disabled = false; stop.hidden = true;
  }
}

/** 文字生片後的快速樣本：540p，用來先看效果 */
export async function sampleDialog(app) {
  const ctl = new AbortController(), bar = h('i'), body = h('div', { class: 'stack' }, h('p', {}, `正在產生 ${duration(app.project).toFixed(0)} 秒的樣本影片…`), h('div', { class: 'bar' }, bar)), d = modal('樣本影片', body); let url; d.addEventListener('close', () => { ctl.abort(); if (url) URL.revokeObjectURL(url); });
  try {
    const v = await render(app, app.project.ratio, { short: 540, fps: 30 }, bar, ctl); url = URL.createObjectURL(v.blob); const bad = app.project.scenes.flatMap((s, i) => (s.flags || []).map((f) => `場景 ${i + 1}：${f}`));
    const vid = h('video', { src: url, controls: true, loop: true, playsinline: true }); if (!v.audio || app.mute) vid.muted = true;
    body.replaceChildren(vid, h('p', { class: 'hint' }, `540p 樣本，${mb(v.blob)}。滿意後再輸出高畫質版本。`), ...bad.map((b) => h('div', { class: 'flag' }, b)), h('div', { class: 'row' }, btn('下載樣本', () => download(v.blob, `${safeName(app.project.title)}-樣本.${v.ext}`)), btn('輸出高畫質', () => { d.close(); exportDialog(app); }, 'main'), btn('回去修改', () => d.close(), 'bare'))); vid.play().catch(() => { vid.muted = true; vid.play().catch(() => {}); });
  } catch (e) { if (e.name !== 'AbortError') body.replaceChildren(h('p', { class: 'err' }, e.message)); }
}

export function addDialog(app, make) { const d = modal('加場景', h('p', { class: 'hint' }, `會加在場景 ${app.sel + 1} 後面。`), h('div', { class: 'types' }, Object.entries(SCENES).map(([k, n]) => btn(n, () => { d.close(); app.addScene(make(k), false); if (k === 'chart') { app.mem.data = null; app.toast('在右側按「填入資料」，或直接從「資料圖表」加入'); } })))); }

export function projectDialog(app, { demoProject, blankProject }) {
  const swap = (p, msg) => { const old = app.project; d.close(); app.load(p); app.toast(msg, ['回到上一個專案', () => app.load(old)]); };
  const d = modal('專案', h('p', { class: 'hint' }, '專案會自動存在這個瀏覽器。換電腦或備份時，請下載專案檔。'), h('div', { class: 'types' }, btn('下載專案檔', async () => download(new Blob([await packProject(app.project)], { type: 'application/json' }), `${safeName(app.project.title)}.json`), 'main'), btn('開啟專案檔', async () => { const [f] = await pickFile('.json'); if (!f) return; try { const p = unpackProject(await f.text()); if (!Array.isArray(p.scenes) || !p.scenes.every((s) => s.type in SCENES)) throw 0; swap(p, '已開啟專案'); } catch { app.toast('這不是本網站的專案檔'); } }), btn('新的空白專案', () => swap(blankProject(), '已建立新專案')), btn('載入示範專案', () => swap(demoProject(), '已載入示範專案'))));
}
