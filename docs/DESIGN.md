# Counterpoint — design

## Problem

Early-stage founders are told to "talk to customers". Most do the interviews; few synthesise them well. After 6–10 interviews the founder has pages of notes and has to answer one question: **is our core hypothesis supported or not?**

Doing that by hand means rereading every transcript, copying quotes into a spreadsheet, tagging each one against each hypothesis and then deciding. It is slow (we measure it in the [Time-Saved protocol](TIME_SAVED_PROTOCOL.md)), and it is biased in a predictable way: founders remember the compliments ("great idea, I'd totally use it!") and the answers to their own leading questions, and forget the interviewee who said "honestly, I never chase anyone".

Generic AI summaries make the second problem worse: a fluent summary of the interviews hides which sentence came from whom, invents quotes, and quietly agrees with the founder.

## User

A first-time founder or a student team in the customer-discovery phase (pre-product or MVP), with 5–15 interview transcripts or notes and 1–5 written hypotheses. They are not researchers and have no budget for research tools.

## What the agent does — and what it does not

| The agent does | The founder does |
|---|---|
| Reads every transcript and proposes evidence quotes for and against each hypothesis | Decides what the evidence means |
| Rejects any quote that is not word for word in an interviewee answer | Accepts, challenges (with a written reason) or rejects each quote |
| Grades each quote with fixed, visible rules: specific past behaviour = strong; opinions, "would you" answers and answers to leading questions = weak; compliments = noise | Marks each hypothesis validated / invalidated / still unsure |
| Shows the strongest counter-evidence and asks challenge questions | Chooses persevere / pivot / more interviews, in their own words |
| Flags the founder's own leading and pitching questions | Decides whether to change the interview script |
| Drafts the decision memo and next interview questions | Owns and signs the decision |

The agent never writes the decision. The memo cannot be generated until the human checkpoint is complete (enforced in code, `engine/memo.js → checkGate`).

## Agent workflow

```
transcripts + hypotheses
  │
  ├─ 1 Parse         code    Q/A turns with line numbers; flag leading / pitch / "would you" questions
  ├─ 2 Extract       model   free model proposes quotes + hypothesis + stance (JSON)      ← fallback: rules
  ├─ 3 Verify        code    quote must appear word for word in an interviewee answer; else rejected and shown
  ├─ 4 Grade         code    strength from fixed rules (past behaviour, numbers, hypothetical, compliment, prompted)
  ├─ 5 Weigh         code    per hypothesis: for/against score, strongest for, strongest against, silent interviews
  ├─ 6 Challenge     model   devil's-advocate questions, each must cite real evidence ids ← plus rule challenges
  │
  ├─ ★ CHECKPOINT 1  human   review the strongest evidence for AND against every hypothesis (required)
  ├─ ★ CHECKPOINT 2  human   call per hypothesis + overall decision + written reasoning (≥ 30 chars, required)
  │
  └─ 7 Memo          code    decision memo (founder's words first), challenges, next interview questions, time log
```

Design rules:

1. **The model proposes, code checks.** The model never supplies a strength, a score or a decision. Every quote is verified against the transcript, so an invented or paraphrased quote cannot reach the founder (it is listed separately as rejected).
2. **Counter-evidence is mandatory.** The founder cannot continue without reviewing the strongest quote against each hypothesis, and the prompt explicitly asks for evidence against.
3. **Degrade, don't fail.** If the free model is rate-limited, times out or returns bad JSON, that interview falls back to the rule extractor and the trace says so. With no model at all, the whole app runs on rules (also in the browser, as a static page).
4. **Frugal by default.** One call per interview + one challenge call. About 7 calls and ~15k tokens for 6 interviews (to be measured on the free tier; see AI disclosure).

## Human checkpoints (why these two)

- **Checkpoint 1 — review the extremes.** Reviewing 40 quotes is the work we are removing; reviewing none is blind trust. The minimum is the single strongest quote on each side of each hypothesis, so the founder always meets the evidence they would rather not see. A "challenge" needs a written reason, which is where critical thinking happens (e.g. "Tomasz is paid through a platform — different segment").
- **Checkpoint 2 — the decision is written by a person.** The agent shows the balance; the founder writes the call and the reasoning. The memo puts the founder's words first and labels the agent's numbers as the agent's.

## Tech stack

- Node.js 20+, plain ES modules, **zero dependencies** (`node server.js`). The `engine/` folder runs unchanged in the browser and in Node.
- Free models through any OpenAI-compatible endpoint: Groq free tier (`openai/gpt-oss-120b` or another free model), Ollama on the user's laptop (open-weight, e.g. Qwen 2.5 7B), or OpenRouter `:free` models. Configured with three environment variables; no key → rules mode.
- Static deploy (`npm run build:static`) for judges: rules mode in the browser, no server, no key.
- Tests: `node --test` (quote verification, rejection of invented quotes, fallback on model failure, checkpoint gate, 429 retry).

## Demo scenario (3 minutes)

Synthetic project: a founder testing an invoice-reminder tool for freelance designers. 3 hypotheses, 6 synthetic interviews (`data/samples/`).

1. **0:00–0:20 Problem.** "Six interviews, three hypotheses. By hand this took us N minutes (measured)."
2. **0:20–0:50 Run.** Load sample → Analyze with the free model. Show the trace: 7 calls, tokens, and *"1 quote rejected: not in transcript"*.
3. **0:50–1:50 Checkpoint 1.** H1 looks well supported… but the required counter-evidence card: Tomasz *"Honestly I never chase anyone, the platform does it."* Founder challenges a supporting quote ("answer to a leading question" flag on Jonas). Shows "silent in 3 of 6 interviews" for H3.
4. **1:50–2:30 Checkpoint 2.** Founder marks H1 unsure, H2 unsure, H3 invalidated; writes reasoning: platform users are a different segment. Chooses "more interviews". Memo button unlocks only now.
5. **2:30–3:00 Output.** Memo with the founder's decision first, challenges, rewritten interview questions, time log (≈ N min vs N min by hand). Close on: "AI found the evidence. The founder made the call."

## Known limits

- Rule extraction is a baseline: it links quotes to hypotheses by keywords and misreads some sentences. It is there so the tool works with no model, not as the main path.
- Strength rules are English-only heuristics.
- Synthetic interviews are cleaner than real notes.
- Six interviews are a small sample; the tool says so ("silent in N of M") but cannot fix it.
