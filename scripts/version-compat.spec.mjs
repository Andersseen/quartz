import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  GENERATED_TS,
  VERSIONS_PAGE,
  buildRecord,
  checkContent,
  diffSurface,
  identifiersOf,
  renderTs,
  renderVersionsPage,
} from './version-compat.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * A disposable copy of what checkContent reads: the documentation content, the site constant and
 * the API records are copied (so a test can change them); the package manifests are linked.
 */
const roots = [];
function sandbox() {
  const root = mkdtempSync(join(tmpdir(), 'quartz-version-compat-'));
  roots.push(root);
  cpSync(join(ROOT, 'src/content/docs'), join(root, 'src/content/docs'), { recursive: true });
  mkdirSync(join(root, 'src/app/site'), { recursive: true });
  cpSync(join(ROOT, 'src/app/site/site-config.ts'), join(root, 'src/app/site/site-config.ts'));
  cpSync(join(ROOT, 'docs/api'), join(root, 'docs/api'), { recursive: true });
  symlinkSync(join(ROOT, 'packages'), join(root, 'packages'), 'dir');
  return root;
}
const edit = (root, file, change) =>
  writeFileSync(join(root, file), change(readFileSync(join(root, file), 'utf8')));

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('version-compat: the repository', () => {
  const record = buildRecord(ROOT);

  it('keeps the published declarations available', () => {
    expect(record.published).toBe('0.19.0');
    // The additions since the published 0.19.0 (milestone 0.40).
    expect(
      record.candidateOnly.map((item) => item.export + (item.member ? `.${item.member}` : '')),
    ).toEqual([
      'DEFAULT_MENU_TRIGGERS',
      'MenuService.observePanels',
      'MenuService.setRootExclusions',
      'MenuTriggerDirective.hideDelay',
      'MenuTriggerDirective.onClick',
      'MenuTriggerDirective.onFocusIn',
      'MenuTriggerDirective.onFocusOut',
      'MenuTriggerDirective.onPointerDown',
      'MenuTriggerDirective.onPointerEnter',
      'MenuTriggerDirective.onPointerLeave',
      'MenuTriggerDirective.openWithoutFocus',
      'MenuTriggerDirective.showDelay',
      'MenuTriggerDirective.triggers',
      'MenuTriggerMode',
      'MenuTriggers',
      'PopoverTriggerDirective.hideDelay',
      'PopoverTriggerDirective.onClick',
      'PopoverTriggerDirective.showDelay',
    ]);
    expect(record.removed).toEqual([]);
  });

  it('has committed generated files that match the record', () => {
    expect(readFileSync(join(ROOT, GENERATED_TS), 'utf8')).toBe(renderTs(record));
    expect(readFileSync(join(ROOT, VERSIONS_PAGE), 'utf8')).toBe(renderVersionsPage(record));
  });

  it('has labelled every page that shows candidate-only API or a behaviour difference', () => {
    expect(checkContent(ROOT, record)).toEqual([]);
  });

  it('maps selectors to the declaration they belong to', () => {
    const ids = identifiersOf([
      { export: 'ComboboxStatusDirective', selector: '[qzComboboxStatus]' },
    ]);
    expect([...ids.get('qzComboboxStatus')]).toEqual(['ComboboxStatusDirective']);
  });
});

describe('version-compat: diffSurface', () => {
  it('reports new exports, members, inputs and defaults, and removed exports', () => {
    const baseline = {
      exports: {
        A: { kind: 'class', members: { x: {} }, angular: { inputs: { a: {} } } },
        Gone: { kind: 'function' },
        OPTS: { kind: 'const' },
      },
      defaults: { OPTS: { a: 1 } },
    };
    const current = {
      exports: {
        A: { kind: 'class', members: { x: {}, y: {} }, angular: { inputs: { a: {}, b: {} } } },
        B: { kind: 'directive', angular: { selector: '[qzB]' } },
        OPTS: { kind: 'const' },
      },
      defaults: { OPTS: { a: 1, label: 'x' } },
    };
    expect(diffSurface(baseline, current)).toEqual({
      added: [
        { name: 'A', kind: 'class', members: ['b', 'y'] },
        { name: 'B', kind: 'directive', selector: '[qzB]' },
        { name: 'OPTS', kind: 'const', members: ['label'] },
      ],
      removed: ['Gone'],
    });
  });
});

