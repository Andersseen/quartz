import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import {
  MATRIX_FILE,
  buildReviewHtml,
  checkAgainstMatrix,
  checkMatrixBackedByEvidence,
  checkPairings,
  loadCommittedReviews,
  loadDefaultRequiredPairings,
  loadPairings,
  loadScenarios,
  matrixRow,
  parseMatrix,
} from './manual-review.mjs';
import { syntheticReview } from '../release/manual-evidence.fixtures.mjs';
import { validateReview } from '../release/manual-evidence.mjs';

const matrix = readFileSync(MATRIX_FILE, 'utf8');
const scenarios = loadScenarios();
const pairings = loadPairings();
const defaults = loadDefaultRequiredPairings();
const N = scenarios.length;

describe('manual review scenarios', () => {
  it('describe exactly the rows of the committed matrix', () => {
    expect(parseMatrix(matrix)).toHaveLength(N);
    expect(N).toBe(20);
    // Historical rows keep their stable identifiers.
    expect(scenarios.slice(0, 14).map((s) => s.id)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14,
    ]);
    expect(checkAgainstMatrix(scenarios, matrix)).toEqual([]);
  });

  it('detect drift between the scenarios and the matrix', () => {
    const drifted = scenarios.map((s) => (s.id === 3 ? { ...s, page: '/overlays' } : s));
    expect(checkAgainstMatrix(drifted, matrix)).toEqual([
      'scenario 3: page /overlays differs from matrix /forms',
    ]);
    expect(checkAgainstMatrix(scenarios.slice(1), matrix)).toEqual([
      'matrix row 1 has no scenario',
    ]);
  });

  it('require browser, assistive-technology and evidence instructions for every scenario', () => {
    const bare = scenarios.map((s) => (s.id === 5 ? { ...s, browsers: '', evidence: '' } : s));
    expect(checkAgainstMatrix(bare, matrix)).toEqual([
      'scenario 5: missing browsers',
      'scenario 5: missing evidence',
    ]);
  });

  it('a matrix outcome may exist only when a genuine review file records it (PENDING needs none)', () => {
    // The committed matrix can hold PASS/FAIL once a human recorded it, but never without a review file.
    expect(checkMatrixBackedByEvidence(matrix, loadCommittedReviews())).toEqual([]);
    const withPass = matrix.replace(/^(\| 5 .*\|\s*)PENDING(\s*\|)/m, '$1PASS$2');
    expect(withPass).not.toEqual(matrix);
    expect(checkMatrixBackedByEvidence(withPass, [])).toEqual([
      expect.stringMatching(/matrix row 5 records PASS but no review file/),
    ]);
  });

  it('a recorded human result is accepted once a review file supports it, but synthetic fixtures never count', () => {
    const withPass = matrix.replace(/^(\| 5 .*\|\s*)PENDING(\s*\|)/m, '$1PASS$2');
    const review = syntheticReview({
      version: '0.17.0',
      sourceCommit: 'a'.repeat(40),
      pairing: 'macos-voiceover',
      rows: [5],
    });
    // SYNTHETIC review: flagged, so it cannot back a matrix outcome.
    expect(
      checkMatrixBackedByEvidence(withPass, [{ file: 'synthetic.json', review }]),
    ).toHaveLength(1);
    // The same content without the synthetic flag models a real recorded review (test-only construction).
    const { synthetic: _synthetic, ...asHuman } = review;
    expect(checkMatrixBackedByEvidence(withPass, [{ file: 'x.json', review: asHuman }])).toEqual(
      [],
    );
    // A FAIL recorded in the review does not back a PASS in the matrix.
    const failing = syntheticReview({
      version: '0.17.0',
      sourceCommit: 'a'.repeat(40),
      pairing: 'macos-voiceover',
      rows: [5],
      outcome: 'FAIL',
    });
    delete failing.synthetic;
    expect(
      checkMatrixBackedByEvidence(withPass, [{ file: 'x.json', review: failing }]),
    ).toHaveLength(1);
  });

  it('every required pairing is a known pairing, and Tree requires two distinct pairings', () => {
    expect(checkPairings(scenarios, pairings, defaults)).toEqual([]);
    expect(checkPairings([{ id: 99, requiredPairings: [['nope']] }], pairings, defaults)).toEqual([
      'scenario 99: unknown pairing "nope"',
    ]);
    for (const id of [15, 16])
      expect(scenarios.find((s) => s.id === id).requiredPairings).toEqual([
        ['macos-voiceover'],
        ['windows-nvda', 'windows-jaws'],
      ]);
    expect(scenarios.find((s) => s.id === 14).requiredPairings).toEqual([['firefox'], ['safari']]);
  });

  it('the 0.27 families have manual scenarios on the installed /surface page', () => {
    const surface = scenarios.filter((s) => s.page === '/surface').map((s) => [s.id, s.title]);
    expect(surface.map(([id]) => id)).toEqual([15, 16, 17, 18, 19, 20]);
    expect(surface.map(([, t]) => t.split(' ')[0]).sort()).toEqual([
      'Drag',
      'Navbar',
      'Stepper',
      'Tree',
      'Tree',
      'Virtual',
    ]);
  });
});

