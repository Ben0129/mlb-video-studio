// 影片風格。series 都用色盲檢查工具驗證過相鄰可分辨性，順序固定、不可循環
import { mix, luminance } from '../util.js';
import { teamById, findTeam } from '../data/teams.js';

export const THEMES = {
  scoreboard: { name: '手動計分板', dark: true, bg: '#17382b', bg2: '#0f281e', surface: '#1f4737', ink: '#f4f1e3', sub: '#b9cbbd', line: '#3a6350', accent: '#f2c230', accentInk: '#14241c', plate: '#f4f1e3', plateInk: '#14241c', muted: '#6d9080', series: ['#c08c0e', '#3f97ea', '#ea6a45', '#9f86ee'], texture: 'planks' },
  night: { name: '夜間比賽', dark: true, bg: '#0e1524', bg2: '#070b14', surface: '#19233a', ink: '#f2f6ff', sub: '#a4b3cd', line: '#2d3b58', accent: '#ffd166', accentInk: '#0e1524', plate: '#19233a', plateInk: '#f2f6ff', muted: '#5d6f91', series: ['#338ced', '#e76624', '#00a888', '#d28e05'], texture: 'glow' },
  scorecard: { name: '記分卡紙', dark: false, bg: '#f6f3e8', bg2: '#ebe6d3', surface: '#ffffff', ink: '#1c2b24', sub: '#586a60', line: '#cdd6c9', accent: '#c0392b', accentInk: '#ffffff', plate: '#1c2b24', plateInk: '#f6f3e8', muted: '#a9b5aa', series: ['#c0392b', '#1f6fb5', '#8a6a00', '#5b3fa8'], texture: 'grid' },
  clay: { name: '內野紅土', dark: true, bg: '#3d1d17', bg2: '#2a120e', surface: '#53291f', ink: '#fff6ec', sub: '#dcb9a6', line: '#74402f', accent: '#ffffff', accentInk: '#3d1d17', plate: '#fff6ec', plateInk: '#3d1d17', muted: '#a3705d', series: ['#c98a10', '#3f9be8', '#e2659a', '#9a8cf0'], texture: 'chalk' },
  team: { name: '跟著球隊配色', dark: true, team: true },
};

export function resolveTheme(id, teamId) {
  const base = THEMES[id] || THEMES.scoreboard;
  if (!base.team) return base;
  const t = teamById(teamId) || findTeam(teamId) || { color: '#1f3a5f', color2: '#ffffff' };
  // 把球隊主色壓深當底，確保白字與圖表顏色都讀得到
  let bg = t.color;
  for (let i = 0; i < 12 && luminance(bg) > 0.03; i++) bg = mix(bg, '#05070b', 0.18);
  const accent = luminance(t.color2) > 0.18 ? t.color2 : '#ffffff';
  return { ...THEMES.night, name: base.name, bg, bg2: mix(bg, '#000000', 0.45), surface: mix(bg, '#ffffff', 0.1), line: mix(bg, '#ffffff', 0.22), muted: mix(bg, '#ffffff', 0.4), sub: mix(bg, '#ffffff', 0.72), ink: '#ffffff', accent, accentInk: luminance(accent) > 0.3 ? '#10151d' : '#ffffff', plate: mix(bg, '#ffffff', 0.1), plateInk: '#ffffff', texture: 'glow' };
}
