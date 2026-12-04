import { describe, expect, it } from 'vitest';
import { REVIEW_ROWS, evaluateRelease, manualGateFor } from './acceptance.mjs';
import { evaluateReviews, sha256Hex, validateReview } from './manual-evidence.mjs';
import {
  asFile,
  scenarioDefinitions,
  syntheticReview,
  syntheticReviewSet,
  SYNTHETIC_TARBALLS,
} from './manual-evidence.fixtures.mjs';

/**
 * 0.28 manual evidence rehearsal. EVERY review below is SYNTHETIC test data (flagged `synthetic: true`,
 * placeholder operator, evidence paths that do not exist). It models what a genuine human-recorded review
 * looks like so the validator's decisions are covered; it is not, and cannot be mistaken for, evidence.
 */
const VERSION = '0.17.0';
const SOURCE = 'e'.repeat(40);
const HEAD = 'f'.repeat(40);
const ROWS = REVIEW_ROWS['manual-screen-reader'];
const base = { version: VERSION, sourceCommit: SOURCE };
const ctx = (over = {}) => ({
  scenarios: scenarioDefinitions.scenarios,
  pairings: scenarioDefinitions.pairings,
  defaultRequiredPairings: scenarioDefinitions.defaultRequiredPairings,
  rows: ROWS,
  version: VERSION,
  allowSynthetic: true,
  exists: () => true,
  git: { isAncestor: () => true, changedPaths: () => [] },
  headCommit: HEAD,
  ...over,
});
const files = (...reviews) => reviews.map(asFile);
const full = () => [
  syntheticReview({ ...base, pairing: 'macos-voiceover', rows: ROWS }),
  syntheticReview({ ...base, pairing: 'windows-nvda', rows: [15, 16] }),
];
const problemsOf = (reviews, over) => evaluateReviews(files(...reviews), ctx(over)).problems;