describe('Markdown export is accepted by the matrix parser (0.28 format audit)', () => {
  const env = {
    pairing: 'macos-voiceover',
    browser: 'Safari',
    browserVersion: '18.2',
    screenReader: 'VoiceOver',
    screenReaderVersion: '14',
  };

  it('every exported row has 8 cells and round-trips through parseMatrix with its outcome', () => {
    for (const outcome of ['PENDING', 'PASS', 'FAIL']) {
      for (const s of scenarios) {
        const row = matrixRow(s, env, { outcome, actual: 'a | b\nc', evidence: 'x | y' });
        expect(row.split(/(?<!\\)\|/).length - 2).toBe(8);
        expect(parseMatrix(row)).toEqual([{ id: s.id, page: s.page, outcome }]);
      }
    }
  });

  it('a pipe or newline typed by the operator cannot move the outcome column', () => {
    const row = matrixRow(scenarios[0], env, {
      outcome: 'PASS',
      actual: 'heard | FAIL | twice\nand more',
      evidence: 'e',
    });
    expect(parseMatrix(row)[0].outcome).toBe('PASS');
  });

  it('exported rows can replace the matrix rows without breaking the checker', () => {
    const rows = scenarios.map((s) => matrixRow(s, env, { outcome: 'PENDING', reason: 'not run' }));
    const table = [
      '| # | e | p | s | x | a | o | v |',
      '| --- | --- | --- | --- | --- | --- | --- | --- |',
      ...rows,
    ].join('\n');
    expect(checkAgainstMatrix(scenarios, table)).toEqual([]);
  });
});

describe('review index', () => {
  const run = {
    fixture: 'angular-21.2',
    source: 'release-artifacts',
    versions: { '@quartz-headless/core': '9.9.9' },
    tarballs: { core: { file: 'core.tgz', sha256: 'a'.repeat(64) } },
  };
  const html = buildReviewHtml({
    scenarios,
    pairings,
    defaultRequiredPairings: defaults,
    baseUrl: 'http://localhost:4300/',
    run,
  });

  it('links every scenario to its page and starts every outcome as PENDING', () => {
    for (const s of scenarios) {
      expect(html).toContain(`id="s${s.id}"`);
      expect(html).toContain(`href="http://localhost:4300${s.page}"`);
    }
    expect(html).not.toMatch(/<option selected/);
    expect(html.match(/<option>PENDING<\/option>/g)).toHaveLength(N);
  });

  it('names the exact tested build and an accessible structure', () => {
    expect(html).toContain('9.9.9');
    expect(html).toContain('a'.repeat(64));
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('class="skip"');
    expect((html.match(/<h1>/g) ?? []).length).toBe(1);
    expect(html).toContain('Screen reader exact version');
    expect(html).toContain('Browser exact version');
    expect(html).toContain('macOS VoiceOver (Safari or Chrome)');
    expect(html).toContain('NVDA or JAWS on Windows');
    expect(html).toContain('Counts toward the release when passed with:');
    for (const heading of ['Browser requirements', 'Assistive technology', 'Evidence to collect'])
      expect(html.match(new RegExp(`<h3>${heading}</h3>`, 'g'))).toHaveLength(N);
  });

  it('escapes scenario text and embedded data', () => {
    const evil = [{ ...scenarios[0], title: '<img src=x onerror=alert(1)>', steps: ['</script>'] }];
    const out = buildReviewHtml({
      scenarios: evil,
      baseUrl: 'http://x',
      run: { fixture: '</script>' },
    });
    expect(out).not.toContain('<img src=x');
    expect(out.match(/<\/script>/g)).toHaveLength(1);
  });
});

