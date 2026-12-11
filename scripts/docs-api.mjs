#!/usr/bin/env node
/**
 * Generates (or verifies) the API reference pages with `doq-api` for each public entry point, then
 * annotates them with version availability (0.33).
 *
 *   node scripts/docs-api.mjs generate   # pnpm docs:api
 *   node scripts/docs-api.mjs check      # pnpm docs:api:check (exit 1 when stale; writes nothing tracked)
 *
 * One output directory per entry point (src/content/docs/reference/api/<id>/) keeps symbol names
 * from colliding across packages (e.g. a name exported by both Core and Primitives).
 *
 * The reference is generated from `main`, which can be ahead of npm. Every symbol page therefore
 * states whether the declaration exists in the published version, and the index pages mark
 * candidate-only rows. Availability comes from scripts/version-compat.mjs (the published declaration
 * baseline compared with the snapshots), never from a hand-kept list. `check` regenerates into the
 * git-ignored `tmp/` (doq-api only writes inside the project) and compares the annotated result.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRecord } from './version-compat.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_URL = 'https://github.com/Andersseen/quartz/blob/main/{path}#L{line}';
export const ENTRIES = [
  {
    id: 'core',
    dir: 'packages/core',
    entry: '@quartz-headless/core',
    title: 'Core API reference',
    group: 'API: Core',
    order: 1000,
  },
  {
    id: 'primitives',
    dir: 'packages/primitives',
    entry: '@quartz-headless/primitives',
    title: 'Primitives API reference',
    group: 'API: Primitives',
    order: 1100,
  },
  {
    id: 'forms',
    dir: 'packages/primitives/forms',
    entry: '@quartz-headless/primitives/forms',
    title: 'Forms API reference',
    group: 'API: Forms',
    order: 1500,
  },
];
const CONTENT = 'src/content/docs';
const CHECK_ROOT = 'tmp/docs-api-check';

const ANNOTATION = '# Availability added by scripts/docs-api.mjs from scripts/version-compat.mjs.';

/** Inserts the availability note into one generated page (pure: text in, text out). */
export function annotatePage(text, entry, record) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match) return text;
  const frontmatter = match[1];
  const title = /^title: "?([^"\n]+)"?$/m.exec(frontmatter)?.[1];
  const isIndex = /^category: index$/m.test(frontmatter);
  const versions = '[Versions and availability](/docs/reference/versions)';
  const items = record.candidateOnly.filter((item) => item.entry === entry.entry);
  const label = record.labels.candidateOnly;
  let availability;
  let note;
  let rest = text.slice(match[0].length);
  if (isIndex) {
    availability = 'reference';
    const exportsOnly = items.filter((item) => !item.member).map((item) => item.export);
    const members = new Map();
    for (const item of items.filter((i) => i.member))
      members.set(item.export, [...(members.get(item.export) ?? []), item.member]);
    rest = rest.replace(/^\| \[([^\]]+)\]\(([^)]+)\) \| (.*) \|$/gm, (row, name, href, summary) => {
      if (exportsOnly.includes(name))
        return `| [${name}](${href}) | **${label}** ${summary} |`.replace(/ +\|$/, ' |');
      if (members.has(name))
        return `| [${name}](${href}) | ${summary}${summary ? ' ' : ''}_Candidate-only members: ${members
          .get(name)
          .map((m) => `\`${m}\``)
          .join(', ')}._ |`;
      return row;
    });
    note = record.candidate
      ? `> [!NOTE]\n> Generated from \`main\`, the unreleased **${record.candidate} candidate**. npm installs \`${entry.entry}@${record.published}\`. ${items.length ? `Rows marked **${label}** (or listing candidate-only members) do not exist in \`${record.published}\`.` : `Every symbol listed here also exists in \`${record.published}\`.`} Behaviour differences: ${versions}.`
      : `> [!NOTE]\n> Generated from \`main\`; every symbol listed here is in the published \`${entry.entry}@${record.published}\`.`;
  } else {
    const whole = items.find((item) => item.export === title && !item.member);
    const members = items.filter((item) => item.export === title && item.member);
    if (whole) {
      availability = 'candidate';
      note = `> [!IMPORTANT]\n> **${label}** \`${title}\` is not in the published \`${entry.entry}@${record.published}\`; code that uses it does not compile against \`${record.published}\`. See ${versions}.`;
    } else if (members.length) {
      availability = 'partial';
      note = `> [!IMPORTANT]\n> **${label}** ${members.map((m) => `\`${m.member}\``).join(', ')} ${members.length === 1 ? 'is' : 'are'} not in the published \`${entry.entry}@${record.published}\`. The rest of \`${title}\` is published. See ${versions}.`;
    } else {
      availability = 'published';
      note = record.candidate
        ? `> [!NOTE]\n> Available in the published \`${entry.entry}@${record.published}\` and in the unreleased \`${record.candidate}\` candidate this page is generated from. Behaviour differences between them: ${versions}.`
        : `> [!NOTE]\n> Available in the published \`${entry.entry}@${record.published}\`.`;
    }
  }
  return `---\n${frontmatter}\n${ANNOTATION}\navailability: ${availability}\n---\n\n${note}\n${rest.startsWith('\n') ? '' : '\n'}${rest}`;
}

