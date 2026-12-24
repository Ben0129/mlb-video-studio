// 混音：配樂循環到影片長度、旁白對齊時間，說話時配樂自動變小聲。預覽和輸出用同一份混音，聽到的就是輸出的
import { RATE, renderTrack } from './music.js';
import { analyse } from './align.js';
import { clamp } from '../util.js';

const decoded = new Map(), studied = new Map(), KEY = 'builtin:';
export const total = (project) => project.scenes.reduce((a, s) => a + s.dur, 0);
export const mediaOf = (project, ref) => (project.media || []).find((m) => m.kind === 'audio' && 'media:' + m.id === ref);
export const hasSound = (project) => !!(project.scenes.length && ((project.music?.src && (project.music.src.startsWith(KEY) || mediaOf(project, project.music.src))) || mediaOf(project, project.voice?.src)));

export function decode(item) {
  if (!decoded.has(item.id)) decoded.set(item.id, (async () => new OfflineAudioContext(2, 1, RATE).decodeAudioData(await item.data.arrayBuffer()))().catch((e) => { decoded.delete(item.id); throw e; }));
  return decoded.get(item.id);
}
export function mono(buf) { const n = buf.length, x = new Float32Array(n), k = buf.numberOfChannels; for (let c = 0; c < k; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / k; } return x; }
/** 錄音的音量變化與說話區間（算一次就記住） */
export function study(item) { if (!studied.has(item.id)) studied.set(item.id, decode(item).then((b) => ({ ...analyse(mono(b), b.sampleRate), dur: b.duration }))); return studied.get(item.id); }

export async function importAudio(blob, name) {
  if (blob.size > 60e6) throw new Error('檔案超過 60 MB，請先轉成 MP3 或 M4A。');
  const item = { id: 'a' + Math.random().toString(36).slice(2, 9), name: name.replace(/\.\w+$/, ''), kind: 'audio', data: blob };
  let b; try { b = await decode(item); } catch { throw new Error('讀不到聲音。請使用 MP3、M4A 或 WAV 檔。'); }
  if (b.duration < 0.5) throw new Error('錄音太短了，請再試一次。'); if (b.duration > 1200) throw new Error('錄音超過 20 分鐘，請先剪短。');
  item.dur = b.duration; return item;
}

const rms = (x, step = 7) => { let a = 0, n = 0; for (let i = 0; i < x.length; i += step) { a += x[i] * x[i]; n++; } return Math.sqrt(a / (n || 1)); };
/** 說話時的配樂音量曲線：開口前 0.25 秒開始變小，講完約半秒後回來 */
export function duckCurve(spans, off, dur, low, fps = 20) {
  const n = Math.max(2, Math.ceil(dur * fps) + 1), y = new Float32Array(n).fill(1);
  for (const q of spans) for (let i = Math.max(0, Math.floor((q.s + off - 0.25) * fps)); i <= Math.min(n - 1, Math.ceil((q.e + off + 0.45) * fps)); i++) y[i] = low;
  let v = y[0]; for (let i = 0; i < n; i++) { v += (y[i] - v) * (y[i] < v ? 0.5 : 0.16); y[i] = v; } return y;
}

let last = { key: '', job: null };
/** @returns {Promise<AudioBuffer|null>} 沒有任何聲音時回傳 null */
export function mix(project) {
  const dur = total(project), m = project.music, v = project.voice; if (!hasSound(project)) return Promise.resolve(null);
  const key = JSON.stringify([dur.toFixed(3), m, v && { ...v, cues: 0 }]); if (last.key === key) return last.job;
  const job = (async () => {
    const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * RATE)), RATE), vi = mediaOf(project, v?.src), src = m?.src || '', fadeOut = Math.min(2, dur * 0.2);
    let info = null, off = 0;
    if (vi) {
      const b = await decode(vi); info = await study(vi); const at = v.start || 0, cut = v.in || 0; off = at - cut;
      const x = mono(b), talk = info.spans.length ? rms(Float32Array.from(info.env.filter((_, i) => { const t = i * info.step; return info.spans.some((q) => t >= q.s && t < q.e); })), 1) : rms(x);
      const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; hp.type = 'highpass'; hp.frequency.value = 75; g.gain.value = clamp(0.12 / (talk || 0.12), 0.25, 8) * (v.vol ?? 1); s.connect(hp).connect(g).connect(ctx.destination); s.start(at, cut);
    }
    const b = src.startsWith(KEY) ? await renderTrack(src.slice(KEY.length)) : mediaOf(project, src) ? await decode(mediaOf(project, src)) : null;
    if (b) {
      const s = ctx.createBufferSource(), g = ctx.createGain(), d = ctx.createGain(), lv = clamp(0.1 / (rms(mono(b)) || 0.1), 0.1, 6) * (m.vol ?? 0.7); s.buffer = b; s.loop = true;
      g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(lv, Math.min(0.25, dur / 4)); g.gain.setValueAtTime(lv, dur - fadeOut); g.gain.linearRampToValueAtTime(0, dur);
      if (info?.spans.length && m.duck !== false) d.gain.setValueCurveAtTime(duckCurve(info.spans, off, dur, 0.28), 0, dur);
      s.connect(g).connect(d).connect(ctx.destination); s.start(0);
    }
    const out = await ctx.startRendering(); let top = 0; for (let c = 0; c < 2; c++) for (const q of out.getChannelData(c)) if (q > top) top = q; else if (-q > top) top = -q;
    if (top > 0.95) for (let c = 0; c < 2; c++) { const x = out.getChannelData(c), k = 0.95 / top; for (let i = 0; i < x.length; i++) x[i] *= k; }
    return out;
  })();
  last = { key, job }; job.catch(() => { if (last.job === job) last = { key: '', job: null }; }); return job;
}

/** 送給語音辨識用的小檔：16 kHz 單聲道 WAV */
export async function speechWav(item, rate = 16000) {
  const b = await decode(item), ctx = new OfflineAudioContext(1, Math.ceil(b.duration * rate), rate), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(); const x = (await ctx.startRendering()).getChannelData(0);
  const v = new DataView(new ArrayBuffer(44 + x.length * 2)), str = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, clamp(x[i], -1, 1) * 32767, true); return new Blob([v], { type: 'audio/wav' });
}

/** 預覽播放器 */
export class Player {
  /** 要在按下按鈕的當下呼叫，瀏覽器才允許發出聲音 */
  unlock() { this.ctx ||= new AudioContext({ sampleRate: RATE }); if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }
  start(buffer, at = 0, loop = false) {
    this.stop(); this.unlock(); const s = this.ctx.createBufferSource(); s.buffer = buffer; s.loop = loop; s.connect(this.ctx.destination);
    this.at = at; this.t0 = this.ctx.currentTime + 0.03; s.start(this.t0, Math.max(0, at)); this.node = s; s.onended = () => { if (this.node === s) this.node = null; };
  }
  /** 真的有在出聲時，畫面以聲音的時鐘為準，才不會越播越偏 */
  get live() { return !!this.node && this.ctx.state === 'running'; }
  get time() { return this.at + Math.max(0, this.ctx.currentTime - this.t0); }
  stop() { const s = this.node; this.node = null; if (s) { try { s.stop(); } catch { /* 已停止 */ } s.disconnect(); } }
}