describe('review page: export, validation feedback and re-import (real page script in jsdom)', () => {
  const COMMIT = 'a'.repeat(40);
  const run = {
    fixture: 'angular-21.2',
    source: 'release-artifacts',
    version: '0.17.0',
    sourceCommit: COMMIT,
    dirty: false,
    versions: { '@quartz-headless/core': '0.17.0', '@quartz-headless/primitives': '0.17.0' },
    tarballs: {
      core: { file: 'core.tgz', sha256: 'c'.repeat(64) },
      primitives: { file: 'primitives.tgz', sha256: 'd'.repeat(64) },
    },
  };
  const html = buildReviewHtml({
    scenarios,
    pairings,
    defaultRequiredPairings: defaults,
    baseUrl: 'http://localhost:4300',
    run,
  });
  const ctx = {
    scenarios,
    pairings,
    version: '0.17.0',
    exists: () => true,
    git: { isAncestor: () => true, changedPaths: () => [] },
    headCommit: COMMIT,
  };

  function open() {
    const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'http://localhost:4300/' });
    const { window } = dom;
    const downloads = [];
    window.URL.createObjectURL = (blob) => {
      downloads.push(blob);
      return 'blob:synthetic';
    };
    window.HTMLAnchorElement.prototype.click = () => {};
    const $ = (id) => window.document.getElementById(id);
    const type = (id, value) => {
      $(id).value = value;
      $(id).dispatchEvent(new window.Event('input', { bubbles: true }));
    };
    const fillEnvironment = () => {
      type('env-pairing', 'macos-voiceover');
      type('env-os', 'macOS 15.2 (SYNTHETIC)');
      type('env-browser', 'Safari');
      type('env-browser-version', '18.2 (SYNTHETIC)');
      type('env-sr', 'VoiceOver');
      type('env-sr-version', '15 (SYNTHETIC)');
      type('env-operator', 'synthetic-operator');
    };
    // jsdom's Blob has no text(); read it the way a browser tool would, with FileReader.
    const readBlob = (blob) =>
      new Promise((resolve, reject) => {
        const reader = new window.FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
      });
    const exported = async () => {
      $('download').click();
      return JSON.parse(await readBlob(downloads.at(-1)));
    };
    return { window, $, type, fillEnvironment, exported, downloads };
  }

  it('a fresh page exports every scenario as PENDING and the review validates as well-formed', async () => {
    const page = open();
    page.fillEnvironment();
    const review = await page.exported();
    expect(review.schema).toBe('quartz-manual-review/1');
    expect(review.results).toHaveLength(N);
    expect(review.results.every((r) => r.outcome === 'PENDING')).toBe(true);
    expect(review.build).toMatchObject({ version: '0.17.0', sourceCommit: COMMIT, dirty: false });
    expect(validateReview(review, ctx)).toEqual([]);
  });

  it('PASS typed by a person is exported with its observation and evidence and validates', async () => {
    const page = open();
    page.fillEnvironment();
    page.type('o5', 'PASS');
    page.type('a5', 'SYNTHETIC: combobox, one polite status "1 city available" after the pause');
    page.type('e5', 'docs/releases/evidence/SYNTHETIC/row-5.png');
    const review = await page.exported();
    expect(review.results.find((r) => r.id === 5)).toEqual({
      id: 5,
      outcome: 'PASS',
      actual: 'SYNTHETIC: combobox, one polite status "1 city available" after the pause',
      evidence: 'docs/releases/evidence/SYNTHETIC/row-5.png',
    });
    expect(validateReview(review, ctx)).toEqual([]);
    expect(page.$('progress').textContent).toMatch(
      /^1 of 20 scenarios have an outcome \(1 PASS, 0 FAIL, 19 PENDING\)/,
    );
  });

  it('an incomplete PASS is flagged on the page and rejected by the validator', async () => {
    const page = open();
    page.fillEnvironment();
    page.type('o5', 'PASS');
    page.type('a5', 'ok');
    const messages = [...page.window.document.querySelectorAll('#problems li')].map(
      (li) => li.textContent,
    );
    expect(messages).toContain(
      'Scenario 5: PASS needs the verbatim observation (at least 20 characters).',
    );
    expect(messages).toContain('Scenario 5: PASS needs an evidence reference.');
    const review = await page.exported();
    expect(validateReview(review, ctx).join()).toMatch(
      /row 5: PASS requires the verbatim observation/,
    );
  });

  it('FAIL needs reproduction details and carries them into the review', async () => {
    const page = open();
    page.fillEnvironment();
    page.type('o17', 'FAIL');
    page.type('a17', 'SYNTHETIC: trigger announced as a menu button');
    page.type('e17', 'https://example.com/clip.mp4');
    expect(
      [...page.window.document.querySelectorAll('#problems li')].map((l) => l.textContent),
    ).toContain('Scenario 17: FAIL needs reproduction steps.');
    page.type('r17', 'Narrow to 390px, Tab to Menu, listen to the role words');
    const review = await page.exported();
    expect(review.results.find((r) => r.id === 17).reproduction).toMatch(/Narrow to 390px/);
    expect(validateReview(review, ctx)).toEqual([]);
  });

  it('keeps the same review id across downloads and can re-import a review of the same build', async () => {
    const first = open();
    first.fillEnvironment();
    first.type('o1', 'PASS');
    first.type('a1', 'SYNTHETIC: dialog named Pick a fruit, focus stays inside');
    first.type('e1', 'docs/releases/evidence/SYNTHETIC/row-1.png');
    const a = await first.exported();
    const b = await first.exported();
    expect(b.reviewId).toBe(a.reviewId);

    const second = open();
    const input = second.$('import');
    Object.defineProperty(input, 'files', { value: [{ text: async () => JSON.stringify(a) }] });
    input.dispatchEvent(new second.window.Event('change'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(second.$('status').textContent).toMatch(/Review loaded/);
    expect(second.$('o1').value).toBe('PASS');
    const again = await second.exported();
    expect(again.reviewId).toBe(a.reviewId);
    expect(again.results.find((r) => r.id === 1).actual).toBe(a.results[0].actual);
  });

  it('refuses to import a review recorded against another source commit', async () => {
    const page = open();
    const input = page.$('import');
    const other = {
      schema: 'quartz-manual-review/1',
      reviewId: 'review-other',
      build: { sourceCommit: 'b'.repeat(40) },
      results: [],
    };
    Object.defineProperty(input, 'files', { value: [{ text: async () => JSON.stringify(other) }] });
    input.dispatchEvent(new page.window.Event('change'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(page.$('status').textContent).toMatch(/another source commit/);
  });

  it.each([
    ['other tarballs', { tarballs: { ...run.tarballs, core: { sha256: 'e'.repeat(64) } } }],
    ['no recorded tarballs', { tarballs: undefined }],
    ['another version', { version: '0.16.0' }],
  ])('refuses to import a review of the same commit with %s', async (_label, over) => {
    const page = open();
    const other = {
      schema: 'quartz-manual-review/1',
      reviewId: 'review-other',
      build: { ...run, ...over },
      results: [{ id: 1, outcome: 'PASS' }],
    };
    const input = page.$('import');
    Object.defineProperty(input, 'files', { value: [{ text: async () => JSON.stringify(other) }] });
    input.dispatchEvent(new page.window.Event('change'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(page.$('status').textContent).toMatch(/different package artifacts/);
    expect(page.$('o1').value).toBe('PENDING');
  });

  it('exports a superseding review only with a reason', async () => {
    const page = open();
    page.fillEnvironment();
    page.type('env-supersedes', 'review-earlier-0001');
    expect(
      [...page.window.document.querySelectorAll('#problems li')].map((l) => l.textContent),
    ).toContain('A superseding review needs a reason.');
    page.type('env-supersedes-reason', 'Re-run on the final candidate after the Navbar fix');
    const review = await page.exported();
    expect(review.supersedes).toEqual([
      {
        reviewId: 'review-earlier-0001',
        reason: 'Re-run on the final candidate after the Navbar fix',
      },
    ]);
  });
});
