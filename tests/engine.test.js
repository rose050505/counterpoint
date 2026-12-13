import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseInterview } from '../engine/parse.js';
import { findQuote } from '../engine/verify.js';
import { questionFlag, grade } from '../engine/signals.js';
import { analyze } from '../engine/pipeline.js';
import { checkGate, buildMemo, requiredReviews } from '../engine/memo.js';

const IV = `# Test interview\nQ: Don't you think invoices are a huge waste of time?\nA: Yeah, I guess so.\nQ: When did a client last pay late?\nA: Last month a client paid 30 days late and I spent two hours chasing.\n`;
const H = [{ id: 'H1', text: 'Freelancers lose hours chasing late invoices.', keywords: ['late', 'chasing', 'invoice'] }];

async function sample() {
  const p = JSON.parse(await readFile('data/samples/project.json', 'utf8'));
  const interviews = await Promise.all(p.interviews.map(async (f) => ({ id: f, text: await readFile('data/samples/' + f, 'utf8') })));
  return { hypotheses: p.hypotheses, interviews };
}

test('parses Q/A turns with line numbers', () => {
  const iv = parseInterview('t', IV);
  assert.equal(iv.turns.length, 4);
  assert.equal(iv.turns[3].role, 'A');
  assert.equal(iv.turns[3].line, 5);
});

test('quotes must exist in an interviewee answer, not in a question', () => {
  const iv = parseInterview('t', IV);
  assert.ok(findQuote(iv, 'I spent two hours chasing'));
  assert.equal(findQuote(iv, 'invoices are a huge waste of time'), null); // interviewer said it
  assert.equal(findQuote(iv, 'I spent five hours chasing'), null); // altered quote
});

test('flags leading and future questions; compliments are noise', () => {
  assert.equal(questionFlag("Don't you think chasing invoices is a huge waste of time?"), 'leading');
  assert.equal(questionFlag('Would you pay for it?'), 'future');
  assert.equal(questionFlag('When did a client last pay late?'), null);
  assert.equal(grade('That sounds like a great idea!', 'compliment', null).strength, 'noise');
  assert.equal(grade('Yeah, I guess so.', 'fact', 'leading').strength, 'weak');
  assert.equal(grade('Last month a client paid 30 days late.', 'pain', null).strength, 'strong');
});

test('model quotes that are not in the transcript are rejected', async () => {
  const fake = async () => ({
    text: JSON.stringify({ claims: [
      { quote: 'I spent two hours chasing', kind: 'pain', hypothesis: 'H1', stance: 'supports' },
      { quote: 'I would pay 50 euros a month for this', kind: 'spend', hypothesis: 'H1', stance: 'supports' },
      { quote: 'Yeah, I guess so', kind: 'fact', hypothesis: 'H9', stance: 'supports' },
    ] }),
    usage: { prompt_tokens: 100, completion_tokens: 50 },
  });
  const r = await analyze({ hypotheses: H, interviews: [{ id: 't', text: IV }] }, { complete: fake, model: 'fake' });
  assert.equal(r.evidence.length, 2);
  assert.equal(r.rejected.length, 1);
  assert.match(r.rejected[0].quote, /50 euros/);
  const unknownH = r.evidence.find((e) => e.quote.startsWith('Yeah'));
  assert.equal(unknownH.hypothesis, null); // H9 does not exist
  assert.equal(unknownH.strength, 'weak'); // answer to a leading question
  assert.equal(r.meta.calls, 2);
});

test('a failing model falls back to rules instead of crashing', async () => {
  const broken = async () => {
    throw new Error('HTTP 429');
  };
  const r = await analyze(await sample(), { complete: broken, model: 'broken' });
  assert.ok(r.evidence.length > 10);
  assert.equal(r.meta.failedCalls, 7); // 6 extract + 1 challenge
  assert.ok(r.trace.some((t) => /used rules instead/.test(t.detail)));
});

