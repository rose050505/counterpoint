# Measured runs

## Run 1 — Groq free tier, `openai/gpt-oss-120b` (2026-11-24)

Input: the six synthetic interviews in `data/samples/` and hypotheses H1–H3. Command: `node scripts/cli.js` with `GROQ_API_KEY` in the environment. No code changes for this run.

**Free tier check:** the rate-limit headers on the response were 1,000 requests/day and 8,000 tokens/minute for this model. These match the free plan; paid plans have much higher limits.

| | Rules mode (no model) | Groq free tier |
|---|---|---|
| Model calls | 0 | 7 (6 extract + 1 challenge), 0 failed |
| Tokens | 0 | **16,266** (5,168 prompt + 11,098 completion; completion includes the model's reasoning tokens) |
| Wall time | 10 ms | 59 s (two calls took 15–19 s, probably waiting on the 8K tokens/minute limit) |
| Quotes proposed → verified | 39 → 39 | 36 → **36 (0 rejected)** |
| Quotes not linked to a hypothesis | — | 7 |
| H1 balance | leans-for | **mixed** (found "I never chase anyone, the platform does it") |
| H2 balance | leans-for | leans-for |
| H3 balance | leans-for | **mixed** (found "it's not a big deal for me") |
| Challenge questions | 3 rule-based + 1 | 3 rule-based + 6 from the model, all citing existing evidence ids |

At this token use, the 8K tokens/minute limit is the binding constraint: one run per minute at most, and ~59 s per run.

### Quality notes

Good:
- No invented quotes. Every quote matched an interviewee answer word for word.
- The model brought up counter-evidence that rules mode weighed too lightly, so H1 and H3 moved from "leans-for" to "mixed". This is the behaviour the tool is for.
- The challenge questions are specific and useful (e.g. "the time estimates come from isolated incidents… do we have systematic data across many months?").

Errors seen:
- A challenge question attributed a quote to the wrong person ("Marco … five minutes, E16"; E16 is Aiko). The evidence id was valid, so the id check passed; the name was wrong.
- Marco paying his accountant 90 EUR a month for invoices and reminders (E20) was left "unclear" for H2, although it is the spending evidence H2 asks about.
- "A tool would not replace her" (E23) was graded *noise*; it is real counter-evidence for H3.
- Quotes are whole answers rather than the key sentence, which makes review cards longer.

## Run 2 — same setup, recorded for the demo video (2026-12-10)

Same input and model, run through the web UI (`npm start` with `GROQ_API_KEY`), no code or prompt changes since run 1.

| | Groq free tier |
|---|---|
| Model calls | 7 (6 extract + 1 challenge), 0 failed |
| Tokens | 15,823 |
| Wall time | 57 s |
| Quotes proposed → verified | 34 → **34 (0 rejected)** |
| Balance | H1 mixed, H2 mixed, H3 mixed |
| Challenge questions | 9 (3 rule-based + 6 from the model) |

Model output varies between runs: H2 moved from leans-for (run 1) to mixed, mostly because Marco's 90 EUR/month accountant (E18 in this run) was read as counter-evidence (they already pay a person, so they would not need a tool).

## Runs 3 and 4 — demo video takes (2026-12-10)

Same input, model and code, through the web UI. Run 4 is the one in the demo video.

| | Run 3 | Run 4 (video) |
|---|---|---|
| Model calls | 7, 0 failed | 7, 0 failed |
| Tokens | 15,998 | 15,964 |
| Analysis time (server) | 72 s | 67 s |
| Claims proposed (trace) → verified / rejected | 36 → 33 / **1** | 36 → 22 / **13** |
| Balance | H1 mixed, H2 mixed, H3 insufficient | H1 mixed, H2 leans-for, H3 insufficient |
| Challenge questions | 11 | 12 |

The rejection rate varies a lot between runs of the same model on the same input (0, 0, 1, 13 rejected). The rejected text is listed to the founder as "not found in the transcript" and never becomes evidence. We did not record which 13 were rejected in run 4; a likely cause is that the model shortened or merged sentences (we ask for exact quotes). This is the strongest argument for keeping verification in code, and a reason to tune the extraction prompt next.

## Run 5 — after the challenge-name fix (2026-12-13)

Same input and model, through the CLI (`node scripts/cli.js`). One change since run 4: the challenge prompt now asks for evidence ids only (no interviewee names), and code drops any model challenge that names an interviewee who did not say one of the cited quotes (`engine/pipeline.js`, unit tests in `tests/engine.test.js`). A name is only checked when it is in the id and in the interview's title line; names that are also common words (e.g. "Will") can still cause a false drop at the start of a sentence.

| | Run 5 |
|---|---|
| Model calls | 7, 0 failed |
| Tokens | 15,531 (4,881 prompt + 10,650 completion) |
| Analysis time | 66 s |
| Claims proposed → verified / rejected | 36 → 25 / **11** |
| Balance | H1 mixed, H2 leans-for, H3 leans-for |
| Challenge questions | 8 (2 rule-based + 6 from the model); 6 of 6 model challenges kept, none named an interviewee |

Rejections stay high in some runs (0, 0, 1, 13, 11 across runs 1–5). They never become evidence, but they mean fewer usable quotes per run; tuning the extraction prompt is the next step.

### To try next (prompt tuning)

- ~~Ask for ids only in challenge questions (no names), or check names against the cited evidence.~~ Done in run 5 (both).
- Lower reasoning effort for the extract step to cut tokens and time; compare quality.
- Ask for the shortest quote that carries the claim.
- Review the grading rule that made E23 *noise*.
