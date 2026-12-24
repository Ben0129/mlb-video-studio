# 第三方套件

這些檔案由 npm 套件用 esbuild 打包壓縮而成，沒有修改原始程式；`aac-encoder.min.mjs` 直接取自套件，只把匯入路徑改成本資料夾的 `mediabunny.min.mjs`。授權全文在 [`licenses/`](licenses/)。

| 檔案 | 套件與版本 | 授權 | 原始碼 | 用途 |
|---|---|---|---|---|
| `mediabunny.min.mjs` | mediabunny 1.66.8 | MPL-2.0 | https://github.com/Vanilagy/mediabunny | 輸出 MP4／WebM |
| `aac-encoder.min.mjs` | @mediabunny/aac-encoder 1.66.8 | MPL-2.0，內含 FFmpeg（LGPL-2.1 以上） | https://github.com/Vanilagy/mediabunny/tree/main/packages/aac-encoder | 瀏覽器不支援 AAC 時編碼聲音 |
| `lottie-light-canvas.min.mjs` | lottie-web 5.13.0 | MIT | https://github.com/airbnb/lottie-web | 播放匯入的 Lottie 動畫 |
| `anthropic-sdk.min.mjs` | @anthropic-ai/sdk 1.25.0 | Apache-2.0，部分 MIT | https://github.com/anthropics/anthropic-sdk-typescript | 連接 Claude |

AAC 編碼器內含未修改的 FFmpeg（commit `60a2818f76dcd1fee3155b1791304af104a0fc1b`，https://github.com/FFmpeg/FFmpeg ），編譯步驟見該套件的 README。要換成自己編譯的版本，替換 `aac-encoder.min.mjs` 即可；刪除這個檔案，網站會改用 Opus 編碼聲音。

字型由 Google Fonts 載入：Noto Sans TC、Saira Condensed，皆為 SIL Open Font License 1.1。
