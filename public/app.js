import { analyze } from './engine/pipeline.js';
import { checkGate, buildMemo, requiredReviews, CHOICES, CALLS } from './engine/memo.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const state = {
  server: false,
  config: null,
  hypotheses: [],
  interviews: [], // {id, text}
  report: null,
  reviews: {}, // id -> {verdict, note}
  decision: { choice: '', rationale: '', calls: {}, author: '' },
  memo: '',
  t: { start: Date.now() },
};

// ---------- setup ----------
async function init() {
  try {
    const r = await fetch('./api/config');
    if (!r.ok) throw new Error();
    state.config = await r.json();
    state.server = true;
  } catch {
    state.config = { mode: 'rules', model: null };
  }
  const m = $('#mode');
  if (state.config.mode === 'model') {
    m.textContent = `free model: ${state.config.model}`;
    m.classList.add('ok');
  } else {
    m.textContent = state.server ? 'rules mode (no model configured)' : 'rules mode, in your browser';
  }
  $('#hyps').value = 'H1: ';
  setInterval(tick, 1000);
  bind();
}

function tick() {
  const s = Math.floor((Date.now() - state.t.start) / 1000);
  $('#clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function bind() {
  document.querySelectorAll('.steps button').forEach((b) => b.addEventListener('click', () => show(Number(b.dataset.step))));
  $('#loadSample').addEventListener('click', loadSample);
  $('#files').addEventListener('change', addFiles);
  $('#addBlank').addEventListener('click', () => {
    state.interviews.push({ id: `interview_${state.interviews.length + 1}`, text: 'Q: \nA: ' });
    renderInterviews(true);
  });
  $('#analyze').addEventListener('click', runAnalysis);
  $('#toDecide').addEventListener('click', () => {
    const missing = requiredReviews(state.report).filter((id) => !state.reviews[id]);
    if (missing.length) {
      $('#err2').textContent = `Review ${missing.join(', ')} first (marked "must review").`;
      return;
    }
    $('#err2').textContent = '';
    state.t.reviewDone ??= Date.now();
    unlock(3);
    renderDecision();
    show(3);
  });
  $('#rationale').addEventListener('input', (e) => {
    state.decision.rationale = e.target.value;
    renderGate();
  });
  $('#author').addEventListener('input', (e) => (state.decision.author = e.target.value));
  $('#writeMemo').addEventListener('click', writeMemo);
  $('#dlMemo').addEventListener('click', () => download('decision-memo.md', state.memo, 'text/markdown'));
  $('#dlSession').addEventListener('click', () =>
    download('session.json', JSON.stringify({ report: state.report, reviews: state.reviews, decision: state.decision, timings: timings() }, null, 2), 'application/json'),
  );
}

function show(n) {
  [1, 2, 3].forEach((i) => ($('#step' + i).hidden = i !== n));
  document.querySelectorAll('.steps button').forEach((b) => b.classList.toggle('on', Number(b.dataset.step) === n));
}
function unlock(n) {
  document.querySelector(`.steps button[data-step="${n}"]`).disabled = false;
}

// ---------- step 1 ----------
async function loadSample() {
  const p = await (await fetch('./data/samples/project.json')).json();
  state.project = p.name;
  state.hypotheses = p.hypotheses;
  $('#hyps').value = p.hypotheses.map((h) => `${h.id}: ${h.text}`).join('\n');
  state.interviews = await Promise.all(
    p.interviews.map(async (f) => ({ id: f.replace(/\.(md|txt)$/, ''), text: await (await fetch('./data/samples/' + f)).text() })),
  );
  renderInterviews();
}

async function addFiles(e) {
  for (const f of e.target.files) state.interviews.push({ id: f.name.replace(/\.(md|txt)$/, ''), text: await f.text() });
  e.target.value = '';
  renderInterviews();
}

function renderInterviews(openLast = false) {
  const ul = $('#ivList');
  ul.innerHTML = '';
  state.interviews.forEach((iv, i) => {
    const li = document.createElement('li');
    const first = (iv.text.split('\n').find((l) => l.trim()) || '').replace(/^#+\s*/, '');
    li.innerHTML = `<details ${openLast && i === state.interviews.length - 1 ? 'open' : ''}><summary><b>${esc(iv.id)}</b> <span class="muted">${esc(first.slice(0, 70))}</span></summary>
      <textarea rows="8" spellcheck="false">${esc(iv.text)}</textarea></details>
      <button class="link" title="Remove">✕</button>`;
    li.querySelector('textarea').addEventListener('input', (ev) => (iv.text = ev.target.value));
    li.querySelector('button').addEventListener('click', () => {
      state.interviews.splice(i, 1);
      renderInterviews();
    });
    ul.appendChild(li);
  });
}

function readHypotheses() {
  const known = new Map(state.hypotheses.map((h) => [h.id, h]));
  return $('#hyps')
    .value.split('\n')
    .map((l) => l.match(/^\s*(H\d+)\s*[:.)-]\s*(.+)$/i))
    .filter(Boolean)
    .map((m) => {
      const id = m[1].toUpperCase();
      const text = m[2].trim();
      const k = known.get(id);
      // Keep sample keywords only if the text was not edited.
      return k && k.text === text ? k : { id, text };
    });
}

async function runAnalysis() {
  const btn = $('#analyze');
  $('#err1').textContent = '';
  const input = { hypotheses: readHypotheses(), interviews: state.interviews.filter((iv) => iv.text.trim()) };
  if (!input.hypotheses.length) return ($('#err1').textContent = 'Write at least one hypothesis as "H1: ...".');
  if (!input.interviews.length) return ($('#err1').textContent = 'Add at least one interview.');
  state.hypotheses = input.hypotheses;
  btn.disabled = true;
  btn.textContent = state.config.mode === 'model' ? 'Analyzing with the free model… (up to a minute)' : 'Analyzing…';
  try {
    let report;
    if (state.server) {
      const r = await fetch('./api/analyze', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
      report = await r.json();
      if (!r.ok) throw new Error(report.error || 'analysis failed');
    } else {
      report = await analyze(input);
    }
    state.report = report;
    state.reviews = {};
    state.t.analysisDone = Date.now();
    renderReport();
    unlock(2);
    show(2);
  } catch (err) {
    $('#err1').textContent = String(err.message || err);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Analyze interviews';
  }
}

// ---------- step 2 ----------
const BAL = { 'leans-for': 'Evidence leans for', 'leans-against': 'Evidence leans against', mixed: 'Mixed evidence', insufficient: 'Not enough evidence' };

function renderReport() {
  const r = state.report;
  $('#trace').innerHTML =
    `<b>${esc(r.meta.model)}</b> · ${r.meta.ms} ms · ${r.meta.calls} model calls${r.meta.failedCalls ? ` (${r.meta.failedCalls} failed → rules)` : ''} · ${r.meta.promptTokens + r.meta.completionTokens} tokens` +
    `<ol>${r.trace.map((t) => `<li><code>${esc(t.step)}</code> ${esc(t.detail)}</li>`).join('')}</ol>`;
  const req = new Set(requiredReviews(r));
  const box = $('#hypCards');
  box.innerHTML = '';
  for (const h of r.hypotheses) {
    const total = h.forScore + h.againstScore || 1;
    const card = document.createElement('article');
    card.className = 'hyp';
    const ev = r.evidence.filter((e) => e.hypothesis === h.id).sort((a, b) => Number(req.has(b.id)) - Number(req.has(a.id)));
    const ch = r.challenges.filter((c) => c.hypothesis === h.id);
    card.innerHTML = `
      <h3>${esc(h.id)} · ${esc(h.text)}</h3>
      <div class="balance"><span class="for" style="width:${(h.forScore / total) * 100}%"></span><span class="against" style="width:${(h.againstScore / total) * 100}%"></span></div>
      <p class="muted">${BAL[h.balance]} · for ${h.forScore} / against ${h.againstScore} (strong quote = 1, weak = 0.3, compliment = 0) · ${h.counts.strongSupports} strong supporting quotes · silent in ${h.silentInterviews.length} of ${r.interviews.length} interviews</p>
      ${ch.length ? `<div class="challenges"><b>Challenges to think about</b><ul>${ch.map((c) => `<li>${esc(c.question)} ${c.evidence.map((id) => `<a href="#${id}">${id}</a>`).join(' ')} <span class="src">${c.source}</span></li>`).join('')}</ul></div>` : ''}
      <div class="evs"></div>`;
    const evs = card.querySelector('.evs');
    ev.forEach((e) => evs.appendChild(evidenceCard(e, req.has(e.id))));
    box.appendChild(card);
  }
  const other = r.evidence.filter((e) => !e.hypothesis);
  if (other.length) {
    const card = document.createElement('article');
    card.className = 'hyp other';
    card.innerHTML = `<details><summary>Other quotes not linked to a hypothesis (${other.length}) — sometimes the real problem is here</summary><div class="evs"></div></details>`;
    other.forEach((e) => card.querySelector('.evs').appendChild(evidenceCard(e, false)));
    box.appendChild(card);
  }
  $('#questions').innerHTML = r.questions.map((q) => `<li><b>${q.flag}</b> · ${esc(q.interviewId)} line ${q.line}: "${esc(q.text)}"</li>`).join('') || '<li>None flagged.</li>';
  $('#rejected').innerHTML = r.rejected.map((x) => `<li>${esc(x.interviewId)}: "${esc(x.quote)}" — ${esc(x.reason)}</li>`).join('') || '<li>None. (Rules mode quotes are always exact.)</li>';
}

function evidenceCard(e, required) {
  const div = document.createElement('div');
  div.className = `ev ${e.stance} ${e.strength}`;
  div.id = e.id;
  const rv = state.reviews[e.id] || {};
  div.innerHTML = `
    <div class="evhead"><b>${e.id}</b>
      <span class="pill ${e.stance}">${e.stance}</span>
      <span class="pill s-${e.strength}" title="${esc(e.strengthWhy)}">${e.strength}</span>
      <span class="pill">${e.kind}</span>
      ${required ? '<span class="req">must review</span>' : ''}
      <span class="muted right">${esc(e.interviewId)} · line ${e.line} · ${e.source}</span></div>
    ${e.question ? `<p class="q">Q: ${esc(e.question)} ${e.questionFlag ? `<span class="flag">${e.questionFlag} question</span>` : ''}</p>` : ''}
    <blockquote>${esc(e.quote)}</blockquote>
    <p class="why">${esc(e.strengthWhy)}${e.why ? ' · ' + esc(e.why) : ''}</p>
    <div class="verdicts">
      ${['accept', 'challenge', 'reject'].map((v) => `<button data-v="${v}" class="${rv.verdict === v ? 'on ' + v : ''}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}
      <input class="note" placeholder="${rv.verdict === 'challenge' ? 'Why do you challenge it? (required)' : 'Note (optional)'}" value="${esc(rv.note || '')}" ${rv.verdict ? '' : 'hidden'}>
    </div>`;
  div.querySelectorAll('.verdicts button').forEach((b) =>
    b.addEventListener('click', () => {
      state.reviews[e.id] = { verdict: b.dataset.v, note: state.reviews[e.id]?.note || '' };
      div.replaceWith(evidenceCard(e, required));
      renderGate();
    }),
  );
  div.querySelector('.note').addEventListener('input', (ev) => {
    state.reviews[e.id].note = ev.target.value;
    renderGate();
  });
  return div;
}

// ---------- step 3 ----------
function renderDecision() {
  const calls = $('#calls');
  calls.innerHTML = '';
  for (const h of state.report.hypotheses) {
    const fs = document.createElement('fieldset');
    fs.innerHTML = `<legend>${esc(h.id)} · ${esc(h.text)} <span class="muted">(${BAL[h.balance].toLowerCase()})</span></legend>` +
      Object.entries(CALLS).map(([k, label]) => `<label><input type="radio" name="call-${h.id}" value="${k}" ${state.decision.calls[h.id] === k ? 'checked' : ''}> ${label}</label>`).join('');
    fs.querySelectorAll('input').forEach((i) => i.addEventListener('change', () => {
      state.decision.calls[h.id] = i.value;
      renderGate();
    }));
    calls.appendChild(fs);
  }
  const ch = $('#choice');
  ch.innerHTML = '<legend>Overall</legend>' + Object.entries(CHOICES).map(([k, label]) => `<label><input type="radio" name="choice" value="${k}" ${state.decision.choice === k ? 'checked' : ''}> ${esc(label)}</label>`).join('');
  ch.querySelectorAll('input').forEach((i) => i.addEventListener('change', () => {
    state.decision.choice = i.value;
    renderGate();
  }));
  renderGate();
}

function renderGate() {
  if (!state.report) return;
  const g = checkGate(state.report, state.reviews, state.decision);
  $('#gate').innerHTML = g.problems.map((p) => `<li>${esc(p)}</li>`).join('');
  $('#writeMemo').disabled = !g.ok;
}

function timings() {
  const t = state.t;
  const out = {};
  if (t.analysisDone) out['load + analysis'] = t.analysisDone - t.start;
  if (t.reviewDone) out['human review'] = t.reviewDone - t.analysisDone;
  if (t.memoDone) out['decision'] = t.memoDone - t.reviewDone;
  if (t.memoDone) out['total'] = t.memoDone - t.start;
  return out;
}

function writeMemo() {
  state.t.memoDone = Date.now();
  try {
    state.memo = buildMemo(state.report, state.reviews, state.decision, { hypotheses: state.hypotheses, project: state.project, timings: timings() });
    $('#memo').textContent = state.memo;
    $('#memoBox').hidden = false;
  } catch (err) {
    $('#gate').innerHTML = `<li>${esc(err.message)}</li>`;
  }
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// re-render decision whenever step 3 opens
document.querySelector('.steps button[data-step="3"]').addEventListener('click', renderDecision);

init();
