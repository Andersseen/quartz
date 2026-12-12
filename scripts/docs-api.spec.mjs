import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ENTRIES, annotatePage } from './docs-api.mjs';
import { buildRecord } from './version-compat.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const record = buildRecord(ROOT);
const [core, primitives] = ENTRIES;
const recordWithCandidateApi = {
  ...record,
  candidateOnly: [
    { entry: core.entry, export: 'QzIdGenerator' },
    { entry: primitives.entry, export: 'FormFieldDirective', member: 'showInvalid' },
  ],
};
const page = (title, extra = '') => `---\ntitle: ${title}\n${extra}---\n\nBody.\n`;
const frontmatterOf = (text) => /^---\n([\s\S]*?)\n---\n/.exec(text)[1];

describe('docs-api: availability annotations come from the version record', () => {
  it('marks a whole candidate-only declaration', () => {
    const text = annotatePage(page('QzIdGenerator'), core, recordWithCandidateApi);
    expect(frontmatterOf(text)).toMatch(/^availability: candidate$/m);
    expect(text).toContain(`**${record.labels.candidateOnly}** \`QzIdGenerator\``);
  });

  it('marks a published declaration with candidate-only members as partial and names them', () => {
    const text = annotatePage(page('FormFieldDirective'), primitives, recordWithCandidateApi);
    expect(frontmatterOf(text)).toMatch(/^availability: partial$/m);
    expect(text).toContain('`showInvalid` is not in the published');
  });

  it('marks a declaration that exists in both versions as published', () => {
    const text = annotatePage(page('DialogService'), primitives, record);
    expect(frontmatterOf(text)).toMatch(/^availability: published$/m);
    expect(text).not.toContain(record.labels.candidateOnly);
  });

  it('labels candidate-only rows of an index page and leaves the others alone', () => {
    const index = `---\ntitle: Core API reference\ncategory: index\n---\n\n| Symbol | Summary |\n| --- | --- |\n| [QzIdGenerator](/docs/reference/api/core/qz-id-generator) | Ids. |\n| [FocusTrap](/docs/reference/api/core/focus-trap) | Focus traps. |\n`;
    const text = annotatePage(index, core, recordWithCandidateApi);
    expect(frontmatterOf(text)).toMatch(/^availability: reference$/m);
    expect(text).toContain(
      `| [QzIdGenerator](/docs/reference/api/core/qz-id-generator) | **${record.labels.candidateOnly}** Ids. |`,
    );
    expect(text).toContain('| [FocusTrap](/docs/reference/api/core/focus-trap) | Focus traps. |');
  });

  it('marks QzIdGenerator as published in the committed reference', () => {
    const committed = readFileSync(
      join(ROOT, 'src/content/docs/reference/api/core/qz-id-generator.md'),
      'utf8',
    );
    expect(frontmatterOf(committed)).toMatch(/^availability: published$/m);
    expect(committed).toContain(`@quartz-headless/core@${record.published}`);
  });
});
