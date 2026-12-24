// 旁白和逐字稿常把數字寫成國字：五十三支、四百五十英尺、三成三一。轉成阿拉伯數字才能做圖表與核對
const D = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }, U = { 十: 10, 百: 100, 千: 1000 }, ONE = '零〇一二兩三四五六七八九';
const digits = (s) => [...s].map((c) => D[c]).join('');
function value(s) {
  let sum = 0, n = 0, unit = 0, zero = false; const c = [...s];
  for (const x of c) if (x in U) { sum += (n || (x === '十' && !sum ? 1 : 0)) * U[x]; n = 0; unit = U[x]; zero = false; } else { if (!D[x]) zero = true; n = D[x]; }
  // 口語「一百五」是 150，「一百零五」才是 105
  return sum + (n && unit > 10 && !zero ? n * (unit / 10) : n);
}
export function arabic(text) {
  return String(text || '')
    .replace(new RegExp(`([${ONE}])成([${ONE}]{1,2})?(?![${ONE}十百])`, 'g'), (m, a, b, i, all) => (b || /率\S{0,3}$/.test(all.slice(0, i)) ? '.' + (digits(a) + digits(b || '')).padEnd(3, '0') : m))
    .replace(new RegExp(`([${ONE}十百千]{1,9})點([${ONE}]{1,3})(?![${ONE}十百千分])`, 'g'), (m, a, b) => `${/[十百千]/.test(a) ? value(a) : digits(a)}.${digits(b)}`)
    .replace(new RegExp(`[${ONE}十百千]{2,9}`, 'g'), (m) => (/[十百千]/.test(m) ? (/[十百千]{2}/.test(m) || !/[一二兩三四五六七八九]/.test(m) ? m : String(value(m))) : m.length >= 3 ? digits(m) : m))
    .replace(new RegExp(`([一二兩三四五六七八九])(?=(?:支|發)?(?:全壘打|轟|安打|二壘打|三壘打)|分打點|次(?:盜壘|三振))`, 'g'), (m) => String(D[m]));
}
