// 專案存取：文字與場景一筆、每個錄音檔各一筆，改字時就不必重存整段錄音
import { kv } from './util.js';
const stored = new Set(), used = (p) => new Set([p.music?.src, p.voice?.src]);
/** 只留下有用到的聲音檔 */
const media = (p) => { const u = used(p); return (p.media || []).filter((m) => m.kind !== 'audio' || u.has('media:' + m.id)); };

export async function saveProject(p) {
  const list = media(p), audio = list.filter((m) => m.kind === 'audio'), ids = new Set(audio.map((m) => m.id));
  for (const m of audio) if (!stored.has(m.id)) { await kv.set('audio:' + m.id, m.data); stored.add(m.id); }
  await kv.set('project', { ...p, media: list.map((m) => (m.kind === 'audio' ? { ...m, data: null } : m)) });
  for (const id of [...stored]) if (!ids.has(id)) { stored.delete(id); await kv.del('audio:' + id); }
}
export async function loadProject() {
  const p = await kv.get('project'); if (!p?.scenes) return null;
  for (const m of p.media || []) if (m.kind === 'audio') { m.data = await kv.get('audio:' + m.id).catch(() => null); if (m.data) stored.add(m.id); }
  p.media = (p.media || []).filter((m) => m.kind !== 'audio' || m.data); return p;
}

const toURL = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
const toBlob = (url) => { const i = url.indexOf(','), bin = atob(url.slice(i + 1)), u = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k); return new Blob([u], { type: url.slice(5, i).split(';')[0] }); };
/** 專案檔是單一 JSON，錄音也包在裡面，換電腦打開就能繼續 */
export async function packProject(p) { return JSON.stringify({ ...p, media: await Promise.all(media(p).map(async (m) => (m.kind === 'audio' ? { ...m, data: await toURL(m.data) } : m))) }); }
export function unpackProject(text) { const p = JSON.parse(text); p.media = (p.media || []).map((m) => (m.kind === 'audio' && typeof m.data === 'string' ? { ...m, data: toBlob(m.data) } : m)); return p; }
