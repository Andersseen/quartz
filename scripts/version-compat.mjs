#!/usr/bin/env node
/**
 * Version-aware documentation (0.33).
 *
 * The website is built from `main` (the unpublished candidate) while npm serves an older version.
 * This script derives WHAT differs from real evidence and keeps the site honest about it:
 *
 *   - candidate-only API: the published declaration baseline (docs/api/baselines/<published>/, taken
 *     from the registry tarballs) compared with the current snapshots (docs/api/snapshots/);
 *   - behaviour differences: the hand-maintained docs/api/version-context.json (the only manual input).
 *
 *   node scripts/version-compat.mjs generate   # pnpm docs:versions
 *   node scripts/version-compat.mjs check      # pnpm docs:versions:check (writes nothing)
 *
 * Outputs: src/app/site/version-compat.generated.ts (read by the site and scripts/docs-api.mjs),
 * src/content/docs/reference/versions.md and the authored partial that the installation page
 * includes (run "pnpm docs:content" after it changes). `check` also verifies the documentation content (see
 * `checkContent`). After a publication only version-context.json (and a new baseline) change.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** API snapshot id → npm entry point and doq-api output directory. */
export const ENTRY_POINTS = [
  { id: 'core', entry: '@quartz-headless/core', apiDir: 'core' },
  { id: 'primitives', entry: '@quartz-headless/primitives', apiDir: 'primitives' },
  { id: 'primitives-forms', entry: '@quartz-headless/primitives/forms', apiDir: 'forms' },
];

export const GENERATED_TS = 'src/app/site/version-compat.generated.ts';
export const VERSIONS_PAGE = 'src/content/docs/reference/versions.md';
/** Version table and install commands, included by src/authoring/docs/getting-started/installation.md. */
export const INSTALL_PARTIAL = 'src/authoring/docs/_partials/published-version.md';
const INSTALL_PAGE = 'src/content/docs/getting-started/installation.md';
const CONTENT_DIR = 'src/content/docs';

const readJson = (root, file) => JSON.parse(readFileSync(join(root, file), 'utf8'));

