# Time-Saved protocol (fill in before submission)

Judges weight "Business value & time saved" at 25% and ask for a *measured or reasonably estimated* saving. We measure it.

## Task

"Given 6 interview transcripts and 3 hypotheses, decide for each hypothesis: validated, invalidated or still unsure — with the supporting and contradicting quotes."

## Baseline (without the agent)

- Who: the team member who did **not** write the sample interviews (so they read them fresh).
- Tools: the transcripts, a spreadsheet, a timer. No AI.
- Steps: read all 6 → copy relevant quotes into a sheet → tag hypothesis + for/against → decide → write a 5-line memo.
- Record: start/stop time per step in the table below.

## With the agent

- Same person, a different but comparable set of 6 synthetic interviews (to avoid remembering the first set), or the same set one week later.
- Steps: load → analyze (free model) → checkpoint 1 → checkpoint 2 → memo. The app's time log records each stage (`Download session log`).

## Results

| Step | Manual (min) | With Counterpoint (min) |
|---|---|---|
| Read transcripts / run analysis | | |
| Extract + tag quotes / review evidence | | |
| Decide + write memo | | |
| **Total** | **67** (1 person, 1 run, 2026-12; total only) | analysis ≈ 1 (free tier, 57–72 s in 5 runs); review + decision not measured |
| Quotes found per hypothesis (for / against) | | |
| Leading questions noticed | | |

Also note the quality side: how many counter-evidence quotes the manual pass missed that the agent surfaced (and vice versa).

**Measured so far:** the manual total above was reported by one team member who did not write the interviews (same 6 synthetic interviews, 3 hypotheses). Per-step times and the quote sheet were not collected, so the rows above are empty.

## Estimate to scale

Per discovery round of ~10 interviews, a founder doing 2 rounds a month saves ≈ (manual − agent) × 10/6 × 2 minutes a month. State this as an estimate, separate from the measurement.
