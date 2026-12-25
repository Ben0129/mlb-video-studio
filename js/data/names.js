// 中文／暱稱 → 官方英文姓名。只存姓名不存 ID，實際身分一律再向官方名單確認
const A = {
  'Shohei Ohtani': '大谷翔平 大谷 二刀流', 'Aaron Judge': '賈吉 法官 亞倫賈吉', 'Juan Soto': '索托 胡安索托', 'Mookie Betts': '貝茲 穆奇貝茲',
  'Freddie Freeman': '佛里曼 弗里曼', 'Mike Trout': '楚奧特 神鱒 鱒魚', 'Yoshinobu Yamamoto': '山本由伸 山本', 'Roki Sasaki': '佐佐木朗希 佐佐木',
  'Kodai Senga': '千賀滉大 千賀', 'Yu Darvish': '達比修有 達比修', 'Shota Imanaga': '今永昇太 今永', 'Masataka Yoshida': '吉田正尚', 'Seiya Suzuki': '鈴木誠也',
  'Tomoyuki Sugano': '菅野智之 菅野', 'Yusei Kikuchi': '菊池雄星', 'Kenta Maeda': '前田健太', 'Munetaka Murakami': '村上宗隆', 'Kazuma Okamoto': '岡本和真', 'Tatsuya Imai': '今井達也',
  'Ichiro Suzuki': '鈴木一朗 一朗', 'Hideki Matsui': '松井秀喜', 'Hideo Nomo': '野茂英雄',
  'Ronald Acuña Jr.': '阿庫尼亞 小阿庫尼亞 阿古納', 'Fernando Tatis Jr.': '塔提斯 小塔提斯', 'Vladimir Guerrero Jr.': '小葛雷諾 葛雷諾二世', 'Bobby Witt Jr.': '小威特 威特',
  'Bryce Harper': '哈波', 'Tarik Skubal': '史庫柏 斯庫柏', 'Paul Skenes': '史金斯 史肯斯', 'Gerrit Cole': '柯爾', 'Cal Raleigh': '羅利 大屁股', 'Kyle Schwarber': '史瓦伯',
  'Pete Alonso': '阿隆索 北極熊', 'Francisco Lindor': '林多', 'José Ramírez': '拉米瑞茲 荷西拉米瑞茲', 'Jose Altuve': '奧圖維', 'Yordan Alvarez': '阿瓦瑞茲', 'Manny Machado': '馬查多',
  'Elly De La Cruz': '德拉克魯茲 德拉克魯斯', 'Clayton Kershaw': '柯蕭 克萊頓柯蕭', 'Justin Verlander': '韋蘭德', 'Max Scherzer': '薛則 許瑟', 'Gunnar Henderson': '韓德森',
  'Adley Rutschman': '魯奇曼', 'Julio Rodríguez': '胡立歐 羅德里奎茲', 'Corbin Carroll': '卡洛爾', 'Zack Wheeler': '惠勒', 'Corbin Burnes': '柏恩斯', 'Blake Snell': '史奈爾',
  'Rafael Devers': '德佛斯', 'Corey Seager': '席格', 'Trea Turner': '透納 崔透納', 'Kyle Tucker': '塔克', 'Matt Olson': '歐森', 'Austin Riley': '萊利', 'Pete Crow-Armstrong': '阿姆斯壯',
  'Nick Kurtz': '庫茲', 'Junior Caminero': '卡米奈羅', 'James Wood': '伍德', 'Jackson Chourio': '丘里歐', 'Jackson Holliday': '哈勒戴', 'Garrett Crochet': '克羅切', 'Chris Sale': '塞爾',
  'Hunter Greene': '葛林', 'Spencer Strider': '史崔德', 'Tyler Glasnow': '葛拉斯諾', 'Dylan Cease': '希斯', 'Framber Valdez': '瓦德茲', 'Mason Miller': '米勒', 'Edwin Díaz': '狄亞茲', 'Josh Hader': '海德',
  'Ketel Marte': '馬提', 'Will Smith': '威爾史密斯', 'Teoscar Hernández': '泰奧斯卡', 'Max Muncy': '孟西', 'Luis Arraez': '阿瑞亞茲', 'Xander Bogaerts': '博加茲', 'Bo Bichette': '比薛特', 'Alex Bregman': '布萊格曼',
  'Jung Hoo Lee': '李政厚', 'Ha-Seong Kim': '金河成', 'Hyeseong Kim': '金慧成 金惠成', 'Hyun Jin Ryu': '柳賢振', 'Shin-Soo Choo': '秋信守', 'Chan Ho Park': '朴贊浩',
  'Kai-Wei Teng': '鄧愷威', 'Tsung-Che Cheng': '鄭宗哲', 'Hao-Yu Lee': '李灝宇', 'Yu-Min Lin': '林昱珉', 'Yu Chang': '張育成', 'Chien-Ming Wang': '王建民 建仔', 'Wei-Yin Chen': '陳偉殷 殷仔',
  'Tzu-Wei Lin': '林子偉', 'Hong-Chih Kuo': '郭泓志 小小郭', 'Chin-Hui Tsao': '曹錦輝', 'Chin-Feng Chen': '陳金鋒', 'Chin-Lung Hu': '胡金龍', 'Fu-Te Ni': '倪福德', 'Chih-Wei Hu': '胡智為', 'Wei-Chung Wang': '王維中',
  'Derek Jeter': '基特', 'Mariano Rivera': '李維拉', 'Barry Bonds': '邦茲 貝瑞邦茲', 'Albert Pujols': '普侯斯', 'Miguel Cabrera': '卡布雷拉', 'Alex Rodriguez': 'A-Rod 羅德里奎斯', 'David Ortiz': '歐提茲 老爹',
  'Randy Johnson': '巨怪 蘭迪強森', 'Pedro Martinez': '佩卓 佩卓馬丁尼茲', 'Greg Maddux': '麥達克斯', 'Babe Ruth': '貝比魯斯', 'Mark McGwire': '馬奎爾', 'Sammy Sosa': '索沙', 'Ken Griffey Jr.': '小葛瑞菲', 'Jackie Robinson': '傑基羅賓森',
};
const zhToEn = new Map(), enToZh = new Map(), keys = new Map();
for (const [en, list] of Object.entries(A)) {
  const names = list.split(' ');
  enToZh.set(key(en), names[0]);
  names.forEach((n) => zhToEn.set(n.toLowerCase(), en));
}
export const KNOWN = Object.keys(A);

