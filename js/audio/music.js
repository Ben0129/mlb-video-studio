// 內建配樂：全部由程式即時合成的原創循環音樂（CC0），不需下載、可商用、不用標註
import { rng } from '../util.js';

export const RATE = 48000;
const hz = (m) => 440 * 2 ** ((m - 69) / 12), cache = new Map();

/** 一個小型合成器。時間單位是拍，音高用 MIDI 編號 */
class Synth {
  constructor(bpm) {
    this.b = 60 / bpm; this.jobs = [];
    const rnd = rng(7), n = RATE * 2; this.noiseBuf = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: RATE }); const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1;
    this.ir = new AudioBuffer({ length: RATE * 1.8, numberOfChannels: 2, sampleRate: RATE }); for (let ch = 0; ch < 2; ch++) { const q = this.ir.getChannelData(ch); for (let i = 0; i < q.length; i++) q[i] = (rnd() * 2 - 1) * Math.exp(-i / (RATE * 0.38)); }
  }
  each(beat, fn) { this.jobs.push([beat, fn]); }
  /** 每小節各自合成再疊起來：同時存在的節點少，快很多，也能平行處理 */
  bar(i, tail) {
    const c = this.c = new OfflineAudioContext(2, Math.ceil((4 * this.b + tail) * RATE), RATE); this.wave = null; this.out = c.destination;
    this.room = c.createConvolver(); this.room.buffer = this.ir; const wet = c.createGain(); wet.gain.value = 0.5; this.room.connect(wet).connect(this.out);
    for (const [beat, fn] of this.jobs) if (Math.floor(beat / 4) === i) fn((beat - i * 4) * this.b); return c.startRendering();
  }
  bus(t, end, vol, pan = 0, room = 0) {
    const g = this.c.createGain(), p = this.c.createStereoPanner(); g.gain.value = 0; p.pan.value = pan; g.connect(p).connect(this.out);
    if (room) { const s = this.c.createGain(); s.gain.value = room; p.connect(s).connect(this.room); } return g;
  }
  osc(type, f, t, end, to, detune = 0) { const o = this.c.createOscillator(); if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type); o.frequency.value = f; o.detune.value = detune; o.connect(to); o.start(t); o.stop(end); return o; }
  filter(type, f, q, to) { const n = this.c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; }
  hiss(t, dur, to, offset = 0) { const s = this.c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.connect(to); s.start(t, offset % 2); s.stop(t + dur); }
  kick(beat, v = 0.9) { this.each(beat, (t) => { const g = this.bus(t, 0, 1); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); const o = this.osc('sine', 150, t, t + 0.32, g); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.11); }); }
  tom(beat, note, v = 0.7, pan = 0) { this.each(beat, (t) => { const g = this.bus(t, 0, 1, pan, 0.5), f = hz(note); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.55); const o = this.osc('sine', f * 1.7, t, t + 0.6, g); o.frequency.setValueAtTime(f * 1.7, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); }); }
  snare(beat, v = 0.4) { this.each(beat, (t) => { const g = this.bus(t, 0, 1, 0, 0.25); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); this.hiss(t, 0.2, this.filter('bandpass', 2300, 0.7, g), beat * 0.37); const k = this.bus(t, 0, 1); k.gain.setValueAtTime(v * 0.6, t); k.gain.exponentialRampToValueAtTime(0.001, t + 0.1); this.osc('triangle', 190, t, t + 0.12, k); }); }
  clap(beat, v = 0.45) { this.each(beat, (t) => { const g = this.bus(t, 0, 1, 0, 0.45), f = this.filter('bandpass', 1500, 1.1, g); for (const d of [0, 0.012, 0.024]) { g.gain.setValueAtTime(v, t + d); g.gain.exponentialRampToValueAtTime(v * 0.25, t + d + 0.01); } g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); this.hiss(t, 0.22, f, beat * 0.53); }); }
  hat(beat, v = 0.12, dur = 0.045, pan = 0.2) { this.each(beat, (t) => { const g = this.bus(t, 0, 1, pan); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); this.hiss(t, dur + 0.01, this.filter('highpass', 7800, 0.7, g), beat * 0.71); }); }
  bass(beat, note, len, v = 0.4, type = 'triangle', cut = 520) { this.each(beat, (t) => { const e = t + len * this.b, g = this.bus(t, 0, 1), f = this.filter('lowpass', cut, 1, g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setTargetAtTime(v * 0.6, t + 0.02, 0.15); g.gain.setTargetAtTime(0, e - 0.04, 0.02); this.osc(type, hz(note), t, e + 0.12, f); this.osc('sine', hz(note), t, e + 0.12, f); }); }
  mallet(beat, note, v = 0.25, pan = 0, ring = 0.5) { this.each(beat, (t) => { const g = this.bus(t, 0, 1, pan, 0.35); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + ring); this.osc('sine', hz(note), t, t + ring + 0.02, g); const k = this.bus(t, 0, 1, pan); k.gain.setValueAtTime(v * 0.35, t); k.gain.exponentialRampToValueAtTime(0.0008, t + 0.09); this.osc('sine', hz(note) * 3.98, t, t + 0.1, k); }); }
  keys(beat, notes, len, v = 0.16, pan = -0.1) { this.each(beat, (t) => { const e = t + len * this.b; for (const n of notes) { const g = this.bus(t, 0, 1, pan, 0.3), f = this.filter('lowpass', 1700, 0.5, g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setTargetAtTime(v * 0.35, t + 0.02, 0.5); g.gain.setTargetAtTime(0, e - 0.06, 0.06); this.osc('triangle', hz(n), t, e + 0.35, f); this.osc('sine', hz(n) * 2, t, e + 0.35, f, 3); } }); }
  pad(beat, notes, len, v = 0.06, cut = 1100, edge = 0.5) { this.each(beat, (t) => { const e = t + len * this.b; for (const n of notes) { const g = this.bus(t, 0, 1, 0, 0.6), f = this.filter('lowpass', cut, 0.4, g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + edge); g.gain.setValueAtTime(v, Math.max(t + edge, e - 0.1)); g.gain.linearRampToValueAtTime(0, e + edge * 0.9); for (const d of [-9, 0, 8]) this.osc('sawtooth', hz(n), t, e + edge + 0.05, f, d); } }); }
  brass(beat, notes, len, v = 0.09) { this.each(beat, (t) => { const e = t + len * this.b; for (const n of notes) { const g = this.bus(t, 0, 1, 0, 0.45), f = this.filter('lowpass', 500, 0.8, g); f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2600, t + 0.07); f.frequency.setTargetAtTime(1200, t + 0.1, 0.2); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.04); g.gain.setTargetAtTime(0, e - 0.05, 0.05); for (const d of [-6, 6]) this.osc('sawtooth', hz(n), t, e + 0.3, f, d); } }); }
  organ(beat, notes, len, v = 0.09, pan = 0) {
    // 拉桿風琴：基音、低八度與泛音，加上旋轉喇叭的顫音
    this.each(beat, (t) => { this.wave ||= this.c.createPeriodicWave(new Float32Array(17), Float32Array.from([0, 0.55, 1, 0.75, 0.5, 0, 0.3, 0, 0.32, 0, 0.1, 0, 0.12, 0, 0, 0, 0.14]));
      const e = t + len * this.b; for (const n of [].concat(notes)) { const g = this.bus(t, 0, 1, pan, 0.4); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.setValueAtTime(v, Math.max(t + 0.011, e - 0.035)); g.gain.linearRampToValueAtTime(0, e); const o = this.osc(this.wave, hz(n) / 2, t, e + 0.01, g), l = this.c.createOscillator(), d = this.c.createGain(); l.frequency.value = 6.4; d.gain.value = 9; l.connect(d).connect(o.detune); l.start(t); l.stop(e + 0.01); } });
  }
}
const bars = (n, fn) => { for (let i = 0; i < n; i++) fn(i * 4, i); };

