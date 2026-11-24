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

### To try next (prompt tuning)

- Ask for ids only in challenge questions (no names), or check names against the cited evidence.
- Lower reasoning effort for the extract step to cut tokens and time; compare quality.
- Ask for the shortest quote that carries the claim.
- Review the grading rule that made E23 *noise*.
