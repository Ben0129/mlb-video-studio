import { toTable, correct, parseText } from '../js/data/table.js';
import { Database } from '../js/data/db.js';

/** 模擬「貼上資料 → 校正 → 存進資料庫」 */
export const table = (csv, db = new Database(), season = 2026) => correct(toTable(parseText(csv)), { db, season });
export function dbFrom(csv, season = 2026) {
  const db = new Database(), t = table(csv, db, season).table;
  db.importTable(t, { season, group: t.group });
  return db;
}
export const value = (t, row, metric) => t.rows[row][t.columns.findIndex((c) => c.metric === metric)];
