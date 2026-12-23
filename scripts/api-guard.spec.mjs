import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  compareSurface,
  formatChanges,
  checkApiSurface,
  canonicalizeUnionTypeText,
  describeExports,
} = require('./api-guard.js');

const directive = () => ({
  kind: 'class',
  angular: {
    type: 'directive',
    selector: '[qzThing]',
    exportAs: null,
    inputs: { size: 'number' },
    outputs: { opened: 'opened' },
  },
  members: { open: '() => void' },
});

describe('API compatibility guard', () => {
  const base = { exports: { Thing: directive() }, defaults: { DEFAULT_THING: { delay: 100 } } };
  const changed = (fn) => {
    const next = structuredClone(base);
    fn(next);
    return compareSurface(base, next);
  };

  it('is silent for identical surfaces', () =>
    expect(compareSurface(base, structuredClone(base))).toEqual([]));

  it.each([
    [
      'selector change',
      (n) => (n.exports.Thing.angular.selector = '[qzOther]'),
      'exports.Thing.angular.selector',
    ],
    [
      'input removed',
      (n) => delete n.exports.Thing.angular.inputs.size,
      'exports.Thing.angular.inputs.size',
    ],
    [
      'input type changed',
      (n) => (n.exports.Thing.angular.inputs.size = 'string'),
      'exports.Thing.angular.inputs.size',
    ],
    [
      'input alias changed',
      (n) => {
        delete n.exports.Thing.angular.inputs.size;
        n.exports.Thing.angular.inputs.controlSize = 'number';
      },
      'exports.Thing.angular.inputs.size',
    ],
    [
      'output removed',
      (n) => delete n.exports.Thing.angular.outputs.opened,
      'exports.Thing.angular.outputs.opened',
    ],
    [
      'method signature changed',
      (n) => (n.exports.Thing.members.open = '(force: boolean) => void'),
      'exports.Thing.members.open',
    ],
    ['export removed', (n) => delete n.exports.Thing, 'exports.Thing'],
    [
      'documented default changed',
      (n) => (n.defaults.DEFAULT_THING.delay = 200),
      'defaults.DEFAULT_THING.delay',
    ],
  ])('flags %s as breaking', (_label, mutate, at) => {
    expect(changed(mutate).some((c) => c.severity === 'breaking' && c.at === at)).toBe(true);
  });

  it('classifies an added input as additive and still reports it', () => {
    expect(changed((n) => (n.exports.Thing.angular.inputs.extra = 'boolean'))).toEqual([
      expect.objectContaining({
        severity: 'additive',
        change: 'added',
        at: 'exports.Thing.angular.inputs.extra',
      }),
    ]);
  });

  it('renders a readable report', () => {
    const text = formatChanges(
      'core',
      changed((n) => (n.exports.Thing.angular.selector = '[qzOther]')),
    );
    expect(text).toContain('BREAKING');
    expect(text).toContain('was: [qzThing]');
    expect(text).toContain('now: [qzOther]');
  });

  it.each([
    ['"ready" | "busy"', '"busy" | "ready"'],
    ['string | null | undefined', 'undefined | string | null'],
    ['ReadonlyArray<"a" | "b"> | null', 'null | ReadonlyArray<"b" | "a">'],
    ['{ state: "ready" | "busy"; value: number }', '{ state: "busy" | "ready"; value: number }'],
  ])('canonicalizes equivalent union types: %s and %s', (left, right) => {
    expect(canonicalizeUnionTypeText(left)).toBe(canonicalizeUnionTypeText(right));
  });

  it.each([
    ['"ready" | "busy"', '"ready"'],
    ['"ready" | "busy"', '"ready" | "busy" | "disabled"'],
  ])('keeps a real union change detectable: %s -> %s', (before, after) => {
    expect(
      compareSurface(
        { type: canonicalizeUnionTypeText(before) },
        { type: canonicalizeUnionTypeText(after) },
      ),
    ).toEqual([expect.objectContaining({ severity: 'breaking', at: 'type', change: 'changed' })]);
  });

  it('preserves overload order and tuple order while canonicalizing their union members', () => {
    expect(canonicalizeUnionTypeText('readonly ["a" | "b", number]')).toBe(
      canonicalizeUnionTypeText('readonly ["b" | "a", number]'),
    );
    expect(
      compareSurface(
        { signatures: ['(value: string): string', '(value: number): number'] },
        { signatures: ['(value: number): number', '(value: string): string'] },
      ),
    ).toHaveLength(1);
    expect(canonicalizeUnionTypeText('readonly [string, number]')).not.toBe(
      canonicalizeUnionTypeText('readonly [number, string]'),
    );
  });

  it('canonicalizes unions from representative TypeScript declarations', () => {
    const dir = mkdtempSync(join(tmpdir(), 'api-union-declarations-'));
    const file = join(dir, 'public.d.ts');
    writeFileSync(
      file,
      [
        `export interface PublicTypes {`,
        `  stateA: 'ready' | 'busy';`,
        `  stateB: 'busy' | 'ready';`,
        `  nestedA: ReadonlyArray<'a' | 'b'> | null;`,
        `  nestedB: null | ReadonlyArray<'b' | 'a'>;`,
        `  nullableA: string | null | undefined;`,
        `  nullableB: undefined | null | string;`,
        `}`,
      ].join('\n'),
    );
    const members = describeExports(file).PublicTypes.members;
    expect(members.stateA).toBe(members.stateB);
    expect(members.nestedA).toBe(members.nestedB);
    expect(members.nullableA).toBe(members.nullableB);
  });

  it('detects required metadata changes and protects function signatures and overload order', () => {
    expect(
      compareSurface(
        { inputs: { value: 'value: number, value, true' } },
        { inputs: { value: 'value: number, value, false' } },
      ),
    ).toContainEqual(
      expect.objectContaining({ severity: 'breaking', at: 'inputs.value', change: 'changed' }),
    );
    const before = { exports: { find: { kind: 'function', signatures: ['(id: string): Item'] } } };
    const changed = structuredClone(before);
    changed.exports.find.signatures[0] = '(id: number): Item';
    expect(compareSurface(before, changed)).toContainEqual(
      expect.objectContaining({ severity: 'breaking', at: 'exports.find.signatures' }),
    );
    const overloads = {
      exports: {
        parse: { kind: 'function', signatures: ['(text: string): string', '(n: number): number'] },
      },
    };
    const reversed = structuredClone(overloads);
    reversed.exports.parse.signatures.reverse();
    expect(compareSurface(overloads, reversed)).toContainEqual(
      expect.objectContaining({ severity: 'breaking', at: 'exports.parse.signatures' }),
    );
  });

  const built = existsSync(
    join(process.cwd(), 'packages/core/dist/types/quartz-headless-core.d.ts'),
  );
  it.skipIf(!built)('fails against a tampered baseline directory and names the change', () => {
    const dir = mkdtempSync(join(tmpdir(), 'api-baseline-'));
    cpSync(join(process.cwd(), 'docs/api/snapshots'), dir, { recursive: true });
    const file = join(dir, 'core.json');
    const snap = JSON.parse(readFileSync(file, 'utf8'));
    delete snap.exports.OverlayService.members.create;
    writeFileSync(file, JSON.stringify(snap));
    expect(() => checkApiSurface({ baselineDir: dir })).toThrow(
      /ADDITIVE[\s\S]*OverlayService\.members\.create/,
    );
  });
});

