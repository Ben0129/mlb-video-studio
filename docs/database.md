# 串接自己的資料庫

目前接的是[台灣大聯盟資訊站](https://ben0129.github.io/tw-mlb/)每天台灣時間 06:17 更新的資料：

- 最近兩個球季所有出賽的大聯盟球員，例行賽成績。
- 資訊站譯名表裡的球員，另有過去各季成績。
- 檔案由資訊站 repo 的 `studio_export.py` 產生，網址是 `https://ben0129.github.io/tw-mlb/studio/players.json` 和 `stats.json`。
- 來源是 MLB Stats API，限個人、非商業使用。

所有球員資料只從一個檔案進來：[`js/data/source.js`](../js/data/source.js)。要換成別的資料庫，**只需要改這個檔案**，其他程式都不用動。

它必須提供三樣東西：

| 名稱 | 說明 |
|---|---|
| `loadPlayers()` | 回傳球員陣列 |
| `loadStats()` | 回傳球季數據陣列 |
| `SOURCE_LABEL` | 資料庫名稱，會自動填進影片左下角的「資料來源」 |

串接失敗時網站仍可使用，「球員」分頁會顯示錯誤原因。

## 欄位

### 球員 players

| 欄位 | 必填 | 範例 | 說明 |
|---|---|---|---|
| `id` | 是 | `"660271"` | 不重複即可，數字或文字都行 |
| `name_en` | 二擇一 | `"Shohei Ohtani"` | 英文名 |
| `name_zh` | 二擇一 | `"大谷翔平"` | 中文名。內建名單有的球員會自動補上另一種語言 |
| `aliases` | | `["二刀流"]` | 其他稱呼，搜尋和文字生片都認得 |
| `team` | | `"LAD"` | 球隊縮寫，決定球衣顏色 |
| `number` | | `"17"` | 背號 |
| `position` | | `"指定打擊"` | 守位 |
| `photo` | | `"https://…/17.png"` | 照片網址。圖片主機必須允許跨網域讀取（CORS），否則會改畫球衣 |

### 球季數據 stats

每位球員、每個球季、投打各一列。

| 欄位 | 必填 | 範例 |
|---|---|---|
| `player_id` | 是 | `"660271"`，對應球員的 `id` |
| `season` | 是 | `2026` |
| `group` | 是 | `"hitting"` 或 `"pitching"` |
| `qualified` | | `1` 或 `0`，是否達規定打席／局數。填 `0` 的球員不會進率值排行 |
| `partial` | | `1` 代表這一季只有部分球員的資料，不拿來排名次 |
| 數據欄位 | | `"hr": 55, "avg": 0.282` |

數據欄位名稱：

- 打擊：`g` 出賽、`pa` 打席、`ab` 打數、`h` 安打、`double` 二壘安打、`triple` 三壘安打、`hr` 全壘打、`rbi` 打點、`r` 得分、`sb` 盜壘、`tb` 壘打數、`avg` 打擊率、`obp` 上壘率、`slg` 長打率、`ops`、`iso` 純長打率、`babip`、`bb` 保送、`so` 被三振、`bbpct` 保送率、`kpct` 三振率、`war`、`wrcplus` wRC+、`ev` 平均擊球初速、`barrel` 優質擊球率
- 投球：`g` 出賽、`gs` 先發、`w` 勝投、`l` 敗投、`sv` 救援、`hld` 中繼、`ip` 局數、`era` 防禦率、`whip`、`k` 奪三振、`pbb` 保送、`k9`、`bb9`、`hr9`、`kbb` 三振保送比、`oba` 被打擊率、`velo` 速球均速、`war`

打擊率寫 `0.282`，百分比 28.5% 寫 `28.5`。局數寫實際數值：173 又 2/3 局是 `173.667`，不是 `173.2`。
打擊率、OPS、K/9 等可以推算的數據，缺少時會自動計算。要新增指標，在 [`js/data/metrics.js`](../js/data/metrics.js) 加一行。

## 從其他網頁帶入球員

網址加上 `?player=球員id`（例如 `?player=660271`），打開後會直接選好那位球員，不會改動編輯中的影片。

## 方法一：直接放 JSON 檔（最簡單，不用寫程式）

1. 在網站的「資料圖表」匯入 Excel 或 CSV，按「存入打擊數據」。
2. 到「球員」分頁 → 「備份與清除」，下載 `players.json` 和 `stats.json`。
3. 覆蓋 repo 的 `data/` 資料夾並 commit。之後每個打開網站的人都看得到。

`data/` 是公開檔案，任何人都能下載，請不要放不能公開的資料。

## 方法二：自建 API

把 `js/data/source.js` 整份換成下面的內容。伺服器要允許你的網站網址跨網域讀取（回應標頭 `Access-Control-Allow-Origin`）。

```js
const API = 'https://your-api.example.com';
export const SOURCE_LABEL = '我的棒球資料庫';

const get = async (path) => {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error(`資料庫回應 HTTP ${res.status}`);
  return res.json();
};

export const loadPlayers = () => get('/players');

// 欄位名稱不同時，在這裡對應
export const loadStats = async () => (await get('/stats')).map((r) => ({
  player_id: r.playerId,
  season: r.year,
  group: r.isPitcher ? 'pitching' : 'hitting',
  hr: r.homeRuns,
  avg: r.battingAverage,
  era: r.earnedRunAverage,
}));
```

## 方法三：Google 試算表

試算表開兩個工作表，第一列放上面的欄位名稱（例如 `id,name_en,name_zh,team` 和 `player_id,season,group,hr,avg`）。
用「檔案 → 共用 → 發布到網路」，分別把兩個工作表發布成 **CSV**，再把網址貼進來。

```js
import { parseText } from './table.js';

const PLAYERS_CSV = 'https://docs.google.com/spreadsheets/d/e/你的代碼/pub?gid=0&single=true&output=csv';
const STATS_CSV = 'https://docs.google.com/spreadsheets/d/e/你的代碼/pub?gid=1&single=true&output=csv';
export const SOURCE_LABEL = '我的試算表';

const TEXT = ['id', 'player_id', 'number', 'name_en', 'name_zh', 'team', 'position', 'group', 'photo'];
const sheet = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`讀不到試算表（HTTP ${res.status}）`);
  const [head, ...rows] = parseText(await res.text());
  return rows.map((r) => Object.fromEntries(head
    .map((k, i) => [k, r[i]])
    .filter(([, v]) => v !== '' && v != null)
    .map(([k, v]) => [k, TEXT.includes(k) ? String(v) : Number(v)])));
};

export const loadPlayers = () => sheet(PLAYERS_CSV);
export const loadStats = () => sheet(STATS_CSV);
```

## 方法四：Supabase

建立 `players` 和 `stats` 兩張表，欄位同上，並開啟 RLS、只加上「允許讀取」的規則。

```js
const URL_ = 'https://your-project.supabase.co';
const KEY = 'sb_publishable_xxxx'; // 只能放 publishable（anon）這種公開金鑰
export const SOURCE_LABEL = '我的棒球資料庫';

// Supabase 預設一次最多回傳 1000 筆，分批讀完
const table = async (name, order) => {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const res = await fetch(`${URL_}/rest/v1/${name}?select=*&order=${order}&limit=1000&offset=${from}`, { headers: { apikey: KEY } });
    if (!res.ok) throw new Error(`資料庫回應 HTTP ${res.status}`);
    const rows = await res.json();
    all.push(...rows);
    if (rows.length < 1000) return all;
  }
};

export const loadPlayers = () => table('players', 'id');
export const loadStats = () => table('stats', 'player_id,season,group');
```

## 注意

- 這是純前端網站，`source.js` 的內容任何人都看得到。**不要放資料庫密碼、Supabase 的 secret／service_role 金鑰或任何私密金鑰。** 資料需要保密時，請在中間架一個 API。
- 資料會一次載入瀏覽器，幾萬筆以內都沒問題。更大的資料庫請在 API 端先篩選球季。
- 使用者在瀏覽器匯入的資料會疊在資料庫之上；同一位球員、同一球季以匯入的為準。
