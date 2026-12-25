import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Database, templateCSV } from '../js/data/db.js';
import { mentionsIn } from '../js/data/names.js';
import { suggest, toTable, parseText, toggleIssue } from '../js/data/table.js';
import { METRICS, parseIP, format } from '../js/data/metrics.js';
import { TEAMS } from '../js/data/teams.js';
import { table, dbFrom, value } from './helpers.mjs';

test('repo 內的補充資料預設是空的', () => {
  for (const f of ['players', 'stats']) assert.deepEqual(JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))), []);
  assert.equal(new Database().empty, true);
});

test('球員姓名校正：中英文、縮寫、顛倒、打錯字', () => {
  const db = new Database(), who = (q) => db.resolve(q).player?.name_en;
  for (const q of ['shohei otani', 'Ohtani Shohei', '大谷翔平', '大古翔平', '大谷']) assert.equal(who(q), 'Shohei Ohtani', q);
  for (const q of ['judge', 'A. Judge', '賈吉']) assert.equal(who(q), 'Aaron Judge', q);
  assert.equal(db.resolve('Rodriguez').sure, false, '同姓的人要讓使用者選');
  assert.equal(db.resolve('路人甲').player, null, '不認識的人不能硬湊');
});

test('數字校正：錯字、漏掉的小數點、自動補 OPS', () => {
  const { table: t, issues } = table('球員,全壘打,打擊率,上壘率,長打率,OPS\n大谷翔平,5O,291,.402,.610,\n賈吉,53,3.31,.457,.688,1.145');
  assert.equal(value(t, 0, 'hr'), 50);
  assert.equal(value(t, 0, 'avg'), 0.291);
  assert.equal(value(t, 0, 'ops'), 1.012);
  assert.equal(value(t, 1, 'avg'), 3.31, '沒把握的修改只提出建議，不直接改');
  const it = issues.find((i) => i.level === 'suggest');
  toggleIssue(t, it);
  assert.equal(value(t, 1, 'avg'), 0.331);
  toggleIssue(t, it);
  assert.equal(value(t, 1, 'avg'), 3.31, '可以改回原本的值');
});

test('百分比與小數欄位判斷格式', () => {
  const t = table('球種,使用率,被打擊率\n四縫線,41.5%,.182\n滑球,30%,.310').table;
  assert.deepEqual(t.rows[0], ['四縫線', 41.5, 0.182]);
  assert.equal(format(t.rows[0][2], t.columns[2].fmt), '.182');
});

test('可讀 CSV、Tab、Markdown、JSON', () => {
  const want = [['大谷翔平', '55'], ['賈吉', '53']];
  for (const s of ['球員,全壘打\n大谷翔平,55\n賈吉,53', '球員\t全壘打\n大谷翔平\t55\n賈吉\t53', '| 球員 | 全壘打 |\n|---|---|\n| 大谷翔平 | 55 |\n| 賈吉 | 53 |', '[{"球員":"大谷翔平","全壘打":55},{"球員":"賈吉","全壘打":53}]'])
    assert.deepEqual(toTable(parseText(s)).rows.map((r) => r.map(String)), want, s);
});

test('匯入後中英文都查得到同一位球員，重複匯入不會變兩個人', () => {
  const db = dbFrom('球員,全壘打,打擊率\n大谷翔平,55,.282\n林示範,20,.250');
  assert.equal(db.players.size, 2);
  const p = db.resolve('shohei otani').player;
  assert.equal(db.season(p.id, 2026, 'hitting').hr, 55);
  const t = table('player,HR\nShohei Ohtani,56', db).table;
  assert.deepEqual(db.importTable(t, { season: 2026, group: 'hitting' }), { players: 0, stats: 1 });
  assert.equal(db.players.size, 2);
  assert.equal(db.season(p.id, 2026, 'hitting').hr, 56);
  assert.equal(db.leaders('hr', 2026)[0].value, 56);
});

test('同一位球員多個球季、存檔的資料不會被模糊比對認錯人', () => {
  const db = dbFrom('球員,球季,全壘打\n大谷翔平,2024,54\n大谷翔平,2025,55');
  assert.equal(db.players.size, 1);
  assert.equal(new Database([{ id: 9, name_zh: '大谷翔太' }]).players.get('9').name_en, '大谷翔太');
  assert.deepEqual(db.years(db.resolve('大谷翔平').player.id, 'hitting').map((r) => r.hr), [54, 55]);
});

