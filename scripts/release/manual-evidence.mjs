/**
 * Manual review evidence (0.28) — pure, fail-closed validation of human-recorded review results.
 *
 * A review is one JSON file exported by the review page (`scripts/consumer/manual-review.mjs`) after a
 * person ran scenarios with a real assistive technology (or a genuine browser autofill) and committed
 * under `docs/releases/evidence/`. The acceptance record lists the review files and their sha256; this
 * module decides whether they are enough for a release candidate.
 *
 * What this module can and cannot establish:
 *  - It checks FORM and CONSISTENCY: schema, the environment that was used, the build that was tested
 *    (version, source commit, installed versions, tarball hashes — compared with the verified
 *    publication manifest, 0.32), that PASS carries verbatim
 *    observations and evidence references, that FAIL carries an observation and reproduction steps,
 *    that no row is observed twice without an explicit supersession, and that every required scenario
 *    has a PASS for every required pairing.
 *  - It does NOT prove that an announcement was really spoken, nor that a referenced recording or
 *    screenshot was independently inspected. The tester attests to that; the maintainer's approval of the
 *    protected `npm-release` deployment remains the human authorization (see acceptance.mjs).
 *  - Automation never creates a review and never turns PENDING into PASS or FAIL.
 */
import { createHash } from 'node:crypto';
import { reviewedPaths, REVIEW_FIXTURES } from './review-identity.mjs';

export const REVIEW_SCHEMA = 'quartz-manual-review/1';
export const OUTCOMES = ['PENDING', 'PASS', 'FAIL'];
/** Evidence is recorded in review files from this release on; earlier candidates keep the Markdown matrix. */
export const REVIEW_EVIDENCE_FROM = '0.17.0';
export const EVIDENCE_DIR = 'docs/releases/evidence/';

const SHA = /^[0-9a-f]{40}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REVIEW_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{7,63}$/;
const PLACEHOLDER = /^(n\/?a|none|tbd|todo|-+|\.{2,}|pending|unknown|later|see above)$/i;
const MIN_TEXT = 20;

export const sha256Hex = (text) => createHash('sha256').update(text).digest('hex');

const isText = (value, min = 1) =>
  typeof value === 'string' && value.trim().length >= min && !PLACEHOLDER.test(value.trim());

/** Split an evidence field into references; each is an `https://` URL or a repo path under docs/releases/evidence/. */
export function evidenceReferences(value) {
  return String(value ?? '')
    .split(/[;\n]/)
    .map((token) => token.trim())
    .filter(Boolean);
}

function referenceProblems(value, exists) {
  const refs = evidenceReferences(value);
  if (!refs.length) return ['no evidence reference'];
  const problems = [];
  for (const ref of refs) {
    if (PLACEHOLDER.test(ref)) problems.push(`evidence "${ref}" is a placeholder`);
    else if (/^https:\/\/[^\s]+$/.test(ref)) continue;
    else if (ref.startsWith(EVIDENCE_DIR) && !ref.includes('..') && /^[\w./-]+$/.test(ref)) {
      if (exists && !exists(ref))
        problems.push(`evidence file ${ref} does not exist in the repository`);
    } else
      problems.push(`evidence "${ref}" must be an https:// URL or a path under ${EVIDENCE_DIR}`);
  }
  return problems;
}

/**
 * Validate ONE parsed review.
 * @param {object} review
 * @param {object} ctx { scenarios, pairings, version, manifest?, git?, headCommit?, exists?, allowSynthetic? }
 *   With `manifest` (the verified release manifest) the review must be bound to exactly those tarballs.
 *   The release gate always passes it; without it (`--validate`) only the form is checked.
 * @returns {string[]} problems (empty = well-formed)
 */
