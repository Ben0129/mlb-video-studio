// 旁白校準：錄音 → 逐句文字與時間 → 每一句屬於哪個場景 → 場景長度
// AI 只負責聽寫和配對。時間以錄音裡實際量到的說話位置為準，數字也不讓 AI 改動
import { ask, transcribe } from './providers.js';
import { byPauses, byText, fit, inOrder, phrases, rangesOf, retime, snap } from '../audio/align.js';
import { mediaOf, speechWav, study } from '../audio/mix.js';
import { parseSubtitles, parseTime } from '../export/subtitles.js';

const strip = (s) => String(s || '').replace(/\*/g, '').trim(), S = { type: 'string' }, I = { type: 'integer' };
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const LISTEN = obj({ segments: { type: 'array', items: obj({ start: S, end: S, text: S, scene: I }) } }), MATCH = obj({ segments: { type: 'array', items: obj({ id: I, scene: I, text: S }) } });
const digits = (s) => (String(s).match(/[\d０-９.]+|[一二三四五六七八九十百千零兩]{2,}/g) || []).join('|');
/** 場景在畫面上寫了什麼，用來和旁白配對 */
export const sceneText = (s) => [s.title, s.sub, s.body, s.caption, ...[s.player, ...(s.players || [])].map((p) => p?.name_zh || p?.name_en), ...(s.stats || s.items || []).map((q) => [q.label, q.value ?? q.a, q.b].filter((v) => v != null).join(' ')), s.type === 'stat' ? `${s.value ?? ''}${s.unit || ''}` : '', s.chart ? [s.chart.highlight, ...(s.chart.rows || []).slice(0, 4).map((r) => r[s.chart.x])].join(' ') : ''].map(strip).filter(Boolean).join('，');
const board = (scenes) => scenes.map((s, i) => `${i + 1}. ${sceneText(s).slice(0, 160) || '（只有動畫，沒有文字）'}`).join('\n');
const names = (scenes) => [...new Set(scenes.flatMap((s) => [s.player, ...(s.players || [])].flatMap((p) => [p?.name_zh, p?.name_en]).concat((s.chart?.rows || []).map((r) => r[s.chart.x]))).filter((n) => n && Number.isNaN(Number(n))).map(String))];
const RULES = `場景編號必須依旁白順序遞增，不能倒退；連續幾句可以屬於同一個場景。沒有對應旁白的場景就跳過。內容對不上時，歸給前後文最接近的場景。
文字用繁體中文台灣用語，修正同音錯字與球員姓名（以場景裡的寫法為準），其餘照實際說的內容，不要潤飾、不要刪減，數字一個都不能改。`;
const parse = (raw) => { const t = String(raw).replace(/^[\s\S]*?```(?:json)?\s*|```[\s\S]*$/g, (m) => (m.includes('```') ? '' : m)); try { const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); if (Array.isArray(j.segments)) return j.segments; } catch { /* 下面統一回報 */ } throw new Error('AI 的回覆格式不正確，請再試一次。'); };
const base64 = async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const cutWav = async (wav, q, dur) => { const b = await wav.arrayBuffer(), at = (t) => 44 + Math.round(Math.min(dur, Math.max(0, t)) * 16000) * 2, pcm = b.slice(at(q.s - 0.15), at(q.e + 0.2)), head = new DataView(b.slice(0, 44)); head.setUint32(4, 36 + pcm.byteLength, true); head.setUint32(40, pcm.byteLength, true); return new Blob([head.buffer, pcm], { type: 'audio/wav' }); };

/** 講稿：依句子長度與錄音停頓估計每一句的時間 */
function timeLines(list, spans) { const r = byPauses(list.map((t) => t.length), spans); return list.map((text, i) => ({ ...r[i], text })).filter((q) => q.e > q.s); }
const sentences = (t) => strip(t).split(/(?<=[。！？!?；])|\n+/).map((q) => q.trim()).filter((q) => /[\p{L}\p{N}]/u.test(q));

async function hearGemini(cfg, item, info, scenes, signal) {
  const spans = phrases(info.spans), user = `這是一段棒球影片的旁白錄音，長 ${info.dur.toFixed(1)} 秒。請逐句聽寫，並標出每一句屬於哪個場景。\n\n場景：\n${board(scenes)}\n\n程式量到的說話區間（秒），開始與結束時間請盡量對齊這些位置：\n${spans.map((q) => `${q.s.toFixed(2)}–${q.e.toFixed(2)}`).join('、')}\n\n${RULES}\nstart 與 end 用秒數，小數點後兩位，例如 "12.40"。每一句以 6 秒內為佳。`;
  const got = parse(await ask(cfg, { system: '你是影片剪輯師，負責把旁白錄音和分鏡對起來。', user, schema: LISTEN, audio: await base64(await speechWav(item)) }, signal));
  const segs = got.map((q) => ({ s: parseTime(q.start), e: parseTime(q.end), text: strip(q.text), scene: Number(q.scene) - 1 })).filter((q) => q.text && q.e > q.s && q.s < info.dur + 1).sort((a, b) => a.s - b.s);
  if (!segs.length) throw new Error('AI 沒有聽到旁白內容，請確認錄音有聲音。'); return segs;
}
async function hearOpenAI(cfg, model, item, info, scenes, signal, step) {
  const wav = await speechWav(item), keywords = names(scenes), prompt = `以下是繁體中文的棒球影片旁白。${keywords.length ? `會提到：${keywords.slice(0, 20).join('、')}。` : ''}`;
  if (/whisper/i.test(model)) { const r = await transcribe(cfg, { blob: wav, model, prompt, keywords }, signal); if (r.segments.length) return r.segments; }
  // 模型不給時間：在停頓處切開、分段聽寫，時間就是本機量到的
  const list = phrases(info.spans), out = Array(list.length); let next = 0, done = 0;
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, async () => { for (let i = next++; i < list.length; i = next++) { out[i] = { ...list[i], text: (await transcribe(cfg, { blob: await cutWav(wav, list[i], info.dur), model, prompt, keywords }, signal)).text }; step(`正在聽寫錄音（${++done}／${list.length} 段）…`); } }));
  const segs = out.filter((q) => q.text); if (!segs.length) throw new Error('AI 沒有聽到旁白內容，請確認錄音有聲音。'); return segs;
}