/** doq-api's file slug for a symbol name (QzIdGenerator → qz-id-generator). */
export function symbolSlug(name) {
  return name
    .replace(/_/g, '-')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

export function loadContext(root = ROOT) {
  const context = readJson(root, 'docs/api/version-context.json');
  if (context.schema !== 1) throw new Error('version-context.json: unsupported schema');
  return context;
}

/**
 * Members, inputs, outputs and defaults present in the candidate snapshot but absent from the
 * published baseline, plus whole exports. Removals are reported separately (they would be BREAKING
 * and the API guard already fails on them).
 */
export function diffSurface(baseline, current) {
  const added = [];
  const removed = [];
  const exportsB = baseline.exports ?? {};
  const exportsC = current.exports ?? {};
  for (const [name, decl] of Object.entries(exportsC)) {
    const before = exportsB[name];
    if (!before) {
      added.push({
        name,
        kind: decl.kind,
        ...(decl.angular?.selector ? { selector: decl.angular.selector } : {}),
      });
      continue;
    }
    const members = [];
    for (const key of Object.keys(decl.members ?? {}))
      if (!(key in (before.members ?? {}))) members.push(key);
    for (const kind of ['inputs', 'outputs'])
      for (const key of Object.keys(decl.angular?.[kind] ?? {}))
        if (!(key in (before.angular?.[kind] ?? {})) && !members.includes(key)) members.push(key);
    const defaults = current.defaults?.[name];
    if (defaults && baseline.defaults?.[name])
      for (const key of Object.keys(defaults))
        if (!(key in baseline.defaults[name]) && !members.includes(key)) members.push(key);
    if (members.length) added.push({ name, kind: decl.kind, members: members.sort() });
  }
  for (const name of Object.keys(exportsB)) if (!exportsC[name]) removed.push(name);
  return { added: added.sort((a, b) => a.name.localeCompare(b.name)), removed: removed.sort() };
}

/** Words that, when a page mentions them, mean the page shows candidate-only API. */
export function identifiersOf(candidateOnly, qualifiedMembers = []) {
  const map = new Map();
  for (const item of candidateOnly) {
    const label = item.member ? `${item.export}.${item.member}` : item.export;
    const words = item.member && !qualifiedMembers.includes(label) ? [item.member] : [label];
    if (item.selector) words.push(...item.selector.replace(/[[\]]/g, '').split(','));
    for (const word of words) {
      if (!map.has(word)) map.set(word, new Set());
      map.get(word).add(label);
    }
  }
  return map;
}

function listMarkdown(root, dir = CONTENT_DIR) {
  const out = [];
  const walk = (current) => {
    for (const name of readdirSync(join(root, current)).sort()) {
      const path = join(current, name);
      if (statSync(join(root, path)).isDirectory()) walk(path);
      else if (name.endsWith('.md')) out.push(path);
    }
  };
  walk(dir);
  return out;
}

const pageId = (file) => relative(CONTENT_DIR, file).replace(/\\/g, '/').replace(/\.md$/, '');
const isApiPage = (id) => id.startsWith('reference/api/');
const VERSIONS_ID = 'reference/versions';

/** Strip frontmatter; keep code blocks (a copyable import is exactly what must be labelled). */
const body = (text) => text.replace(/^---\n[\s\S]*?\n---\n/, '');

export function buildRecord(root = ROOT) {
  const context = loadContext(root);
  const published = context.published.version;
  const baselineDir = `docs/api/baselines/${published}`;
  if (!existsSync(join(root, baselineDir)))
    throw new Error(`no declaration baseline for the published ${published} (${baselineDir})`);
  const candidateOnly = [];
  const removed = [];
  for (const entry of ENTRY_POINTS) {
    const diff = diffSurface(
      readJson(root, `${baselineDir}/${entry.id}.json`),
      readJson(root, `docs/api/snapshots/${entry.id}.json`),
    );
    removed.push(...diff.removed.map((name) => `${entry.entry}:${name}`));
    for (const item of diff.added) {
      const apiPath = `/docs/reference/api/${entry.apiDir}/${symbolSlug(item.name)}`;
      if (item.members)
        for (const member of item.members)
          candidateOnly.push({ entry: entry.entry, export: item.name, member, apiPath });
      else
        candidateOnly.push({
          entry: entry.entry,
          export: item.name,
          kind: item.kind,
          ...(item.selector ? { selector: item.selector } : {}),
          apiPath,
        });
    }
  }

  // Which documentation pages show which candidate-only API (prose and code alike).
  const words = identifiersOf(candidateOnly, context.qualifiedMembers);
  const names = [...words.keys()].map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = names.length ? new RegExp(`\\b(${names.join('|')})\\b`, 'g') : null;
  const pages = {};
  const ensure = (id) => (pages[id] ??= { candidateOnly: [], behaviour: [] });
  if (pattern && context.candidate)
    for (const file of listMarkdown(root)) {
      const id = pageId(file);
      if (isApiPage(id) || id === VERSIONS_ID) continue;
      const found = new Set();
      for (const match of body(readFileSync(join(root, file), 'utf8')).matchAll(pattern))
        for (const label of words.get(match[1])) found.add(label);
      if (found.size) ensure(id).candidateOnly.push(...[...found].sort());
    }
  for (const item of candidateOnly) {
    const id = item.apiPath.replace('/docs/', '');
    ensure(id).candidateOnly.push(item.member ? `${item.export}.${item.member}` : item.export);
  }
  for (const change of context.behaviourChanges ?? [])
    for (const id of change.pages) ensure(id).behaviour.push(change.id);

  return {
    published,
    publishedTag: context.published.tag,
    publishedAngular: context.published.angular,
    candidate: context.candidate?.version ?? null,
    candidateStatus: context.candidate?.status ?? null,
    candidateAngular: context.candidate?.angular ?? null,
    labels: context.labels,
    candidateOnly,
    removed,
    behaviourChanges: (context.behaviourChanges ?? []).map(({ pages: _pages, ...rest }) => rest),
    pages: Object.fromEntries(
      Object.keys(pages)
        .sort()
        .map((id) => [
          id,
          { candidateOnly: [...new Set(pages[id].candidateOnly)], behaviour: pages[id].behaviour },
        ]),
    ),
  };
}

export function renderTs(record) {
  return `// Generated by scripts/version-compat.mjs from docs/api/version-context.json, the published
// declaration baseline and docs/api/snapshots. Do not edit: run "pnpm docs:versions".

export interface VersionCompatItem {
  readonly entry: string;
  readonly export: string;
  readonly member?: string;
  readonly kind?: string;
  readonly selector?: string;
  readonly apiPath: string;
}

export interface VersionCompatChange {
  readonly id: string;
  readonly area: string;
  readonly published: string;
  readonly candidate: string;
}

export interface VersionCompatPage {
  readonly candidateOnly: readonly string[];
  readonly behaviour: readonly string[];
}

export interface VersionCompat {
  readonly published: string;
  readonly publishedTag: string;
  readonly publishedAngular: string;
  readonly candidate: string | null;
  readonly candidateStatus: string | null;
  readonly candidateAngular: string | null;
  readonly labels: { readonly candidateOnly: string; readonly behaviourDiffers: string };
  readonly candidateOnly: readonly VersionCompatItem[];
  readonly removed: readonly string[];
  readonly behaviourChanges: readonly VersionCompatChange[];
  readonly pages: Readonly<Record<string, VersionCompatPage>>;
}

export const VERSION_COMPAT: VersionCompat = ${JSON.stringify(record, null, 2)};
`;
}

const code = (text) => text; // version-context strings are already Markdown

/** What the unreleased version has and the published one does not; nothing to say without one. */
function renderDifferences(record, lines) {
  lines.push('', '## Only in the unreleased version', '');
  if (!record.candidateOnly.length) lines.push('None: every documented API is published.');
  else {
    lines.push(
      `Everything else in the API reference exists in the published \`${record.published}\`. These declarations do not, so code that uses them does not compile against \`${record.published}\`:`,
      '',
      '| Entry point | Declaration | Reference |',
      '| --- | --- | --- |',
    );
    for (const item of record.candidateOnly)
      lines.push(
        `| \`${item.entry}\` | \`${item.member ? `${item.export}.${item.member}` : item.export}\`${item.selector ? ` (\`${item.selector}\`)` : ''} | [${item.export}](${item.apiPath}) |`,
      );
  }
  lines.push('', '## Behaviour that differs', '');
  if (!record.behaviourChanges.length) lines.push('None recorded.');
  else {
    lines.push(
      'Declarations can be identical while behaviour differs. Pages describe the unreleased version and mark these sections.',
      '',
      `| Area | Published \`${record.published}\` | Unreleased \`${record.candidate}\` | Pages |`,
      '| --- | --- | --- | --- |',
    );
    for (const change of record.behaviourChanges) {
      const pages = Object.entries(record.pages)
        .filter(([, page]) => page.behaviour.includes(change.id))
        .map(([id]) => `[${id.split('/').pop()}](/docs/${id})`)
        .join(', ');
      lines.push(
        `| ${code(change.area)} | ${code(change.published)} | ${code(change.candidate)} | ${pages} |`,
      );
    }
  }
  lines.push(
    '',
    '## Pages that show unreleased API',
    '',
    'Each of these pages marks the relevant section; the rest of the page applies to both versions.',
    '',
  );
  const docPages = Object.entries(record.pages).filter(
    ([id, page]) => page.candidateOnly.length && !isApiPage(id),
  );
  for (const [id, page] of docPages)
    lines.push(`- [${id}](/docs/${id}): ${page.candidateOnly.map((n) => `\`${n}\``).join(', ')}`);
  if (!docPages.length) lines.push('None.');
}

export function renderVersionsPage(record) {
  const lines = [
    '---',
    '# Generated by scripts/version-compat.mjs. Do not edit: change docs/api/version-context.json and run "pnpm docs:versions".',
    'title: Versions and availability',
    record.candidate
      ? `description: 'What the published ${record.published} has, what only the unreleased ${record.candidate} has, and where their behaviour differs.'`
      : "description: 'The published version, the Angular versions it was tested on, and how to pin it.'",
    'group: Reference',
    'order: 905',
    '---',
    '',
    record.candidate
      ? `These pages describe the next version, **${record.candidate}**, which is **${record.candidateStatus}**. npm installs **${record.published}**. This page lists every difference in public declarations; behaviour differences come from the [compatibility report](https://github.com/Andersseen/quartz/blob/main/docs/releases/${record.candidate}-compatibility-report.md).`
      : `These pages describe **${record.published}**, the version that npm installs. Every documented API is in it.`,
    '',
    '| Version | Status | Angular |',
    '| --- | --- | --- |',
    `| \`${record.published}\` | Published on npm (tag \`${record.publishedTag}\`) | ${record.publishedAngular} |`,
  ];
  if (record.candidate)
    lines.push(
      `| \`${record.candidate}\` | Candidate, **not on npm** | ${record.candidateAngular} |`,
    );
  if (record.candidate) renderDifferences(record, lines);
  if (record.candidate)
    lines.push(
      '',
      '## Evaluating the candidate',
      '',
      `The candidate is not on npm, so \`npm install @quartz-headless/core@${record.candidate}\` does not work. To evaluate it, install the **verified candidate tarballs** (the exact files that would be published) instead of the registry:`,
      '',
      '```bash',
      '# in a clone of the repository, with the GitHub CLI signed in',
      'pnpm install --frozen-lockfile',
      '# <sha>: the main commit you want to evaluate; downloads and verifies its hosted, validated candidate',
      `pnpm release:candidate --commit <sha> --version ${record.candidate} --out candidate-artifacts`,
      '# in your application',
      'npm install /path/to/candidate-artifacts/quartz-headless-core-<version>.tgz /path/to/candidate-artifacts/quartz-headless-primitives-<version>.tgz',
      '```',
      '',
      'Install both tarballs together, never one next to a published package, and keep the peer checks on (no `--force`, no `--legacy-peer-deps`). A tarball install is an evaluation, not a release: it is not on npm and it can still change.',
      '',
    );
  lines.push(
    '',
    '## Using the published version',
    '',
    `${record.candidate ? `Pin \`${record.published}\` and skip the marked sections. ` : `Pin \`${record.published}\`. `}Source copied with the CLI must come from the matching release tag; see [CLI source-copy](/docs/guides/cli#which-source-you-copy).`,
    '',
  );
  return lines.join('\n');
}

