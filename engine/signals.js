// Deterministic signal rules. They are used (1) to grade every claim, whoever
// extracted it, and (2) as the offline extractor when no model is configured.
// Grading is never left to the model: the same quote always gets the same
// strength, and the reason is shown to the founder.

const LEADING = [
  /\b(don'?t|doesn'?t|wouldn'?t|isn'?t|aren'?t|won'?t|can'?t|shouldn'?t)\s+(you|it|that|this)\b/i,
  /\bwouldn'?t it be\b/i,
  /\bdon'?t you think\b/i,
  /\b(huge|big|massive|terrible) (waste|problem|pain)\b/i,
];
const PITCH = [/\bhere('?s| is) (our|my) idea\b/i, /\bwhat do you think (of|about) (our|my|the) (idea|product|tool)\b/i];
const FUTURE_Q = [/\bwould you (pay|use|buy|try|switch|like)\b/i, /\bwill you\b/i];

/** Classify an interviewer question. */
export function questionFlag(q) {
  if (!q) return null;
  if (LEADING.some((r) => r.test(q))) return 'leading';
  if (PITCH.some((r) => r.test(q))) return 'pitch';
  if (FUTURE_Q.some((r) => r.test(q))) return 'future';
  return null;
}

const COMPLIMENT = /\b(great idea|love (it|this|that)|sounds (cool|great|amazing|good)|that would be (cool|great|amazing)|totally use|so cool)\b/i;
const HYPOTHETICAL = /\b(would|might|maybe|probably|i'?d|if it|someday|one day)\b/i;
const PAST_TIME = /\b(last (week|month|year|tuesday|monday|wednesday|thursday|friday|time)|yesterday|ago|in (january|february|march|april|may|june|july|august|september|october|november|december|the spring|the summer)|every month|this year)\b/i;
const PAST_VERB = /\b(spent|paid|cancelled|canceled|sent|called|built|did|owed|decided|tried)\b/i;
const NUMBER = /\b\d+([.,]\d+)?\b|\b(one|two|three|four|five|six|ten|half)\b/i;

const PAIN = /\b(hate|annoy|annoying|annoys|worst|waste|frustrat\w*|painful|forget|breaks|awkward|stress\w*|takes? (forever|hours)|whole evenings|chase|chasing|late|overdue|owed)\b/i;
const SPEND = /\b(pay|paid|paying|subscription|fee)\b|\b(euros?|€)\s+a month\b/i;
const WORKAROUND = /\b(sheet|spreadsheet|calendar|zapier|automation|accountant|app|platform|email|emails|slack|i keep|i built|i use)\b/i;
const MINIMISE = /\b(not (really|a big deal|a problem)|never (chase|sent|had)|no, i|just send|only by|five minutes|ten minutes|can'?t remember|would not need|don'?t think so|always paid|right away|on time|like a salary|not big)\b/i;
const NEGATIVE = /\b(no|not|never|don'?t|doesn'?t|wouldn'?t|won'?t)\b/i;

/** What kind of statement is this sentence? */
export function kindOf(sentence) {
  if (COMPLIMENT.test(sentence)) return 'compliment';
  if (SPEND.test(sentence)) return 'spend';
  if (PAIN.test(sentence)) return 'pain';
  if (WORKAROUND.test(sentence)) return 'workaround';
  if (HYPOTHETICAL.test(sentence)) return 'hypothetical';
  return 'fact';
}

/**
 * Grade a quote. Returns strength + a human-readable reason.
 * strong = specific past behaviour; weak = opinion, future or prompted; noise = compliment.
 */
export function grade(quote, kind, qFlag) {
  if (kind === 'compliment' || COMPLIMENT.test(quote)) {
    return { strength: 'noise', why: 'Compliment about the idea. Compliments are not evidence of a problem.' };
  }
  if (qFlag === 'leading' || qFlag === 'pitch') {
    return { strength: 'weak', why: `Answer to a ${qFlag === 'leading' ? 'leading question' : 'pitch of our idea'}; the interviewer suggested the answer.` };
  }
  const past = PAST_TIME.test(quote) || PAST_VERB.test(quote);
  const specific = NUMBER.test(quote);
  if (HYPOTHETICAL.test(quote) && !PAST_TIME.test(quote)) {
    return { strength: 'weak', why: 'Talks about what they might do, not what they did.' };
  }
  if (qFlag === 'future' && !past) {
    return { strength: 'weak', why: 'Answer to a "would you…" question; future intentions are unreliable.' };
  }
  if (past && specific) return { strength: 'strong', why: 'Specific past behaviour with numbers.' };
  if (past || specific) return { strength: 'strong', why: past ? 'Describes something they actually did.' : 'Gives a concrete figure.' };
  return { strength: 'weak', why: 'General statement without a concrete past example.' };
}

/** Keyword overlap score between a sentence and a hypothesis. */
export function relevance(sentence, hypothesis) {
  const s = sentence.toLowerCase();
  const kws = hypothesis.keywords && hypothesis.keywords.length ? hypothesis.keywords : contentWords(hypothesis.text);
  let score = 0;
  for (const k of kws) if (s.includes(String(k).toLowerCase())) score++;
  return score;
}

const STOP = new Set('the a an and or of to for in on at by with is are be they them their that this than more less about would could should its it as from have has had per month'.split(' '));
export function contentWords(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9€\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOP.has(w));
}

/** Rule stance: does the sentence support or contradict the hypothesis? */
export function stanceOf(sentence, kind) {
  if (MINIMISE.test(sentence)) return 'contradicts';
  if (kind === 'compliment' || kind === 'pain' || kind === 'spend') return 'supports';
  if (kind === 'workaround') return NEGATIVE.test(sentence) ? 'unclear' : 'supports';
  if (NEGATIVE.test(sentence)) return 'contradicts';
  return 'unclear';
}