describe('manual review evidence (synthetic fixtures)', () => {
  it('accepts a complete, well-formed human review set', () => {
    expect(problemsOf(full())).toEqual([]);
  });

  it('never accepts a synthetic review as release evidence', () => {
    const p = problemsOf(full(), { allowSynthetic: false });
    expect(p.some((x) => /flagged synthetic/.test(x))).toBe(true);
  });

  it('PENDING is the default: a review with only PENDING rows covers nothing', () => {
    const pending = syntheticReview({
      ...base,
      pairing: 'macos-voiceover',
      rows: [1],
      outcome: 'PENDING',
    });
    pending.results = ROWS.map((id) => ({ id, outcome: 'PENDING' }));
    const p = problemsOf([pending]);
    expect(p).toContain(
      'row 1 has no PASS evidence for macos-voiceover or windows-nvda or windows-jaws or ios-voiceover',
    );
    expect(p.some((x) => /row 15 has no PASS evidence for macos-voiceover/.test(x))).toBe(true);
  });

  describe('PASS and FAIL need real observations', () => {
    const one = (mutate) =>
      problemsOf([
        syntheticReview({ ...base, pairing: 'macos-voiceover', rows: [1], mutate }),
      ]).filter((x) => x.includes('row 1:') || /malformed|required/.test(x));

    it('PASS without a verbatim observation is rejected', () => {
      expect(one((r) => (r.results[0].actual = 'ok'))[0]).toMatch(
        /requires the verbatim observation/,
      );
      expect(one((r) => delete r.results[0].actual)[0]).toMatch(
        /requires the verbatim observation/,
      );
    });

    it('PASS without evidence, or with a placeholder or an unusable reference, is rejected', () => {
      expect(one((r) => delete r.results[0].evidence)[0]).toMatch(/no evidence reference/);
      expect(one((r) => (r.results[0].evidence = 'n/a'))[0]).toMatch(/placeholder/);
      expect(one((r) => (r.results[0].evidence = '/Users/me/Desktop/clip.mov'))[0]).toMatch(
        /must be an https/,
      );
      expect(
        one((r) => (r.results[0].evidence = 'docs/releases/evidence/../../secrets.png'))[0],
      ).toMatch(/must be an https/);
      expect(one((r) => (r.results[0].evidence = 'http://example.com/clip.mp4'))[0]).toMatch(
        /must be an https/,
      );
    });

    it('a referenced repository file must exist', () => {
      const p = problemsOf(full(), { exists: () => false });
      expect(p.some((x) => /does not exist in the repository/.test(x))).toBe(true);
    });

    it('accepts https URLs and several references', () => {
      const r = syntheticReview({ ...base, pairing: 'macos-voiceover', rows: [1] });
      r.results[0].evidence =
        'https://example.com/clip.mp4; docs/releases/evidence/SYNTHETIC/a.png';
      expect(validateReview(r, ctx())).toEqual([]);
    });

    it('FAIL requires an observation AND reproduction details', () => {
      const ok = syntheticReview({
        ...base,
        pairing: 'macos-voiceover',
        rows: [1],
        outcome: 'FAIL',
      });
      expect(validateReview(ok, ctx())).toEqual([]);
      const noRepro = syntheticReview({
        ...base,
        pairing: 'macos-voiceover',
        rows: [1],
        outcome: 'FAIL',
      });
      delete noRepro.results[0].reproduction;
      expect(validateReview(noRepro, ctx()).join()).toMatch(/FAIL requires reproduction details/);
      const noObservation = syntheticReview({
        ...base,
        pairing: 'macos-voiceover',
        rows: [1],
        outcome: 'FAIL',
      });
      noObservation.results[0].actual = '';
      expect(validateReview(noObservation, ctx()).join()).toMatch(
        /requires the verbatim observation/,
      );
    });

    it('an unsuperseded FAIL blocks even when other rows pass', () => {
      const failing = syntheticReview({
        ...base,
        pairing: 'macos-voiceover',
        rows: ROWS.filter((r) => r !== 5),
      });
      failing.results.push(
        syntheticReview({ ...base, pairing: 'macos-voiceover', rows: [5], outcome: 'FAIL' })
          .results[0],
      );
      const p = problemsOf([failing, full()[1]]);
      expect(p).toContain(
        'row 5 FAILED (macos-voiceover) in docs/releases/evidence/SYNTHETIC/synthetic-macos-voiceover-1.json and has not been superseded by a passing review',
      );
    });

    it('rejects unknown rows, unknown outcomes and duplicates within one review', () => {
      const r = syntheticReview({ ...base, pairing: 'macos-voiceover', rows: [1, 1] });
      expect(validateReview(r, ctx()).join()).toMatch(/row 1: appears more than once/);
      const unknown = syntheticReview({ ...base, pairing: 'macos-voiceover', rows: [99] });
      expect(validateReview(unknown, ctx()).join()).toMatch(/row 99: unknown scenario id/);
      const odd = syntheticReview({
        ...base,
        pairing: 'macos-voiceover',
        rows: [1],
        outcome: 'MAYBE',
      });
      expect(validateReview(odd, ctx()).join()).toMatch(/outcome must be one of/);
    });
  });

  describe('duplicates, conflicts and supersession', () => {
    it('detects a second observation of the same row and pairing instead of overwriting', () => {
      const first = syntheticReview({
        ...base,
        pairing: 'macos-voiceover',
        rows: ROWS,
        reviewId: 'synthetic-first-1',
      });
      const later = syntheticReview({
        ...base,
        pairing: 'macos-voiceover',
        rows: [5],
        outcome: 'FAIL',
        reviewId: 'synthetic-later-1',
        recordedAt: '2026-12-02T10:00:00.000Z',
      });
      const p = problemsOf([first, later, full()[1]]);
      expect(
        p.some((x) =>
          /row 5 \(macos-voiceover\) is observed in both .* \(PASS\) and .* \(FAIL\)/.test(x),
        ),
      ).toBe(true);
      expect(p.some((x) => /must declare `supersedes`/.test(x))).toBe(true);
    });

    it('accepts a later review only when it explicitly supersedes the earlier one, keeping both files', () => {
      const first = syntheticReview({
        ...base,
        pairing: 'macos-voiceover',
        rows: ROWS,
        reviewId: 'synthetic-first-1',
        mutate: (r) => (r.results.find((x) => x.id === 5).outcome = 'PENDING'),
      });
      const rerun = syntheticReview({
        ...base,
        pairing: 'macos-voiceover',
        rows: ROWS,
        reviewId: 'synthetic-rerun-1',
        recordedAt: '2026-12-02T10:00:00.000Z',
        mutate: (r) =>
          (r.supersedes = [
            {
              reviewId: 'synthetic-first-1',
              reason: 'Re-run on the final candidate build after the fix',
            },
          ]),
      });
      expect(problemsOf([first, rerun, full()[1]])).toEqual([]);
    });

    it('supersession needs a reason, an existing earlier review and the same pairing', () => {
      const first = syntheticReview({
        ...base,
        pairing: 'macos-voiceover',
        rows: ROWS,
        reviewId: 'synthetic-first-1',
      });
      const make = (supersedes, over = {}) =>
        syntheticReview({
          ...base,
          pairing: 'macos-voiceover',
          rows: ROWS,
          reviewId: 'synthetic-rerun-1',
          recordedAt: '2026-12-02T10:00:00.000Z',
          ...over,
          mutate: (r) => (r.supersedes = supersedes),
        });
      const nvda = full()[1];
      expect(
        problemsOf([
          first,
          make([{ reviewId: 'synthetic-first-1', reason: 'short' }]),
          nvda,
        ]).join(),
      ).toMatch(/reason must explain/);
      expect(
        problemsOf([
          first,
          make([
            {
              reviewId: 'synthetic-nowhere-1',
              reason: 'This review replaces a lost file entirely',
            },
          ]),
          nvda,
        ]).join(),
      ).toMatch(/supersedes unknown review/);
      expect(
        problemsOf([
          first,
          make(
            [
              {
                reviewId: 'synthetic-first-1',
                reason: 'Replaces the earlier run on the same build',
              },
            ],
            {
              recordedAt: '2026-11-01T10:00:00.000Z',
            },
          ),
          nvda,
        ]).join(),
      ).toMatch(/which is not earlier/);
      const other = syntheticReview({
        ...base,
        pairing: 'windows-nvda',
        rows: [15, 16],
        reviewId: 'synthetic-nvda-2',
        recordedAt: '2026-12-02T10:00:00.000Z',
        mutate: (r) =>
          (r.supersedes = [
            { reviewId: 'synthetic-first-1', reason: 'Wrong pairing replaced on purpose here' },
          ]),
      });
      expect(problemsOf([first, other, nvda]).join()).toMatch(/different pairing/);
    });

    it('rejects a duplicated reviewId', () => {
      const a = syntheticReview({
        ...base,
        pairing: 'macos-voiceover',
        rows: ROWS,
        reviewId: 'synthetic-dup-0001',
      });
      const b = syntheticReview({
        ...base,
        pairing: 'windows-nvda',
        rows: [15, 16],
        reviewId: 'synthetic-dup-0001',
      });
      const p = evaluateReviews(
        [
          { file: 'docs/releases/evidence/SYNTHETIC/a.json', text: JSON.stringify(a) },
          { file: 'docs/releases/evidence/SYNTHETIC/b.json', text: JSON.stringify(b) },
        ],
        ctx(),
      ).problems;
      expect(p.join()).toMatch(/reviewId synthetic-dup-0001 duplicates/);
    });
  });

  describe('required scenarios and pairings', () => {
    it('Tree needs both VoiceOver and a Windows screen reader', () => {
      const p = problemsOf([full()[0]]);
      expect(p).toContain('row 15 has no PASS evidence for windows-nvda or windows-jaws');
      expect(p).toContain('row 16 has no PASS evidence for windows-nvda or windows-jaws');
      expect(p.some((x) => /row 1 /.test(x))).toBe(false);
    });

    it('JAWS satisfies the Windows half of the Tree requirement', () => {
      const jaws = syntheticReview({ ...base, pairing: 'windows-jaws', rows: [15, 16] });
      jaws.environment = {
        ...jaws.environment,
        screenReader: 'JAWS',
        screenReaderVersion: '0.0 (synthetic)',
      };
      expect(problemsOf([full()[0], jaws])).toEqual([]);
    });

    it('a Windows-only review cannot satisfy the VoiceOver half of Tree', () => {
      const all = syntheticReview({ ...base, pairing: 'windows-nvda', rows: ROWS });
      expect(problemsOf([all]).join()).toMatch(/row 15 has no PASS evidence for macos-voiceover/);
    });

    it('a missing 0.28 row blocks (Navbar row 17)', () => {
      const p = problemsOf([
        syntheticReview({
          ...base,
          pairing: 'macos-voiceover',
          rows: ROWS.filter((r) => r !== 17),
        }),
        full()[1],
      ]);
      expect(p.join()).toMatch(/row 17 has no PASS evidence/);
    });

    it('Autofill needs a genuine Firefox and a genuine Safari observation', () => {
      const ctxAutofill = ctx({ rows: [14] });
      const ff = syntheticReview({ ...base, pairing: 'firefox', rows: [14] });
      expect(evaluateReviews(files(ff), ctxAutofill).problems).toEqual([
        'row 14 has no PASS evidence for safari',
      ]);
      const mislabeled = syntheticReview({ ...base, pairing: 'safari', rows: [14] });
      mislabeled.environment.browser = 'Chrome';
      expect(validateReview(mislabeled, ctxAutofill).join()).toMatch(/is not safari/);
    });

    it('a screen-reader review must name the exact browser and screen-reader versions', () => {
      const r = full()[0];
      r.environment.screenReaderVersion = '';
      r.environment.browserVersion = 'n/a';
      expect(validateReview(r, ctx()).join()).toMatch(
        /screenReaderVersion is required.*browserVersion is required|browserVersion is required.*screenReaderVersion is required/,
      );
    });
  });

  describe('binding to the release candidate', () => {
    it('rejects a review of another version or other installed versions or malformed tarball hashes', () => {
      const r = full()[0];
      r.build.version = '0.16.0';
      r.build.versions['@quartz-headless/primitives'] = '0.16.0';
      r.build.tarballs.core.sha256 = 'abc';
      const p = validateReview(r, ctx()).join('\n');
      expect(p).toMatch(/build.version is "0.16.0"/);
      expect(p).toMatch(/build.versions\["@quartz-headless\/primitives"\]/);
      expect(p).toMatch(/tarballs.core.sha256/);
    });

    it('rejects a stale review: source commit not an ancestor, or package sources changed since', () => {
      const r = full()[0];
      expect(
        validateReview(r, ctx({ git: { isAncestor: () => false, changedPaths: () => [] } })).join(),
      ).toMatch(/not an ancestor/);
      expect(
        validateReview(
          r,
          ctx({
            git: { isAncestor: () => true, changedPaths: () => ['packages/primitives/src/x.ts'] },
          }),
        ).join(),
      ).toMatch(/package sources or the reviewed application changed after the reviewed commit/);
    });
  });
});

