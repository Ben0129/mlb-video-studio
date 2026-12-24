// 使用者匯入的素材（圖片 / Lottie）與球員照片的載入
const loadImage = (src) => new Promise((ok, no) => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('圖片載入失敗')); i.src = src; });

async function openLottie(json) {
  const { default: lottie } = await import('../../vendor/lottie-light-canvas.min.mjs');
  const canvas = document.createElement('canvas'); canvas.width = Math.min(1600, json.w || 800); canvas.height = Math.round(canvas.width * ((json.h || 800) / (json.w || 800)));
  const anim = lottie.loadAnimation({ renderer: 'canvas', loop: false, autoplay: false, animationData: structuredClone(json), rendererSettings: { context: canvas.getContext('2d'), clearCanvas: true, preserveAspectRatio: 'xMidYMid meet' } });
  if (!anim.isLoaded) await new Promise((ok) => { anim.addEventListener('DOMLoaded', ok); setTimeout(ok, 2500); });
  return { kind: 'lottie', anim, canvas };
}

/** env 是繪圖時需要的外部資源；同樣的素材只載入一次 */
export class Env {
  constructor() { this.media = new Map(); this.photos = new Map(); this.failed = new Set(); }
  async sync(project) {
    const jobs = [];
    for (const m of project.media || []) if (m.kind !== 'audio' && !this.media.has(m.id) && !this.failed.has(m.id)) jobs.push((m.kind === 'lottie' ? openLottie(m.data) : loadImage(m.data).then((img) => ({ kind: 'image', img }))).then((r) => this.media.set(m.id, r)).catch(() => this.failed.add(m.id)));
    const photos = new Set(project.scenes.flatMap((s) => [s.player, ...(s.players || [])]).map((p) => p?.photo).filter(Boolean));
    for (const p of photos) if (!this.photos.has(p) && !this.failed.has(p)) jobs.push(loadImage(p).then((i) => this.photos.set(p, i)).catch(() => this.failed.add(p)));
    await Promise.all(jobs); return jobs.length > 0;
  }
}

const read = (f, how) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r[how](f); });
/** 圖片縮到長邊 2000px 以內再存，避免專案檔過大 */
export async function importImage(file, max = 2000) {
  const url = await read(file, 'readAsDataURL'), img = await loadImage(url), w = img.naturalWidth || 800, h = img.naturalHeight || 800;
  if (Math.max(w, h) <= max && url.length < 1.5e6 && file.type !== 'image/svg+xml') return url;
  const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9);
}
export async function importMedia(file) {
  const id = 'm' + Math.random().toString(36).slice(2, 9), name = file.name.replace(/\.\w+$/, '');
  if (/json$/i.test(file.name) || file.type === 'application/json') {
    let j; try { j = JSON.parse(await file.text()); } catch { throw new Error(`${file.name} 不是有效的 JSON 檔`); }
    if (!Array.isArray(j.layers) || !j.fr) throw new Error(`${file.name} 不是 Lottie 動畫檔`);
    return { id, name, kind: 'lottie', data: j };
  }
  if (!file.type.startsWith('image/')) throw new Error(`不支援 ${file.name}，請用 PNG、JPG、SVG、WebP 圖片或 Lottie JSON 動畫`);
  return { id, name, kind: 'image', data: await importImage(file) };
}