describe('version-compat: content guards fail closed', () => {
  const record = buildRecord(ROOT);
  const candidateLabel = record.labels.candidateOnly;
  const behaviourLabel = record.labels.behaviourDiffers;

  it('rejects candidate-only API shown without the candidate label', () => {
    const root = sandbox();
    const pages = {
      ...record.pages,
      'primitives/checkbox': { candidateOnly: ['ExampleDirective'], behaviour: [] },
    };
    expect(checkContent(root, { ...record, pages }).join('\n')).toMatch(
      /primitives\/checkbox\.md: shows candidate-only .*ExampleDirective/,
    );
  });

  it('rejects a documented behaviour difference without the behaviour label', () => {
    const root = sandbox();
    edit(root, 'src/content/docs/primitives/menu.md', (t) => t.replaceAll(behaviourLabel, ''));
    expect(checkContent(root, record).join('\n')).toMatch(
      /primitives\/menu\.md: behaviour differs \(menu-trigger-press, menu-trigger-arrow-open, menu-trigger-escape\)/,
    );
  });

  it('rejects a behaviour label on a page with no recorded difference (stale label)', () => {
    const root = sandbox();
    edit(root, 'src/content/docs/primitives/checkbox.md', (t) => `${t}\n> **${behaviourLabel}**\n`);
    expect(checkContent(root, record).join('\n')).toMatch(
      /primitives\/checkbox\.md: carries "Differs in the published/,
    );
  });

  it('rejects an install command for an unpublished version without the candidate label', () => {
    const root = sandbox();
    edit(
      root,
      'src/content/docs/primitives/checkbox.md',
      (t) => `${t}\n\`\`\`bash\nnpm install @quartz-headless/primitives@0.21.0\n\`\`\`\n`,
    );
    expect(checkContent(root, record).join('\n')).toMatch(
      /primitives\/checkbox\.md: install command names unpublished 0\.21\.0/,
    );
  });

  it('rejects deep imports but allows the Forms entry point', () => {
    const root = sandbox();
    edit(
      root,
      'src/content/docs/primitives/select.md',
      (t) =>
        `${t}\n\`\`\`ts\nimport { X } from '@quartz-headless/primitives/src/select';\nimport { QUARTZ_FORMS } from '@quartz-headless/primitives/forms';\n\`\`\`\n`,
    );
    const problems = checkContent(root, record);
    expect(problems).toEqual([
      'src/content/docs/primitives/select.md: unsupported deep import @quartz-headless/primitives/src/select',
    ]);
  });

  it('rejects a site constant that disagrees with the published version', () => {
    const root = sandbox();
    edit(root, 'src/app/site/site-config.ts', (t) =>
      t.replace(/LATEST_NPM_VERSION = '[^']+'/, "LATEST_NPM_VERSION = '0.18.0'"),
    );
    expect(checkContent(root, record)).toContain(
      'site-config LATEST_NPM_VERSION is 0.18.0, version-context says 0.19.0',
    );
  });

  it('rejects a behaviour difference that names a page which does not exist', () => {
    const root = sandbox();
    edit(root, 'docs/api/version-context.json', (t) => {
      const context = JSON.parse(t);
      context.behaviourChanges[0].pages.push('primitives/no-such-page');
      return JSON.stringify(context);
    });
    expect(checkContent(root, record).join('\n')).toMatch(
      /names a missing page primitives\/no-such-page/,
    );
  });
});