/**
 * Every release up to 0.20.0 was built without `strict`, so its declarations dropped `null` and
 * `undefined`. 0.21.0 restores them (approved by the maintainer). A change only counts as such when
 * removing `null` / `undefined` from the new type gives back exactly the published one.
 */
function restoresNullability({ change, before, after }) {
  if (change !== 'changed' || typeof before !== 'string' || typeof after !== 'string') return false;
  const bare = (type) =>
    type.replace(/\b(null|undefined) \| | \| (null|undefined)\b/g, '').replace(/[()]/g, '');
  return before !== after && !/\b(null|undefined)\b/.test(before) && bare(after) === bare(before);
}

describe('restored null types against the PUBLISHED 0.20.0 packages (0.21.0)', () => {
  const root = join(import.meta.dirname, '..');
  const read = (dir, name) => JSON.parse(readFileSync(join(root, dir, `${name}.json`), 'utf8'));
  const changes = (name) =>
    compareSurface(read('docs/api/baselines/0.20.0', name), read('docs/api/snapshots', name));

  it.each([
    ['core', 13],
    ['primitives', 106],
    ['primitives-forms', 0],
  ])('%s differs only in the %i reviewed members', (name, reviewed) => {
    const list = changes(name);
    expect(list.filter((c) => !restoresNullability(c))).toEqual([]);
    expect(list).toHaveLength(reviewed);
  });

  it('does not accept other type changes as a restored null', () => {
    const change = (before, after) => restoresNullability({ change: 'changed', before, after });
    expect(change('Signal<Date>', 'Signal<Date | null>')).toBe(true);
    expect(change('Signal<Date>', 'Signal<null | string>')).toBe(false);
    expect(change('Signal<Date | null>', 'Signal<Date>')).toBe(false);
    expect(restoresNullability({ change: 'removed', before: 'Signal<Date>' })).toBe(false);
  });
});

