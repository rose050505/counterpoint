// The agent workflow: parse → extract (model or rules) → verify quotes →
// grade strength (rules) → weigh per hypothesis (code) → challenge (model + rules).
// The model proposes; code checks. Nothing here decides for the founder.

import { parseInterview, questionBefore, sentences } from './parse.js';
import { findQuote, normalize } from './verify.js';
import { questionFlag, kindOf, grade, relevance, stanceOf } from './signals.js';
import { EXTRACT_SYSTEM, extractUser, CHALLENGE_SYSTEM, challengeUser } from './prompts.js';

const KINDS = new Set(['pain', 'workaround', 'spend', 'hypothetical', 'compliment', 'fact']);
const STANCES = new Set(['supports', 'contradicts', 'unclear']);
const WEIGHT = { strong: 1, weak: 0.3, noise: 0 };

/**
 * @param {{hypotheses:{id:string,text:string,keywords?:string[],probe?:string}[], interviews:{id:string,text:string}[]}} input
 * @param {{complete?:Function, model?:string, now?:()=>number, maxClaims?:number}} [opts]
 */
export async function analyze(input, opts = {}) {
  const now = opts.now || (() => Date.now());
  const t0 = now();
  const trace = [];
  const usage = { calls: 0, failedCalls: 0, promptTokens: 0, completionTokens: 0 };
  const hypotheses = (input.hypotheses || []).filter((h) => h && h.id && h.text);
  const hIds = new Set(hypotheses.map((h) => h.id));
  const mode = opts.complete ? 'model' : 'rules';
  const step = (name, detail, start) => trace.push({ step: name, detail, ms: Math.round(now() - start) });

  if (!hypotheses.length) throw new Error('Add at least one hypothesis.');
  if (!input.interviews || !input.interviews.length) throw new Error('Add at least one interview.');

  // 1. Parse
  let s = now();
  const parsed = input.interviews.map((iv) => ({ iv: parseInterview(iv.id, iv.text), raw: iv.text }));
  const questions = [];
  for (const { iv } of parsed) {
    for (const t of iv.turns) {
      if (t.role !== 'Q') continue;
      const flag = questionFlag(t.text);
      if (flag) questions.push({ interviewId: iv.id, line: t.line, text: t.text, flag });
    }
  }
  step('parse', `${parsed.length} interviews, ${parsed.reduce((n, p) => n + p.iv.turns.length, 0)} turns, ${questions.length} flagged questions`, s);

  // 2. Extract
  const candidates = [];
  for (const { iv, raw } of parsed) {
    s = now();
    let got = null;
    let note = '';
    if (opts.complete) {
      try {
        const res = await opts.complete({ system: EXTRACT_SYSTEM, user: extractUser(hypotheses, iv, raw), json: true });
        usage.calls++;
        addUsage(usage, res.usage);
        got = parseClaims(res.text);
        note = `model proposed ${got.length} claims`;
      } catch (err) {
        usage.failedCalls++;
        note = `model failed (${String(err.message || err).slice(0, 80)}), used rules instead`;
        got = null;
      }
    }
    if (!got) {
      got = rulesExtract(iv, hypotheses);
      if (!note) note = `rules found ${got.length} claims`;
    }
    for (const c of got.slice(0, opts.maxClaims || 12)) candidates.push({ ...c, interviewId: iv.id });
    step('extract', `${iv.id}: ${note}`, s);
  }

  // 3. Verify quotes + 4. grade (code only)
  s = now();
  const byId = new Map(parsed.map((p) => [p.iv.id, p.iv]));
  const evidence = [];
  const rejected = [];
  const seen = new Set();
  for (const c of candidates) {
    const iv = byId.get(c.interviewId);
    const where = findQuote(iv, c.quote);
    if (!where) {
      rejected.push({ interviewId: c.interviewId, quote: c.quote, source: c.source, reason: 'Quote not found word for word in an interviewee answer.' });
      continue;
    }
    const key = c.interviewId + '|' + normalize(c.quote);
    if (seen.has(key)) continue;
    seen.add(key);
    const q = questionBefore(iv, where.turnIdx);
    const qFlag = q ? questionFlag(q.text) : null;
    const kind = KINDS.has(c.kind) ? c.kind : kindOf(c.quote);
    const hypothesis = hIds.has(c.hypothesis) ? c.hypothesis : null;
    const stance = hypothesis ? (STANCES.has(c.stance) ? c.stance : 'unclear') : 'unclear';
    const g = grade(c.quote, kind, qFlag);
    evidence.push({
      id: 'E' + (evidence.length + 1),
      interviewId: c.interviewId,
      interviewTitle: iv.title,
      line: where.line,
      quote: c.quote.trim(),
      question: q ? q.text : null,
      questionFlag: qFlag,
      kind,
      hypothesis,
      stance,
      why: String(c.why || '').slice(0, 200),
      strength: g.strength,
      strengthWhy: g.why,
      source: c.source,
    });
  }
  step('verify', `${evidence.length} verified, ${rejected.length} rejected (quote not in transcript)`, s);

  // 5. Weigh per hypothesis
  s = now();
  const ivIds = parsed.map((p) => p.iv.id);
  const weighed = hypotheses.map((h) => weigh(h, evidence, ivIds, questions));
  step('weigh', weighed.map((w) => `${w.id}: ${w.balance}`).join(', '), s);

  // 6. Challenge
  s = now();
  const challenges = weighed.flatMap((w) => ruleChallenges(w, hypotheses.find((h) => h.id === w.id), ivIds.length));
  let modelNote = '';
  if (opts.complete && evidence.length) {
    try {
      const res = await opts.complete({ system: CHALLENGE_SYSTEM, user: challengeUser(hypotheses, evidence), json: true });
      usage.calls++;
      addUsage(usage, res.usage);
      const byId = new Map(evidence.map((e) => [e.id, e]));
      const names = interviewNames(parsed);
      const list = parseJson(res.text).challenges || [];
      let kept = 0;
      let wrongName = 0;
      for (const c of list) {
        const cites = (Array.isArray(c.evidence) ? c.evidence : []).filter((id) => byId.has(id));
        if (!cites.length || !c.question || !hIds.has(c.hypothesis)) continue; // must cite real evidence
        const question = String(c.question).slice(0, 400);
        // An id can be right while the name next to it is wrong (seen in run 1):
        // a named interviewee must be the speaker of one of the cited quotes.
        const cited = new Set(cites.map((id) => byId.get(id).interviewId));
        if (names.some(([ivId, name]) => !cited.has(ivId) && new RegExp(`\\b${name}\\b`).test(plain(question)))) {
          wrongName++;
          continue;
        }
        challenges.push({ hypothesis: c.hypothesis, question, evidence: cites, source: 'model' });
        kept++;
      }
      modelNote = `, model added ${kept} of ${list.length}${wrongName ? ` (${wrongName} dropped: named someone who is not in the cited evidence)` : ''}`;
    } catch (err) {
      usage.failedCalls++;
      modelNote = ', model challenge failed, rules only';
    }
  }
  step('challenge', `${challenges.length} challenges${modelNote}`, s);

  return {
    meta: {
      mode,
      model: opts.complete ? opts.model || 'unknown' : 'rules (no model)',
      createdAt: new Date().toISOString(),
      ms: Math.round(now() - t0),
      ...usage,
    },
    interviews: parsed.map((p) => ({ id: p.iv.id, title: p.iv.title, turns: p.iv.turns.length })),
    questions,
    evidence,
    rejected,
    hypotheses: weighed,
    challenges,
    trace,
  };
}