export function annotateDir(dir, entry, record) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.md'))) {
    const file = join(dir, name);
    const text = readFileSync(file, 'utf8');
    if (text.includes(ANNOTATION)) continue;
    writeFileSync(file, annotatePage(text, entry, record));
  }
}

function doqApi(entry, contentDir, out) {
  const args = [
    'exec',
    'doq-api',
    'generate',
    '--project',
    `${entry.dir}/tsconfig.lib.json`,
    '--entry',
    `${entry.dir}/src/public-api.ts`,
    '--content-dir',
    contentDir,
    '--out',
    out,
    '--group',
    entry.group,
    '--title',
    entry.title,
    '--order-start',
    String(entry.order),
    '--source-url',
    SOURCE_URL,
  ];
  console.log(`→ doq-api generate ${entry.id} → ${out}`);
  const result = spawnSync('pnpm', args, { stdio: 'inherit', cwd: ROOT });
  return result.status === 0;
}

function main(mode) {
  const record = buildRecord(ROOT);
  let failed = false;
  if (mode === 'generate') {
    for (const entry of ENTRIES) {
      const out = `${CONTENT}/reference/api/${entry.id}`;
      if (!doqApi(entry, CONTENT, out)) failed = true;
      else annotateDir(join(ROOT, out), entry, record);
    }
    process.exit(failed ? 1 : 0);
  }
  const scratch = join(ROOT, CHECK_ROOT);
  rmSync(scratch, { recursive: true, force: true });
  mkdirSync(join(scratch, 'docs'), { recursive: true });
  try {
    for (const entry of ENTRIES) {
      const out = `${CHECK_ROOT}/docs/reference/api/${entry.id}`;
      if (!doqApi(entry, `${CHECK_ROOT}/docs`, out)) {
        failed = true;
        continue;
      }
      annotateDir(join(ROOT, out), entry, record);
      const committed = join(ROOT, CONTENT, 'reference/api', entry.id);
      const expected = readdirSync(join(ROOT, out)).sort();
      const actual = existsSync(committed) ? readdirSync(committed).sort() : [];
      const stale = [
        ...expected.filter((n) => !actual.includes(n)).map((n) => `missing ${n}`),
        ...actual.filter((n) => !expected.includes(n)).map((n) => `extra ${n}`),
        ...expected
          .filter((n) => actual.includes(n))
          .filter(
            (n) =>
              readFileSync(join(ROOT, out, n), 'utf8') !== readFileSync(join(committed, n), 'utf8'),
          )
          .map((n) => `changed ${n}`),
      ];
      if (stale.length) {
        failed = true;
        console.error(
          `✗ ${entry.id}: API reference is stale (run "pnpm docs:api"):\n  ${stale.slice(0, 20).join('\n  ')}`,
        );
      } else console.log(`✓ ${entry.id}: ${expected.length} annotated pages up to date`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2];
  if (mode !== 'generate' && mode !== 'check') {
    console.error('Usage: docs-api.mjs <generate|check>');
    process.exit(2);
  }
  main(mode);
}
