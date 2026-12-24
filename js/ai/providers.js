// 串接「自己的 AI」。金鑰只存在使用者的瀏覽器，直接連到所選的服務，不經過任何中間伺服器
export const PROVIDERS = {
  builtin: { name: '不用 AI（內建規則）', note: '免費、離線可用。會從文字裡抓出球員與數字，自動排成分鏡。' },
  copy: { name: '貼到我的聊天 AI', note: '沒有 API 金鑰也能用：複製指令貼到 ChatGPT、Claude 或 Gemini，再把回覆貼回來。' },
  claude: { name: 'Claude', key: true, model: 'claude-opus-5-6', keyUrl: 'https://platform.claude.com/settings/keys', keyHint: 'sk-ant-…' },
  gemini: { name: 'Gemini', key: true, model: '', keyUrl: 'https://aistudio.google.com/apikey', keyHint: '在 Google AI Studio 建立' },
  openai: { name: 'OpenAI 相容服務', key: true, model: '', base: 'https://api.openai.com/v1', keyUrl: 'https://platform.openai.com/api-keys', keyHint: 'sk-…', note: 'OpenAI、OpenRouter、Groq 等服務都適用，改網址即可。' },
  local: { name: '本機模型（Ollama／LM Studio）', model: '', base: 'http://localhost:11434/v1', note: '模型在自己的電腦執行。Ollama 需先設定環境變數 OLLAMA_ORIGINS 允許本網站的網址。' },
};

const clean = (b) => String(b || '').trim().replace(/\/+$/, '');
async function http(url, opt, signal) {
  let res;
  try { res = await fetch(url, { ...opt, signal }); } catch (e) { if (e.name === 'AbortError') throw e; throw new Error('連不到 AI 服務。請檢查網址與網路；本機模型請確認已啟動並允許跨網域連線。'); }
  const body = await res.text(); let j; try { j = JSON.parse(body); } catch { j = null; }
  if (!res.ok) { const why = { 401: '金鑰不正確', 403: '金鑰沒有權限', 404: '找不到這個模型或網址', 429: '用量已達上限，請稍後再試' }[res.status]; throw new Error(`${why || 'AI 服務回報錯誤'}（${res.status}）${j?.error?.message ? '：' + j.error.message : ''}`); }
  if (!j) throw new Error('AI 服務的回覆格式不正確'); return j;
}
async function claude(cfg) { const { default: Anthropic } = await import('../../vendor/anthropic-sdk.min.mjs'); return { Anthropic, client: new Anthropic({ apiKey: cfg.key, dangerouslyAllowBrowser: true }) }; }
function claudeError(Anthropic, e) {
  if (e instanceof Anthropic.APIUserAbortError) return new DOMException('已取消', 'AbortError');
  if (e instanceof Anthropic.AuthenticationError) return new Error('Claude 金鑰不正確，請重新貼上。');
  if (e instanceof Anthropic.PermissionDeniedError) return new Error('這把 Claude 金鑰沒有權限使用這個模型。');
  if (e instanceof Anthropic.NotFoundError) return new Error('找不到這個 Claude 模型，請按「讀取可用模型」重選。');
  if (e instanceof Anthropic.RateLimitError) return new Error('Claude 用量已達上限，請稍後再試。');
  if (e instanceof Anthropic.APIConnectionError) return new Error('連不到 Claude，請檢查網路。');
  if (e instanceof Anthropic.APIError) return new Error(`Claude 回報錯誤（${e.status}）：${e.message}`);
  return e;
}

export async function listModels(cfg) {
  if (cfg.provider === 'claude') { const { Anthropic, client } = await claude(cfg); try { const out = []; for await (const m of client.models.list()) out.push(m.id); return out; } catch (e) { throw claudeError(Anthropic, e); } }
  if (cfg.provider === 'gemini') { const j = await http('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': cfg.key } }); return (j.models || []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace('models/', '')); }
  const j = await http(clean(cfg.base) + '/models', { headers: cfg.key ? { Authorization: `Bearer ${cfg.key}` } : {} }); return (j.data || []).map((m) => m.id).sort();
}

