import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { llmFromEnv } from '../llm.js';

test('no key and a remote URL → rules mode (null)', () => {
  assert.equal(llmFromEnv({ LLM_BASE_URL: 'https://api.groq.com/openai/v1', LLM_MODEL: 'x' }), null);
  assert.equal(llmFromEnv({}), null);
});

test('GROQ_API_KEY alone selects the Groq free tier; LLM_* overrides it', () => {
  const g = llmFromEnv({ GROQ_API_KEY: 'test-key' });
  assert.ok(g);
  assert.equal(g.model, 'openai/gpt-oss-120b');
  const o = llmFromEnv({ GROQ_API_KEY: 'test-key', LLM_BASE_URL: 'http://localhost:11434/v1', LLM_MODEL: 'qwen2.5:7b' });
  assert.equal(o.model, 'qwen2.5:7b');
});

test('OpenAI-compatible call: retries once after 429, returns text and usage', async () => {
  let hits = 0;
  let body = null;
  const srv = http.createServer(async (req, res) => {
    hits++;
    let raw = '';
    for await (const c of req) raw += c;
    body = JSON.parse(raw);
    if (hits === 1) {
      res.writeHead(429, { 'retry-after': '0' });
      return res.end('slow down');
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: '{"claims":[]}' } }], usage: { prompt_tokens: 12, completion_tokens: 3 } }));
  });
  await new Promise((r) => srv.listen(0, r));
  const port = srv.address().port;
  try {
    const llm = llmFromEnv({ LLM_BASE_URL: `http://localhost:${port}/v1`, LLM_MODEL: 'local-model' });
    assert.ok(llm, 'localhost needs no key (Ollama)');
    const out = await llm.complete({ system: 's', user: 'u', json: true });
    assert.equal(out.text, '{"claims":[]}');
    assert.equal(out.usage.prompt_tokens, 12);
    assert.equal(hits, 2);
    assert.equal(body.model, 'local-model');
    assert.deepEqual(body.response_format, { type: 'json_object' });
    assert.equal(body.temperature, 0);
  } finally {
    srv.close();
  }
});
