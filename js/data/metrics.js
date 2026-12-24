// 數據指標字典 = 資料庫 stats 表的欄位定義
// fmt：int 整數｜avg 打擊率式 .310｜d1 d2 小數｜pct 百分比｜ip 局數（198.2 = 198⅔）
// ok：超出就視為打錯；common：聯盟常見範圍，只用於雷達圖換算；low：越低越好
// derive：資料庫沒有這欄時，用同一列的其他欄位算出來
const M = (key, zh, fmt, group, ok, common, alias = [], extra = {}) => ({ key, zh, fmt, group, ok, common, alias, ...extra });
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const per = (a, b, k = 100) => (r) => { const x = num(r[a]), y = num(r[b]); return x == null || !y ? null : (x / y) * k; };

export const METRICS = [
  // 打擊
  M('g', '出賽', 'int', 'both', [0, 200], [100, 162], ['games', '場次', '出賽數', 'gp', 'gamesPlayed']),
  M('pa', '打席', 'int', 'hitting', [0, 800], [450, 720], ['plate appearances', '打席數', 'plateAppearances']),
  M('ab', '打數', 'int', 'hitting', [0, 750], [400, 640], ['at bats', 'atBats']),
  M('h', '安打', 'int', 'hitting', [0, 270], [100, 200], ['hits', '安打數']),
  M('double', '二壘安打', 'int', 'hitting', [0, 70], [15, 45], ['2b', 'doubles', '二安']),
  M('triple', '三壘安打', 'int', 'hitting', [0, 40], [0, 12], ['3b', 'triples', '三安']),
  M('hr', '全壘打', 'int', 'hitting', [0, 75], [5, 50], ['homeruns', 'home runs', 'homers', '轟', '紅不讓', '全壘打數']),
  M('rbi', '打點', 'int', 'hitting', [0, 195], [40, 125], ['runs batted in', '打點數']),
  M('r', '得分', 'int', 'hitting', [0, 200], [50, 125], ['runs', '得分數']),
  M('sb', '盜壘', 'int', 'hitting', [0, 135], [0, 50], ['steals', 'stolen bases', '盜壘數', 'stolenBases']),
  M('tb', '壘打數', 'int', 'hitting', [0, 460], [180, 380], ['total bases', 'totalBases']),
  M('avg', '打擊率', 'avg', 'hitting', [0, 1], [0.21, 0.33], ['ba', 'batting average', '打率'], { derive: per('h', 'ab', 1) }),
  M('obp', '上壘率', 'avg', 'hitting', [0, 1], [0.28, 0.43], ['on base percentage']),
  M('slg', '長打率', 'avg', 'hitting', [0, 4], [0.34, 0.65], ['slugging'], { derive: per('tb', 'ab', 1) }),
  M('ops', 'OPS', 'avg', 'hitting', [0, 5], [0.62, 1.05], ['整體攻擊指數', '攻擊指數'], { derive: (r) => (num(r.obp) == null || num(r.slg) == null ? null : num(r.obp) + num(r.slg)) }),
  M('iso', '純長打率', 'avg', 'hitting', [0, 3], [0.08, 0.32], ['isolated power'], { derive: (r) => (num(r.slg) == null || num(r.avg) == null ? null : num(r.slg) - num(r.avg)) }),
  M('babip', 'BABIP', 'avg', 'hitting', [0, 1], [0.25, 0.36]),
  M('bb', '保送', 'int', 'hitting', [0, 235], [25, 110], ['walks', '四壞', '四壞球', 'baseOnBalls']),
  M('so', '被三振', 'int', 'hitting', [0, 230], [70, 190], ['strikeouts', '三振數', 'strikeOuts'], { low: true }),
  M('bbpct', '保送率', 'pct', 'hitting', [0, 100], [4, 17], ['bb%', '保送%'], { derive: per('bb', 'pa') }),
  M('kpct', '三振率', 'pct', 'hitting', [0, 100], [10, 32], ['k%', 'so%', '三振%'], { low: true, derive: per('so', 'pa') }),
  M('war', 'WAR', 'd1', 'both', [-6, 16], [0, 8], ['fwar', 'bwar', '勝場貢獻值']),
  M('wrcplus', 'wRC+', 'int', 'hitting', [-100, 400], [80, 170], ['wrc+', 'wrc plus']),
  M('ev', '平均擊球初速', 'd1', 'hitting', [40, 125], [86, 95], ['exit velocity', 'avg ev', '擊球初速', '初速']),
  M('barrel', '優質擊球率', 'pct', 'hitting', [0, 100], [4, 20], ['barrel%', 'barrel', 'brl%']),
  // 投球
  M('gs', '先發', 'int', 'pitching', [0, 45], [15, 33], ['games started', '先發場次', 'gamesStarted']),
  M('w', '勝投', 'int', 'pitching', [0, 45], [4, 20], ['wins', '勝', '勝場']),
  M('l', '敗投', 'int', 'pitching', [0, 40], [3, 14], ['losses', '敗', '敗場'], { low: true }),
  M('sv', '救援成功', 'int', 'pitching', [0, 65], [0, 42], ['saves', '救援', '救援點']),
  M('hld', '中繼成功', 'int', 'pitching', [0, 50], [0, 32], ['holds', '中繼', '中繼點']),
  M('ip', '投球局數', 'ip', 'pitching', [0, 400], [60, 210], ['innings', '局數', 'innings pitched', 'inningsPitched']),
  M('era', '防禦率', 'd2', 'pitching', [0, 150], [2, 5.5], ['earned run average', '自責分率'], { low: true }),
  M('whip', 'WHIP', 'd2', 'pitching', [0, 30], [0.85, 1.5], ['每局被上壘率'], { low: true }),
  M('k', '奪三振', 'int', 'pitching', [0, 400], [60, 260], ['strikeouts', '三振', 'ks', 'strikeOuts']),
  M('pbb', '投手保送', 'int', 'pitching', [0, 220], [20, 80], ['保送數', '保送', 'bb', 'baseOnBalls'], { low: true }),
  M('k9', '每九局三振', 'd2', 'pitching', [0, 27], [6, 13], ['k/9', 'so9', 'so/9'], { derive: per('k', 'ip', 9) }),
  M('bb9', '每九局保送', 'd2', 'pitching', [0, 60], [1.5, 4.5], ['bb/9'], { low: true, derive: per('pbb', 'ip', 9) }),
  M('hr9', '每九局被轟', 'd2', 'pitching', [0, 30], [0.5, 1.8], ['hr/9'], { low: true }),
  M('kbb', '三振保送比', 'd2', 'pitching', [0, 60], [1.8, 7], ['k/bb', 'so/bb', 'so/w'], { derive: per('k', 'pbb', 1) }),
  M('oba', '被打擊率', 'avg', 'pitching', [0, 1], [0.19, 0.28], ['被安打率', 'baa'], { low: true }),
  M('velo', '速球均速', 'd1', 'pitching', [40, 110], [91, 99], ['均速', '球速', 'fastball velocity', 'avg velocity']),
];
const byKey = new Map(METRICS.map((m) => [m.key, m]));
export const metric = (k) => byKey.get(k) || null;

