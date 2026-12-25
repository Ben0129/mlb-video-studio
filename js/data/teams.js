// 30 隊：台灣慣用譯名、縮寫與代表色（僅色碼，不含任何隊徽）
const T = [
  [108, 'LAA', '天使', 'Angels', '#BA0021', '#003263'], [109, 'AZ', '響尾蛇', 'Diamondbacks', '#A71930', '#E3D4AD'],
  [110, 'BAL', '金鶯', 'Orioles', '#DF4601', '#000000'], [111, 'BOS', '紅襪', 'Red Sox', '#BD3039', '#0C2340'],
  [112, 'CHC', '小熊', 'Cubs', '#0E3386', '#CC3433'], [113, 'CIN', '紅人', 'Reds', '#C6011F', '#000000'],
  [114, 'CLE', '守護者', 'Guardians', '#00385D', '#E50022'], [115, 'COL', '洛磯', 'Rockies', '#333366', '#C4CED4'],
  [116, 'DET', '老虎', 'Tigers', '#0C2340', '#FA4616'], [117, 'HOU', '太空人', 'Astros', '#002D62', '#EB6E1F'],
  [118, 'KC', '皇家', 'Royals', '#004687', '#BD9B60'], [119, 'LAD', '道奇', 'Dodgers', '#005A9C', '#EF3E42'],
  [120, 'WSH', '國民', 'Nationals', '#AB0003', '#14225A'], [121, 'NYM', '大都會', 'Mets', '#002D72', '#FF5910'],
  [133, 'ATH', '運動家', 'Athletics', '#003831', '#EFB21E'], [134, 'PIT', '海盜', 'Pirates', '#27251F', '#FDB827'],
  [135, 'SD', '教士', 'Padres', '#2F241D', '#FFC425'], [136, 'SEA', '水手', 'Mariners', '#0C2C56', '#005C5C'],
  [137, 'SF', '巨人', 'Giants', '#FD5A1E', '#27251F'], [138, 'STL', '紅雀', 'Cardinals', '#C41E3A', '#0C2340'],
  [139, 'TB', '光芒', 'Rays', '#092C5C', '#8FBCE6'], [140, 'TEX', '遊騎兵', 'Rangers', '#003278', '#C0111F'],
  [141, 'TOR', '藍鳥', 'Blue Jays', '#134A8E', '#E8291C'], [142, 'MIN', '雙城', 'Twins', '#002B5C', '#D31145'],
  [143, 'PHI', '費城人', 'Phillies', '#E81828', '#002D72'], [144, 'ATL', '勇士', 'Braves', '#13274F', '#CE1141'],
  [145, 'CWS', '白襪', 'White Sox', '#27251F', '#C4CED4'], [146, 'MIA', '馬林魚', 'Marlins', '#00A3E0', '#EF3340'],
  [147, 'NYY', '洋基', 'Yankees', '#0C2340', '#C4CED3'], [158, 'MIL', '釀酒人', 'Brewers', '#12284B', '#FFC52F'],
];
export const TEAMS = T.map(([id, abbr, zh, en, color, color2]) => ({ id, abbr, zh, en, color, color2 }));
const byId = new Map(TEAMS.map((t) => [t.id, t]));
export const teamById = (id) => byId.get(Number(id)) || null;
// 其他常見寫法
const OTHER = { ari: 109, 落磯: 115 };
export function findTeam(q) {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return null;
  if (OTHER[s]) return byId.get(OTHER[s]);
  return TEAMS.find((t) => t.abbr.toLowerCase() === s || t.zh === q.trim() || t.en.toLowerCase() === s)
    || TEAMS.find((t) => s.endsWith(t.en.toLowerCase())) || null;
}