describe('compatibility with the PUBLISHED 0.19.0 packages (0.40)', () => {
  // docs/api/baselines/0.19.0 is the surface of the tarballs actually on npm.
  const root = join(import.meta.dirname, '..');
  const read = (dir, name) => JSON.parse(readFileSync(join(root, dir, `${name}.json`), 'utf8'));
  const names = ['core', 'primitives', 'primitives-forms'];
  const changes = Object.fromEntries(
    names.map((name) => [
      name,
      compareSurface(read('docs/api/baselines/0.19.0', name), read('docs/api/snapshots', name)),
    ]),
  );

  it('has no BREAKING change against the published packages except the restored null types', () => {
    for (const name of names)
      expect(
        changes[name].filter((c) => c.severity === 'breaking' && !restoresNullability(c)),
        name,
      ).toEqual([]);
  });

  it('lists exactly the reviewed 0.40 ADDITIVE changes (any new one needs a compatibility entry)', () => {
    const added = Object.entries(changes).flatMap(([name, list]) =>
      list.filter((c) => !restoresNullability(c)).map((c) => `${name}:${c.at}`),
    );
    expect(added.sort()).toEqual(
      [
        'primitives:exports.MenuService.members.observePanels',
        'primitives:exports.MenuService.members.setRootExclusions',
        'primitives:exports.MenuTriggerDirective.angular.inputs.hideDelay',
        'primitives:exports.MenuTriggerDirective.angular.inputs.showDelay',
        'primitives:exports.MenuTriggerDirective.angular.inputs.triggers',
        'primitives:exports.MenuTriggerDirective.members.hideDelay',
        'primitives:exports.MenuTriggerDirective.members.onClick',
        'primitives:exports.MenuTriggerDirective.members.onFocusIn',
        'primitives:exports.MenuTriggerDirective.members.onFocusOut',
        'primitives:exports.MenuTriggerDirective.members.onPointerDown',
        'primitives:exports.MenuTriggerDirective.members.onPointerEnter',
        'primitives:exports.MenuTriggerDirective.members.onPointerLeave',
        'primitives:exports.MenuTriggerDirective.members.openWithoutFocus',
        'primitives:exports.MenuTriggerDirective.members.showDelay',
        'primitives:exports.MenuTriggerDirective.members.triggers',
        'primitives:exports.PopoverTriggerDirective.angular.inputs.hideDelay',
        'primitives:exports.PopoverTriggerDirective.angular.inputs.showDelay',
        'primitives:exports.PopoverTriggerDirective.members.hideDelay',
        'primitives:exports.PopoverTriggerDirective.members.onClick',
        'primitives:exports.PopoverTriggerDirective.members.showDelay',
        'primitives:exports.DEFAULT_MENU_TRIGGERS',
        'primitives:exports.MenuTriggerMode',
        'primitives:exports.MenuTriggers',
        'primitives:defaults.DEFAULT_MENU_TRIGGERS',
      ].sort(),
    );
  });
});