/** The publication manifest the synthetic reviews were (pretend) run against. */
const MANIFEST = {
  version: VERSION,
  packages: Object.entries(SYNTHETIC_TARBALLS).map(([key, t]) => ({
    key,
    filename: t.file,
    sha256: t.sha256,
  })),
};

describe('release gate integration', () => {
  const set = syntheticReviewSet({
    version: VERSION,
    sourceCommit: SOURCE,
    operator: 'release-maintainer',
  });
  const record = (gates) =>
    `\`\`\`json release-acceptance\n${JSON.stringify({ schema: 1, version: VERSION, gates })}\n\`\`\``;
  const gate = (id, extra = {}) => ({
    status: 'executed',
    testedCommit: SOURCE,
    date: '2026-12-01',
    tester: 'release-maintainer',
    reviews: set.gates[id],
    ...extra,
  });
  const gates = (over = {}) => ({
    'manual-screen-reader': gate('manual-screen-reader'),
    'autofill-firefox-safari': gate('autofill-firefox-safari', { scope: ['firefox', 'safari'] }),
    ...over,
  });
  const run = (over = {}, manual = set.manual) =>
    evaluateRelease({
      mode: 'local',
      packages: { core: { version: VERSION }, primitives: { version: VERSION } },
      headCommit: HEAD,
      manifest: MANIFEST,
      recordPath: 'r.md',
      recordText: record(gates()),
      matrixText: '',
      manual,
      git: { isAncestor: () => true, changedPaths: () => [] },
      ...over,
    });
  const status = (result, id) => result.checks.find((c) => c.id === id);

  it('passes both manual gates with a complete synthetic review set', () => {
    const result = run();
    expect(status(result, 'gate:manual-screen-reader').status).toBe('PASS');
    expect(status(result, 'gate:autofill-firefox-safari').status).toBe('PASS');
  });

  it('a Markdown matrix full of PASS is not evidence for 0.17.0', () => {
    const matrix = Array.from(
      { length: 20 },
      (_, i) => `| ${i + 1} | x | \`/forms\` · c | s | e | a | PASS | e |`,
    ).join('\n');
    const result = run({
      matrixText: matrix,
      recordText: record(
        gates({
          'manual-screen-reader': {
            status: 'executed',
            testedCommit: SOURCE,
            date: '2026-12-01',
            tester: 'release-maintainer',
          },
        }),
      ),
    });
    expect(status(result, 'gate:manual-screen-reader').detail).toMatch(
      /no review files are listed/,
    );
  });

  it('a review file edited after it was listed is rejected (hash mismatch)', () => {
    const [entry] = set.gates['manual-screen-reader'];
    const tampered = {
      ...set.manual,
      files: { ...set.manual.files, [entry.file]: set.manual.files[entry.file] + ' ' },
    };
    expect(status(run({}, tampered), 'gate:manual-screen-reader').detail).toMatch(
      /does not match its recorded sha256/,
    );
  });

  it('a missing review file, a bad path and a duplicate listing are rejected', () => {
    const [entry] = set.gates['manual-screen-reader'];
    const without = { ...set.manual, files: { ...set.manual.files } };
    delete without.files[entry.file];
    expect(status(run({}, without), 'gate:manual-screen-reader').detail).toMatch(
      /missing from the repository/,
    );
    const bad = record(
      gates({
        'manual-screen-reader': gate('manual-screen-reader', {
          reviews: [{ file: '../x.json', sha256: 'a'.repeat(64) }],
        }),
      }),
    );
    expect(status(run({ recordText: bad }), 'gate:manual-screen-reader').detail).toMatch(
      /must be a .json path under docs\/releases\/evidence\//,
    );
    const twice = record(
      gates({ 'manual-screen-reader': gate('manual-screen-reader', { reviews: [entry, entry] }) }),
    );
    expect(status(run({ recordText: twice }), 'gate:manual-screen-reader').detail).toMatch(
      /listed twice/,
    );
  });

  it('the tester must be an operator of a listed review', () => {
    const other = record(
      gates({ 'manual-screen-reader': gate('manual-screen-reader', { tester: 'someone-else' }) }),
    );
    expect(status(run({ recordText: other }), 'gate:manual-screen-reader').detail).toMatch(
      /not the operator of any listed review/,
    );
  });

  it('a waiver is still maintainer-owned and version-specific, and never becomes evidence', () => {
    const waived = record(
      gates({
        'manual-screen-reader': {
          status: 'waived',
          waiver: {
            by: 'release-maintainer',
            date: '2026-12-01',
            reason: 'Waived for this candidate by the maintainer',
            version: '0.16.9',
          },
        },
      }),
    );
    expect(status(run({ recordText: waived }), 'gate:manual-screen-reader').detail).toMatch(
      /waiver is for version "0.16.9"/,
    );
  });

  it('historical candidates keep their original gate definition (0.16.1: rows 1-13 in the matrix)', () => {
    const legacy = manualGateFor('manual-screen-reader', '0.16.1');
    expect(legacy.evidence).toBe('matrix');
    expect(legacy.rows).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(manualGateFor('autofill-firefox-safari', '0.16.1').rows).toEqual([14]);
    const matrix = Array.from(
      { length: 14 },
      (_, i) => `| ${i + 1} | x | \`/forms\` · c | s | e | a | PASS | e |`,
    ).join('\n');
    const result = evaluateRelease({
      mode: 'local',
      packages: { core: { version: '0.16.1' }, primitives: { version: '0.16.1' } },
      headCommit: HEAD,
      recordPath: 'r.md',
      recordText: `\`\`\`json release-acceptance\n${JSON.stringify({
        schema: 1,
        version: '0.16.1',
        gates: {
          'manual-screen-reader': {
            status: 'executed',
            testedCommit: SOURCE,
            date: '2026-11-20',
            tester: 'release-maintainer',
          },
          'autofill-firefox-safari': {
            status: 'executed',
            scope: ['firefox', 'safari'],
            testedCommit: SOURCE,
            date: '2026-11-20',
            tester: 'release-maintainer',
          },
        },
      })}\n\`\`\``,
      matrixText: matrix,
      git: { isAncestor: () => true, changedPaths: () => [] },
    });
    expect(status(result, 'gate:manual-screen-reader').status).toBe('PASS');
    expect(manualGateFor('manual-screen-reader', '0.17.0').evidence).toBe('reviews');
    expect(manualGateFor('manual-screen-reader', '0.17.0').rows).toContain(20);
    expect(manualGateFor('manual-screen-reader', '1.0.0-rc.1').evidence).toBe('reviews');
  });

  it('hashes are computed over the exact file text', () => {
    expect(sha256Hex('a')).toBe('ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb');
  });
});