test('同一張表混用中英文名，仍是同一個人', () => {
  const db = dbFrom('球員,球季,全壘打\nJudge,2026,53\n賈吉,2025,58\n林示範,2025,3\n林示範,2026,4');
  assert.deepEqual([...db.players.values()].map((p) => p.name_zh), ['賈吉', '林示範']);
  assert.equal(db.years(db.resolve('賈吉').player.id, 'hitting').length, 2);
});

test('自己的資料庫只給中文名也能用', () => {
  const db = new Database([{ id: 1, name_zh: '賈吉' }], [{ player_id: 1, season: 2026, group: 'hitting', hr: 53 }]);
  assert.equal(db.resolve('Aaron Judge').player.id, '1');
  assert.deepEqual(mentionsIn('林示範和賈吉', [...db.players.values(), { name_en: '林示範', name_zh: '林示範' }]), ['林示範', 'Aaron Judge']);
});

test('匯入範本的欄位全部認得', () => {
  for (const g of ['hitting', 'pitching']) assert.ok(toTable(parseText(templateCSV(g) + '測試')).columns.every((c) => c.metric || c.role), g);
});

test('局數、球隊與數據定義', () => {
  assert.ok(Math.abs(parseIP('173.2') - 173.6667) < 0.001);
  assert.equal(format(parseIP('173.2'), 'ip'), '173.2');
  assert.equal(TEAMS.length, 30);
  assert.equal(new Set(METRICS.map((m) => m.key)).size, METRICS.length);
});

test('圖表建議', () => {
  const kind = (s) => suggest(table(s).table)[0].kind;
  assert.equal(kind('球員,全壘打\n甲,1\n乙,2\n丙,3'), 'barh');
  assert.equal(kind('球季,全壘打\n2023,1\n2024,2\n2025,3'), 'line');
});

test('大量資料校正不會卡住', () => {
  const rows = Array.from({ length: 1000 }, (_, i) => `球員${i},${i % 60},.${200 + (i % 150)}`), t0 = performance.now();
  const csv = ['球員,全壘打,打擊率', ...rows].join('\n'), db = dbFrom(csv);
  table(csv.replaceAll('球員', '球圓'), db); // 每個名字都要模糊比對
  assert.equal(db.rows.length, 1000);
  assert.ok(performance.now() - t0 < 5000, `${Math.round(performance.now() - t0)} ms`);
});

// ── 全聯盟資料庫 ──
const league = () => new Database([
  { id: '1', name_en: 'Aaron Judge', name_zh: '賈吉', team: 'NYY' }, { id: '2', name_en: 'Paul Skenes', name_zh: '斯基恩斯' }, { id: '3', name_en: 'Brandon Woodruff', name_zh: '伍德拉夫' },
  { id: '4', name_en: 'Max Muncy', team: 'LAD' }, { id: '5', name_en: 'Max Muncy', team: 'ATH' },
], [
  { player_id: '1', season: 2026, group: 'hitting', qualified: 1, avg: 0.3, hr: 40 }, { player_id: '4', season: 2026, group: 'hitting', qualified: 0, avg: 1, hr: 41 },
  { player_id: '1', season: 2019, group: 'hitting', partial: 1, avg: 0.272, hr: 27 },
]);

test('率值排行只排達標球員，累計數據全部都排', () => {
  const db = league();
  assert.deepEqual(db.leaders('avg', 2026).map((x) => x.player.id), ['1']);
  assert.deepEqual(db.leaders('hr', 2026).map((x) => x.player.id), ['4', '1']);
});

test('只有部分球員資料的球季不排名，但查得到逐年成績', () => {
  const db = league();
  assert.deepEqual(db.leaders('hr', 2019), []);
  assert.deepEqual(db.rankSeasons, [2026]);
  assert.deepEqual(db.years('1', 'hitting').map((r) => r.season), [2019, 2026]);
});

test('同名的不同球員要讓使用者選', () => {
  const r = league().resolve('Max Muncy');
  assert.equal(r.sure, false);
  assert.deepEqual(r.options.map((p) => p.team), ['LAD', 'ATH']);
  assert.deepEqual(r.options.map((p) => p.name_zh), ['', ''], '不能都套用內建譯名');
  assert.equal(league().resolve('孟西').sure, false);
});

test('較長的名字不會誤認成別人，譯名以資料庫為準', () => {
  const db = league(), people = [...db.players.values()];
  assert.deepEqual(mentionsIn('伍德拉夫今天先發', people), ['Brandon Woodruff']);
  assert.deepEqual(mentionsIn('伍德和伍德拉夫', people), ['James Wood', 'Brandon Woodruff']);
  assert.equal(db.resolve('Paul Skenes').player.name_zh, '斯基恩斯');
});