export const TRACKS = [
  { id: 'pulse', name: '數據解說', note: '輕快木琴，適合圖表與旁白', bpm: 100, bars: 8, make(s) { // D  Bm  G  A
    const C = [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]], R = [38, 35, 31, 33];
    bars(8, (b, i) => { const c = C[i % 4], up = [...c, c[0] + 12], pat = [0, 2, 1, 3, 2, 1, 3, 2]; pat.forEach((p, k) => s.mallet(b + k / 2, up[p] + 12, k % 4 ? 0.17 : 0.25, k % 2 ? 0.35 : -0.35)); s.pad(b, c, 4, 0.035, 900); s.bass(b, R[i % 4], 1.4, 0.36); s.bass(b + 2.5, R[i % 4], 1.2, 0.3); s.kick(b, 0.6); s.kick(b + 2.5, 0.45); s.clap(b + 1, 0.16); s.clap(b + 3, 0.2); for (let k = 0; k < 8; k++) s.hat(b + k / 2, k % 2 ? 0.08 : 0.04); });
    [[16, 81], [17, 78], [18, 76], [19.5, 78], [20, 74], [24, 79], [25, 78], [26, 74], [27.5, 76], [28, 73], [30, 76]].forEach(([b, n]) => s.mallet(b, n, 0.22, 0, 0.9));
  } },
  { id: 'organ', name: '球場風琴', note: '現場應援的熱鬧氣氛', bpm: 116, bars: 8, make(s) { // C  F  C  G  Am  F  Dm–G  C
    const C = [[60, 64, 67], [60, 65, 69], [60, 64, 67], [59, 62, 67], [60, 64, 69], [60, 65, 69], [62, 65, 69], [60, 64, 67]], R = [36, 41, 36, 43, 45, 41, 38, 36];
    bars(8, (b, i) => { for (const k of [1, 3]) s.organ(b + k, C[i], 0.35, 0.05, -0.25); s.bass(b, R[i], 0.9, 0.42); s.bass(b + 2, i === 6 ? 43 : R[i] + 7 > 48 ? R[i] - 5 : R[i] + 7, 0.9, 0.38); s.kick(b, 0.7); s.kick(b + 2, 0.7); s.clap(b + 1, 0.4); s.clap(b + 3, 0.42); for (let k = 0; k < 4; k++) s.hat(b + k + 0.5, 0.07); });
    [[0, 76, 0.5], [0.5, 76, 0.5], [1, 79, 1], [2.5, 76, 0.5], [3, 74, 0.5], [3.5, 72, 0.5], [4, 77, 1], [5.5, 76, 0.5], [6, 74, 1.5], [8, 76, 0.5], [8.5, 76, 0.5], [9, 79, 1], [10.5, 81, 0.5], [11, 79, 1], [12, 74, 1.5], [14, 71, 0.5], [14.5, 72, 0.5], [15, 74, 1], [16, 81, 1], [17.5, 79, 0.5], [18, 76, 1], [19, 72, 1], [20, 81, 0.5], [20.5, 79, 0.5], [21, 77, 1], [22, 76, 0.5], [22.5, 74, 0.5], [23, 72, 1], [24, 74, 1], [25, 77, 1], [26, 74, 0.5], [26.5, 71, 0.5], [27, 67, 1], [28, 72, 1.5], [30, 79, 0.5], [30.5, 79, 0.5], [31, 84, 0.8]].forEach(([b, n, l]) => s.organ(b, n, l * 0.92, 0.1, 0.12));
  } },
  { id: 'hype', name: '精華快剪', note: '強節奏，適合短影音', bpm: 128, bars: 8, make(s) { // Am  F  C  G
    const C = [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]], R = [33, 29, 36, 31];
    bars(8, (b, i) => { const c = C[i % 4], r = R[i % 4]; for (let k = 0; k < 4; k++) { s.kick(b + k, 0.85); s.hat(b + k + 0.5, 0.15, 0.09); s.bass(b + k + 0.5, r, 0.42, 0.34, 'sawtooth', 640); } s.clap(b + 1, 0.42); s.clap(b + 3, 0.42); for (const k of [0, 0.75, 1.5, 2.5, 3.25]) s.brass(b + k, c.map((n) => n + 12), 0.3, 0.05); if (i > 3) for (let k = 0; k < 16; k++) s.hat(b + k / 4, 0.05, 0.03, -0.3); s.pad(b, c, 4, 0.02, 1500, 0.1); });
    for (let k = 0; k < 8; k++) s.snare(30 + k / 4, 0.12 + k * 0.035);
  } },
  { id: 'night', name: '深夜球場', note: '慵懶 lo-fi，適合故事與回顧', bpm: 78, bars: 8, make(s) { // Dm7  G7  Cmaj7  Am7
    const C = [[53, 57, 60, 64], [53, 55, 59, 62], [52, 55, 59, 64], [52, 55, 57, 60]], R = [38, 43, 36, 45], sw = 0.12;
    bars(8, (b, i) => { const c = C[i % 4]; s.keys(b, c, 1.8, 0.1); s.keys(b + 2.5 + sw, c, 1.2, 0.07); s.bass(b, R[i % 4], 1.6, 0.4); s.bass(b + 2.5 + sw, R[i % 4], 1, 0.32); s.kick(b, 0.7); s.kick(b + 2.5 + sw, 0.5); s.snare(b + 1, 0.2); s.snare(b + 3, 0.22); for (let k = 0; k < 4; k++) { s.hat(b + k, 0.06); s.hat(b + k + 0.5 + sw, 0.035); } });
    [[1.5, 76], [2, 74], [3, 72], [5, 71], [6, 74], [9.5, 76], [10, 79], [11, 76], [13, 72], [14, 69], [17.5, 77], [18, 76], [19, 72], [21, 74], [22, 71], [25, 72], [26, 74], [27, 76], [29, 72]].forEach(([b, n]) => s.keys(b, [n], 0.9, 0.12, 0.25));
  } },
  { id: 'epic', name: '冠軍時刻', note: '鼓與弦樂，適合開場和紀錄', bpm: 90, bars: 8, make(s) { // Dm  B♭  F  C
    const C = [[50, 57, 62, 65], [46, 53, 62, 65], [53, 57, 60, 65], [48, 55, 60, 64]], R = [38, 34, 41, 36];
    bars(8, (b, i) => { const c = C[i % 4]; s.pad(b, c, 4, 0.045, i > 3 ? 1700 : 1000, 0.35); s.bass(b, R[i % 4], 3.8, 0.34); for (const [k, n, v] of [[0, 38, 0.8], [0.75, 38, 0.45], [1.5, 43, 0.5], [2, 38, 0.75], [2.75, 38, 0.4], [3, 45, 0.5], [3.5, 43, 0.5]]) s.tom(b + k, n, v, n > 40 ? 0.35 : -0.15); if (i > 3) { s.snare(b + 3, 0.25); for (let k = 0; k < 8; k++) s.mallet(b + k / 2, c[1 + (k % 3)] + 12, 0.09, k % 2 ? 0.4 : -0.4, 0.3); } });
    [[16, [69], 2], [18, [72], 1], [19, [74], 1], [20, [74], 2.5], [23, [72], 1], [24, [69], 2], [26, [72], 1], [27, [77], 1], [28, [76], 3]].forEach(([b, n, l]) => s.brass(b, [n[0], n[0] - 12], l, 0.075));
  } },
  { id: 'calm', name: '傳奇回顧', note: '安靜溫暖，適合人物故事', bpm: 72, bars: 8, make(s) { // F  C  Dm  B♭
    const C = [[53, 60, 65, 69], [52, 60, 64, 67], [50, 57, 62, 65], [46, 58, 62, 65]], R = [41, 36, 38, 34];
    bars(8, (b, i) => { const c = C[i % 4]; s.pad(b, c.slice(1), 4, 0.03, 800, 0.9); s.bass(b, R[i % 4], 3.6, 0.26); [0, 1, 2, 3, 2, 1, 2, 3].forEach((p, k) => s.keys(b + k / 2, [c[p] + (p ? 0 : 12)], 1.2, 0.09, k % 2 ? 0.2 : -0.2)); });
    [[8, 77], [9.5, 76], [10, 74], [12, 74], [13, 72], [14, 70], [16, 72], [17, 77], [18, 81], [20, 79], [21.5, 76], [22, 72], [24, 74], [25, 77], [26, 76], [28, 74], [30, 72]].forEach(([b, n]) => s.keys(b, [n], 1.8, 0.13, 0));
  } },
];
export const trackById = (id) => TRACKS.find((t) => t.id === id);