export function validateReview(review, ctx) {
  const p = [];
  if (!review || typeof review !== 'object' || Array.isArray(review))
    return ['review is not an object'];
  if (review.schema !== REVIEW_SCHEMA) p.push(`schema must be "${REVIEW_SCHEMA}"`);
  if (!REVIEW_ID.test(review.reviewId ?? ''))
    p.push('reviewId must be 8-64 characters [A-Za-z0-9._-]');
  if (Number.isNaN(Date.parse(review.recordedAt ?? '')))
    p.push('recordedAt must be an ISO date-time');
  if (review.synthetic === true && !ctx.allowSynthetic)
    p.push('review is flagged synthetic (test fixtures are never release evidence)');

  const env = review.environment ?? {};
  const pairing = ctx.pairings?.[env.pairing];
  if (!pairing) p.push(`environment.pairing "${env.pairing}" is not a known pairing`);
  if (!LOGIN.test(env.operator ?? '')) p.push('environment.operator must be a GitHub login');
  for (const key of ['os', 'browser', 'browserVersion'])
    if (!isText(env[key])) p.push(`environment.${key} is required`);
  if (pairing?.kind === 'screen-reader') {
    if (!isText(env.screenReader)) p.push('environment.screenReader is required');
    if (!isText(env.screenReaderVersion)) p.push('environment.screenReaderVersion is required');
  }
  if (
    pairing?.kind === 'autofill-engine' &&
    isText(env.browser) &&
    !new RegExp(env.pairing, 'i').test(env.browser)
  )
    p.push(`environment.browser "${env.browser}" is not ${env.pairing}`);

  const build = review.build ?? {};
  if (build.version !== ctx.version)
    p.push(`build.version is "${build.version}", the candidate is ${ctx.version}`);
  for (const pkg of ['@quartz-headless/core', '@quartz-headless/primitives'])
    if (build.versions?.[pkg] !== ctx.version)
      p.push(
        `build.versions["${pkg}"] is "${build.versions?.[pkg]}", the candidate is ${ctx.version}`,
      );
  if (build.dirty !== false)
    p.push(
      'build.dirty must be false: the review was not run from a clean checkout of the source commit',
    );
  if (build.source !== 'release-artifacts')
    p.push(
      `build.source is "${build.source}": a review counts only when it ran on manifest-verified release artifacts`,
    );
  if (!REVIEW_FIXTURES.includes(build.fixture))
    p.push(`build.fixture "${build.fixture}" is not a known consumer fixture`);
  for (const key of ['core', 'primitives']) {
    const tested = build.tarballs?.[key];
    if (!SHA256.test(tested?.sha256 ?? '')) {
      p.push(`build.tarballs.${key}.sha256 must be a sha256`);
      continue;
    }
    if (!ctx.manifest) continue;
    const published = ctx.manifest.packages?.find((entry) => entry.key === key);
    if (!published)
      p.push(`the publication manifest has no ${key} package to compare the review with`);
    else {
      if (tested.sha256 !== published.sha256)
        p.push(
          `build.tarballs.${key}.sha256 ${tested.sha256} is not the publication artifact ${published.sha256}`,
        );
      if (tested.file !== published.filename)
        p.push(`build.tarballs.${key}.file "${tested.file}" is not ${published.filename}`);
    }
  }
  if (!SHA.test(build.sourceCommit ?? '')) p.push('build.sourceCommit must be a full commit SHA');
  else if (ctx.git && ctx.headCommit) {
    if (!ctx.git.isAncestor(build.sourceCommit, ctx.headCommit))
      p.push(`build.sourceCommit ${build.sourceCommit} is not an ancestor of ${ctx.headCommit}`);
    else {
      const changed = ctx.git.changedPaths(
        build.sourceCommit,
        ctx.headCommit,
        reviewedPaths(build.fixture),
      );
      if (changed.length)
        p.push(
          `package sources or the reviewed application changed after the reviewed commit (${changed.slice(0, 3).join(', ')}${changed.length > 3 ? ', …' : ''})`,
        );
    }
  }

  if (!Array.isArray(review.results) || !review.results.length)
    p.push('results must be a non-empty list');
  else {
    const known = new Set(ctx.scenarios.map((s) => s.id));
    const seen = new Set();
    for (const r of review.results) {
      const at = `row ${r?.id}`;
      if (!known.has(r?.id)) {
        p.push(`${at}: unknown scenario id`);
        continue;
      }
      if (seen.has(r.id)) p.push(`${at}: appears more than once in this review`);
      seen.add(r.id);
      if (!OUTCOMES.includes(r.outcome)) {
        p.push(`${at}: outcome must be one of ${OUTCOMES.join(', ')}`);
        continue;
      }
      if (r.outcome === 'PENDING') continue;
      if (!isText(r.actual, MIN_TEXT))
        p.push(
          `${at}: ${r.outcome} requires the verbatim observation (actual, ≥ ${MIN_TEXT} characters)`,
        );
      for (const problem of referenceProblems(r.evidence, ctx.exists)) p.push(`${at}: ${problem}`);
      if (r.outcome === 'FAIL' && !isText(r.reproduction, MIN_TEXT))
        p.push(
          `${at}: FAIL requires reproduction details (reproduction, ≥ ${MIN_TEXT} characters)`,
        );
    }
  }

  for (const s of review.supersedes ?? []) {
    if (!REVIEW_ID.test(s?.reviewId ?? '')) p.push('supersedes[].reviewId is malformed');
    if (!isText(s?.reason, MIN_TEXT))
      p.push(`supersedes ${s?.reviewId}: reason must explain the replacement`);
  }
  return p;
}