/** 每一句配到哪個場景。有設定 AI 就請它判斷，否則用字詞比對 */
export async function match(cfg, segs, scenes, signal) {
  const rule = byText(segs, scenes.map(sceneText)); if (segs.every((q) => q.scene >= 0 && q.scene < scenes.length)) return { assign: inOrder(segs.map((q) => q.scene), rule), segs, by: 'ai' };
  if (!cfg) return { assign: rule, segs, by: 'rule' };
  const got = parse(await ask(cfg, { system: '你是影片剪輯師，負責把旁白和分鏡對起來。', user: `判斷每一句旁白屬於哪個場景。每一句都要回覆，id 照抄。\n\n場景：\n${board(scenes)}\n\n旁白：\n${segs.map((q, i) => `${i + 1}. ${q.text}`).join('\n')}\n\n${RULES}`, schema: MATCH }, signal));
  const by = new Map(got.map((q) => [Number(q.id) - 1, q])), assign = segs.map((_, i) => { const n = Number(by.get(i)?.scene) - 1; return n >= 0 && n < scenes.length ? n : rule[i]; });
  // 只接受修字，數字有變動就保留原文
  return { assign: inOrder(assign, rule), segs: segs.map((q, i) => { const t = strip(by.get(i)?.text); return t && digits(t) === digits(q.text) && Math.abs(t.length - q.text.length) <= Math.max(4, q.text.length * 0.4) ? { ...q, text: t } : q; }), by: 'ai' };
}

/**
 * @param how scenes：照字幕唸／script：貼上的講稿或字幕檔／gemini、openai：由 AI 聽寫／again：沿用上次的逐字稿
 * @returns 還沒套用的校準結果
 */
export async function calibrate(project, { how, script, listenCfg, listenModel, matchCfg, signal, step = () => {} }) {
  const v = project.voice, item = mediaOf(project, v?.src); if (!item) throw new Error('請先匯入錄音。');
  step('正在分析錄音的停頓…'); const info = await study(item), { scenes } = project, notes = []; if (!info.spans.length) throw new Error('錄音裡找不到說話聲，請檢查檔案或重錄。');
  let segs, assign, by = 'rule';
  if (how === 'scenes') {
    const w = scenes.map((s) => strip(s.caption).length); if (!w.some(Boolean)) throw new Error('場景都還沒有字幕，沒辦法對照。請先填字幕，或改選其他方式。');
    const r = byPauses(w, info.spans); segs = []; assign = [];
    scenes.forEach((s, i) => { if (!r[i]) return; const mine = info.spans.filter((q) => q.s >= r[i].s - 0.01 && q.e <= r[i].e + 0.01), list = sentences(s.caption); for (const q of list.length && mine.length ? timeLines(list, mine) : [{ ...r[i], text: strip(s.caption) }]) { segs.push(q); assign.push(i); } });
  } else {
    if (how === 'again') segs = v.cues;
    else if (how === 'script') { if (!strip(script)) throw new Error('請先貼上講稿，或匯入字幕檔。'); segs = script.includes('-->') ? snap(parseSubtitles(script), info.spans) : timeLines(sentences(script), info.spans); }
    else { step('AI 正在聽錄音…'); segs = snap(how === 'gemini' ? await hearGemini(listenCfg, item, info, scenes, signal) : await hearOpenAI(listenCfg, listenModel, item, info, scenes, signal, step), info.spans); }
    step(matchCfg ? 'AI 正在比對旁白和分鏡…' : '正在比對旁白和分鏡…');
    let m; try { m = await match(matchCfg, segs, scenes, signal); } catch (e) { if (e.name === 'AbortError') throw e; m = await match(null, segs, scenes); notes.push(`AI 比對失敗，已改用字詞比對：${e.message}`); }
    ({ assign, segs, by } = m);
  }
  const f = fit(scenes.map((s) => s.dur), rangesOf(assign, segs, scenes.length)); return { ...f, notes: [...notes, ...f.notes], by, cues: segs.map(({ s, e, text }) => ({ s: Math.round(s * 100) / 100, e: Math.round(e * 100) / 100, text })) };
}
export function applyVoice(p, r) { p.scenes.forEach((s, i) => retime(s, r.durs[i])); Object.assign(p.voice, { start: r.start, in: r.in, cues: r.cues, notes: r.notes }); }