/** 送出指令，取回 JSON 字串 */
export async function ask(cfg, { system, user, schema, audio }, signal) {
  if (PROVIDERS[cfg.provider].key && !cfg.key) throw new Error('請先貼上 API 金鑰。');
  if (!cfg.model) throw new Error('請先選擇模型（按「讀取可用模型」）。');
  if (cfg.provider === 'claude') {
    const { Anthropic, client } = await claude(cfg), effort = !/haiku-4|sonnet-4-5/.test(cfg.model), fb = /(fable|opus)-5|sonnet-5-[56]/.test(cfg.model);
    let msg;
    try {
      msg = await client.beta.messages.stream({
        model: cfg.model, max_tokens: 32000, system, messages: [{ role: 'user', content: user }],
        output_config: { ...(effort ? { effort: 'medium' } : {}), format: { type: 'json_schema', schema } },
        // 安全分類器誤判時，由伺服器自動改用備援模型重試
        ...(fb ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
      }, { signal }).finalMessage();
    } catch (e) { throw claudeError(Anthropic, e); }
    if (msg.stop_reason === 'refusal') throw new Error('Claude 婉拒了這段內容，請換個說法再試。');
    if (msg.stop_reason === 'max_tokens') throw new Error('內容太長，回覆被截斷了。請縮短文字或減少場景。');
    if (msg.stop_reason !== 'end_turn') throw new Error('Claude 沒有產生完整的分鏡，請再試一次。');
    return msg.content.filter((b) => b.type === 'text').at(-1)?.text || '';
  }
  const sys = `${system}\n\n只輸出一個 JSON 物件，不要加說明文字。必須符合這份 JSON Schema：\n${JSON.stringify(schema)}`;
  if (cfg.provider === 'gemini') {
    const j = await http(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.key }, body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: 'user', parts: [{ text: user }, ...(audio ? [{ inlineData: { mimeType: 'audio/wav', data: audio } }] : [])] }], generationConfig: { responseMimeType: 'application/json' } }) }, signal);
    const c = j.candidates?.[0]; if (!c?.content?.parts) throw new Error(`Gemini 沒有回覆內容${c?.finishReason ? `（${c.finishReason}）` : ''}`); return c.content.parts.map((p) => p.text || '').join('');
  }
  const j = await http(clean(cfg.base) + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', ...(cfg.key ? { Authorization: `Bearer ${cfg.key}` } : {}) }, body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], response_format: { type: 'json_object' } }) }, signal);
  const out = j.choices?.[0]?.message?.content; if (!out) throw new Error('AI 沒有回覆內容，請再試一次。'); return out;
}

/** 語音轉文字（OpenAI 相容）。Whisper 系列會附上每一句的時間；gpt-transcribe 等新模型只有文字 */
export async function transcribe(cfg, { blob, model, prompt, keywords = [] }, signal) {
  if (!cfg.key && !/localhost|127\.0\.0\.1/.test(cfg.base)) throw new Error('請先貼上 API 金鑰。');
  const f = new FormData(), timed = /whisper/i.test(model); f.append('file', blob, 'voice.wav'); f.append('model', model); if (prompt) f.append('prompt', prompt);
  if (timed) { f.append('language', 'zh'); f.append('response_format', 'verbose_json'); f.append('timestamp_granularities[]', 'segment'); }
  else { f.append('response_format', 'json'); if (/^gpt-transcribe/.test(model)) { f.append('languages[]', 'zh'); keywords.slice(0, 60).forEach((k) => f.append('keywords[]', k)); } }
  const j = await http(clean(cfg.base) + '/audio/transcriptions', { method: 'POST', headers: cfg.key ? { Authorization: `Bearer ${cfg.key}` } : {}, body: f }, signal);
  return { text: String(j.text || '').trim(), segments: (j.segments || []).map((s) => ({ s: Number(s.start), e: Number(s.end), text: String(s.text || '').trim() })).filter((s) => s.text && s.e > s.s) };
}
