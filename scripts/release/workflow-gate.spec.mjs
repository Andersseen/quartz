import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The optimized pipeline (0.21 / PR #56) skips the deep consumer matrix on ordinary pushes. These
 * checks keep that optimization from ever becoming a way to publish without it: a skipped
 * dependency leaves `publish` skipped, never run.
 */
const workflow = readFileSync(
  resolve(import.meta.dirname, '../../.github/workflows/deploy.yml'),
  'utf8',
);

/** The text of one top-level job (`  name:` at two-space indent) up to the next job. */
const job = (name) => {
  const match = workflow.match(
    new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  [a-z0-9-]+:\\n|(?![\\s\\S]))`, 'm'),
  );
  if (!match) throw new Error(`job ${name} not found`);
  return match[1];
};
const needs = (name) => {
  const block = job(name).match(/^    needs:(.*(?:\n {6}- .+)*)/m);
  return block ? [...block[1].matchAll(/[a-z][a-z0-9-]*/g)].map((m) => m[0]) : [];
};

describe('immutable source selection', () => {
  it('every checkout after the source job uses its single resolved SHA', () => {
    const rest = workflow.slice(workflow.indexOf('\n  quality:'));
    const checkouts = rest.match(/uses: actions\/checkout@/g);
    expect(rest.match(/ref: \$\{\{ needs\.source\.outputs\.sha \}\}/g)).toHaveLength(
      checkouts.length,
    );
    expect(rest).not.toContain('inputs.source_ref');
  });

  it('every job that checks out depends on the source job directly', () => {
    for (const name of [
      'quality',
      'unit-tests',
      'package',
      'consumer-smoke',
      'consumer-matrix',
      'cli-consumer',
      'e2e-shard',
      'deploy',
      'dispatch-release',
      'release-acceptance',
      'publish',
      'release',
    ])
      expect(needs(name), name).toContain('source');
  });

  it('the eligibility policy sees the publish flag and the dispatch ref', () => {
    expect(job('source')).toContain('PUBLISH: ${{ inputs.publish }}');
    expect(job('source')).toContain('WORKFLOW_REF: ${{ github.ref }}');
    expect(job('source')).toContain('fetch-depth: 0');
  });

  it('packs with an exact Node version', () => {
    expect(job('package')).toMatch(/node-version: \d+\.\d+\.\d+\n/);
  });
});

describe('npm Trusted Publishing verification', () => {
  it('uses the same protected environment and runs only on an explicit main dispatch', () => {
    const verify = job('verify-npm-oidc');
    expect(verify).toMatch(/^    environment:\n      name: npm-release$/m);
    expect(verify).toMatch(/^      id-token: write$/m);
    expect(verify).toContain("github.event_name == 'workflow_dispatch'");
    expect(verify).toContain("github.ref == 'refs/heads/main'");
    expect(verify).toContain('inputs.verify_npm_oidc == true');
    expect(verify).not.toMatch(
      /^ +(?:uses: actions\/checkout|node .*release\.mjs publish|contents: write)/m,
    );
  });

  it('skips source resolution and the E2E aggregate on a verification dispatch', () => {
    for (const name of ['source', 'e2e-tests']) {
      const condition = job(name).match(/^    if: (.+)$/m)?.[1] ?? '';
      expect(condition, name).toContain("github.event_name != 'workflow_dispatch'");
      expect(condition, name).toContain('inputs.verify_npm_oidc != true');
    }
    expect(needs('publish')).toContain('source');
    expect(needs('release')).toContain('publish');
  });
});

describe('release workflow gate', () => {
  it('publishes only after every mandatory quality and consumer job', () => {
    expect(needs('publish')).toEqual(
      expect.arrayContaining([
        'quality',
        'package',
        'unit-tests',
        'e2e-tests',
        'consumer-smoke',
        'consumer-matrix',
        'cli-consumer',
        'release-acceptance',
      ]),
    );
  });

  it('publish cannot run when a dependency is skipped or failed', () => {
    const condition = job('publish').match(/^    if: (.+)$/m)?.[1] ?? '';
    expect(condition).toContain("github.event_name == 'workflow_dispatch'");
    expect(condition).toContain('inputs.publish == true');
    expect(condition).not.toMatch(/always\(\)|!cancelled\(\)|failure\(\)|skipped/);
  });

  it('the deep consumer jobs run on every manual dispatch, which is the only way to publish', () => {
    for (const name of ['consumer-matrix', 'cli-consumer']) {
      const condition = job(name).match(/^    if: (.+)$/m)?.[1] ?? '';
      expect(condition, name).toContain("github.event_name == 'workflow_dispatch'");
    }
  });

  it('the E2E aggregate fails unless every shard succeeded', () => {
    expect(job('e2e-tests')).toContain('test "$RESULT" = "success"');
  });

  it('the release job is gated like publish', () => {
    expect(needs('release')).toEqual(expect.arrayContaining(['package', 'publish']));
  });

  it('release-acceptance waits for every required job and judges their results itself', () => {
    expect(needs('release-acceptance')).toEqual(
      expect.arrayContaining([
        'quality',
        'package',
        'unit-tests',
        'e2e-tests',
        'consumer-smoke',
        'consumer-matrix',
        'cli-consumer',
      ]),
    );
    const body = job('release-acceptance');
    expect(body).toContain('NEEDS_JSON: ${{ toJSON(needs) }}');
    expect(body).toContain('--mode pre-approval');
    // Advisory (exit 0) only when the dispatch does not publish.
    expect(body).toMatch(/if \[ "\$PUBLISH" = "true" \]; then set --; else set -- --advisory; fi/);
    expect(body).not.toContain('secrets.');
  });
});

/**
 * 0.24: human authorization comes from the protected `npm-release` environment, never from a
 * tracked file, and it is re-checked inside the publish job before npm is touched.
 */
describe('publication approval gate', () => {
  const publish = job('publish');
  const stepIndex = (text) => publish.indexOf(text);

  it('publish deploys to the protected npm-release environment', () => {
    expect(publish).toMatch(/^    environment:\n      name: npm-release$/m);
    expect(publish).toMatch(/actions: read/);
  });

  it('publish-mode preflight runs before the registry and the publish step, and is required by it', () => {
    const preflight = stepIndex('node scripts/release/preflight.mjs --mode publish');
    expect(preflight).toBeGreaterThan(-1);
    expect(preflight).toBeLessThan(stepIndex('release.mjs plan'));
    expect(preflight).toBeLessThan(stepIndex('node scripts/release/release.mjs publish'));
    expect(publish).toContain('--preflight "$RUNNER_TEMP/release-preflight.json"');
    expect(publish).toContain('--out "$RUNNER_TEMP/release-preflight.json"');
    expect(publish).toContain('--run-id "${{ github.run_id }}"');
    expect(publish).not.toMatch(/--advisory/);
  });

  it('uses npm Trusted Publishing only in the protected publish and verification jobs', () => {
    expect(publish).toMatch(/^      id-token: write\b/m);
    expect(workflow.match(/id-token: write/g)).toHaveLength(2);
    expect(workflow).not.toMatch(/\b(?:NPM_TOKEN|NODE_AUTH_TOKEN)\b/);
    expect(publish).toMatch(/actions\/setup-node@[0-9a-f]{40} # v7\./);
    expect(publish).toContain('node-version: 24');
    expect(publish).toContain('package-manager-cache: false');
    expect(publish).toContain("registry-url: 'https://registry.npmjs.org'");
    const cliCheck = stepIndex('Require an OIDC-capable npm');
    expect(cliCheck).toBeGreaterThan(-1);
    expect(cliCheck).toBeLessThan(stepIndex('node scripts/release/release.mjs publish'));
    expect(publish).toContain('--provenance');
  });
});

/**
 * 0.24 regression: the weekly run of 2026-11-23 failed because repository Vitest was executed on the
 * Node 20.19.0 consumer runtime. Repository tooling must stay on the repository Node; the consumer
 * gets its Node explicitly.
 */
describe('consumer matrix toolchain boundary', () => {
  const matrix = job('consumer-matrix');
  const at = (text) => {
    const i = matrix.indexOf(text);
    expect(i, text).toBeGreaterThan(-1);
    return i;
  };

  it('keeps Node 20.19.0, 24 and 22 cells for their fixtures', () => {
    expect(matrix).toContain("- { fixture: angular-21.2-min, node: '20.19.0' }");
    expect(matrix).toContain("- { fixture: angular-21.2, node: '24' }");
    expect(matrix).toContain("- { fixture: angular-22, node: '22' }");
  });

  it('generates fixtures on the repository Node before switching to the consumer Node', () => {
    expect(at('pnpm consumer:fixtures')).toBeLessThan(at('name: Setup Node (consumer toolchain)'));
  });

  it('runs no repository tooling while the consumer Node is active', () => {
    const consumerWindow = matrix.slice(
      at('name: Setup Node (consumer toolchain)'),
      at('name: Setup Node (restore repository toolchain)'),
    );
    expect(consumerWindow).not.toMatch(/\bpnpm\b|vitest|\bvite\b|playwright|scripts\//);
    expect(consumerWindow).toContain('QUARTZ_CONSUMER_NODE=$(command -v node)');
    const restore = matrix.slice(at('name: Setup Node (restore repository toolchain)'));
    expect(restore).toMatch(/node-version: 22\b/);
  });

  it('the harness gets the consumer Node, its expected version and the verified fixtures', () => {
    const harness = matrix.slice(at('pnpm verify:consumer:runtime'));
    expect(at('pnpm verify:consumer:runtime')).toBeGreaterThan(
      at('name: Setup Node (restore repository toolchain)'),
    );
    expect(harness).toContain('--consumer-node "$QUARTZ_CONSUMER_NODE"');
    expect(harness).toContain('--expect-consumer-node ${{ matrix.node }}');
    expect(harness).toContain('--playground-fixtures "$QUARTZ_PLAYGROUND_FIXTURES"');
  });

  it('a failed cell fails the job (no retries, no continue-on-error)', () => {
    expect(matrix).toContain('fail-fast: false');
    expect(matrix).not.toMatch(/continue-on-error|retry/i);
  });
});

describe('workflow supply chain', () => {
  it('pins every external Action to a full commit SHA with its release in a comment', () => {
    for (const file of ['deploy.yml', 'release-stability.yml']) {
      const source = readFileSync(
        resolve(import.meta.dirname, '../../.github/workflows', file),
        'utf8',
      );
      const references = source.match(/uses: .+/g) ?? [];
      expect(references.length).toBeGreaterThan(0);
      for (const reference of references)
        expect(reference).toMatch(/^uses: [\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
    }
  });
});

/**
 * `playwright install --with-deps` downloads system packages from the Ubuntu mirror; a slow mirror
 * used up the WebKit shard's whole 30 minute budget on main (2026-12-03). Browser jobs run in the
 * official image instead, which must match the locked Playwright version.
 */
describe('browser toolchain', () => {
  const { version } = createRequire(import.meta.url)('@playwright/test/package.json');
  const sources = ['deploy.yml', 'release-stability.yml'].map((file) =>
    readFileSync(resolve(import.meta.dirname, '../../.github/workflows', file), 'utf8'),
  );

  it('every browser job uses the digest-pinned image of the locked Playwright version', () => {
    const images = sources.flatMap((source) => source.match(/^      image: .+$/gm) ?? []);
    // consumer-smoke, consumer-matrix, cli-consumer, adoption (0.33), e2e-shard, release-stability.
    expect(images).toHaveLength(6);
    expect(new Set(images).size).toBe(1);
    expect(images[0]).toMatch(
      new RegExp(
        `mcr\\.microsoft\\.com/playwright:v${version.replaceAll('.', '\\.')}-noble@sha256:[0-9a-f]{64}$`,
      ),
    );
  });

  it('no job installs browsers or system packages at run time', () => {
    for (const source of sources) expect(source).not.toMatch(/run: .*playwright install/);
  });
});

describe('automatic release dispatch', () => {
  const dispatch = job('dispatch-release');

  it('only queues from a successful push to main, after regular validation and deployment', () => {
    expect(dispatch).toContain("github.event_name == 'push'");
    expect(dispatch).toContain("github.ref == 'refs/heads/main'");
    expect(needs('dispatch-release')).toEqual(
      expect.arrayContaining(['source', 'quality', 'unit-tests', 'package', 'consumer-smoke', 'adoption', 'e2e-tests', 'deploy']),
    );
    expect(dispatch).not.toContain('always()');
  });

  it('dispatches the existing guarded workflow without npm credentials or deployment privileges', () => {
    expect(dispatch).toContain('actions: write');
    expect(dispatch).toContain('gh workflow run deploy.yml');
    expect(dispatch).toContain('source_ref="$SOURCE_SHA"');
    expect(dispatch).toContain('publish=true');
    expect(dispatch).toContain('confirm_version="$VERSION"');
    expect(dispatch).not.toMatch(/id-token: write|environment:|npm publish|contents: write/);
  });
});
