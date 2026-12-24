// 影片輸出：逐格繪製 → WebCodecs 編碼 → MP4。全部在使用者的瀏覽器完成，不上傳任何檔案
import { drawFrame, duration, sizeOf } from '../render/engine.js';
const lib = () => import('../../vendor/mediabunny.min.mjs');

/** 選擇瀏覽器支援的最佳格式：優先 H.264 MP4（IG、YouTube、LINE、iPhone 都能播） */
export async function pickCodec(W, H, fps) {
  if (typeof VideoEncoder === 'undefined') return null;
  const m = await lib(), quality = new m.Quality('high');
  for (const [codec, ext] of [['avc', 'mp4'], ['vp9', 'webm'], ['vp8', 'webm'], ['av1', 'mp4']]) {
    try { if (await m.canEncodeVideo(codec, { width: W, height: H, frameRate: fps, quality })) return { codec, ext }; } catch { /* 試下一個 */ }
  }
  return null;
}

/**
 * @returns {Promise<{blob:Blob, ext:string, W:number, H:number, codec:string}>}
 */
export async function exportVideo(project, { ratio, short = 1080, fps = 30, env, onProgress = () => {}, signal }) {
  const { W, H } = sizeOf(ratio, short), fmt = await pickCodec(W, H, fps);
  if (!fmt) throw new Error('這個瀏覽器無法編碼影片。請改用電腦版 Chrome、Edge，或 Safari 16.4 以上版本。');
  const m = await lib(), canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  const target = new m.BufferTarget(), output = new m.Output({ format: fmt.ext === 'mp4' ? new m.Mp4OutputFormat({ fastStart: 'in-memory' }) : new m.WebMOutputFormat(), target });
  const source = new m.CanvasSource(canvas, { codec: fmt.codec, quality: new m.Quality('high'), keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: fps }); await output.start();
  const total = Math.max(1, Math.round(duration(project) * fps)); let last = performance.now();
  try {
    for (let i = 0; i < total; i++) {
      if (signal?.aborted) throw new DOMException('已取消輸出', 'AbortError');
      drawFrame(ctx, W, H, project, i / fps, env); await source.add(i / fps, 1 / fps);
      if (performance.now() - last > 60) { onProgress(i / total); await new Promise((r) => setTimeout(r)); last = performance.now(); }
    }
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    if (e.name === 'SecurityError') throw new Error('有一張外部圖片不允許被輸出，請改用「從電腦上傳」的方式加入照片。');
    throw e;
  }
  onProgress(1); return { blob: new Blob([target.buffer], { type: fmt.ext === 'mp4' ? 'video/mp4' : 'video/webm' }), ext: fmt.ext, codec: fmt.codec, W, H };
}