describe('compatibility with the PUBLISHED 0.16.0 packages (0.28)', () => {
  // docs/api/baselines/0.16.0 is the surface of the tarballs actually on npm (integrity-checked by
  // scripts/release/published-baseline.mjs), not an earlier committed snapshot of this repository.
  const root = join(import.meta.dirname, '..');
  const read = (dir, name) => JSON.parse(readFileSync(join(root, dir, `${name}.json`), 'utf8'));
  const names = ['core', 'primitives', 'primitives-forms'];
  const changes = Object.fromEntries(
    names.map((name) => [
      name,
      compareSurface(read('docs/api/baselines/0.16.0', name), read('docs/api/snapshots', name)),
    ]),
  );

  it('has no BREAKING change against the published packages except the restored null types', () => {
    for (const name of names)
      expect(
        changes[name].filter((c) => c.severity === 'breaking' && !restoresNullability(c)),
        name,
      ).toEqual([]);
  });

  it('lists exactly the reviewed ADDITIVE changes (any new one needs a compatibility entry)', () => {
    const added = Object.entries(changes).flatMap(([name, list]) =>
      list.filter((c) => !restoresNullability(c)).map((c) => `${name}:${c.at}`),
    );
    expect(added.sort()).toEqual(
      [
        'core:exports.QzIdGenerator',
        'primitives:exports.MenuService.members.observePanels',
        'primitives:exports.MenuService.members.setRootExclusions',
        'primitives:exports.MenuTriggerDirective.angular.inputs.hideDelay',
        'primitives:exports.MenuTriggerDirective.angular.inputs.showDelay',
        'primitives:exports.MenuTriggerDirective.angular.inputs.triggers',
        'primitives:exports.MenuTriggerDirective.members.hideDelay',
        'primitives:exports.MenuTriggerDirective.members.onClick',
        'primitives:exports.MenuTriggerDirective.members.onFocusIn',
        'primitives:exports.MenuTriggerDirective.members.onFocusOut',
        'primitives:exports.MenuTriggerDirective.members.onPointerDown',
        'primitives:exports.MenuTriggerDirective.members.onPointerEnter',
        'primitives:exports.MenuTriggerDirective.members.onPointerLeave',
        'primitives:exports.MenuTriggerDirective.members.openWithoutFocus',
        'primitives:exports.MenuTriggerDirective.members.showDelay',
        'primitives:exports.MenuTriggerDirective.members.triggers',
        'primitives:exports.PopoverTriggerDirective.angular.inputs.hideDelay',
        'primitives:exports.PopoverTriggerDirective.angular.inputs.showDelay',
        'primitives:exports.PopoverTriggerDirective.members.hideDelay',
        'primitives:exports.PopoverTriggerDirective.members.onClick',
        'primitives:exports.PopoverTriggerDirective.members.showDelay',
        'primitives:exports.DEFAULT_MENU_TRIGGERS',
        'primitives:exports.MenuTriggerMode',
        'primitives:exports.MenuTriggers',
        'primitives:defaults.DEFAULT_MENU_TRIGGERS',
        'primitives:exports.ComboboxAnchorDirective',
        'primitives:exports.ComboboxDirective.angular.inputs.overlayAnchor',
        'primitives:exports.ComboboxDirective.members.overlayAnchor',
        'primitives:exports.ComboboxDirective.members.setAnchorElement',
        'primitives:exports.MenuService.members.adoptParent',
        'primitives:exports.MenuService.members.interactionEpoch',
        'primitives:exports.SelectDirective.members.releaseListboxElement',
        'primitives:exports.ComboboxDirective.angular.inputs.virtualSelection',
        'primitives:exports.ComboboxDirective.members.activateVirtualOption',
        'primitives:exports.ComboboxDirective.members.virtualDisabled',
        'primitives:exports.ComboboxDirective.members.virtualItems',
        'primitives:exports.ComboboxDirective.members.virtualPosition',
        'primitives:exports.ComboboxDirective.members.virtualSelection',
        'primitives:exports.ComboboxOptionDirective.angular.inputs.qzComboboxVirtualKey',
        'primitives:exports.ComboboxOptionDirective.members.qzComboboxVirtualKey',
        'primitives:exports.SelectDirective.angular.inputs.virtualSelection',
        'primitives:exports.SelectDirective.members.activateVirtualOption',
        'primitives:exports.SelectDirective.members.virtualDisabled',
        'primitives:exports.SelectDirective.members.virtualItems',
        'primitives:exports.SelectDirective.members.virtualPosition',
        'primitives:exports.SelectDirective.members.virtualSelection',
        'primitives:exports.SelectOptionDirective.angular.inputs.qzSelectVirtualKey',
        'primitives:exports.SelectOptionDirective.members.qzSelectVirtualKey',
        'primitives:exports.ToastService.members.queue',
        'primitives:exports.ToastService.members.setCapacity',
        'primitives:exports.ToastCapacity',
        'primitives:exports.ToastQueueEntry',
        'core:exports.CollectionStore.members.replaceItems',
        'core:exports.uniqueVirtualOptions',
        'core:exports.VirtualSelection',
        'core:exports.VirtualSelectionConfig',
        'core:exports.VirtualSelectionOption',
        'core:exports.OverlayConfig.members.axisOffset',
        'core:exports.OverlayConfig.members.collisionPadding',
        'core:exports.OverlayConfig.members.dismissExclusions',
        'core:exports.OverlayConfig.members.fallbackPlacements',
        'core:exports.OverlayConfig.members.portalContainer',
        'core:exports.OverlayConfig.members.scrollPolicy',
        'core:exports.OverlayConfig.members.shift',
        'core:exports.OverlayOptions',
        'core:exports.OverlayPositionOptions',
        'core:exports.OverlayService.members.createWithElement',
        'core:exports.OverlayTriggerDirective.angular.inputs.overlayOptions',
        'core:exports.OverlayTriggerDirective.members.overlayOptions',
        'core:exports.getOverlayScrollTargets',
        'primitives:exports.ComboboxDirective.angular.inputs.overlayOptions',
        'primitives:exports.ComboboxDirective.members.overlayOptions',
        'primitives:exports.MenuItemDirective.angular.inputs.submenuOverlayOptions',
        'primitives:exports.MenuItemDirective.members.submenuOverlayOptions',
        'primitives:exports.MenuService.members.registerRootCloseWithScrollPolicy',
        'primitives:exports.MenuTriggerDirective.angular.inputs.overlayOptions',
        'primitives:exports.MenuTriggerDirective.members.overlayOptions',
        'primitives:exports.PopoverTriggerDirective.angular.inputs.overlayAnchor',
        'primitives:exports.PopoverTriggerDirective.angular.inputs.overlayOptions',
        'primitives:exports.PopoverTriggerDirective.members.overlayAnchor',
        'primitives:exports.PopoverTriggerDirective.members.overlayOptions',
        'primitives:exports.SelectDirective.angular.inputs.overlayOptions',
        'primitives:exports.SelectDirective.members.overlayOptions',
        'primitives:exports.TooltipConfig.members.axisOffset',
        'primitives:exports.TooltipConfig.members.collisionPadding',
        'primitives:exports.TooltipConfig.members.fallbackPlacements',
        'primitives:exports.TooltipConfig.members.flip',
        'primitives:exports.TooltipConfig.members.flipAxis',
        'primitives:exports.TooltipConfig.members.portalContainer',
        'primitives:exports.TooltipConfig.members.scrollPolicy',
        'primitives:exports.TooltipConfig.members.shift',
        'primitives:exports.TooltipDirective.angular.inputs.overlayOptions',
        'primitives:exports.TooltipDirective.members.overlayOptions',
        'primitives:exports.TooltipService.members.createTextOverlay',
        'primitives:defaults.DEFAULT_TOAST_OPTIONS.closeLabel',
        'primitives:exports.ComboboxDirective.members.optionCount',
        'primitives:exports.ComboboxStatusDirective',
        'primitives:exports.FormFieldDirective.members.showInvalid',
        'primitives:exports.Toast.members.closeLabel',
        'primitives:exports.ToastOptions.members.closeLabel',
      ].sort(),
    );
  });

  it('keeps the Forms entry point unchanged', () => {
    expect(changes['primitives-forms']).toEqual([]);
  });

  it('does not expose the implementation members internalized in 0.30', () => {
    const core = read('docs/api/snapshots', 'core').exports;
    const primitives = read('docs/api/snapshots', 'primitives').exports;
    expect(core.DraggableDirective.members).not.toHaveProperty('onPress');
    expect(primitives.AccordionItemDirective.members).not.toHaveProperty('blurredThisTask');
    expect(primitives.StepperDirective.members).not.toHaveProperty('hasPanelFor');
    expect(primitives.TreeService.members).not.toHaveProperty('tabbableId');
    // Published in 0.16.0: these stay until a deprecation has actually been released.
    expect(primitives.AccordionItemDirective.members).toHaveProperty('hasFocus');
    expect(primitives.TreeNodeComponent.angular.inputs).toHaveProperty('isFirst');
  });
});
