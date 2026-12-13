// Prompts for the two model steps. Both ask for JSON only; the pipeline
// validates every field and drops anything it cannot check.

export const EXTRACT_SYSTEM = `You help a startup founder analyse customer-discovery interviews.
You extract evidence; you never judge whether the startup idea is good.
Rules:
- Quote the interviewee (lines starting with "A:") WORD FOR WORD. Never quote the interviewer. Never paraphrase inside "quote".
- One claim = one short quote (max 30 words) about the interviewee's own behaviour, problem, spending, workaround or opinion.
- Link each claim to at most one hypothesis id, or null if none fits.
- stance is "supports", "contradicts" or "unclear" relative to that hypothesis.
- kind is one of: pain, workaround, spend, hypothetical, compliment, fact.
- Include evidence AGAINST the hypotheses as carefully as evidence for them.
Reply with JSON only: {"claims":[{"quote":"...","kind":"...","hypothesis":"H1","stance":"...","why":"one short sentence"}]}`;

export function extractUser(hypotheses, interview, rawText) {
  const hs = hypotheses.map((h) => `${h.id}: ${h.text}`).join('\n');
  return `Hypotheses:\n${hs}\n\nInterview "${interview.title}":\n${rawText}\n\nReturn at most 8 claims.`;
}

export const CHALLENGE_SYSTEM = `You are a sceptical advisor helping a founder think critically.
Given hypotheses and the verified evidence (each with an id like E3), write questions that challenge the founder's reading of the evidence.
Rules:
- Every challenge must cite at least one evidence id that exists in the list.
- Refer to evidence by id only (e.g. "E3"). Do not name interviewees: code adds who said what.
- Prefer alternative explanations, sampling problems and missing evidence.
- Do not tell the founder what to decide.
Reply with JSON only: {"challenges":[{"hypothesis":"H1","question":"...","evidence":["E3"]}]}`;

export function challengeUser(hypotheses, evidence) {
  const hs = hypotheses.map((h) => `${h.id}: ${h.text}`).join('\n');
  const ev = evidence
    .map((e) => `${e.id} [${e.hypothesis || '-'} ${e.stance} ${e.strength}] (${e.interviewId}) "${e.quote}"`)
    .join('\n');
  return `Hypotheses:\n${hs}\n\nVerified evidence:\n${ev}\n\nReturn at most 2 challenges per hypothesis.`;
}
