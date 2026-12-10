# Devpost submission draft — Counterpoint

> Final text for Devpost (2026-12-10). Only the YouTube link is pending.

**Name:** Counterpoint
**Tagline (≤ 200 chars):** A customer-discovery agent that turns interview notes into verified evidence, puts the counter-evidence in front of you, and leaves the decision to you.

**Links:** Demo video [[YouTube]] · Try it, no key needed: https://counterpoint-hetic.vercel.app (rules mode in your browser; the free-model mode runs locally with your own free Groq key or Ollama, see the README) · Code: https://github.com/rose050505/counterpoint · Architecture: `docs/architecture.png` (source `docs/ARCHITECTURE.md`)

---

## Inspiration

Every founder course says "talk to your customers". We did, for our own projects, and the hard part came after: six transcripts, three hypotheses, and a deadline to decide. We copied quotes into a spreadsheet for an evening, and still made the classic mistake: we counted "that sounds like a great idea!" as validation and forgot the person who said "honestly, I never chase anyone".

AI summaries did not help. They were fluent, they agreed with us, and some quotes in them did not exist. We wanted an agent that does the tedious part — finding and sorting evidence — and makes the thinking part harder to skip.

## What it does

Counterpoint takes interview transcripts (or notes with `Q:` / `A:` lines) and your written hypotheses, and:

1. **Extracts evidence** with a free model: quotes for *and against* each hypothesis.
2. **Verifies every quote word for word** against what the interviewee said. Invented or paraphrased quotes are rejected and shown to you.
3. **Grades each quote with visible rules:** specific past behaviour is strong; opinions and "would you…" answers are weak; answers to your own leading questions are flagged; compliments count for nothing.
4. **Weighs** each hypothesis (for vs against, strongest quote on each side, interviews that never mention it) and asks **challenge questions** that must cite real evidence.
5. **Human checkpoint 1:** before you can continue, you must review the strongest evidence for AND against every hypothesis — accept, reject, or challenge it with a written reason.
6. **Human checkpoint 2:** you mark each hypothesis validated / invalidated / unsure and write your decision (persevere, pivot, more interviews) in your own words.
7. Only then does it write a **decision memo**: your decision first, then the evidence you accepted and challenged, open questions, and better questions for your next interviews.

## How we built it

- Zero-dependency Node.js server and a plain HTML/JS interface; the same `engine/` code runs in Node and in the browser.
- Free models only, through any OpenAI-compatible endpoint: Groq's free tier with `openai/gpt-oss-120b` for the demo, and Ollama for fully local, open-weight runs. No key at all → a rule-based mode, also available as a static page for judges.
- The model proposes; code checks. Quote verification, strength grading, scoring and the checkpoint gate are deterministic code with unit tests.
- Free tiers rate-limit, so the client respects `retry-after`, and any failed call falls back to the rule extractor for that interview instead of failing the run.

## Challenges we ran into

