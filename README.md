# Counterpoint

**A customer-discovery agent that turns interview notes into verified evidence, puts the counter-evidence in front of you, and leaves the decision to you.**

AI Agents for Founders Challenge — HETIC 2026.

**Demo video (2 min):** https://youtu.be/Lan8itxG7e8 · **Devpost:** https://devpost.com/software/counterpoint-clf893

**Try it (no key, no install):** https://counterpoint-hetic.vercel.app — the static build runs the rules mode in your browser. Click *Load synthetic sample*, then *Analyze interviews*.

- Every quote is checked word for word against the transcript; invented quotes are rejected and shown.
- Quote strength follows visible rules: past behaviour is strong, opinions and "would you" answers are weak, compliments count for nothing, answers to leading questions are flagged.
- Two human checkpoints: review the strongest evidence for **and** against each hypothesis, then write your own decision. The memo is locked until both are done.
- Free models only (Groq free tier or a local Ollama model), or no model at all.

Design: [docs/DESIGN.md](docs/DESIGN.md) · Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) ([image](docs/architecture.png)) · Measured runs: [docs/MEASUREMENTS.md](docs/MEASUREMENTS.md)

![Architecture](docs/architecture.png)

## Run it

Node.js 20 or newer. No dependencies to install.

```bash
npm start            # http://localhost:5180 — rules mode, no key needed
npm test             # 11 tests
npm run cli          # analyse data/samples from the terminal → out/report.json
```

### With a free model

Either export `GROQ_API_KEY` in your shell (that alone selects the Groq free tier with `openai/gpt-oss-120b`) and run `npm start`, or copy `.env.example` to `.env`, fill it in, and start with `node --env-file=.env server.js`. `LLM_*` variables take precedence over `GROQ_API_KEY`.

```bash
export GROQ_API_KEY=<your free key>   # or load it from a file outside the repo
npm start
```

| Option | Settings |
|---|---|
| Groq free tier (no card) | `LLM_BASE_URL=https://api.groq.com/openai/v1` · `LLM_API_KEY=<your free key>` · `LLM_MODEL=openai/gpt-oss-120b` |
| Ollama, local and open-weight | `ollama pull qwen2.5:7b` · `LLM_BASE_URL=http://localhost:11434/v1` · `LLM_MODEL=qwen2.5:7b` (no key) |
| OpenRouter free models | `LLM_BASE_URL=https://openrouter.ai/api/v1` · `LLM_API_KEY=<key>` · `LLM_MODEL=<model>:free` |

If the model is rate-limited or fails, that interview falls back to rules and the trace says so.

### Static version (no server)

```bash
npm run build:static   # dist/ — rules mode in the browser
```

## Use it

1. Write your hypotheses as `H1: …`, one per line, and add interviews (`Q:` / `A:` lines). Or load the synthetic sample.
2. **Analyze.** Read the trace: model calls, tokens, rejected quotes.
3. **Review evidence.** Cards marked *must review* are the strongest quotes for and against each hypothesis. Accept, reject, or challenge (with a reason).
4. **Decide.** Mark each hypothesis and write your reasoning. Then write the memo and download it with the session log.

## Data

`data/samples/` contains six **synthetic** interviews written for this project. No real person is quoted.

## License

MIT