/** The installation page's version-dependent part. */
export function renderInstallPartial(record) {
  const { published } = record;
  const minor = published.split('.').slice(0, 2).join('.');
  const rows = [`| \`${published}\` | Published | ${record.publishedAngular} |`];
  if (record.candidate)
    rows.push(`| \`${record.candidate}\` | Not published yet | ${record.candidateAngular} |`);
  return `## Compatibility by version

| Version | npm | Angular |
| --- | --- | --- |
${rows.join('\n')}

See [Versions and availability](/docs/reference/versions) for the differences between these docs and
the release on npm.

## Requirements (${published})

| Requirement | Version |
| --- | --- |
| Angular | see the table above; zoneless and standalone |
| \`@quartz-headless/primitives\` → \`@quartz-headless/core\` | same minor (\`${minor}.x\` with \`${minor}.x\`) |
| \`@angular/forms\` | optional, only for \`@quartz-headless/primitives/forms\` |

## npm package mode

\`\`\`bash
pnpm add @quartz-headless/core@${published} @quartz-headless/primitives@${published}
# or only the infrastructure layer:
pnpm add @quartz-headless/core@${published}
\`\`\`
`;
}

/** Pages about a specific older version: they may name it in commands and prose. */
const isMigrationPage = (id) => id.startsWith('migration/');

