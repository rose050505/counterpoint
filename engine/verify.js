// Every claim must quote the interviewee word for word. A model can paraphrase
// or invent; this check is what lets the founder trust a quote without
// rereading the whole transcript. Quotes from interviewer turns do not count.

export function normalize(s) {
  return String(s)
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^a-z0-9€$%'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Find `quote` inside an answer turn of `interview`.
 * @returns {{turnIdx:number,line:number}|null}
 */
export function findQuote(interview, quote) {
  const q = normalize(quote);
  if (q.length < 8) return null; // too short to be meaningful evidence
  for (const t of interview.turns) {
    if (t.role !== 'A') continue;
    if (normalize(t.text).includes(q)) return { turnIdx: t.idx, line: t.line };
  }
  return null;
}