/** Offline extractor: one claim per relevant answer sentence. */
export function rulesExtract(iv, hypotheses) {
  const out = [];
  for (const t of iv.turns) {
    if (t.role !== 'A') continue;
    for (const sent of sentences(t.text)) {
      const kind = kindOf(sent);
      let best = null;
      let bestScore = 0;
      for (const h of hypotheses) {
        const r = relevance(sent, h);
        if (r > bestScore) {
          best = h;
          bestScore = r;
        }
      }
      if (!best && (kind === 'fact' || kind === 'hypothetical')) continue;
      out.push({
        quote: sent,
        kind,
        hypothesis: best ? best.id : null,
        stance: best ? stanceOf(sent, kind) : 'unclear',
        why: best ? `Matches ${best.id} keywords` : 'No hypothesis keyword',
        source: 'rules',
      });
    }
  }
  return out;
}

function weigh(h, evidence, ivIds, questions) {
  const mine = evidence.filter((e) => e.hypothesis === h.id);
  const sum = (st) => mine.filter((e) => e.stance === st).reduce((n, e) => n + WEIGHT[e.strength], 0);
  const forScore = round(sum('supports'));
  const againstScore = round(sum('contradicts'));
  const total = forScore + againstScore;
  let balance = 'insufficient';
  if (total >= 1) {
    const r = forScore / total;
    balance = r >= 0.7 ? 'leans-for' : r <= 0.3 ? 'leans-against' : 'mixed';
  }
  const pick = (st) =>
    mine
      .filter((e) => e.stance === st && e.strength !== 'noise')
      .sort((a, b) => WEIGHT[b.strength] - WEIGHT[a.strength])[0] || null;
  const supports = mine.filter((e) => e.stance === 'supports' && e.strength !== 'noise');
  const prompted = supports.filter((e) => e.questionFlag);
  const mentioned = new Set(mine.map((e) => e.interviewId));
  return {
    id: h.id,
    text: h.text,
    forScore,
    againstScore,
    balance,
    counts: {
      supports: mine.filter((e) => e.stance === 'supports').length,
      contradicts: mine.filter((e) => e.stance === 'contradicts').length,
      unclear: mine.filter((e) => e.stance === 'unclear').length,
      strongSupports: supports.filter((e) => e.strength === 'strong').length,
    },
    strongestFor: pick('supports')?.id || null,
    strongestAgainst: pick('contradicts')?.id || null,
    silentInterviews: ivIds.filter((id) => !mentioned.has(id)),
    promptedShare: supports.length ? round(prompted.length / supports.length) : 0,
    flaggedQuestions: questions.length,
  };
}

