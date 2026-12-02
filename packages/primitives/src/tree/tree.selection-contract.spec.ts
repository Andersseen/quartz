import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import { TreeComponent } from './tree.component';
import { TreeNode } from './tree.types';

/**
 * 0.28 — the Tree selection / focus contract, stated as tests so a change is deliberate.
 *
 *  - Selection may be empty. Activating the selected node again (click, Enter or Space) deselects it,
 *    in single- and multi-select mode alike.
 *  - Focus and selection are distinct: arrows, Home/End, type-ahead and focus move the roving tab stop
 *    only; click, Enter and Space change selection.
 *  - Every treeitem exposes `aria-selected` (true/false); the tree uses roving tabindex, never
 *    `aria-activedescendant`.
 *  - Disabled nodes cannot be selected or focused by the tree and are skipped by navigation.
 *  - A custom node template participates through `select()` / `toggle()` from the template context.
 */
const data = (): TreeNode[] => [
  { id: 'a', label: 'Alpha' },
  { id: 'b', label: 'Bravo', disabled: true },
  { id: 'c', label: 'Charlie' },
  { id: 'd', label: 'Delta', expanded: true, children: [{ id: 'd1', label: 'Delta-one' }] },
];

@Component({
  imports: [TreeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<qz-tree [nodes]="nodes" [config]="config()" aria-label="Contract tree" />`,
})
class Host {
  readonly nodes = data();
  readonly config = signal<{ multiSelect?: boolean }>({});
}

@Component({
  imports: [TreeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <qz-tree [nodes]="nodes" aria-label="Template tree">
      <ng-template let-node let-select="select">
        <span>{{ node.label }}</span>
        <button type="button" [attr.data-testid]="'pick-' + node.id" (click)="select()">
          pick
        </button>
      </ng-template>
    </qz-tree>
  `,
})
class TemplateHost {
  readonly nodes: TreeNode[] = [
    { id: 'a', label: 'Alpha' },
    { id: 'c', label: 'Charlie' },
  ];
}

const items = () => screen.getAllByRole('treeitem');
const named = (label: string) => items().find((el) => el.textContent?.trim().startsWith(label))!;
const selected = () =>
  items()
    .filter((el) => el.getAttribute('aria-selected') === 'true')
    .map((el) => el.textContent?.trim().split(/\s+/)[0]);
const tabStops = () => items().filter((el) => el.tabIndex === 0);

describe('Tree selection contract (single select)', () => {
  it('selection starts empty and every treeitem exposes aria-selected="false"', async () => {
    await render(Host);
    expect(selected()).toEqual([]);
    for (const el of items()) expect(el.getAttribute('aria-selected')).toBe('false');
    expect(screen.getByRole('tree').getAttribute('aria-multiselectable')).toBeNull();
  });

  it('repeated activation deselects: the selection may become empty again', async () => {
    await render(Host);
    const alpha = named('Alpha');
    fireEvent.click(alpha);
    expect(selected()).toEqual(['Alpha']);
    fireEvent.click(alpha);
    expect(selected()).toEqual([]);
    fireEvent.keyDown(alpha, { key: 'Enter' });
    expect(selected()).toEqual(['Alpha']);
    fireEvent.keyDown(alpha, { key: ' ' });
    expect(selected()).toEqual([]);
  });

  it('selecting another node replaces the selection', async () => {
    await render(Host);
    fireEvent.click(named('Alpha'));
    fireEvent.click(named('Charlie'));
    expect(selected()).toEqual(['Charlie']);
  });
});

describe('Tree selection contract (multi select)', () => {
  it('repeated activation toggles only the activated node', async () => {
    const { fixture } = await render(Host);
    fixture.componentInstance.config.set({ multiSelect: true });
    fixture.detectChanges();
    expect(screen.getByRole('tree').getAttribute('aria-multiselectable')).toBe('true');
    fireEvent.click(named('Alpha'));
    fireEvent.click(named('Charlie'));
    expect(selected()).toEqual(['Alpha', 'Charlie']);
    fireEvent.click(named('Alpha'));
    expect(selected()).toEqual(['Charlie']);
  });
});

describe('Tree focus is not selection', () => {
  it('arrows, Home, End, type-ahead and DOM focus move the tab stop but never select', async () => {
    await render(Host);
    const alpha = named('Alpha');
    alpha.focus();
    expect(tabStops()).toEqual([alpha]);

    fireEvent.keyDown(alpha, { key: 'ArrowDown' });
    // Bravo is disabled: the next enabled node (Charlie) takes the tab stop.
    expect(tabStops()).toEqual([named('Charlie')]);
    fireEvent.keyDown(named('Charlie'), { key: 'End' });
    expect(tabStops()).toHaveLength(1);
    fireEvent.keyDown(document.activeElement as Element, { key: 'Home' });
    expect(tabStops()).toEqual([alpha]);
    fireEvent.keyDown(alpha, { key: 'c' });
    expect(tabStops()).toEqual([named('Charlie')]);

    expect(selected()).toEqual([]);
  });

  it('uses roving tabindex, not aria-activedescendant', async () => {
    await render(Host);
    expect(screen.getByRole('tree').hasAttribute('aria-activedescendant')).toBe(false);
    expect(tabStops()).toHaveLength(1);
    for (const el of items().filter((i) => !tabStops().includes(i))) expect(el.tabIndex).toBe(-1);
  });
});

describe('Tree disabled nodes', () => {
  it('cannot be selected, are skipped by navigation and stay aria-selected="false"', async () => {
    await render(Host);
    const bravo = named('Bravo');
    expect(bravo.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(bravo);
    fireEvent.keyDown(bravo, { key: 'Enter' });
    expect(selected()).toEqual([]);
    expect(bravo.getAttribute('aria-selected')).toBe('false');
    expect(bravo.tabIndex).toBe(-1);

    named('Alpha').focus();
    fireEvent.keyDown(named('Alpha'), { key: 'ArrowDown' });
    expect(tabStops()).not.toContain(bravo);
  });
});

describe('Tree custom template participation', () => {
  it('a control in the template selects through select() and does not double-handle the row click', async () => {
    await render(TemplateHost);
    fireEvent.click(screen.getByTestId('pick-a'));
    expect(selected()).toEqual(['Alpha']);
    // The control owns its click (row handler ignores it), so a second press must call select() again,
    // which in single-select mode keeps Alpha selected (select() never toggles).
    fireEvent.click(screen.getByTestId('pick-a'));
    expect(selected()).toEqual(['Alpha']);
    fireEvent.click(screen.getByTestId('pick-c'));
    expect(selected()).toEqual(['Charlie']);
  });
});
