#!/usr/bin/env node
/**
 * Manual assistive-technology review tooling (0.19, extended in 0.28).
 *
 * `consumer/manual-review/scenarios.json` holds the machine-readable form of the manual review rows
 * (rows 1-14 historical, 15-20 added in 0.28; docs/releases/0.17-manual-a11y.md is the human-readable
 * matrix). From it this module
 *   - builds a static, accessible review page (instructions per assistive technology, exact scenario
 *     steps, expected focus and announcements, build identity, progress, and a recorder that exports a
 *     machine-checked review file and parser-compatible Markdown rows, and can re-import a review), and
 *   - checks that the scenarios and the Markdown matrix still describe the same rows, and that no matrix
 *     outcome exists without a review file that supports it.
 *
 * Outcomes always start as PENDING. Nothing here executes a screen reader, records a result on anyone's
 * behalf or turns a PENDING into a PASS or FAIL: those are typed by a person into the page.
 *
 * Usage: node scripts/consumer/manual-review.mjs --check
 *        node scripts/consumer/manual-review.mjs --validate <review.json...> [--version X.Y.Z]
 *             [--artifacts release-artifacts]
 *        node scripts/consumer/manual-review.mjs --markdown <review.json>
 *        node scripts/consumer/manual-review.mjs --html <out.html> [--base http://localhost:4300]
 * `scripts/consumer/run.mjs --stage serve` imports this module and serves the page next to the app.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EVIDENCE_DIR,
  OUTCOMES as REVIEW_OUTCOMES,
  REVIEW_SCHEMA,
  validateReview,
} from '../release/manual-evidence.mjs';
import { verifyManifestFiles } from '../release/artifacts.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const SCENARIOS_FILE = join(ROOT, 'consumer/manual-review/scenarios.json');
export const MATRIX_FILE = join(ROOT, 'docs/releases/0.17-manual-a11y.md');
export const OUTCOMES = REVIEW_OUTCOMES;

const definitions = (file = SCENARIOS_FILE) => JSON.parse(readFileSync(file, 'utf8'));
export const loadScenarios = (file = SCENARIOS_FILE) => definitions(file).scenarios;
export const loadPairings = (file = SCENARIOS_FILE) => definitions(file).pairings ?? {};
export const loadDefaultRequiredPairings = (file = SCENARIOS_FILE) =>
  definitions(file).defaultRequiredPairings ?? [];

/** Rows of the Markdown matrix: `{ id, page, outcome }`. */
export function parseMatrix(markdown) {
  return [
    ...markdown.matchAll(
      /^\| (\d+)\s+\|[^|]*\|\s*`(\/[a-z]+)`[^|]*\|.*\|\s*(PENDING|PASS|FAIL)\s*\|/gm,
    ),
  ].map((m) => ({ id: Number(m[1]), page: m[2], outcome: m[3] }));
}

/**
 * One matrix row (8 columns: # | Browser / SR / versions | Page · control | Steps | Expected | Actual |
 * Outcome | Evidence) in the exact shape `parseMatrix` and the release gate read. It is also embedded
 * verbatim into the review page (Function#toString), so the page and the tests run the same code.
 */
export function matrixRow(scenario, environment, result) {
  const cell = (value) =>
    String(value ?? '')
      .replace(/\\/g, '/')
      .replace(/\|/g, '/')
      .replace(/\s*\n\s*/g, ' ')
      .trim();
  const env = [environment.pairing, environment.browser, environment.browserVersion]
    .concat([environment.screenReader, environment.screenReaderVersion])
    .filter(Boolean)
    .join(' / ');
  return (
    '| ' +
    [
      scenario.id,
      cell(env),
      '`' + scenario.page + '` · ' + cell(scenario.control),
      cell(scenario.keys),
      cell(scenario.expectedAnnouncement),
      cell(result.actual),
      result.outcome,
      cell(result.evidence || result.reason),
    ].join(' | ') +
    ' |'
  );
}

