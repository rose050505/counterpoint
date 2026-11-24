// Free-model client. Any OpenAI-compatible chat endpoint works:
//   Groq free tier      LLM_BASE_URL=https://api.groq.com/openai/v1   LLM_MODEL=openai/gpt-oss-120b
//   Ollama (local, free) LLM_BASE_URL=http://localhost:11434/v1       LLM_MODEL=qwen2.5:7b   (no key)
//   OpenRouter ":free"   LLM_BASE_URL=https://openrouter.ai/api/v1     LLM_MODEL=<model>:free
// Equal Access AI Policy: only free tiers or open-weight models. No key → rules mode.

// Shortcut: GROQ_API_KEY alone (e.g. loaded from a secrets file into the environment)
// selects the Groq free tier with its default model. LLM_* variables win when set.
export const GROQ_DEFAULTS = { base: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b' };

export function llmFromEnv(env = process.env) {
  const groq = !env.LLM_BASE_URL && !!env.GROQ_API_KEY;
  const base = (env.LLM_BASE_URL || (groq ? GROQ_DEFAULTS.base : '')).replace(/\/+$/, '');
  const key = env.LLM_API_KEY || (groq ? env.GROQ_API_KEY : '');
  const model = env.LLM_MODEL || (groq ? GROQ_DEFAULTS.model : '');
  const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(base);
  if (!base || !model || (!key && !local)) return null;
  const timeoutMs = Number(env.LLM_TIMEOUT_MS || 60000);

  async function complete({ system, user, json }) {
    const body = {
      model,
      temperature: 0,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    };
    if (json) body.response_format = { type: 'json_object' };
    for (let attempt = 0; attempt < 3; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      let res;
      try {
        res = await fetch(base + '/chat/completions', {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) },
          body: JSON.stringify(body),
          signal: ctrl.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      if (res.status === 429 || res.status >= 500) {
        // Free tiers rate-limit per minute: wait as told, then retry.
        const ra = Number(res.headers.get('retry-after') ?? NaN);
        const wait = Math.min(30, Number.isFinite(ra) ? ra : 5 * (attempt + 1));
        await new Promise((r) => setTimeout(r, wait * 1000));
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const j = await res.json();
      return { text: j.choices?.[0]?.message?.content || '', usage: j.usage || null };
    }
    throw new Error('rate limited after 3 attempts');
  }

  return { complete, model, provider: local ? 'local' : new URL(base).hostname };
}
