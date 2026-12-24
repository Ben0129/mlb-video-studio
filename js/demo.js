// 示範專案：人名與數字全部虛構，只用來展示功能
import { uid } from './util.js';
import { asset, defaultsOf } from './render/assets.js';

export const blankProject = () => ({ v: 1, title: '未命名影片', ratio: '16:9', theme: 'scoreboard', team: '', handle: '', credit: '', media: [], music: { src: 'builtin:pulse', vol: 0.7, duck: true }, voice: null, captions: true, scenes: [{ id: uid(), type: 'title', dur: 4, trans: 'cut', title: '影片*標題*', sub: '點右側欄位開始編輯', asset: 'ball-spin', overlays: [] }] });
const N = (label, metric, fmt = 'int') => ({ label, type: 'number', metric, fmt });
export function newScene(type) {
  const s = { id: uid(), type, dur: 4, trans: 'slide', title: '', sub: '', caption: '', overlays: [] };
  if (type === 'title') Object.assign(s, { title: '新的*標題*', asset: 'ball-spin' });
  if (type === 'text') Object.assign(s, { body: '在這裡寫下*重點*' });
  if (type === 'stat') Object.assign(s, { title: '關鍵數字', value: 50, fmt: 'int', unit: '轟', body: '' });
  if (type === 'motion') Object.assign(s, { title: '', asset: 'homerun-arc', v: defaultsOf(asset('homerun-arc')) });
  if (type === 'player') Object.assign(s, { player: { name_zh: '球員姓名' }, stats: [{ label: '全壘打', fmt: 'int', value: 0 }], dur: 5 });
  if (type === 'compare') Object.assign(s, { players: [{ name_zh: '球員 A' }, { name_zh: '球員 B' }], items: [{ label: '全壘打', fmt: 'int', low: false, a: 0, b: 0 }], dur: 6 });
  if (type === 'chart') Object.assign(s, { title: '圖表標題', chart: { kind: 'barh', columns: [], rows: [], x: 0, ys: [], sort: 'desc', limit: 10, highlight: '' }, dur: 6 });
  if (type === 'sketch') Object.assign(s, { title: '示意圖', shapes: [{ shape: 'ball', x: 20, y: 70, x2: 0, y2: 0, size: 6, color: 'ink', text: '', at: 0.2 }, { shape: 'arc', x: 24, y: 66, x2: 78, y2: 60, size: 0, color: 'accent', text: '', at: 0.6 }] });
  if (type === 'outro') Object.assign(s, { title: '感謝收看', sub: '追蹤看更多棒球數據', trans: 'dip', dur: 3 });
  return s;
}
export function demoProject() {
  const A = { name_zh: '林示範', name_en: 'Demo Lin', number: '17', team: '', position: '外野手' }, B = { name_zh: '陳範例', name_en: 'Sample Chen', number: '99', team: '', position: '指定打擊' };
  const S = (o) => ({ id: uid(), sub: '', caption: '', overlays: [], trans: 'slide', ...o });
  return {
    v: 1, title: '示範影片', ratio: '16:9', theme: 'scoreboard', team: '', handle: '@你的頻道', credit: '示範數據，人物與數字皆為虛構', media: [], music: { src: 'builtin:organ', vol: 0.7, duck: true }, voice: null, captions: true,
    scenes: [
      S({ type: 'title', dur: 3.6, trans: 'cut', title: '誰是本季*轟炸機*？', sub: '用五個場景看懂全壘打王之爭', asset: 'ball-spin', bg: 'dust' }),
      S({ type: 'motion', dur: 4, trans: 'ball', asset: 'homerun-arc', v: { value: 452 }, title: '這一球，飛出大牆', caption: '本季最遠的一發，飛行距離四百五十二英尺。' }),
      S({ type: 'chart', dur: 6, trans: 'panels', title: '全壘打排行榜', sub: '本季前六名', caption: '林示範以五十三轟領先全聯盟。', chart: { kind: 'barh', columns: [{ label: '球員', type: 'text', role: 'player' }, N('全壘打', 'hr')], rows: [['林示範', 53], ['陳範例', 49], ['王測試', 44], ['張樣本', 41], ['李模擬', 38], ['黃假設', 36]], x: 0, ys: [1], sort: 'desc', limit: 10, highlight: '林示範' } }),
      S({ type: 'compare', dur: 6, title: '', players: [A, B], items: [{ label: '全壘打', fmt: 'int', low: false, a: 53, b: 49 }, { label: '打擊率', fmt: 'avg', low: false, a: 0.291, b: 0.318 }, { label: 'OPS', fmt: 'avg', low: false, a: 1.012, b: 1.047 }, { label: '打點', fmt: 'int', low: false, a: 121, b: 118 }, { label: '被三振', fmt: 'int', low: true, a: 168, b: 131 }] }),
      S({ type: 'chart', dur: 8.5, trans: 'slide', title: '四年全壘打賽跑', chart: { kind: 'race', columns: [{ label: '球員', type: 'text' }, N('2023', null), N('2024', null), N('2025', null), N('2026', null)], rows: [['林示範', 21, 34, 46, 53], ['陳範例', 38, 41, 40, 49], ['王測試', 30, 29, 37, 44], ['張樣本', 12, 25, 36, 41], ['李模擬', 33, 35, 31, 38]], x: 0, ys: [1, 2, 3, 4], sort: 'desc', limit: 8, highlight: '林示範' } }),
      S({ type: 'stat', dur: 4, trans: 'chalk', title: '林示範本季全壘打', value: 53, fmt: 'int', unit: '轟', body: '四年來每一季都比前一季更多', overlays: [{ id: uid('o'), asset: 'stamp', x: 0.72, y: 0.74, scale: 1.1, start: 1.5, dur: 2.5, v: { text: '生涯新高' } }] }),
      S({ type: 'outro', dur: 3.2, trans: 'dip', title: '感謝收看', sub: '把資料換成你的，就是你的影片' }),
    ],
  };
}
