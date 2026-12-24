// 聲音字幕：配樂、自己錄的旁白與 AI 校準、字幕檔
import { h, put, download, safeName } from '../util.js';
import { field, select, check, btn, pickFile, modal } from './parts.js';
import { TRACKS, renderTrack } from '../audio/music.js';
import { decode, importAudio, mediaOf } from '../audio/mix.js';
import { cues, parseSubtitles, toSRT, toVTT } from '../export/subtitles.js';
import { calibrate, applyVoice } from '../ai/voice.js';
import { ask } from '../ai/providers.js';
import { buildPrompt, parseStoryboard, offlinePlan } from '../ai/storyboard.js';
import { aiSettings, saveAi, aiConfig, aiFields, applyPlan, readyAi } from './ai.js';
import { timeline, duration } from '../render/engine.js';
import { cutsChanged, nudge } from './wave.js';

const AUDIO = 'audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac', mmss = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const HOW = { scenes: '我照著各場景的字幕唸', script: '我有講稿或字幕檔', gemini: '讓 Gemini 聽', openai: '讓 OpenAI 相容服務聽' };
const slider = (label, value, fn) => field(label, h('input', { type: 'range', min: 0, max: 1.5, step: 0.05, value, oninput: (e) => fn(Number(e.target.value)) }));

export function soundPane(app) {
  const p = app.project, root = h('div', { class: 'stack' }), redraw = () => { app.preview?.(); if (app.tab === 'sound') root.replaceWith(soundPane(app)); }; app.cleanup = () => app.preview?.();
  put(root, music(app, redraw), voice(app, redraw), subtitles(app, redraw)); return root;
}

// ── 配樂 ──────────────────────────────────────────────
function music(app, redraw) {
  const p = app.project, m = p.music, mine = p.media.filter((x) => x.kind === 'audio' && 'media:' + x.id !== p.voice?.src), set = (fn, o) => app.change((q) => { q.music ||= { src: '', vol: 0.7, duck: true }; fn(q.music); }, o); let on = null;
  const listen = async (src, b) => {
    const same = on === b; app.preview?.(); if (same) return; app.play(false); app.player.unlock(); on = b; b.textContent = '準備中'; b.setAttribute('aria-pressed', 'true');
    app.preview = () => { app.player.stop(); b.textContent = '試聽'; b.setAttribute('aria-pressed', 'false'); on = null; app.preview = null; };
    try { const buf = src.startsWith('builtin:') ? await renderTrack(src.slice(8)) : await decode(mediaOf(p, src)); if (on === b) { app.player.start(buf, 0, true); b.textContent = '停止'; } } catch { app.preview?.(); app.toast('這段音樂無法播放'); }
  };
  const row = (src, name, note) => { const b = btn('試聽', () => listen(src, b), 'small'); b.setAttribute('aria-pressed', 'false'); return h('div', { class: 'tune' }, h('label', { class: 'opt' }, h('input', { type: 'radio', name: 'tune', checked: (m?.src || '') === src, onchange: () => { set((q) => { q.src = src; }); redraw(); } }), h('span', { class: 'fill' }, name, note ? h('small', {}, note) : null)), src ? b : null); };
  return h('div', { class: 'stack' }, h('div', { class: 'row' }, h('h2', { class: 'fill' }, '配樂'), btn('用自己的音樂', async () => { const [f] = await pickFile(AUDIO); if (!f) return; try { const it = await importAudio(f, f.name); p.media.push(it); set((q) => { q.src = 'media:' + it.id; }); app.toast(`配樂換成「${it.name}」`); redraw(); } catch (e) { app.toast(e.message); } }, 'small')),
    h('p', { class: 'hint' }, '內建音樂是本站原創，免費、可商用、不用標註。會自動循環到影片長度，結尾淡出。'),
    h('div', { class: 'list' }, row('', '不要配樂'), ...TRACKS.map((t) => row('builtin:' + t.id, t.name, t.note)), ...mine.map((x) => row('media:' + x.id, x.name, `自己的音樂，${mmss(x.dur || 0)}`))),
    m?.src ? slider('配樂音量', m.vol ?? 0.7, (v) => set((q) => { q.vol = v; }, { typing: true })) : null, m?.src && p.voice?.src ? check('有旁白時，配樂自動變小聲', m.duck !== false, (v) => set((q) => { q.duck = v; })) : null,
    m?.src?.startsWith('media:') ? h('p', { class: 'hint' }, '請確認你有這首音樂的使用權，平台可能會把有版權的音樂靜音或下架。') : null);
}