const norm = (s) => String(s ?? '').normalize('NFKC').trim().toLowerCase().replace(/[\s_.\-()]+/g, ' ').trim();
/** 由欄位標題找指標；group 用來判斷「三振」「保送」這種投打共用的字 */
export function findMetric(label, group) {
  const n = norm(label);
  if (!n) return null;
  const hit = METRICS.filter((m) => [m.key, m.zh, ...m.alias].some((a) => norm(a) === n));
  return hit.find((m) => m.group === group) || hit[0] || null;
}

/** "198.2" 局 → 198.667，方便計算與畫圖 */
export function parseIP(v) {
  const m = String(v ?? '').trim().match(/^(\d+)(?:\.([012]))?$/);
  return m ? Number(m[1]) + Number(m[2] || 0) / 3 : num(v);
}
/** 讀資料庫的一列；缺欄位就嘗試推算 */
export function readStat(row, key) {
  const m = metric(key);
  if (!m || !row) return null;
  const v = num(row[key]);
  return v ?? (m.derive ? m.derive(row) : null);
}

export function format(v, fmt = 'auto') {
  if (v == null || v === '' || !Number.isFinite(Number(v))) return '—';
  v = Number(v);
  switch (fmt) {
    case 'int': return Math.round(v).toLocaleString('en-US');
    case 'avg': return v.toFixed(3).replace(/^(-?)0\./, '$1.');
    case 'd1': return v.toFixed(1);
    case 'd2': return v.toFixed(2);
    case 'pct': return v.toFixed(1) + '%';
    case 'ip': { let w = Math.floor(v + 1e-6), f = Math.round((v - w) * 3); if (f === 3) { w++; f = 0; } return f ? `${w}.${f}` : `${w}`; }
    case 'year': return String(Math.round(v));
    default: return Number.isInteger(v) ? v.toLocaleString('en-US') : String(Number(v.toFixed(Math.abs(v) < 10 ? 3 : 1)));
  }
}

/** 最近一個有完整資料的球季（4 月前還看去年） */
export const defaultSeason = (d = new Date()) => (d.getMonth() < 3 ? d.getFullYear() - 1 : d.getFullYear());