/** 去掉重音、標點、Jr. 等，只留可比對的字 */
export function key(s) {
  s = String(s ?? '');
  let k = keys.get(s);
  if (k === undefined) { if (keys.size > 20000) keys.clear(); keys.set(s, (k = makeKey(s))); }
  return k;
}
function makeKey(s) {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
export const zhName = (en) => enToZh.get(key(en)) || '';
/** 只認完全相同的中文名，用在存檔的資料（模糊比對可能把人認錯） */
export const exactEnglish = (zh) => zhToEn.get(String(zh || '').normalize('NFKC').replace(/[\s·．.・]/g, '').toLowerCase()) || '';
export function fromChinese(q) {
  const s = String(q || '').normalize('NFKC').replace(/[\s·．.・]/g, '').toLowerCase();
  if (zhToEn.has(s)) return zhToEn.get(s);
  if (!/[\u4e00-\u9fff]/.test(s) || s.length < 2) return null;
  // 錯一個字也認得：「大古翔平」→ 大谷翔平
  let best = null, score = 0;
  for (const [zh, en] of zhToEn) { const r = similarity(s, zh, 0.6); if (r > score) { score = r; best = en; } }
  return score >= (s.length >= 4 ? 0.7 : 0.66) ? best : null;
}
/** 在整段文字中找出提到的球員（依出現順序） */
/** people：資料庫的球員，讓不在內建名單的人也能被認出來 */
export function mentionsIn(text, people = []) {
  const low = String(text).normalize('NFKC').toLowerCase(), found = new Map();
  // 中英夾雜時英文前後常沒有空格（「大谷跟Judge」），先補上才能逐字比對
  const flat = ` ${key(low.replace(/[a-zà-ÿ.'’-]+(?: [a-zà-ÿ.'’-]+)*/g, ' $& '))} `;
  const add = (en, i) => { if (i >= 0 && (!found.has(en) || found.get(en) > i)) found.set(en, i); };
  // 中文名由長到短比對，比對過的字先遮住：「伍德拉夫」不能再算成「伍德」。同名時以資料庫的球員優先
  const cn = [...people.flatMap((p) => [p.name_zh, p.name_en, ...(p.aliases || [])].filter((n) => n?.length > 1 && /[\u4e00-\u9fff]/.test(n)).map((n) => [n.toLowerCase(), p.name_en || p.name_zh])), ...zhToEn];
  let left = low;
  for (const [zh, en] of cn.sort((a, b) => b[0].length - a[0].length)) { const i = left.indexOf(zh); if (i >= 0) { add(en, i); left = left.replaceAll(zh, '\0'.repeat(zh.length)); } }
  for (const en of KNOWN) {
    const k = key(en), last = k.split(' ').pop();
    if (flat.includes(` ${k} `)) add(en, low.indexOf(last));
    else if (last.length >= 5 && flat.includes(` ${last} `)) add(en, low.indexOf(last));
  }
  for (const p of people) {
    const id = p.name_en || p.name_zh;
    for (const n of [p.name_zh, p.name_en, ...(p.aliases || [])]) {
      if (!n || n.length < 2) continue;
      if (!/[\u4e00-\u9fff]/.test(n) && flat.includes(` ${key(n)} `)) add(id, low.indexOf(key(n).split(' ').pop()));
    }
  }
  // 「山本由伸」會同時命中「山本」，同一人自然合併；不同人依位置排序
  return [...found].sort((a, b) => a[1] - b[1]).map(([en]) => en);
}

/** Damerau–Levenshtein 相似度 0..1（字母對調算一次錯誤）。光看長度就不可能達到 min 時直接回傳 0 */
export function similarity(a, b, min = 0) {
  if (a === b) return 1;
  const n = a.length, m = b.length;
  if (!n || !m || 1 - Math.abs(n - m) / Math.max(n, m) < min) return 0;
  const d = Array.from({ length: n + 1 }, (_, i) => [i, ...Array(m).fill(0)]);
  for (let j = 1; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return 1 - d[n][m] / Math.max(n, m);
}

/**
 * 在名單中找最像的球員。
 * @param {string} q 使用者輸入（中文、英文、只有姓、拼錯都可以）
 * @param {{id?:number,fullName:string,weight?:number}[]} list 官方名單
 * @returns {{best:object|null, sure:boolean, options:object[]}} sure=true 才會自動套用，否則讓使用者選
 */
export function matchPlayer(q, list) {
  const en = fromChinese(q) || q, k = key(en);
  if (!k) return { best: null, sure: false, options: [] };
  const parts = k.split(' '), swapped = parts.slice().reverse().join(' '), CJK = /[\u4e00-\u9fff]/, zh = CJK.test(k), MIN = 0.5;
  const scored = list.filter((p) => CJK.test(p.fullName) === zh).map((p) => {
    const f = key(p.fullName), fp = f.split(' '), last = fp.slice(1).join(' ') || f;
    let s = similarity(k, f, MIN);
    s = Math.max(s, similarity(swapped, f, MIN) * 0.98); // 姓名對調
    if (parts.length === 1) s = Math.max(s, similarity(k, last, MIN) * 0.95, similarity(k, fp[0], MIN) * 0.8);
    else if (parts[0].length <= 2 && fp[0][0] === parts[0][0]) s = Math.max(s, similarity(parts.slice(1).join(' '), last, MIN) * 0.96); // A. Judge
    return { p, s: s + (p.weight || 0) * 0.01 };
  }).filter((x) => x.s > 0.55).sort((a, b) => b.s - a.s);
  if (!scored.length) return { best: null, sure: false, options: [] };
  const [a, b] = scored;
  const exact = key(a.p.fullName) === k && !(b && key(b.p.fullName) === k);
  const sure = exact || (a.s >= 0.8 && (!b || a.s - b.s >= 0.05));
  return { best: a.p, sure, options: scored.slice(0, 5).map((x) => x.p) };
}
