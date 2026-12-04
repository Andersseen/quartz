/**
 * SYNTHETIC manual-review fixtures — for tests only.
 *
 * Nothing here is, or may be mistaken for, human evidence: every review is flagged `synthetic: true`
 * (the evidence validator rejects such reviews unless a test passes `allowSynthetic`), the operator is
 * a placeholder login and evidence paths point at files that do not exist. They model what a genuine
 * set of reviews would look like so the gate's decisions can be rehearsed.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { REVIEW_SCHEMA, sha256Hex } from './manual-evidence.mjs';
import { REVIEW_ROWS } from './acceptance.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const definitions = JSON.parse(
  readFileSync(join(ROOT, 'consumer/manual-review/scenarios.json'), 'utf8'),
);
export const SYNTHETIC_OPERATOR = 'synthetic-operator';

const ENVIRONMENTS = {
  'macos-voiceover': {
    os: 'macOS (synthetic)',
    browser: 'Safari',
    browserVersion: '0.0 (synthetic)',
    screenReader: 'VoiceOver',
    screenReaderVersion: '0.0 (synthetic)',
  },
  'windows-nvda': {
    os: 'Windows (synthetic)',
    browser: 'Firefox',
    browserVersion: '0.0 (synthetic)',
    screenReader: 'NVDA',
    screenReaderVersion: '0.0 (synthetic)',
  },
  'windows-jaws': {
    os: 'Windows (synthetic)',
    browser: 'Chrome',
    browserVersion: '0.0 (synthetic)',
    screenReader: 'JAWS',
    screenReaderVersion: '0.0 (synthetic)',
  },
  firefox: { os: 'macOS (synthetic)', browser: 'Firefox', browserVersion: '0.0 (synthetic)' },
  safari: { os: 'macOS (synthetic)', browser: 'Safari', browserVersion: '0.0 (synthetic)' },
};

export const SYNTHETIC_TARBALLS = {
  core: { file: 'core.tgz', sha256: 'c'.repeat(64) },
  primitives: { file: 'primitives.tgz', sha256: 'd'.repeat(64) },
};

/** The `build.tarballs` a review of exactly this release manifest records. */
export const tarballsOf = (manifest) =>
  Object.fromEntries(manifest.packages.map((p) => [p.key, { file: p.filename, sha256: p.sha256 }]));

/** One synthetic review. `rows` defaults to nothing; pass ids to mark PASS. */
export function syntheticReview({
  version,
  sourceCommit,
  pairing,
  rows,
  reviewId = `synthetic-${pairing}-1`,
  recordedAt = '2026-12-01T10:00:00.000Z',
  operator = SYNTHETIC_OPERATOR,
  outcome = 'PASS',
  tarballs = SYNTHETIC_TARBALLS,
  mutate,
}) {
  const review = {
    schema: REVIEW_SCHEMA,
    reviewId,
    recordedAt,
    synthetic: true,
    environment: { pairing, operator, ...ENVIRONMENTS[pairing] },
    build: {
      // The shape a real export has; `synthetic: true` above is what marks it as a test fixture.
      fixture: 'angular-21.2',
      source: 'release-artifacts',
      version,
      sourceCommit,
      dirty: false,
      versions: {
        '@quartz-headless/core': version,
        '@quartz-headless/primitives': version,
      },
      tarballs: structuredClone(tarballs),
    },
    results: rows.map((id) => ({
      id,
      outcome,
      actual: `SYNTHETIC verbatim observation for row ${id}`,
      evidence: `docs/releases/evidence/SYNTHETIC/row-${id}-${pairing}.png`,
      ...(outcome === 'FAIL' ? { reproduction: 'SYNTHETIC reproduction steps for this row' } : {}),
    })),
  };
  mutate?.(review);
  return review;
}

const asFile = (review) => ({
  file: `docs/releases/evidence/SYNTHETIC/${review.reviewId}.json`,
  text: `${JSON.stringify(review, null, 2)}\n`,
});

/**
 * A complete, valid synthetic evidence set for the 0.17.0-style gates:
 * VoiceOver covers every screen-reader row, NVDA adds the second Tree pairing, Firefox and Safari
 * cover Autofill.
 */
export function syntheticReviewSet({
  version,
  sourceCommit,
  operator = SYNTHETIC_OPERATOR,
  tarballs,
}) {
  const base = { version, sourceCommit, operator, tarballs };
  const reviews = {
    voiceover: syntheticReview({
      ...base,
      pairing: 'macos-voiceover',
      rows: REVIEW_ROWS['manual-screen-reader'],
    }),
    nvda: syntheticReview({ ...base, pairing: 'windows-nvda', rows: [15, 16] }),
    firefox: syntheticReview({ ...base, pairing: 'firefox', rows: [14] }),
    safari: syntheticReview({ ...base, pairing: 'safari', rows: [14] }),
  };
  const files = Object.fromEntries(Object.entries(reviews).map(([k, r]) => [k, asFile(r)]));
  const entry = (key) => ({ file: files[key].file, sha256: sha256Hex(files[key].text) });
  return {
    reviews,
    files,
    gates: {
      'manual-screen-reader': [entry('voiceover'), entry('nvda')],
      'autofill-firefox-safari': [entry('firefox'), entry('safari')],
    },
    manual: {
      scenarios: definitions.scenarios,
      pairings: definitions.pairings,
      defaultRequiredPairings: definitions.defaultRequiredPairings,
      files: Object.fromEntries(Object.values(files).map((f) => [f.file, f.text])),
      exists: () => true,
      allowSynthetic: true,
    },
  };
}

export const scenarioDefinitions = definitions;
export { asFile };
