import test from 'node:test';
import assert from 'node:assert/strict';
import { cues, parseSubtitles, parseTime, splitText, toSRT, toVTT, twoLines } from '../js/export/subtitles.js';
import { analyse, byPauses, byText, fit, inOrder, moveCut, phrases, rangesOf, retime, snap } from '../js/audio/align.js';

const RATE = 8000;
/** 合成錄音：talk 是有聲音的區間，其餘只有微弱噪音 */
function recording(talk, len, level = 0.3) {
  const x = new Float32Array(len * RATE); let r = 1;
  for (let i = 0; i < x.length; i++) { r = (r * 16807) % 2147483647; const t = i / RATE; x[i] = (r / 2147483647 - 0.5) * 0.004 + (talk.some(([a, b]) => t >= a && t < b) ? level * Math.sin(t * 1100) * (0.7 + 0.3 * Math.sin(t * 25)) : 0); }
  return x;
}
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} ≉ ${b}`);

test('字幕：長句切成最多兩行、每行 16 字，內容不遺失', () => {
  const s = '大谷翔平在第九局下半面對終結者的內角快速球，把球送到右外野看台第二層，飛行距離四百五十英尺，全場球迷都站了起來。這就是棒球！';
  const parts = splitText(s);
  assert.ok(parts.length >= 3);
  for (const p of parts) { assert.ok([...p].length <= 32, p); assert.ok(twoLines(p).split('\n').length <= 2); }
  assert.equal(parts.join('').replace(/[，。]/g, ''), s.replace(/[，。]/g, ''));
  assert.deepEqual(splitText('*重點*在這裡。'), ['重點在這裡']);
});

test('字幕：沒有錄音時依場景字幕，SRT 格式正確並可讀回', () => {
  const p = { scenes: [{ dur: 3, caption: '' }, { dur: 4, caption: '第一句。第二句很長很長。' }, { dur: 2, caption: '結尾' }] }, c = cues(p);
  assert.equal(c[0].s, 3); assert.equal(c.at(-1).e, 9); assert.equal(c.length, 3);
  const srt = toSRT(c);
  assert.match(srt, /^1\r\n00:00:03,000 --> 00:00:04,\d{3}\r\n第一句\r\n\r\n2\r\n/);
  assert.deepEqual(parseSubtitles(srt).map((q) => q.text), ['第一句', '第二句很長很長', '結尾']);
  assert.match(toVTT(c), /^WEBVTT\n\n00:00:03\.000 --> /);
  assert.equal(parseTime('01:02.5'), 62.5); assert.equal(parseTime('00:01:02,500'), 62.5); assert.equal(parseTime('7.5s'), 7.5);
  assert.throws(() => parseSubtitles('hello'), /讀不到字幕/);
});

test('字幕：有錄音時跟著錄音的時間', () => {
  const p = { scenes: [{ dur: 3, caption: '舊的' }, { dur: 5 }], voice: { start: 3, in: 1, cues: [{ s: 1.5, e: 3, text: '錄音內容' }] } };
  assert.deepEqual(cues(p), [{ s: 3.5, e: 5, text: '錄音內容' }]);
});

test('找出說話與停頓，錄得小聲也可以', () => {
  for (const level of [0.4, 0.05]) {
    const { spans } = analyse(recording([[1, 3], [3.8, 6], [6.9, 9]], 10, level), RATE);
    assert.equal(spans.length, 3, `音量 ${level}`); close(spans[1].s, 3.8, 0.03); close(spans[1].e, 6, 0.03);
  }
  assert.deepEqual(analyse(new Float32Array(RATE), RATE).spans, []);
});

test('不用 AI：依文字長度挑出正確的停頓', () => {
  // 第二個場景唸了兩句，中間有短停頓，不能切在那裡
  const { spans } = analyse(recording([[0.5, 2.5], [3.3, 5.2], [5.5, 7.6], [8.5, 10.4]], 11), RATE), r = byPauses([10, 20, 10], spans);
  close(r[0].e, 2.5, 0.05); close(r[1].s, 3.3, 0.05); close(r[1].e, 7.6, 0.05); close(r[2].s, 8.5, 0.05);
  assert.equal(byPauses([10, 0, 10], spans)[1], null, '沒有文字的場景不分配旁白');
  assert.ok(byPauses([1, 1, 1, 1, 1, 1], spans).every((q) => q && q.e > q.s), '場景比停頓多也不會壞掉');
});

test('逐字稿配對場景：順序不倒退，用詞不同也能對上', () => {
  const seg = ['今天來看全壘打王', '賈吉打了五十三支全壘打', '打擊率三成三一', '大谷則是五十五支', '你覺得誰是最有價值球員'].map((text, i) => ({ s: i * 2, e: i * 2 + 1.8, text }));
  assert.deepEqual(byText(seg, ['全壘打王之爭', '賈吉 全壘打 53 打擊率 .331', '大谷翔平 55 轟', '誰才是最有價值球員？']), [0, 1, 1, 2, 3]);
  assert.deepEqual(rangesOf([0, 0, 2], seg, 3), [{ s: 0, e: 3.8 }, null, { s: 4, e: 5.8 }]);
});

test('AI 的時間貼齊到真正開口的位置', () => {
  const out = snap([{ s: 0, e: 3.1, text: 'a' }, { s: 3.1, e: 6, text: 'b' }], [{ s: 0.4, e: 2.7 }, { s: 3.5, e: 6.2 }]);
  assert.deepEqual(out.map((q) => [q.s, q.e]), [[0.4, 2.7], [3.5, 6.2]]);
});

test('場景長度：切點落在下一句開口前，片頭片尾保留原長度', () => {
  const r = fit([3, 5, 5, 3], [null, { s: 1, e: 4 }, { s: 5, e: 8 }, null]);
  assert.equal(r.start, 3); assert.equal(r.in, 0.7);
  assert.deepEqual(r.durs, [3, 4.15, 3.75, 3]);
  // 第二句開口時，畫面已經切到第三個場景 0.15 秒
  close(r.start + 5 - r.in - (r.durs[0] + r.durs[1]), 0.15, 0.011);
});

test('場景長度：中間沒有旁白的場景分到時間，總長不變', () => {
  const r = fit([4, 2, 4], [{ s: 0, e: 4 }, null, { s: 6, e: 9 }]);
  close(r.durs[0] + r.durs[1], 5.85, 0.02); assert.ok(r.durs[1] > 1); assert.match(r.notes.join(), /場景 2 沒有對應的旁白/);
});

test('手動微調切點不改變總長，也不會讓場景消失', () => {
  assert.deepEqual(moveCut([3, 4], 0, 0.1), [3.1, 3.9]);
  assert.deepEqual(moveCut([3, 4], 0, 99), [6.5, 0.5]);
});

test('AI 只給整數秒時，貼到最近而且夠長的停頓', () => {
  const spans = [{ s: 0.9, e: 4.97 }, { s: 5.72, e: 9.3 }, { s: 9.5, e: 12.2 }, { s: 12.97, e: 16.4 }], out = snap([{ s: 0, e: 5, text: 'a' }, { s: 5, e: 13, text: 'b' }, { s: 12, e: 17, text: 'c' }], spans);
  assert.deepEqual(out.map((q) => [q.s, q.e]), [[0.9, 4.97], [5.72, 12.2], [12.97, 16.4]]);
});

test('AI 把一句標錯場景時，用文字比對補回來', () => {
  assert.deepEqual(inOrder([0, 1, 1, 0, 2, 3], [0, 1, 1, 2, 2, 3]), [0, 1, 1, 2, 2, 3]);
  assert.deepEqual(inOrder([0, 5, 1, 2], [0, 0, 1, 2]), [0, 0, 1, 2]);
  assert.deepEqual(inOrder([]), []);
});

test('語音辨識分段：碎句合併，長句不超過上限', () => {
  const p = phrases([{ s: 0, e: 1 }, { s: 1.2, e: 3 }, { s: 3.8, e: 9 }, { s: 9.1, e: 16 }, { s: 17, e: 20 }]);
  assert.deepEqual(p, [{ s: 0, e: 3 }, { s: 3.8, e: 16 }, { s: 17, e: 20 }]);
  assert.ok(p.every((q) => q.e - q.s <= 14));
});

test('改變場景長度時，疊加動畫的時間等比例移動', () => {
  const s = { dur: 4, overlays: [{ start: 2, dur: 1 }], shapes: [{ at: 1 }] }; retime(s, 8);
  assert.deepEqual(s, { dur: 8, overlays: [{ start: 4, dur: 2 }], shapes: [{ at: 2 }] });
});