/**
 * Statements about the present that name the wrong version. History ("In \`0.16.0\`, …") is fine; an
 * install command, a "Published"/"Candidate" table row, "npm serves X" or an unreleased "candidate"
 * is not.
 */
export function staleVersionClaims(text, record) {
  const problems = [];
  const version = String.raw`\`?v?(\d+\.\d+\.\d+)\`?`;
  const current = [record.published, record.candidate].filter(Boolean);
  for (const match of text.matchAll(
    /(?:add|install|i)\s[^\n]*@quartz-headless\/(?:core|primitives)@[^\n]*/g,
  ))
    for (const [, v] of match[0].matchAll(
      /@quartz-headless\/(?:core|primitives)@[\^~]?(\d+\.\d+\.\d+)/g,
    ))
      if (!current.includes(v))
        problems.push(`install command names ${v}, but npm serves ${record.published}`);
  for (const [, v] of text.matchAll(
    new RegExp(String.raw`^\|\s*${version}\s*\|\s*Published\b`, 'gim'),
  ))
    if (v !== record.published)
      problems.push(`table says ${v} is published, but npm serves ${record.published}`);
  for (const [, v] of text.matchAll(
    new RegExp(
      String.raw`\b(?:npm (?:serves|latest)|for npm|npm installs|the published)\s*[(*]*${version}`,
      'gi',
    ),
  ))
    if (v !== record.published)
      problems.push(`says ${v} is on npm, but npm serves ${record.published}`);
  if (!record.candidate && /\bcandidate\b/i.test(text))
    problems.push('mentions a "candidate", but there is no unreleased version');
  return [...new Set(problems)];
}