// ── 旁白 ──────────────────────────────────────────────
function voice(app, redraw) {
  const p = app.project, v = p.voice, item = mediaOf(p, v?.src), c = aiSettings(app), mem = (app.mem.voice ||= { script: '' }), box = h('div', { class: 'stack sect' }), msg = h('div', { 'aria-live': 'polite' }), say = (t, cls = 'hint') => msg.replaceChildren(t ? h('p', { class: cls }, t) : '');
  const use = async (blob, name) => { try { say('正在讀取錄音…'); const it = await importAudio(blob, name); p.media.push(it); app.change((q) => { q.voice = { src: 'media:' + it.id, start: 0, in: 0, vol: 1, cues: [] }; }); redraw(); app.toast('錄音已加入，接著按「校準分鏡」'); } catch (e) { say(e.message, 'err'); } };
  const get = h('div', { class: 'row' }, btn(item ? '換一個錄音檔' : '匯入錄音檔', async () => { const [f] = await pickFile(AUDIO); if (f) use(f, f.name); }, item ? 'small' : 'main'), btn(item ? '重新錄音' : '現在錄音', () => record(app, use), item ? 'small' : ''));
  if (!item) { put(box, h('h2', {}, '旁白錄音'), h('p', { class: 'hint' }, '用自己的聲音配音。匯入後，每個場景的長度和換場時刻會配合你說的話，字幕也會對齊。'), get, msg); return box; }

  let ctl = null; const done = !!v.cues?.length, how = c.listen in HOW ? c.listen : 'scenes', P = how === 'gemini' || how === 'openai' ? how : null;
  const work = async (fn) => { ctl = new AbortController(); acts.forEach((b) => { b.disabled = true; }); stop.hidden = false; const t0 = Date.now(); let now = ''; const tick = setInterval(() => now && say(`${now}（${Math.round((Date.now() - t0) / 1000)} 秒）`), 400), step = (t) => { now = t; say(t); }; try { await fn(step, ctl.signal); } catch (e) { clearInterval(tick); say(e.name === 'AbortError' ? '已取消。' : e.message, e.name === 'AbortError' ? 'hint' : 'err'); } finally { clearInterval(tick); acts.forEach((b) => { b.disabled = false; }); stop.hidden = true; ctl = null; } };
  const model = () => c.models.listen ?? (/groq/.test(c.bases.openai || '') ? 'whisper-large-v3-turbo' : 'gpt-transcribe');
  const run = (mode) => work(async (step, signal) => {
    if (P && mode !== 'again') { const q = aiConfig(c, P); if (!q.key) throw new Error('請先貼上 API 金鑰。'); if (P === 'gemini' && !q.model) throw new Error('請先選擇模型（按「讀取可用模型」）。'); }
    const r = await calibrate(app.project, { how: mode, script: mem.script, listenCfg: P && aiConfig(c, P), listenModel: model(), matchCfg: readyAi(c, c.provider, P), signal, step });
    app.change((q) => { applyVoice(q, r); q.voice.ids = q.scenes.map((s) => s.id).join(); q.voice.by = mode === 'scenes' ? 'pause' : r.by; }); app.select(0); app.toast('分鏡已配合錄音校準', ['從頭播放', () => { app.seek(0); app.play(true); }]); redraw();
  });
  const rebuild = () => work(async (step, signal) => {
    const text = app.project.voice.cues.map((q) => q.text).join('\n'), cfg = readyAi(c, c.provider, P), opt = { db: app.db, ratio: app.project.ratio, theme: app.project.theme, length: Math.round(app.project.voice.cues.at(-1).e), season: app.season };
    step('正在依錄音內容編排分鏡…'); const plan = cfg ? parseStoryboard(await ask(cfg, buildPrompt(text, opt), signal)) : offlinePlan(text, opt); applyPlan(app, plan, text);
    const r = await calibrate(app.project, { how: 'again', matchCfg: cfg, signal, step }); app.change((q) => { applyVoice(q, r); q.voice.ids = q.scenes.map((s) => s.id).join(); q.voice.by = r.by; }); app.select(0); redraw();
  });
  const main = btn(done ? '重新聽寫並校準' : '校準分鏡', () => run(how), done ? 'wide' : 'main wide'), again = done ? btn('重新對齊', () => run('again'), cutsChanged(p) ? 'main wide' : 'wide') : null, re = done ? btn('依錄音內容重做分鏡', rebuild, 'wide') : null, acts = [main, again, re].filter(Boolean), stop = btn('取消', () => ctl?.abort(), 'wide'); stop.hidden = true;

  const src = [field('怎麼知道錄音說了什麼', select(how, Object.entries(HOW), (x) => { c.listen = x; saveAi(c); redraw(); }))];
  if (how === 'scenes') src.push(h('p', { class: 'hint' }, '免費，不會上傳錄音。依字幕長度和停頓找換場的位置，換場前停一下會更準。'));
  if (how === 'script') { const ta = h('textarea', { class: 'in', 'aria-label': '講稿', placeholder: '貼上你唸的內容，或匯入 SRT、VTT 字幕檔', value: mem.script, oninput: (e) => { mem.script = e.target.value; } }); src.push(ta, h('div', { class: 'row' }, btn('匯入字幕檔', async () => { const [f] = await pickFile('.srt,.vtt,.txt'); if (f) { mem.script = await f.text(); ta.value = mem.script; } }, 'small')), h('p', { class: 'hint' }, '錄音不會上傳。字幕檔有時間，會比純文字更準。')); }
  if (P) src.push(...aiFields(app, P, { redraw, say, model: P === 'openai' ? field('聽寫模型', h('input', { value: model(), oninput: (e) => { c.models.listen = e.target.value.trim() || undefined; saveAi(c); } })) : null }), h('p', { class: 'hint' }, `錄音會傳給你選的服務。${P === 'openai' ? 'OpenAI 用 gpt-transcribe，Groq 用 whisper-large-v3-turbo。' : ''}`));
  const matcher = readyAi(c, c.provider, P); if (how !== 'scenes') src.push(h('p', { class: 'hint' }, matcher ? '旁白和場景由你設定的 AI 配對。' : '旁白和場景用字詞比對。想讓 AI 判斷，請到「文字生片」設定 AI。'));

  put(box, h('div', { class: 'row' }, h('h2', { class: 'fill' }, '旁白錄音'), btn('移除', () => { const old = p.voice; app.change((q) => { q.voice = null; }); redraw(); app.toast('已移除旁白', ['復原', () => { app.change((q) => { q.voice = old; }); redraw(); }]); }, 'small bare')), h('p', {}, `${item.name}，${mmss(item.dur || 0)}`), get, slider('旁白音量', v.vol ?? 1, (x) => app.change((q) => { q.voice.vol = x; }, { typing: true })),
    cutsChanged(p) ? h('div', { class: 'flag' }, '場景順序或數量改過了，按「重新對齊」讓畫面跟上旁白。') : null, ...(done ? [again, re, h('details', {}, h('summary', {}, '重新聽寫'), h('div', { class: 'stack' }, ...src, main))] : [...src, main]), msg, stop, ...(v.notes || []).map((n) => h('div', { class: 'fix suggest' }, n)), done ? cutList(app) : null);
  return box;
}