/** 合成一段可無縫循環的音樂：最後幾小節的尾音會疊回開頭 */
export function renderTrack(id) {
  if (!cache.has(id)) cache.set(id, (async () => {
    const t = trackById(id), s = new Synth(t.bpm), bar = (4 * 60) / t.bpm, n = Math.round(t.bars * bar * RATE); t.make(s);
    const parts = await Promise.all(Array.from({ length: t.bars }, (_, i) => s.bar(i, 4))), two = new AudioBuffer({ length: n * 2, numberOfChannels: 2, sampleRate: RATE });
    for (let c = 0; c < 2; c++) { const y = two.getChannelData(c); parts.forEach((p, i) => { const x = p.getChannelData(c), o = Math.round(i * bar * RATE); for (let j = 0; j < x.length; j++) y[(o + j) % n] += x[j]; }); y.copyWithin(n, 0, n); }
    // 壓縮器有前後關係，所以放兩輪、取第二輪，接點才不會有落差
    const ctx = new OfflineAudioContext(2, n * 2, RATE), src = ctx.createBufferSource(), k = ctx.createDynamicsCompressor(); src.buffer = two; k.threshold.value = -16; k.ratio.value = 3; k.attack.value = 0.01; k.release.value = 0.2; src.connect(k).connect(ctx.destination); src.start();
    const all = await ctx.startRendering(), out = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: RATE }); for (let c = 0; c < 2; c++) out.copyToChannel(all.getChannelData(c).subarray(n, n * 2), c); return out;
  })().catch((e) => { cache.delete(id); throw e; }));
  return cache.get(id);
}
