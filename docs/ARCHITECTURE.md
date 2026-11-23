# Architecture

```mermaid
flowchart LR
  subgraph Input
    T[Interview transcripts<br/>Q:/A: text or .md]
    H[Founder hypotheses<br/>H1..Hn]
  end

  subgraph Engine["engine/ (same code in Node and browser)"]
    P[1 Parse<br/>turns + line numbers<br/>flag leading questions]
    X{{2 Extract<br/>free model}}
    R[2b Rule extractor<br/>fallback / no-model mode]
    V[3 Verify<br/>quote must be word for word<br/>in an interviewee answer]
    G[4 Grade<br/>fixed strength rules]
    W[5 Weigh<br/>for / against per hypothesis]
    C{{6 Challenge<br/>free model + rules<br/>must cite evidence ids}}
  end

  subgraph Human["Human checkpoints (UI)"]
    K1[/Checkpoint 1<br/>review strongest for AND against<br/>accept · challenge with reason · reject/]
    K2[/Checkpoint 2<br/>call per hypothesis +<br/>decision in own words/]
  end

  M[7 Decision memo<br/>+ next interview questions<br/>+ time log]

  T --> P
  H --> P
  P --> X
  P --> R
  X -- "JSON claims" --> V
  X -. "429 / timeout / bad JSON" .-> R
  R --> V
  V -- verified --> G --> W --> C
  V -- "rejected (shown to founder)" --> K1
  C --> K1 --> K2 --> M

  subgraph Models["Free models only (Equal Access AI Policy)"]
    GQ[Groq free tier]
    OL[Ollama local<br/>open-weight]
    OR[OpenRouter :free]
  end
  X -.-> Models
  C -.-> Models
```

| Part | File | Notes |
|---|---|---|
| Server | `server.js` | Zero dependencies. Serves the UI and `/api/analyze`. Keys stay on the server. |
| Model client | `llm.js` | Any OpenAI-compatible endpoint. Retries on 429 with `retry-after`. No key → `null` → rules. |
| Workflow | `engine/pipeline.js` | Steps 1–6, trace with timings, token and call counts. |
| Rules | `engine/signals.js` | Question flags, strength grading, offline extraction. |
| Verification | `engine/verify.js` | Normalised exact-substring match against interviewee turns only. |
| Checkpoints + memo | `engine/memo.js` | `checkGate` blocks the memo until both checkpoints are complete. |
| UI | `public/` | Plain HTML/JS. Falls back to running the engine in the browser when there is no server. |