/** 不方便拖曳時，用按鈕微調每個換場時刻 */
function cutList(app) {
  const list = h('div', { class: 'list' }), draw = () => list.replaceChildren(...timeline(app.project).slice(1).map((q) => { const go = (by) => { nudge(app, q.i - 1, by); draw(); const t = timeline(app.project)[q.i].start; app.play(false); app.seek(Math.max(0, t - 0.8)); app.play(true); }; return h('div', { class: 'cut' }, h('span', { class: 'fill' }, `場景 ${q.i} → ${q.i + 1}`), btn('−0.1', () => go(-0.1), 'small'), h('output', { class: 'time' }, mmss(q.start)), btn('+0.1', () => go(0.1), 'small')); })); draw();
  return h('details', {}, h('summary', {}, '微調換場時刻'), h('p', { class: 'hint' }, '也可以直接拖曳時間軸下方波形上的黃線。調整後會從換場前播放，方便確認。'), list);
}

/** 直接用麥克風錄音，畫面上顯示各場景的字幕當提詞 */
async function record(app, use) {
  app.play(false); let stream; try { if (!navigator.mediaDevices || !window.MediaRecorder) throw 0; stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); } catch (e) { app.toast(e?.name === 'NotAllowedError' ? '瀏覽器沒有取得麥克風權限，請在網址列旁允許後再試' : '找不到麥克風，請改用「匯入錄音檔」'); return; }
  const rec = new MediaRecorder(stream), parts = []; let t0 = 0, tick, keep = false; const time = h('output', { class: 'time' }, '0:00.0'), lines = app.project.scenes.map((s, i) => (s.caption ? h('p', {}, h('b', {}, `${i + 1}　`), s.caption.replace(/\*/g, '')) : null)).filter(Boolean);
  const go = btn('開始錄音', () => { if (rec.state === 'inactive') { rec.start(500); t0 = Date.now(); tick = setInterval(() => { time.textContent = mmss((Date.now() - t0) / 1000); }, 100); go.textContent = '停止並使用'; } else { keep = true; d.close(); } }, 'main wide');
  const d = modal('錄旁白', h('p', { class: 'hint' }, lines.length ? '照著下面的字幕唸，每換一個場景停頓約一秒。' : '場景還沒有字幕，可以直接說，之後再用 AI 聽寫。'), h('div', { class: 'cue-read' }, lines), time, go);
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); }; rec.onstop = () => { if (keep) use(new Blob(parts, { type: rec.mimeType }), '我的錄音'); };
  d.addEventListener('close', () => { clearInterval(tick); if (rec.state !== 'inactive') rec.stop(); stream.getTracks().forEach((t) => t.stop()); });
}