/** Returns a list of problems; empty when scenarios and matrix agree. */
export function checkAgainstMatrix(scenarios, markdown) {
  const problems = [];
  const rows = parseMatrix(markdown);
  const ids = scenarios.map((s) => s.id);
  if (new Set(ids).size !== ids.length) problems.push('duplicate scenario ids');
  for (const s of scenarios) {
    for (const key of [
      'title',
      'page',
      'control',
      'keys',
      'expectedFocus',
      'expectedAnnouncement',
      'browsers',
      'assistiveTechnology',
      'evidence',
    ])
      if (!s[key]) problems.push(`scenario ${s.id}: missing ${key}`);
    if (!Array.isArray(s.steps) || s.steps.length === 0)
      problems.push(`scenario ${s.id}: no steps`);
    const row = rows.find((r) => r.id === s.id);
    if (!row) problems.push(`scenario ${s.id} has no row in the Markdown matrix`);
    else if (row.page !== s.page)
      problems.push(`scenario ${s.id}: page ${s.page} differs from matrix ${row.page}`);
  }
  for (const r of rows)
    if (!ids.includes(r.id)) problems.push(`matrix row ${r.id} has no scenario`);
  return problems;
}

/** Every pairing a scenario requires must be a known pairing. */
export function checkPairings(scenarios, pairings, defaults = []) {
  const problems = [];
  for (const s of scenarios)
    for (const group of s.requiredPairings ?? defaults)
      for (const id of group)
        if (!pairings[id]) problems.push(`scenario ${s.id}: unknown pairing "${id}"`);
  return problems;
}

/**
 * A matrix outcome other than PENDING must be backed by a real (non-synthetic) review file that records
 * the same outcome for that row. A matrix full of PENDING needs no evidence. Automation never writes an
 * outcome; this guard makes a hand-edited PASS visible.
 * @param {string} markdown the matrix
 * @param {Array<{file:string, review:object}>} reviews parsed review files
 */
export function checkMatrixBackedByEvidence(markdown, reviews) {
  const problems = [];
  const genuine = reviews.filter(({ review }) => review?.synthetic !== true);
  for (const row of parseMatrix(markdown)) {
    if (row.outcome === 'PENDING') continue;
    const backed = genuine.some(({ review }) =>
      (review.results ?? []).some((r) => r.id === row.id && r.outcome === row.outcome),
    );
    if (!backed)
      problems.push(
        `matrix row ${row.id} records ${row.outcome} but no review file under ${EVIDENCE_DIR} records that outcome`,
      );
  }
  return problems;
}

/** Review files committed under docs/releases/evidence (parsed; unreadable files are reported). */
export function loadCommittedReviews(dir = join(ROOT, EVIDENCE_DIR)) {
  const found = [];
  const walk = (current) => {
    if (!existsSync(current)) return;
    for (const name of readdirSync(current)) {
      const path = join(current, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith('.json')) {
        try {
          const review = JSON.parse(readFileSync(path, 'utf8'));
          if (review?.schema === REVIEW_SCHEMA) found.push({ file: path, review });
        } catch {
          // Not a review file (for example the Autofill evidence); ignored.
        }
      }
    }
  };
  walk(dir);
  return found;
}

const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const requirementText = (scenario, pairings, defaults) =>
  (scenario.requiredPairings ?? defaults)
    .map((group) => group.map((id) => pairings[id]?.label ?? id).join(' or '))
    .join(' AND ');

/**
 * @param {object} options
 * @param {Array} options.scenarios
 * @param {object} [options.pairings] pairing id → { label, kind }
 * @param {Array} [options.defaultRequiredPairings]
 * @param {string} options.baseUrl base URL of the served consumer app
 * @param {object} [options.run] { fixture, source, version, sourceCommit, dirty, versions, tarballs } so a result names the exact build
 */
