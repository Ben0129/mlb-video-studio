import test from 'node:test';
import assert from 'node:assert/strict';
import { TRANSITIONS, duration, timeline } from '../js/render/engine.js';
import { DIRS, LEAD, LEN, MIXES, mixAt, mixLength, mixOptions } from '../js/render/transitions.js';

const ids = Object.keys(MIXES), project = (trans, tr, durs = [4, 4, 4]) => ({ scenes: durs.map((dur, i) => ({ id: 's' + i, type: 'text', dur, trans: i ? trans : 'cut', ...(i && tr ? { tr } : {}) })) });
/** 整支影片每一格的轉場狀態 */
const walk = (p, fps = 60) => { const tl = timeline(p); return Array.from({ length: Math.floor(duration(p) * fps) }, (_, f) => { const t = f / fps, i = tl.findIndex((q) => t < q.end); return { t, m: mixAt(tl, i, t) }; }); };

test('特殊轉場：四種都在選單裡，預設值合理', () => {
  assert.equal(ids.length, 4);
  for (const id of ids) { const m = MIXES[id]; assert.equal(TRANSITIONS[id], m.name); assert.ok(m.use); assert.ok(m.dirs.includes(m.def.dir)); assert.ok(m.dirs.every((d) => DIRS[d])); assert.ok(m.def.dur >= LEN[0] && m.def.dur <= LEN[1]); }
});

test('特殊轉場：進度由 0 平順走到 1，跨在換場時刻前後，不改變總長', () => {
  for (const id of ids) {
    const p = project(id), on = walk(p).filter((q) => q.m && q.m.to.i === 1), mid = on.find((q) => q.t >= 4); assert.equal(duration(p), 12);
    assert.ok(on[0].m.k < 0.05 && on.at(-1).m.k > 0.95); on.slice(1).forEach((q, i) => assert.ok(q.m.k > on[i].m.k && q.m.k - on[i].m.k < 0.05)); assert.ok(Math.abs(mid.m.k - LEAD) < 0.03);
  }
});

test('特殊轉場：場景很短時自動縮短，前後兩次轉場不會重疊', () => {
  const p = project(ids[0], { dur: 2 }, [4, 1, 4]); assert.equal(mixLength(p.scenes[0], p.scenes[1]), 0.9);
  const list = walk(p).filter((q) => q.t >= 4 && q.t < 5), gap = list.filter((q) => !q.m); assert.ok(gap.length > 0); assert.ok(list.findIndex((q) => q.m?.to.i === 2) > list.findLastIndex((q) => q.m?.to.i === 1));
});

test('特殊轉場：不合理的設定改用預設值或限制在範圍內', () => {
  const id = ids[0], d = MIXES[id].def;
  assert.deepEqual(mixOptions({ trans: id }), d); assert.deepEqual(mixOptions({ trans: id, tr: { dur: 'x', dir: '斜的', power: null } }), d);
  assert.equal(mixOptions({ trans: id, tr: { dur: 99 } }).dur, LEN[1]); assert.equal(mixOptions({ trans: id, tr: { power: -3 } }).power, 0); assert.equal(mixOptions({ trans: 'slide' }), null);
});

test('原有的轉場不走兩景合成', () => { for (const id of Object.keys(TRANSITIONS).filter((k) => !MIXES[k])) assert.ok(walk(project(id)).every((q) => q.m === null)); });
