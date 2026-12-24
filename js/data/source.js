/* ────────────────────────────────────────────────────────────────
 * 資料來源（之後要串接自己的資料庫，只要改這個檔案）
 *
 * 整個網站只透過下面兩個函式讀取球員資料：
 *   loadPlayers() → Promise<Player[]>
 *   loadStats()   → Promise<StatRow[]>
 *
 * 目前讀的是 repo 內的 data/players.json 與 data/stats.json（空的）。
 * 欄位說明與串接範例（自建 API、Google 試算表、Supabase）見 docs/database.md
 *
 * Player : { id, name_en, name_zh?, aliases?: string[], team?, number?, position?, photo? }
 * StatRow: { player_id, season, group: 'hitting' | 'pitching', team?, ...數據欄位 }
 *          數據欄位的名稱就是 js/data/metrics.js 裡每個指標的 key（hr、avg、era…）
 * ──────────────────────────────────────────────────────────────── */

/** 資料庫名稱。影片用到資料庫的數據時，會自動填進左下角的「資料來源」 */
export const SOURCE_LABEL = '自建資料庫';

const getJSON = async (path) => {
  const res = await fetch(new URL(path, new URL('../../', import.meta.url)), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`讀不到 ${path}（HTTP ${res.status}）`);
  return res.json();
};

export const loadPlayers = () => getJSON('data/players.json');
export const loadStats = () => getJSON('data/stats.json');