- Models paraphrase "quotes". Exact-match verification against interviewee turns (not the interviewer's) solved trust, at the cost of dropping some useful paraphrases — we show them as rejected rather than hide them.
- Deciding how much review is enough. Reviewing 40 quotes is the work we wanted to remove; reviewing none is blind trust. We settled on the strongest quote on each side of each hypothesis, plus a written reason for every challenge.
- Free-tier rate limits during a multi-step run.

## Accomplishments that we're proud of

- An invented quote cannot reach the founder.
- The founder always sees the strongest counter-evidence before deciding.
- It works with no model, no key and no server.

## What we learned

- Free models do not always quote exactly. In four runs on the same 6 interviews (free tier, 2026-11-24 and 2026-12-10), the number of proposed quotes that were not word for word in the transcript was 0, 0, 1 and **13** (the run in our demo video, where 22 were verified). Without the verification step, those would have reached the founder as evidence. It costs nothing and it is in code, not in the prompt.
- The model was better than our rules at finding counter-evidence: in run 1, two of three hypotheses moved from "leans for" to "mixed" once it surfaced quotes like "I never chase anyone, the platform does it."
- Checking ids is not enough. One challenge question cited a real evidence id but named the wrong interviewee. The id check passed; the name was wrong. This is still open: the next fix is to ask the model for ids only and let code add the names.
- On a free tier the limit that matters is tokens per minute, not requests: a run used about 16K tokens against an 8K/minute limit, so we wait and retry instead of failing.

## What's next

Audio-to-transcript with an open-weight speech model, non-English interviews, comparing discovery rounds over time, and exporting evidence to the founder's notes tool.

---

## Human Judgment

| The agent does | The founder decides | Why |
|---|---|---|
| Finds and verifies quotes, for and against | Which quotes count, and why (accept / challenge with reason / reject) | Only the founder knows the context: segment, relationship, tone |
| Grades quote strength with fixed rules and shows the reason | Whether to override that grade (by challenging or rejecting) | Rules are transparent but blunt |
| Shows the balance and the strongest counter-evidence, asks challenge questions | Validated / invalidated / unsure per hypothesis | A score is not a decision |
| Drafts the memo and next questions | Persevere, pivot or more interviews — written in their own words | The founder owns the consequences |

The memo cannot be generated until both checkpoints are complete; this is enforced in code (`checkGate`) and tested.

## Time-Saved Report

Task: synthesise 6 interviews against 3 hypotheses and reach a decision with supporting and contradicting quotes (`docs/TIME_SAVED_PROTOCOL.md`).

| | Measured? | Result |
|---|---|---|
| **Manual baseline** — same 6 synthetic interviews and 3 hypotheses, by hand (read → copy quotes for and against into a sheet → decide → 5-line memo), no AI | Yes, **1 person, 1 run** | **67 min** in total |
| Agent analysis, free model (Groq free tier) — replaces reading, extracting and tagging | Yes, 4 runs | 57–72 s (59, 57, 72, 67 s); 7 calls each, 0 failed; 22–36 verified quotes tagged by hypothesis, stance and strength, plus 9–12 challenge questions |
| Agent analysis, rules mode (no model) | Yes | about 10 ms |
| Founder review + decision with the tool | **No** (not with a real user) | The app logs it per session (`load + analysis`, `human review`, `decision`) in the downloadable session log |

**What this shows, and what it does not.** By hand, the whole task took 67 minutes. With Counterpoint, the reading-and-tagging part becomes about one minute of machine time; the founder's time then goes to reviewing the must-review evidence (at least the strongest quote for and against each hypothesis) and writing the decision. We did not time that part with a real user, so we do not claim a final "after" number: the saving is 67 min minus (1 min + review and decision time).

**Limits of the baseline.** One measurer, one run, self-timed; we only have the total, not the per-step times the protocol asks for, and we did not compare the measurer's quote sheet with the agent's evidence (missed or extra counter-evidence). The measurer is a team member who did not write the sample interviews, as the protocol requires; the interviews are synthetic and cleaner than real notes, which probably makes the manual time shorter than with real transcripts.

## AI Disclosure Statement

**Runtime (the agent itself) — free models only**

| Model | Provider | Role | Plan | Calls / tokens per run (6 interviews) |
|---|---|---|---|---|
| openai/gpt-oss-120b | Groq | Extract evidence, write challenge questions | Free plan (response limits: 1,000 requests/day, 8,000 tokens/min) | 7 calls per run. Measured from API `usage` in 4 runs: 15,823–16,266 tokens (run 1 on 2026-11-24: 5,168 prompt + 11,098 completion, incl. reasoning) |
| Any open-weight model, e.g. qwen2.5:7b | Ollama, local | Same steps, fully offline | Open-weight, free | Supported (same OpenAI-compatible client) but not measured by us: we had no Ollama install on our machine |
| — | — | Rules mode: no model | — | 0 |

No paid credits, paid API plans or subscriptions are used at runtime. No API key is stored in the repository, video or exports.

**AI-assisted building (declared)**
- Claude Code (Anthropic) was used to help write code, tests and documentation. All design decisions and the final review were made by the team.
- Claude Code was also used to script the demo recording (Playwright, ffmpeg captions) and to render the architecture diagram (Mermaid). The English captions were drafted with Claude Code and checked by the team; there is no voice-over.
- No AI-generated images, audio or synthetic voices are used.

**Pre-existing components:** none (no third-party libraries). Synthetic sample interviews were written for this project.

## Responsible AI

- **Data:** the sample interviews are synthetic. Real interviews contain personal data; Counterpoint keeps them on the user's machine in Ollama mode, and in the hosted demo the analysis runs in the browser. With a cloud free tier, transcripts are sent to that provider — we tell users to remove names first.
- **Privacy:** no database, no accounts, no analytics. The server keeps nothing after the response.
- **Known limitations:** English only; rule grading is heuristic; keyword linking in rules mode misreads some sentences; exact-match verification rejects paraphrases; a small sample is still a small sample.
- **Bias and failure cases:** the model may over-link quotes to the founder's hypotheses (confirmation bias). Mitigations: the prompt requires evidence against; counter-evidence review is mandatory; the "silent in N of M interviews" figure shows what the evidence does not cover; leading questions are flagged so prompted answers are discounted. The tool can still miss evidence that does not match any hypothesis — it lists unlinked quotes separately for that reason.
- **Not a decision-maker:** the agent never writes the decision, and the memo labels which parts came from the agent.

## Built with

javascript · node.js · groq · ollama · open-weight-models · html · css