test('rules mode on the sample finds evidence on both sides', async () => {
  const r = await analyze(await sample());
  for (const h of r.hypotheses) {
    assert.ok(h.strongestFor, `${h.id} has support`);
    assert.ok(h.strongestAgainst, `${h.id} has counter-evidence`);
  }
  assert.ok(r.questions.some((q) => q.flag === 'leading'));
});

test('memo is blocked until the human checkpoint is complete', async () => {
  const r = await analyze(await sample());
  const decision = { choice: 'more-interviews', rationale: 'Too many interviews were platform users; need direct-client freelancers.', calls: { H1: 'unsure', H2: 'unsure', H3: 'invalidated' } };
  assert.throws(() => buildMemo(r, {}, decision), /Human checkpoint/);
  const reviews = Object.fromEntries(requiredReviews(r).map((id) => [id, { verdict: 'accept' }]));
  assert.equal(checkGate(r, reviews, { ...decision, rationale: 'ok' }).ok, false); // reasoning too short
  reviews[requiredReviews(r)[0]] = { verdict: 'challenge', note: '' };
  assert.equal(checkGate(r, reviews, decision).ok, false); // challenge without a reason
  reviews[requiredReviews(r)[0]].note = 'Only one client, small sample.';
  const memo = buildMemo(r, reviews, decision);
  assert.match(memo, /Founder decision/);
  assert.match(memo, /Not enough evidence/);
  assert.match(memo, /Only one client/);
});

test('a model challenge that names the wrong interviewee is dropped', async () => {
  const input = await sample();
  const aiko = (await analyze(input)).evidence.find((e) => /aiko/.test(e.interviewId));
  assert.ok(aiko, 'sample has evidence from Aiko');
  const fake = async ({ system }) => {
    if (!/sceptical advisor/.test(system)) throw new Error('extract offline'); // extract falls back to rules
    return {
      text: JSON.stringify({ challenges: [
        { hypothesis: 'H1', question: `Marco says it takes five minutes (${aiko.id}). Is that typical?`, evidence: [aiko.id] },
        { hypothesis: 'H1', question: `Aiko says it takes five minutes (${aiko.id}). Is that typical?`, evidence: [aiko.id] },
        { hypothesis: 'H1', question: `Is ${aiko.id} typical of designers with larger invoices?`, evidence: [aiko.id] },
      ] }),
      usage: {},
    };
  };
  const r = await analyze(input, { complete: fake, model: 'fake' });
  const model = r.challenges.filter((c) => c.source === 'model');
  assert.equal(model.length, 2);
  assert.ok(!model.some((c) => c.question.startsWith('Marco')));
  assert.ok(r.trace.some((t) => /1 dropped: named someone/.test(t.detail)));
});

test('ids that are not names are never used for the name check', async () => {
  const iv = (id, title, answer) => ({ id, text: `# ${title}\nQ: When did a client last pay late?\nA: ${answer}\n` });
  const input = {
    hypotheses: H,
    interviews: [
      iv('01_customer', 'Notes from a call', 'Last month a client paid 30 days late and I spent two hours chasing.'),
      iv('02_léa.md', 'Interview 02 — Léa, designer', 'Last week a client paid late and I spent an hour chasing.'),
    ],
  };
  const first = await analyze(input);
  const cust = first.evidence.find((e) => e.interviewId === '01_customer');
  const fake = async ({ system }) => {
    if (!/sceptical advisor/.test(system)) throw new Error('extract offline');
    return { text: JSON.stringify({ challenges: [
      { hypothesis: 'H1', question: `Customer behaviour may differ by segment: is ${cust.id} typical?`, evidence: [cust.id] }, // "customer" is not a name
      { hypothesis: 'H1', question: `Lea says this happens often (${cust.id}). Is that typical?`, evidence: [cust.id] }, // wrong person, accent dropped
    ] }), usage: {} };
  };
  const r = await analyze(input, { complete: fake, model: 'fake' });
  const model = r.challenges.filter((c) => c.source === 'model');
  assert.equal(model.length, 1);
  assert.match(model[0].question, /^Customer/);
});