/** The installation page is built by doq content, so it can lag behind the generated partial. */
export function checkInstallPage(root, record) {
  return readFileSync(join(root, INSTALL_PAGE), 'utf8').includes(
    renderInstallPartial(record).trim(),
  )
    ? []
    : [
        `${INSTALL_PAGE}: versions differ from version-context.json (run "pnpm docs:versions && pnpm docs:content")`,
      ];
}

/** Problems in the documentation content for this record (empty when the content is consistent). */
export function checkContent(root, record) {
  const problems = [];
  const context = loadContext(root);
  const candidateLabel = record.labels.candidateOnly;
  const behaviourLabel = record.labels.behaviourDiffers;
  // Site constant and manifests agree with the record.
  const siteConfig = readFileSync(join(root, 'src/app/site/site-config.ts'), 'utf8');
  const latest = /LATEST_NPM_VERSION = '([^']+)'/.exec(siteConfig)?.[1];
  if (latest !== record.published)
    problems.push(
      `site-config LATEST_NPM_VERSION is ${latest}, version-context says ${record.published}`,
    );
  const publishedJson = readJson(root, `docs/api/baselines/${record.published}/published.json`);
  if (publishedJson.version !== record.published)
    problems.push(`baseline published.json is for ${publishedJson.version}`);
  for (const pkg of ['core', 'primitives']) {
    const version = readJson(root, `packages/${pkg}/package.json`).version;
    const expected = record.candidate ?? record.published;
    if (version !== expected)
      problems.push(`packages/${pkg} is ${version}; version-context expects ${expected}`);
  }
  if (record.removed.length)
    problems.push(
      `published declarations missing from the candidate: ${record.removed.join(', ')}`,
    );

  const files = listMarkdown(root);
  const ids = new Set(files.map(pageId));
  for (const change of context.behaviourChanges ?? [])
    for (const id of change.pages)
      if (!ids.has(id)) problems.push(`behaviour "${change.id}" names a missing page ${id}`);
  for (const item of record.candidateOnly)
    if (!ids.has(item.apiPath.replace('/docs/', '')))
      problems.push(`no API reference page for ${item.export} (${item.apiPath})`);

  const semver = /^(\d+)\.(\d+)\.(\d+)$/;
  const newer = (a, b) => {
    const [x, y] = [semver.exec(a), semver.exec(b)];
    if (!x || !y) return false;
    for (let i = 1; i <= 3; i++)
      if (Number(x[i]) !== Number(y[i])) return Number(x[i]) > Number(y[i]);
    return false;
  };
  for (const file of files) {
    const id = pageId(file);
    if (isApiPage(id) || id === VERSIONS_ID) continue;
    const text = body(readFileSync(join(root, file), 'utf8'));
    if (!isMigrationPage(id))
      problems.push(...staleVersionClaims(text, record).map((problem) => `${file}: ${problem}`));
    const page = record.pages[id];
    const hasCandidate = text.includes(candidateLabel);
    const hasBehaviour = text.includes(behaviourLabel);
    if (page?.candidateOnly.length && !hasCandidate)
      problems.push(
        `${file}: shows candidate-only ${page.candidateOnly.join(', ')} without a "${candidateLabel}" callout`,
      );
    if (hasCandidate && !page?.candidateOnly.length && !record.candidate)
      problems.push(`${file}: carries "${candidateLabel}" but there is no candidate`);
    if (page?.behaviour.length && !hasBehaviour)
      problems.push(
        `${file}: behaviour differs (${page.behaviour.join(', ')}) without a "${behaviourLabel}" callout`,
      );
    if (hasBehaviour && !page?.behaviour.length)
      problems.push(
        `${file}: carries "${behaviourLabel}" but version-context lists no difference for ${id}`,
      );
    for (const match of text.matchAll(
      /@quartz-headless\/(?:core|primitives)@[\^~]?(\d+\.\d+\.\d+)/g,
    ))
      if (newer(match[1], record.published) && !hasCandidate)
        problems.push(
          `${file}: install command names unpublished ${match[1]} without a "${candidateLabel}" callout`,
        );
    for (const match of text.matchAll(
      /from\s+['"](@quartz-headless\/(?:core|primitives)\/[^'"]+)['"]/g,
    ))
      if (match[1] !== '@quartz-headless/primitives/forms')
        problems.push(`${file}: unsupported deep import ${match[1]}`);
  }
  return problems;
}

