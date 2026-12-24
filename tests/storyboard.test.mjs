import test from 'node:test';
import assert from 'node:assert/strict';
import { Database } from '../js/data/db.js';
import { SCHEMA, buildPrompt, buildScenes, offlinePlan, parseStoryboard } from '../js/ai/storyboard.js';
import { arabic } from '../js/ai/numbers.js';
import { SCENES } from '../js/render/engine.js';
import { dbFrom } from './helpers.mjs';

const make = (text, db = new Database()) => buildScenes(offlinePlan(text, { db, ratio: '16:9', theme: 'night', season: 2026 }), { db, text, season: 2026 });
const scene = (o) => ({ type: 'player', dur: 4, trans: 'cut', title: '', players: [], metrics: [], facts: [], overlays: [], shapes: [], data_from: 'none', ...o });

test('內建規則：兩位球員的數字變成對決圖，而且數字正確', () => {
  const s = make('賈吉和大谷的 MVP 之爭！賈吉打擊率.331、53轟。大谷翔平打擊率.282，55轟。').find((x) => x.type === 'compare');
  assert.deepEqual(s.items.map((i) => [i.label, i.a, i.b]), [['打擊率', 0.331, 0.282], ['全壘打', 53, 55]]);
  assert.deepEqual(s.flags, []);
});

test('內建規則：只提到名字時，從資料庫帶出數據', () => {
  const db = dbFrom('球員,全壘打,打擊率,OPS\n大谷翔平,55,.282,1.014\n林示範,20,.250,.800');
  for (const [t, hr] of [['林示範的本季表現', 20], ['大谷的本季表現', 55], ['Ohtani 本季表現', 55]]) {
    const s = make(t, db).find((x) => x.type === 'player');
    assert.equal(s?.stats.find((x) => x.label === '全壘打').value, hr, t);
    assert.deepEqual(s.flags, []);
  }
  assert.ok(make('大谷和林示範誰比較強', db).some((x) => x.type === 'compare'));
});

test('資料庫沒有的球員：不編數字，並標示要確認', () => {
  const s = make('今天來聊聊鄧愷威').find((x) => x.type === 'player');
  assert.ok(s.flags.length > 0);
});

test('AI 自己加的數字一定會被標示', () => {
  const plan = { title: '', scenes: [scene({ players: ['賈吉'], data_from: 'text', facts: [{ name: '賈吉', metric: 'hr', value: 53, unit: '' }, { name: '賈吉', metric: 'war', value: 9.7, unit: '' }] })] };
  const [s] = buildScenes(plan, { db: new Database(), text: '賈吉 53 轟', season: 2026 });
  assert.equal(s.flags.length, 1);
  assert.match(s.flags[0], /9\.7/);
});

test('AI 回覆亂七八糟時不會壞掉', () => {
  const s = buildScenes({ title: 'x', scenes: [{ type: '不存在', dur: 999, trans: '?', facts: null }, scene({ type: 'chart' }), scene({ type: 'compare' }), scene({ type: 'sketch', shapes: [{ shape: 'x' }] })] }, { db: new Database(), text: '', season: 2026 });
  assert.equal(s.length, 4);
  assert.ok(s.every((x) => x.type in SCENES && x.dur <= 15));
  assert.throws(() => parseStoryboard('抱歉，我無法'), /找不到分鏡/);
  assert.throws(() => parseStoryboard('{"scenes":[{"type":}'), /格式不完整|找不到/);
  assert.equal(parseStoryboard('好的！```json\n{"scenes":[{"type":"title"}]}\n```').scenes.length, 1);
});

test('Schema 符合結構化輸出的限制：每個物件都列出全部必填欄位、不允許多餘欄位', () => {
  (function walk(n) {
    if (n.type === 'object') { assert.equal(n.additionalProperties, false); assert.deepEqual([...n.required].sort(), Object.keys(n.properties).sort()); Object.values(n.properties).forEach(walk); }
    if (n.type === 'array') walk(n.items);
  })(SCHEMA);
  assert.match(buildPrompt('x', { db: new Database(), ratio: '16:9', theme: 'night', season: 2026 }).system, /資料庫是空的/);
});

test('口說內容的國字數字也能變成圖表，而且不會被誤標', () => {
  const s = make('賈吉和大谷的 MVP 之爭！賈吉打擊率三成三一、五十三支全壘打。大谷翔平打擊率兩成八二，五十五轟。最遠的一發飛了四百五十英尺。'), c = s.find((x) => x.type === 'compare');
  assert.deepEqual(c.items.map((i) => [i.label, i.a, i.b]), [['打擊率', 0.331, 0.282], ['全壘打', 53, 55]]);
  assert.equal(Number(s.find((x) => x.type === 'motion' && x.asset === 'homerun-arc').v.value), 450);
  assert.deepEqual(s.flatMap((x) => x.flags), []);
});

test('國字數字轉換：不會動到一般用語', () => {
  for (const [a, b] of [['一百六十二場', '162場'], ['一百零五分打點', '105分打點'], ['一百五英里', '150英里'], ['防禦率二點三五', '防禦率2.35'], ['二〇二六年', '2026年'], ['打擊率是三成', '打擊率是.300']]) assert.equal(arabic(a), b);
  for (const t of ['逐一介紹，十分精彩，千萬別錯過', '九局下半', '三成的球迷', '五六個人', '十全十美']) assert.equal(arabic(t), t);
});