// Interviewee names, from ids like "03_aiko" or "01_léa.md". A name is only
// used if the interview's own title line also contains it ("Interview 03 — Aiko,
// …"), so ids such as "notes" or "01_customer" are never treated as names.
// Accents are ignored on both sides.
const plain = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function interviewNames(parsed) {
  return parsed
    .map(({ iv }) => [iv.id, plain(iv.id).replace(/\.[a-z]+$/i, '').replace(/^[\d_\-\s]+/, '').replace(/[_\-\s]+\d*$/, '')])
    .filter(([, n]) => /^[a-z]{2,}$/i.test(n))
    .map(([id, n]) => [id, n[0].toUpperCase() + n.slice(1).toLowerCase()])
    .filter(([id, name]) => new RegExp(`\\b${name}\\b`).test(plain(parsed.find((p) => p.iv.id === id).iv.title)));
}

function ruleChallenges(w, h, nInterviews) {
  const out = [];
  if (w.strongestAgainst) {
    out.push({ hypothesis: w.id, question: `Your strongest counter-evidence for ${w.id} is ${w.strongestAgainst}. What would have to be true for both this and your supporting evidence to hold? Is it a different segment?`, evidence: [w.strongestAgainst], source: 'rules' });
  }
  if (w.counts.strongSupports === 0) {
    out.push({ hypothesis: w.id, question: `No specific past behaviour supports ${w.id} yet. Opinions and "would you" answers are not enough. What did people actually do?`, evidence: w.strongestFor ? [w.strongestFor] : [], source: 'rules' });
  }
  if (w.silentInterviews.length * 2 >= nInterviews) {
    out.push({ hypothesis: w.id, question: `${w.silentInterviews.length} of ${nInterviews} interviews say nothing about ${w.id}. Did you ask, or is it simply not on their mind?`, evidence: [], source: 'rules' });
  }
  if (w.promptedShare >= 0.3) {
    out.push({ hypothesis: w.id, question: `${Math.round(w.promptedShare * 100)}% of the support for ${w.id} came after a leading, pitching or "would you" question. Would they have said it unprompted?`, evidence: [], source: 'rules' });
  }
  return out;
}

function parseClaims(text) {
  const j = parseJson(text);
  const list = Array.isArray(j) ? j : j.claims;
  if (!Array.isArray(list)) throw new Error('no "claims" array in model reply');
  return list
    .filter((c) => c && typeof c.quote === 'string')
    .map((c) => ({ quote: c.quote, kind: c.kind, hypothesis: c.hypothesis, stance: c.stance, why: c.why, source: 'model' }));
}

/** Parse JSON from a model reply, tolerating ```json fences and leading prose. */
export function parseJson(text) {
  const t = String(text || '').trim();
  try {
    return JSON.parse(t);
  } catch {
    const m = t.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('reply is not JSON');
    return JSON.parse(m[0]);
  }
}

function addUsage(u, x) {
  if (!x) return;
  u.promptTokens += x.prompt_tokens || 0;
  u.completionTokens += x.completion_tokens || 0;
}

function round(x) {
  return Math.round(x * 100) / 100;
}
