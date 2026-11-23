// Run the analysis from the terminal and save the report.
//   node scripts/cli.js [data/samples] [out/report.json]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { analyze } from '../engine/pipeline.js';
import { llmFromEnv } from '../llm.js';

const dir = process.argv[2] || 'data/samples';
const out = process.argv[3] || 'out/report.json';
const project = JSON.parse(await readFile(join(dir, 'project.json'), 'utf8'));
const interviews = await Promise.all(project.interviews.map(async (f) => ({ id: f.replace(/\.md$/, ''), text: await readFile(join(dir, f), 'utf8') })));
const llm = llmFromEnv();
const report = await analyze({ hypotheses: project.hypotheses, interviews }, llm ? { complete: llm.complete, model: `${llm.model} (${llm.provider})` } : {});
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(report, null, 2));

console.log(`mode: ${report.meta.model} · ${report.meta.ms} ms · calls ${report.meta.calls} (failed ${report.meta.failedCalls}) · tokens ${report.meta.promptTokens + report.meta.completionTokens}`);
for (const t of report.trace) console.log(`  ${t.step.padEnd(9)} ${String(t.ms).padStart(6)} ms  ${t.detail}`);
for (const h of report.hypotheses) {
  console.log(`\n${h.id} ${h.balance}  for ${h.forScore} / against ${h.againstScore}  (strong support: ${h.counts.strongSupports}, silent: ${h.silentInterviews.join(' ') || '-'})`);
  const ev = (id) => report.evidence.find((e) => e.id === id);
  if (h.strongestFor) console.log(`  + ${h.strongestFor} ${ev(h.strongestFor).interviewId}: "${ev(h.strongestFor).quote}"`);
  if (h.strongestAgainst) console.log(`  - ${h.strongestAgainst} ${ev(h.strongestAgainst).interviewId}: "${ev(h.strongestAgainst).quote}"`);
}
console.log(`\nflagged questions: ${report.questions.map((q) => `${q.interviewId}:${q.line} ${q.flag}`).join(', ')}`);
console.log(`saved ${out}`);
