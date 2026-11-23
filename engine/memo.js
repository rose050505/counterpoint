// Human checkpoint logic + the decision memo.
// The memo can only be written after the founder has (1) reviewed the best
// evidence on BOTH sides of every hypothesis and (2) written their own decision.
// The agent never fills in the decision.

export const VERDICTS = ['accept', 'challenge', 'reject'];
export const CHOICES = {
  persevere: 'Persevere — keep building on these hypotheses',
  pivot: 'Pivot — change the segment, problem or offer',
  'more-interviews': 'Not enough evidence — run more interviews first',
};
export const CALLS = { validated: 'validated', invalidated: 'invalidated', unsure: 'still unsure' };
const MIN_RATIONALE = 30;

/** Evidence the founder must look at before deciding: strongest for and against per hypothesis. */
export function requiredReviews(report) {
  const ids = new Set();
  for (const h of report.hypotheses) {
    if (h.strongestFor) ids.add(h.strongestFor);
    if (h.strongestAgainst) ids.add(h.strongestAgainst);
  }
  return [...ids];
}

/** @returns {{ok:boolean, missing:string[], problems:string[]}} */
export function checkGate(report, reviews = {}, decision = null) {
  const problems = [];
  const missing = requiredReviews(report).filter((id) => !reviews[id] || !VERDICTS.includes(reviews[id].verdict));
  if (missing.length) problems.push(`Review the strongest evidence for and against first: ${missing.join(', ')}.`);
  for (const [id, r] of Object.entries(reviews)) {
    if (r.verdict === 'challenge' && !(r.note && r.note.trim())) problems.push(`${id}: write why you challenge it.`);
  }
  if (decision) {
    if (!CHOICES[decision.choice]) problems.push('Choose a decision.');
    if (!decision.rationale || decision.rationale.trim().length < MIN_RATIONALE) problems.push(`Write your reasoning in your own words (at least ${MIN_RATIONALE} characters).`);
    for (const h of report.hypotheses) {
      if (!decision.calls || !CALLS[decision.calls[h.id]]) problems.push(`Mark ${h.id} as validated, invalidated or still unsure.`);
    }
  }
  return { ok: problems.length === 0, missing, problems };
}

/** Suggested next interview questions: open, past-focused, never leading. */
export function nextQuestions(report, hypotheses) {
  const out = [];
  for (const w of report.hypotheses) {
    const h = hypotheses.find((x) => x.id === w.id) || {};
    const topic = h.probe || 'the last time this came up';
    if (w.balance === 'insufficient' || w.balance === 'mixed' || w.counts.strongSupports === 0) {
      out.push(`(${w.id}) "Tell me about ${topic}. What happened, step by step?"`);
      out.push(`(${w.id}) "What did that cost you, in time or money?"`);
    }
  }
  for (const q of report.questions) {
    out.push(`Replace "${q.text}" (${q.interviewId}, ${q.flag}) with an open question about a past event.`);
  }
  return out;
}

/**
 * @param {object} report  output of analyze()
 * @param {Record<string,{verdict:string,note?:string}>} reviews
 * @param {{choice:string,rationale:string,calls:Record<string,string>,author?:string}} decision
 * @param {{hypotheses?:object[], project?:string, timings?:Record<string,number>}} [ctx]
 */
export function buildMemo(report, reviews, decision, ctx = {}) {
  const gate = checkGate(report, reviews, decision);
  if (!gate.ok) throw new Error('Human checkpoint not complete: ' + gate.problems.join(' '));
  const ev = new Map(report.evidence.map((e) => [e.id, e]));
  const cite = (id) => {
    const e = ev.get(id);
    return e ? `${id} — "${e.quote}" (${e.interviewId}, line ${e.line}, ${e.strength})` : id;
  };
  const L = [];
  L.push(`# Customer discovery decision memo${ctx.project ? ': ' + ctx.project : ''}`);
  L.push('');
  L.push(`Date: ${new Date().toISOString().slice(0, 10)} · Interviews: ${report.interviews.length} · Evidence: ${report.evidence.length} verified quotes · Analysis mode: ${report.meta.model}`);
  L.push('');
  L.push(`## Founder decision (written by ${decision.author || 'the founder'}, not by the agent)`);
  L.push('');
  L.push(`**${CHOICES[decision.choice]}**`);
  L.push('');
  L.push(decision.rationale.trim());
  L.push('');
  L.push('| Hypothesis | Founder call | Evidence balance (agent) | Strongest for | Strongest against |');
  L.push('|---|---|---|---|---|');
  for (const h of report.hypotheses) {
    L.push(`| ${h.id}: ${h.text} | **${CALLS[decision.calls[h.id]]}** | ${h.balance} (for ${h.forScore} / against ${h.againstScore}) | ${h.strongestFor || '—'} | ${h.strongestAgainst || '—'} |`);
  }
  L.push('');
  const by = (v) => Object.entries(reviews).filter(([, r]) => r.verdict === v).map(([id, r]) => ({ id, ...r }));
  L.push('## Evidence the founder accepted');
  L.push('');
  for (const r of by('accept')) L.push(`- ${cite(r.id)}${r.note ? ' — note: ' + r.note : ''}`);
  if (!by('accept').length) L.push('- none');
  L.push('');
  L.push('## Evidence the founder challenged');
  L.push('');
  for (const r of by('challenge')) L.push(`- ${cite(r.id)} — **why:** ${r.note}`);
  if (!by('challenge').length) L.push('- none');
  L.push('');
  L.push('## Evidence the founder rejected');
  L.push('');
  for (const r of by('reject')) L.push(`- ${cite(r.id)}${r.note ? ' — ' + r.note : ''}`);
  if (!by('reject').length) L.push('- none');
  L.push('');
  L.push('## Open challenges');
  L.push('');
  for (const c of report.challenges) L.push(`- (${c.hypothesis}) ${c.question}${c.evidence.length ? ' [' + c.evidence.join(', ') + ']' : ''}`);
  L.push('');
  L.push('## Next interviews');
  L.push('');
  for (const q of nextQuestions(report, ctx.hypotheses || [])) L.push(`- ${q}`);
  L.push('');
  if (ctx.timings) {
    L.push('## Time log');
    L.push('');
    for (const [k, v] of Object.entries(ctx.timings)) L.push(`- ${k}: ${Math.round(v / 1000)} s`);
    L.push('');
  }
  L.push('---');
  L.push(`Generated by Counterpoint. The agent extracted and graded quotes; every quote was checked word for word against the transcript (${report.rejected.length} model quotes rejected). The decision above is the founder's. Model calls: ${report.meta.calls}, tokens: ${report.meta.promptTokens + report.meta.completionTokens}.`);
  return L.join('\n');
}