function main(mode) {
  const record = buildRecord(ROOT);
  const outputs = {
    [GENERATED_TS]: renderTs(record),
    [VERSIONS_PAGE]: renderVersionsPage(record),
    [INSTALL_PARTIAL]: renderInstallPartial(record),
  };
  // The versions page is itself content: recompute page mapping after it exists is unnecessary
  // (it is excluded from the scan), so one pass is deterministic.
  if (mode === 'generate') {
    for (const [file, text] of Object.entries(outputs)) writeFileSync(join(ROOT, file), text);
    console.log(
      `✓ version compat: published ${record.published}, candidate ${record.candidate ?? '—'}, ${record.candidateOnly.length} candidate-only declarations, ${record.behaviourChanges.length} behaviour differences`,
    );
  }
  const problems = [];
  if (mode === 'check') {
    for (const [file, text] of Object.entries(outputs)) {
      const current = existsSync(join(ROOT, file)) ? readFileSync(join(ROOT, file), 'utf8') : '';
      if (current !== text) problems.push(`${file} is stale: run "pnpm docs:versions"`);
    }
    problems.push(...checkInstallPage(ROOT, record));
  }
  problems.push(...checkContent(ROOT, record));
  if (problems.length) {
    console.error(`✗ version compat:\n  - ${problems.join('\n  - ')}`);
    process.exit(1);
  }
  if (mode === 'check')
    console.log('✓ version compat: generated files and documentation content agree');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2];
  if (mode !== 'generate' && mode !== 'check') {
    console.error('Usage: version-compat.mjs <generate|check>');
    process.exit(2);
  }
  main(mode);
}