/**
 * Evaluate a set of reviews for one manual gate.
 * @param {Array<{file:string, text:string}>} files review files (raw text)
 * @param {object} ctx validateReview's ctx plus { rows:number[] } (the gate's scenario ids)
 * @returns {{problems:string[], covered:Array<{id:number, pairings:string[]}>}}
 */
export function evaluateReviews(files, ctx) {
  const problems = [];
  const reviews = [];
  for (const { file, text } of files) {
    let review;
    try {
      review = JSON.parse(text);
    } catch (error) {
      problems.push(`${file}: not valid JSON (${error.message})`);
      continue;
    }
    for (const problem of validateReview(review, ctx)) problems.push(`${file}: ${problem}`);
    reviews.push({ file, review });
  }

  const byId = new Map();
  for (const entry of reviews) {
    const id = entry.review?.reviewId;
    if (byId.has(id))
      problems.push(`${entry.file}: reviewId ${id} duplicates ${byId.get(id).file}`);
    else byId.set(id, entry);
  }

  // Supersession is explicit, same-pairing and forward in time; it never deletes the earlier file.
  const superseded = new Set();
  for (const { file, review } of reviews) {
    for (const s of review.supersedes ?? []) {
      const target = byId.get(s.reviewId);
      if (!target)
        problems.push(
          `${file}: supersedes unknown review ${s.reviewId} (keep the earlier file listed)`,
        );
      else if (target.review.environment?.pairing !== review.environment?.pairing)
        problems.push(`${file}: supersedes ${s.reviewId}, which used a different pairing`);
      else if (!(Date.parse(target.review.recordedAt) < Date.parse(review.recordedAt)))
        problems.push(`${file}: supersedes ${s.reviewId}, which is not earlier`);
      else superseded.add(s.reviewId);
    }
  }

  // One live observation per (row, pairing).
  const live = new Map();
  for (const { file, review } of reviews) {
    if (superseded.has(review.reviewId)) continue;
    for (const r of review.results ?? []) {
      if (!ctx.rows.includes(r?.id) || (r.outcome !== 'PASS' && r.outcome !== 'FAIL')) continue;
      const key = `${r.id}|${review.environment?.pairing}`;
      const prior = live.get(key);
      if (prior) {
        problems.push(
          `row ${r.id} (${review.environment?.pairing}) is observed in both ${prior.file} (${prior.outcome}) and ${file} (${r.outcome}); the later review must declare \`supersedes\` with a reason instead of overwriting`,
        );
      } else
        live.set(key, { file, outcome: r.outcome, pairing: review.environment?.pairing, id: r.id });
    }
  }
  for (const o of live.values())
    if (o.outcome === 'FAIL')
      problems.push(
        `row ${o.id} FAILED (${o.pairing}) in ${o.file} and has not been superseded by a passing review`,
      );

  // Coverage: every required row has a PASS for every required pairing group.
  const covered = [];
  for (const id of ctx.rows) {
    const scenario = ctx.scenarios.find((s) => s.id === id);
    if (!scenario) {
      problems.push(`row ${id} has no scenario definition`);
      continue;
    }
    const groups = scenario.requiredPairings ?? ctx.defaultRequiredPairings ?? [];
    const passed = [...live.values()]
      .filter((o) => o.id === id && o.outcome === 'PASS')
      .map((o) => o.pairing);
    for (const group of groups)
      if (!group.some((pairing) => passed.includes(pairing)))
        problems.push(`row ${id} has no PASS evidence for ${group.join(' or ')}`);
    covered.push({ id, pairings: passed });
  }
  return { problems, covered };
}