// ── 字幕 ──────────────────────────────────────────────
function subtitles(app, redraw) {
  const p = app.project, v = p.voice, timed = !!v?.cues?.length, tl = timeline(p), save = (kind) => { const list = cues(app.project); if (!list.length) { app.toast('還沒有字幕可以下載'); return; } download(new Blob(['\ufeff' + (kind === 'srt' ? toSRT(list) : toVTT(list))], { type: kind === 'srt' ? 'application/x-subrip' : 'text/vtt' }), `${safeName(p.title)}.${kind}`); };
  const area = (value, label, fn) => h('textarea', { class: 'in', rows: 2, 'aria-label': label, value, oninput: (e) => fn(e.target.value) }), off = timed ? (v.start || 0) - (v.in || 0) : 0;
  const list = timed ? v.cues.map((q, i) => h('div', { class: 'cue' }, btn(mmss(Math.max(0, q.s + off)), () => app.seek(q.s + off + 0.05), 'small bare'), area(q.text, `第 ${i + 1} 句字幕`, (t) => app.change((z) => { z.voice.cues[i].text = t; }, { typing: true })))) : tl.map((q) => h('div', { class: 'cue' }, btn(`場景 ${q.i + 1}`, () => app.select(q.i), 'small bare'), area(q.scene.caption || '', `場景 ${q.i + 1} 的字幕`, (t) => app.change((z) => { z.scenes[q.i].caption = t; }, { typing: true }))));
  const fill = () => { let n = 0; app.change((z) => z.scenes.forEach((s) => { if (s.caption || s.type === 'outro') return; const t = [s.body, s.title, s.sub].map((x) => String(x || '').replace(/\*/g, '').trim()).filter(Boolean); if (!t.length) return; s.caption = (s.type === 'text' ? t[0] : t.slice(0, 2).reverse().join('，')).replace(/([^。！？!?])$/, '$1。'); n++; })); app.toast(n ? `已填入 ${n} 個場景的字幕，請檢查語句` : '沒有空白的字幕可以填'); redraw(); };
  const load = async () => { const [f] = await pickFile('.srt,.vtt'); if (!f) return; try { const c = parseSubtitles(await f.text()); app.change((z) => { z.voice = { ...(z.voice || { src: '', vol: 1 }), cues: c, ...(z.voice?.src ? {} : { start: 0, in: 0 }) }; }); app.toast(`已匯入 ${c.length} 句字幕`); redraw(); } catch (e) { app.toast(e.message); } };
  return h('div', { class: 'stack sect' }, h('div', { class: 'row' }, h('h2', { class: 'fill' }, '字幕'), btn('匯入字幕檔', load, 'small')), check('字幕直接顯示在畫面上', p.captions !== false, (x) => app.change((z) => { z.captions = x; })), h('p', { class: 'hint' }, '下載的字幕檔和畫面用同一份時間表。要在 YouTube 用可開關的字幕，請關掉上面的選項，另外上傳字幕檔。'),
    h('div', { class: 'row' }, btn('下載 SRT', () => save('srt'), 'main'), btn('下載 VTT', () => save('vtt'))),
    h('div', { class: 'row' }, h('h3', { class: 'fill' }, timed ? '跟著旁白的字幕' : '各場景的字幕'), timed ? (v.src ? null : btn('改回場景字幕', () => { app.change((z) => { z.voice = null; }); redraw(); }, 'small bare')) : btn('自動填入空白的', fill, 'small')), h('div', { class: 'list' }, list));
}