export function buildReviewHtml({
  scenarios,
  pairings = {},
  defaultRequiredPairings = [],
  baseUrl,
  run = {},
}) {
  const base = baseUrl.replace(/\/$/, '');
  const versions = Object.entries(run.versions ?? {})
    .map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`)
    .join('');
  const tarballs = Object.entries(run.tarballs ?? {})
    .map(
      ([k, v]) =>
        `<tr><th scope="row">${esc(k)}</th><td>${esc(v.file)}</td><td><code>${esc(v.sha256)}</code></td></tr>`,
    )
    .join('');
  const toc = scenarios
    .map(
      (s) =>
        `<li><a href="#s${s.id}">${s.id}. ${esc(s.title)}</a> — <code>${esc(s.page)}</code> <span class="state" id="t${s.id}">PENDING</span></li>`,
    )
    .join('');
  const pairingOptions = Object.entries(pairings)
    .map(([id, p]) => `<option value="${esc(id)}">${esc(p.label)}</option>`)
    .join('');
  const sections = scenarios
    .map(
      (s) => `<section id="s${s.id}" class="scenario" data-id="${s.id}" aria-labelledby="h${s.id}">
  <h2 id="h${s.id}">${s.id}. ${esc(s.title)}</h2>
  <p><a href="${esc(base + s.page)}" target="_blank" rel="noopener">Open ${esc(s.page)}</a> · control: <strong>${esc(s.control)}</strong></p>
  <p class="needs"><strong>Counts toward the release when passed with:</strong> ${esc(requirementText(s, pairings, defaultRequiredPairings))}</p>
  <h3>Keyboard</h3><p>${esc(s.keys)}</p>
  <h3>Steps</h3><ol>${s.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
  <h3>Expected focus</h3><p>${esc(s.expectedFocus)}</p>
  <h3>Expected announcement</h3><p>${esc(s.expectedAnnouncement)}</p>
  <h3>Browser requirements</h3><p>${esc(s.browsers)}</p>
  <h3>Assistive technology</h3><p>${esc(s.assistiveTechnology)}</p>
  <h3>Evidence to collect</h3><p>${esc(s.evidence)}</p>
  ${s.reviewTarget ? `<p class="target"><strong>Review target (not a confirmed defect):</strong> ${esc(s.reviewTarget)}</p>` : ''}
  <fieldset>
    <legend>Result for scenario ${s.id}</legend>
    <p><label for="o${s.id}">Outcome</label>
      <select id="o${s.id}" data-field="outcome">${OUTCOMES.map((o) => `<option>${o}</option>`).join('')}</select></p>
    <p><label for="a${s.id}">Actual announcements and focus (verbatim; required for PASS and FAIL)</label>
      <textarea id="a${s.id}" data-field="actual" rows="3"></textarea></p>
    <p><label for="e${s.id}">Evidence references (required for PASS and FAIL): an https:// URL or a repo path under ${esc(EVIDENCE_DIR)}, separated by semicolons</label>
      <input id="e${s.id}" data-field="evidence" type="text"></p>
    <p><label for="r${s.id}">Reproduction steps (required for FAIL)</label>
      <textarea id="r${s.id}" data-field="reproduction" rows="2"></textarea></p>
    <p><label for="x${s.id}">Reason it is still PENDING (optional)</label>
      <input id="x${s.id}" data-field="reason" type="text"></p>
  </fieldset>
</section>`,
    )
    .join('\n');

  const data = JSON.stringify({
    schema: REVIEW_SCHEMA,
    scenarios: scenarios.map((s) => ({
      id: s.id,
      title: s.title,
      page: s.page,
      control: s.control,
      keys: s.keys,
      expectedAnnouncement: s.expectedAnnouncement,
    })),
    pairings,
    run,
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Quartz manual assistive-technology review</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 62rem; margin: 0 auto; padding: 1rem; color: #111; background: #fff; }
  a { color: #0b4fb3; }
  .skip { position: absolute; left: -999px; } .skip:focus { left: 1rem; top: 1rem; background: #fff; padding: .5rem; z-index: 2; }
  .scenario { border-top: 2px solid #333; margin-top: 2rem; padding-top: .5rem; }
  .target { background: #fff3cd; padding: .5rem; border-radius: 4px; }
  .needs { background: #e8f0fe; padding: .5rem; border-radius: 4px; }
  .state { font-weight: 600; }
  table { border-collapse: collapse; } th, td { border: 1px solid #888; padding: .25rem .5rem; text-align: left; }
  textarea, input[type=text], select { width: 100%; max-width: 100%; box-sizing: border-box; font: inherit; }
  fieldset { border: 1px solid #555; }
  details { margin: .5rem 0; } summary { cursor: pointer; font-weight: 600; }
  #problems li { color: #8a1c1c; }
  :focus-visible { outline: 3px solid #0b4fb3; outline-offset: 2px; }
</style>
</head>
<body>
<a class="skip" href="#main">Skip to scenarios</a>
<header>
  <h1>Quartz manual assistive-technology review</h1>
  <p>This page runs no screen reader and records nothing automatically. Outcomes start as <strong>PENDING</strong>; set PASS or FAIL only after you ran the scenario with a real assistive technology, and attach evidence for either. A scenario you could not run stays PENDING. Automated axe and Playwright results are <em>not</em> a substitute and are never recorded here.</p>
  <p>Finish with <em>Download review (JSON)</em> and commit that file under <code>${esc(EVIDENCE_DIR)}</code>; the release acceptance record lists it with its sha256. <em>Copy Markdown rows</em> produces rows for <code>docs/releases/0.17-manual-a11y.md</code> in the exact column format the matrix checker reads. The evidence you reference is attested by you; the release gate checks its form, not its content.</p>
</header>
<main id="main">
<h2>Progress</h2>
<p id="progress" role="status">0 of ${scenarios.length} scenarios have an outcome.</p>
<ul id="problems" aria-label="Problems to fix before export"></ul>
<h2>How to run a pairing</h2>
<details><summary>macOS VoiceOver (Safari or Chrome)</summary>
<ol>
  <li>Turn VoiceOver on with <kbd>Cmd</kbd>+<kbd>F5</kbd>. Open VoiceOver Utility if you want to change verbosity; record the macOS version (Apple menu → About This Mac) and the VoiceOver version.</li>
  <li>Enable the Caption Panel (<kbd>VO</kbd>+<kbd>Cmd</kbd>+<kbd>F10</kbd>) to show the spoken text and screenshot it, or screen-record with audio.</li>
  <li>For Safari: Settings → Advanced → enable "Press Tab to highlight each item on a webpage" so Tab reaches buttons and links as it does for other users.</li>
  <li>Reload each page fresh before a scenario (this also exercises hydration). Move with <kbd>VO</kbd>+arrows for browse mode and the plain keyboard for the keys listed in each scenario.</li>
</ol></details>
<details><summary>NVDA or JAWS on Windows (Firefox or Chrome)</summary>
<ol>
  <li>Start NVDA (or JAWS). Record the Windows, browser and screen-reader versions (NVDA: <em>Help → About</em>).</li>
  <li>NVDA: open <em>Tools → Speech Viewer</em> and screenshot it, or use <em>Tools → Log viewer</em>. JAWS: use the Speech History (<kbd>Insert</kbd>+<kbd>Space</kbd>, <kbd>H</kbd>) or record with audio.</li>
  <li>Reload each page fresh before a scenario. Note which mode you were in (browse/virtual cursor or focus/forms mode); focus-mode changes are part of what you record.</li>
</ol></details>
<details><summary>Autofill (Firefox and Safari, genuine browser autofill)</summary>
<ol>
  <li>Use a real profile with a saved credential or address and trigger the browser's own autofill; scripted events do not count.</li>
  <li>Choose the <em>Firefox Autofill</em> or <em>Safari Autofill</em> pairing; the Browser field must name that browser.</li>
</ol></details>
<h2>Environment (record once per review)</h2>
<p><label for="env-pairing">Pairing</label><select id="env-pairing" data-env="pairing"><option value="">Choose a pairing…</option>${pairingOptions}</select></p>
<p><label for="env-os">Operating system and exact version</label><input id="env-os" type="text" data-env="os"></p>
<p><label for="env-browser">Browser name</label><input id="env-browser" type="text" data-env="browser"></p>
<p><label for="env-browser-version">Browser exact version</label><input id="env-browser-version" type="text" data-env="browserVersion"></p>
<p><label for="env-sr">Screen reader name (leave empty for Autofill)</label><input id="env-sr" type="text" data-env="screenReader"></p>
<p><label for="env-sr-version">Screen reader exact version</label><input id="env-sr-version" type="text" data-env="screenReaderVersion"></p>
<p><label for="env-operator">Operator: your GitHub login</label><input id="env-operator" type="text" data-env="operator"></p>
<p><label for="env-supersedes">Supersedes review id (only when this review deliberately replaces an earlier file; keep the earlier file)</label><input id="env-supersedes" type="text" data-env="supersedesId"></p>
<p><label for="env-supersedes-reason">Why it supersedes (required with a review id)</label><input id="env-supersedes-reason" type="text" data-env="supersedesReason"></p>
<h2>Tested build</h2>
<p>${
    run.hostedRun
      ? `Candidate from hosted validation run <a href="${esc(run.hostedRun.url)}">${esc(run.hostedRun.id)}</a>.`
      : 'No hosted validation run is recorded for these tarballs (obtain the candidate with <code>pnpm release:candidate</code>).'
  }</p>
<p>Fixture <strong>${esc(run.fixture ?? 'unknown')}</strong> · tarball source <strong>${esc(run.source ?? 'unknown')}</strong> · version <strong>${esc(run.version ?? 'unknown')}</strong> · source commit <code>${esc(run.sourceCommit ?? 'unknown')}</code> · checkout ${run.dirty === false ? 'clean' : '<strong>NOT clean or unknown (the release gate rejects the review)</strong>'} · app at <code>${esc(base)}</code></p>
<table><caption>Installed versions</caption><tbody>${versions}</tbody></table>
<table><caption>Tarballs (sha256)</caption><tbody>${tarballs}</tbody></table>
<h2>Capturing evidence</h2>
<ul>
  <li>Name files <code>row-&lt;id&gt;-&lt;browser&gt;-&lt;sr&gt;.png|mp4</code>, commit them under <code>${esc(EVIDENCE_DIR)}&lt;version&gt;/</code> and reference that path in the Evidence field.</li>
  <li>Quote what was announced, verbatim, in the Actual field; "worked" or "ok" is rejected.</li>
</ul>
<h2>Scenarios</h2>
<nav aria-label="Scenarios"><ol>${toc}</ol></nav>
${sections}
<h2>Results</h2>
<p><button type="button" id="download">Download review (JSON)</button> <button type="button" id="copy">Copy Markdown rows</button></p>
<p><label for="import">Load a previously downloaded review of this same build (JSON)</label><input id="import" type="file" accept="application/json,.json"></p>
<p id="status" role="status"></p>
</main>
<script>
(() => {
  const DATA = ${data};
  const matrixRow = ${matrixRow.toString()};
  const digests = (build) => ['core', 'primitives'].map((k) => (build.tarballs && build.tarballs[k] && build.tarballs[k].sha256) || '').join(':');
  const KEY = 'quartz-manual-review:' + (DATA.run.fixture || '') + ':' + (DATA.run.sourceCommit || '') + ':' + digests(DATA.run) + ':' + location.port;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
  const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage unavailable */ } };
  const state = read();
  const say = (m) => { document.getElementById('status').textContent = m; };
  const fields = [...document.querySelectorAll('[data-field],[data-env]')];
  const el = (id) => document.getElementById(id);
  const refresh = () => {
    let done = 0, pass = 0, fail = 0;
    const problems = [];
    for (const s of DATA.scenarios) {
      const o = el('o' + s.id).value;
      el('t' + s.id).textContent = o;
      if (o !== 'PENDING') done++;
      if (o === 'PASS') pass++;
      if (o === 'FAIL') fail++;
      if (o === 'PENDING') continue;
      if ((el('a' + s.id).value || '').trim().length < 20) problems.push('Scenario ' + s.id + ': ' + o + ' needs the verbatim observation (at least 20 characters).');
      if (!(el('e' + s.id).value || '').trim()) problems.push('Scenario ' + s.id + ': ' + o + ' needs an evidence reference.');
      if (o === 'FAIL' && (el('r' + s.id).value || '').trim().length < 20) problems.push('Scenario ' + s.id + ': FAIL needs reproduction steps.');
    }
    const pairing = DATA.pairings[el('env-pairing').value];
    if (done && !pairing) problems.push('Choose the pairing you used.');
    if (done && !(el('env-operator').value || '').trim()) problems.push('Enter your GitHub login as operator.');
    if (el('env-supersedes').value && !(el('env-supersedes-reason').value || '').trim()) problems.push('A superseding review needs a reason.');
    el('progress').textContent = done + ' of ' + DATA.scenarios.length + ' scenarios have an outcome (' + pass + ' PASS, ' + fail + ' FAIL, ' + (DATA.scenarios.length - done) + ' PENDING).';
    el('problems').innerHTML = '';
    for (const p of problems) { const li = document.createElement('li'); li.textContent = p; el('problems').appendChild(li); }
    return problems;
  };
  for (const f of fields) {
    const k = f.id; if (state[k] != null) f.value = state[k];
    f.addEventListener('input', () => { const s = read(); s[k] = f.value; write(s); refresh(); });
    f.addEventListener('change', () => { const s = read(); s[k] = f.value; write(s); refresh(); });
  }
  const identity = () => {
    const s = read();
    if (!s.reviewId) { s.reviewId = 'review-' + (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)); write(s); }
    return s.reviewId;
  };
  const collect = () => {
    const env = Object.fromEntries([...document.querySelectorAll('[data-env]')].map((e) => [e.dataset.env, e.value.trim()]));
    const supersedes = env.supersedesId ? [{ reviewId: env.supersedesId, reason: env.supersedesReason }] : undefined;
    delete env.supersedesId; delete env.supersedesReason;
    const build = {
      fixture: DATA.run.fixture, source: DATA.run.source, version: DATA.run.version,
      sourceCommit: DATA.run.sourceCommit, dirty: DATA.run.dirty,
      versions: DATA.run.versions, tarballs: DATA.run.tarballs, hostedRun: DATA.run.hostedRun,
    };
    return {
      schema: DATA.schema,
      reviewId: identity(),
      recordedAt: new Date().toISOString(),
      ...(supersedes ? { supersedes } : {}),
      environment: env,
      build,
      results: DATA.scenarios.map((s) => {
        const r = { id: s.id, outcome: el('o' + s.id).value };
        if (r.outcome !== 'PENDING') { r.actual = el('a' + s.id).value; r.evidence = el('e' + s.id).value; }
        if (r.outcome === 'FAIL') r.reproduction = el('r' + s.id).value;
        if (r.outcome === 'PENDING' && el('x' + s.id).value) r.reason = el('x' + s.id).value;
        return r;
      }),
    };
  };
  el('download').addEventListener('click', () => {
    const problems = refresh();
    const review = collect();
    const blob = new Blob([JSON.stringify(review, null, 2) + '\\n'], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'manual-review-' + (review.environment.pairing || 'unpaired') + '-' + review.reviewId + '.json'; a.click();
    say(problems.length ? 'Downloaded with ' + problems.length + ' unresolved problem(s); the release gate will reject it until they are fixed.' : 'Review downloaded. Commit it under docs/releases/evidence/.');
  });
  el('copy').addEventListener('click', async () => {
    const review = collect();
    const rows = review.results.map((r) => matrixRow(DATA.scenarios.find((s) => s.id === r.id), review.environment, r)).join('\\n');
    try { await navigator.clipboard.writeText(rows); say('Markdown rows copied (8 columns, matrix format).'); } catch { say('Clipboard unavailable; use Download review.'); }
  });
  el('import').addEventListener('change', async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      const review = JSON.parse(await file.text());
      if (review.schema !== DATA.schema) throw new Error('not a ' + DATA.schema + ' file');
      const build = review.build || {};
      if (build.sourceCommit !== DATA.run.sourceCommit) throw new Error('it was recorded against another source commit; start a new review for this build');
      if (build.version !== DATA.run.version || digests(build) !== digests(DATA.run)) throw new Error('it was recorded against different package artifacts; start a new review for this build');
      const s = read();
      s.reviewId = review.reviewId;
      for (const [k, v] of Object.entries(review.environment || {})) { const input = document.querySelector('[data-env="' + k + '"]'); if (input) { input.value = v; s[input.id] = v; } }
      const sup = (review.supersedes || [])[0];
      if (sup) { s['env-supersedes'] = sup.reviewId; s['env-supersedes-reason'] = sup.reason; el('env-supersedes').value = sup.reviewId; el('env-supersedes-reason').value = sup.reason; }
      for (const r of review.results || []) {
        const map = { o: r.outcome, a: r.actual, e: r.evidence, r: r.reproduction, x: r.reason };
        for (const [p, v] of Object.entries(map)) { const input = el(p + r.id); if (input && v != null) { input.value = v; s[p + r.id] = v; } }
      }
      write(s); refresh(); say('Review loaded. Continue it and download again; the review id is kept.');
    } catch (error) { say('Cannot load that file: ' + error.message); }
  });
  refresh();
})();
</script>
</body>
</html>
`;
}

/** Serves the review page (and nothing else) on `port`. Returns the http server. */
export function startReviewServer({
  port,
  scenarios,
  pairings = loadPairings(),
  defaultRequiredPairings = loadDefaultRequiredPairings(),
  baseUrl,
  run,
}) {
  const html = buildReviewHtml({ scenarios, pairings, defaultRequiredPairings, baseUrl, run });
  const server = createServer((req, res) => {
    if (req.url === '/' || req.url === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    } else {
      res.writeHead(404).end('not found');
    }
  });
  server.listen(port);
  return server;
}

function validateFiles(args) {
  const scenarios = loadScenarios();
  const pairings = loadPairings();
  const rest = args.slice(args.indexOf('--validate') + 1);
  const files = rest.filter((a, i) => !a.startsWith('--') && !rest[i - 1]?.startsWith('--'));
  const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const version = value('--version');
  const artifacts = value('--artifacts');
  const manifest = artifacts ? verifyManifestFiles(resolve(artifacts)) : undefined;
  if (!files.length) throw new Error('--validate needs at least one review file');
  let bad = 0;
  for (const file of files) {
    const review = JSON.parse(readFileSync(file, 'utf8'));
    const problems = validateReview(review, {
      scenarios,
      pairings,
      version: version ?? manifest?.version ?? review.build?.version,
      manifest,
      exists: (path) => existsSync(join(ROOT, path)),
    });
    if (problems.length) {
      bad++;
      console.error(`✗ ${file}\n  ${problems.join('\n  ')}`);
    } else
      console.log(
        `✓ ${file} is well-formed${manifest ? ' and bound to these artifacts' : ' (form only; pass --artifacts DIR to check the tarball hashes)'}; the release gate decides coverage`,
      );
  }
  if (bad) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const scenarios = loadScenarios();
  if (args.includes('--check')) {
    const matrix = readFileSync(MATRIX_FILE, 'utf8');
    const problems = [
      ...checkAgainstMatrix(scenarios, matrix),
      ...checkPairings(scenarios, loadPairings(), loadDefaultRequiredPairings()),
      ...checkMatrixBackedByEvidence(matrix, loadCommittedReviews()),
    ];
    if (problems.length) {
      console.error('✗ manual review check failed:\n  ' + problems.join('\n  '));
      process.exit(1);
    }
    console.log(
      `✓ ${scenarios.length} manual review scenarios match docs/releases/0.17-manual-a11y.md; no matrix outcome lacks a review file`,
    );
  }
  if (args.includes('--validate')) {
    try {
      validateFiles(args);
    } catch (error) {
      console.error(`✗ ${error.message}`);
      process.exit(1);
    }
  }
  if (args.includes('--markdown')) {
    const review = JSON.parse(readFileSync(args[args.indexOf('--markdown') + 1], 'utf8'));
    for (const r of review.results)
      console.log(
        matrixRow(
          scenarios.find((s) => s.id === r.id),
          review.environment,
          r,
        ),
      );
  }
  const out = args[args.indexOf('--html') + 1];
  if (args.includes('--html') && out) {
    const base = args.includes('--base')
      ? args[args.indexOf('--base') + 1]
      : 'http://localhost:4300';
    writeFileSync(
      out,
      buildReviewHtml({
        scenarios,
        pairings: loadPairings(),
        defaultRequiredPairings: loadDefaultRequiredPairings(),
        baseUrl: base,
      }),
    );
    console.log(`✓ wrote ${out}`);
  }
}
