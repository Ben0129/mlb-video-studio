/* ────────────────────────────────────────────────────────────────
 * 資料來源（要換成別的資料庫，只要改這個檔案）
 *
 * 整個網站只透過下面兩個函式讀取球員資料：
 *   loadPlayers() → Promise<Player[]>
 *   loadStats()   → Promise<StatRow[]>
 *
 * 目前讀的是「台灣大聯盟資訊站」每天 06:17 更新的檔案（由該 repo 的 studio_export.py 產生），
 * 再疊上本 repo 的 data/players.json 與 data/stats.json（同一位球員、同一球季以本 repo 的為準）。
 * 欄位說明與其他串接範例（自建 API、Google 試算表、Supabase）見 docs/database.md
 *
 * Player : { id, name_en, name_zh?, aliases?: string[], team?, number?, position?, photo? }
 * StatRow: { player_id, season, group: 'hitting' | 'pitching', team?, qualified?, partial?, ...數據欄位 }
 *          數據欄位的名稱就是 js/data/metrics.js 裡每個指標的 key（hr、avg、era…）
 * ──────────────────────────────────────────────────────────────── */

const SITE = 'https://ben0129.github.io/tw-mlb/studio/';

/** 資料庫名稱。影片用到資料庫的數據時，會自動填進左下角的「資料來源」 */
export const SOURCE_LABEL = 'MLB Stats API';

const getJSON = async (url, name) => {
  let res;
  try { res = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(20000) }); } catch { throw new Error(`連不到 ${name}`); }
  if (!res.ok) throw new Error(`讀不到 ${name}（HTTP ${res.status}）`);
  return res.json();
};
const load = async (file) => {
  const [site, own] = await Promise.all([
    getJSON(SITE + file, `資訊站的 ${file}`),
    getJSON(new URL(`../../data/${file}`, import.meta.url), `data/${file}`),
  ]);
  return [...site, ...own];
};

export const loadPlayers = () => load('players.json');
export const loadStats = () => load('stats.json');
