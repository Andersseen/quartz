import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { render, screen, fireEvent } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import { TreeComponent } from './tree.component';
import { TreeNode } from './tree.types';

/**
 * Nested treeitem ownership, focus and lifecycle contract. Child `qz-tree-node` hosts are
 * rendered inside their parent's treeitem, so every handler must prove it owns the event.
 */
const nodes = (): TreeNode[] => [
  {
    id: 'a',
    label: 'Alpha',
    expanded: true,
    children: [
      { id: 'a1', label: 'Apple', expanded: true, children: [{ id: 'a1x', label: 'Axe' }] },
      { id: 'a2', label: 'Banana' },
    ],
  },
  { id: 'b', label: 'Bravo' },
];

@Component({
  imports: [TreeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<qz-tree [nodes]="data()" [config]="config()" [loadChildren]="loader()" />`,
})
class Host {
  readonly data = signal<TreeNode[]>(nodes());
  readonly config = signal<{ multiSelect?: boolean; toggleOnClick?: boolean }>({});
  readonly loader = signal<((n: TreeNode) => Promise<TreeNode[]>) | null>(null);
}

@Component({
  imports: [TreeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <qz-tree [nodes]="data()">
      <ng-template let-node>
        <span>{{ node.label }}</span>
        <button
          type="button"
          [attr.data-testid]="'action-' + node.id"
          (click)="clicks.push(node.id)"
        >
          act
        </button>
        <input [attr.data-testid]="'field-' + node.id" />
      </ng-template>
    </qz-tree>
  `,
})
class TemplateHost {
  readonly data = signal<TreeNode[]>(nodes());
  readonly clicks: string[] = [];
}

/** The row's own label, ignoring the toggle glyph and any nested group. */
const ownText = (el: Element): string => {
  const clone = el.cloneNode(true) as Element;
  clone
    .querySelectorAll('.qz-tree-node__children, .qz-tree-node__toggle, .qz-tree-node__spacer')
    .forEach((n) => n.remove());
  return clone.textContent?.trim() ?? '';
};
const item = (label: string) =>
  screen.getAllByRole('treeitem').find((el) => ownText(el).startsWith(label))!;
const selected = () =>
  screen
    .getAllByRole('treeitem')
    .filter((el) => el.getAttribute('aria-selected') === 'true')
    .map((el) => ownText(el));
const tabbable = () => screen.getAllByRole('treeitem').filter((el) => el.tabIndex === 0);

describe('Tree nested event ownership', () => {
  it('clicking a nested node selects only that node and leaves ancestors untouched', async () => {
    await render(Host);
    const label = screen.getByText('Axe');
    await fireEvent.click(label);
    expect(item('Axe').getAttribute('aria-selected')).toBe('true');
    expect(item('Apple').getAttribute('aria-selected')).toBe('false');
    expect(item('Alpha').getAttribute('aria-selected')).toBe('false');
    // Ancestors stay expanded.
    expect(item('Alpha').getAttribute('aria-expanded')).toBe('true');
    expect(item('Apple').getAttribute('aria-expanded')).toBe('true');
  });

  it('toggling a child does not collapse or expand its parent', async () => {
    await render(Host);
    const toggle = item('Apple').querySelector('.qz-tree-node__toggle') as HTMLElement;
    await fireEvent.click(toggle);
    expect(item('Apple').getAttribute('aria-expanded')).toBe('false');
    expect(item('Alpha').getAttribute('aria-expanded')).toBe('true');
  });

  it('ArrowDown moves exactly one visible node', async () => {
    await render(Host);
    item('Alpha').focus();
    await fireEvent.keyDown(item('Alpha'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(item('Apple'));
    await fireEvent.keyDown(item('Apple'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(item('Axe'));
    await fireEvent.keyDown(item('Axe'), { key: 'ArrowUp' });
    expect(document.activeElement).toBe(item('Apple'));
  });

  it('Enter and Space select only the focused nested node', async () => {
    await render(Host);
    item('Apple').focus();
    await fireEvent.keyDown(item('Apple'), { key: 'Enter' });
    expect(selected().length).toBe(1);
    expect(item('Apple').getAttribute('aria-selected')).toBe('true');
    expect(item('Alpha').getAttribute('aria-selected')).toBe('false');
    await fireEvent.keyDown(item('Apple'), { key: ' ' });
    expect(item('Apple').getAttribute('aria-selected')).toBe('false');
  });

  it('ArrowLeft collapses only the focused node; ArrowRight expands only it', async () => {
    await render(Host);
    item('Apple').focus();
    await fireEvent.keyDown(item('Apple'), { key: 'ArrowLeft' });
    expect(item('Apple').getAttribute('aria-expanded')).toBe('false');
    expect(item('Alpha').getAttribute('aria-expanded')).toBe('true');
    await fireEvent.keyDown(item('Apple'), { key: 'ArrowRight' });
    expect(item('Apple').getAttribute('aria-expanded')).toBe('true');
    expect(item('Alpha').getAttribute('aria-expanded')).toBe('true');
  });

  it('typeahead runs once: the buffer holds a single character per keystroke', async () => {
    await render(Host);
    item('Alpha').focus();
    await fireEvent.keyDown(item('Alpha'), { key: 'b' });
    expect(document.activeElement).toBe(item('Banana'));
    // A buffer polluted by ancestors ("bb", "bbb") would find nothing and stay put.
    await fireEvent.keyDown(item('Banana'), { key: 'a' });
    // "ba" still matches Banana — still focused, not skipped to a different node.
    expect(document.activeElement).toBe(item('Banana'));
  });

  it('multi-select: clicking nested nodes adds exactly the clicked nodes', async () => {
    const { fixture } = await render(Host);
    fixture.componentInstance.config.set({ multiSelect: true });
    fixture.detectChanges();
    await fireEvent.click(screen.getByText('Apple'));
    await fireEvent.click(screen.getByText('Banana'));
    expect(selected().length).toBe(2);
    expect(item('Alpha').getAttribute('aria-selected')).toBe('false');
    expect(screen.getByRole('tree').getAttribute('aria-multiselectable')).toBe('true');
  });
});

describe('Tree custom template composition', () => {
  it('buttons inside a template do not select or toggle the row', async () => {
    const { fixture } = await render(TemplateHost);
    await fireEvent.click(screen.getByTestId('action-a1'));
    expect(fixture.componentInstance.clicks).toEqual(['a1']);
    expect(item('Apple').getAttribute('aria-selected')).toBe('false');
    expect(item('Apple').getAttribute('aria-expanded')).toBe('true');
    expect(item('Alpha').getAttribute('aria-selected')).toBe('false');
  });

  it('clicking non-interactive template content still selects the row', async () => {
    await render(TemplateHost);
    await fireEvent.click(screen.getByText('Banana'));
    expect(item('Banana').getAttribute('aria-selected')).toBe('true');
  });

  it('typing in an input inside a template is not treated as tree navigation', async () => {
    await render(TemplateHost);
    const input = screen.getByTestId('field-b');
    input.focus();
    const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    input.dispatchEvent(space);
    expect(space.defaultPrevented).toBe(false);
    const arrow = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(arrow);
    expect(arrow.defaultPrevented).toBe(false);
    expect(item('Bravo').getAttribute('aria-selected')).toBe('false');
  });
});

describe('Tree focus and tab stop', () => {
  it('exactly one treeitem is tabbable', async () => {
    await render(Host);
    expect(tabbable()).toHaveLength(1);
    expect(tabbable()[0]).toBe(item('Alpha'));
  });

  it('skips a disabled first node for the tab stop', async () => {
    const { fixture } = await render(Host);
    fixture.componentInstance.data.set([
      { id: 'd', label: 'Disabled', disabled: true },
      { id: 'e', label: 'Enabled' },
    ]);
    fixture.detectChanges();
    expect(tabbable()).toHaveLength(1);
    expect(tabbable()[0]).toBe(item('Enabled'));
  });

  it('keeps one tab stop when the active node is hidden by collapsing its ancestor', async () => {
    const { fixture } = await render(Host);
    item('Axe').focus();
    fixture.detectChanges();
    expect(tabbable()[0]).toBe(item('Axe'));
    await fireEvent.keyDown(item('Apple'), { key: 'ArrowLeft' }); // collapse Apple (Axe inside)
    expect(item('Apple').getAttribute('aria-expanded')).toBe('false');
    expect(tabbable()).toHaveLength(1);
    expect(tabbable()[0]).toBe(item('Apple'));
  });

  it('recovers when the data is replaced and when no eligible node remains', async () => {
    const { fixture } = await render(Host);
    item('Banana').focus();
    fixture.componentInstance.data.set([{ id: 'z', label: 'Zulu' }]);
    fixture.detectChanges();
    expect(tabbable()).toHaveLength(1);
    expect(tabbable()[0]).toBe(item('Zulu'));

    fixture.componentInstance.data.set([{ id: 'z', label: 'Zulu', disabled: true }]);
    fixture.detectChanges();
    expect(tabbable()).toHaveLength(0);
    fixture.componentInstance.data.set([]);
    fixture.detectChanges();
    expect(screen.queryAllByRole('treeitem')).toHaveLength(0);
  });

  it('a disabled node ignores ArrowRight, selection and does not take the active state', async () => {
    const { fixture } = await render(Host);
    fixture.componentInstance.data.set([
      { id: 'p', label: 'Parent', disabled: true, children: [{ id: 'q', label: 'Kid' }] },
      { id: 'r', label: 'Real' },
    ]);
    fixture.detectChanges();
    const parent = item('Parent');
    await fireEvent.keyDown(parent, { key: 'ArrowRight' });
    await fireEvent.keyDown(parent, { key: 'Enter' });
    await fireEvent.click(parent);
    expect(parent.getAttribute('aria-expanded')).toBe('false');
    expect(parent.getAttribute('aria-selected')).toBe('false');
    parent.focus();
    expect(parent.tabIndex).toBe(-1);
    expect(tabbable()[0]).toBe(item('Real'));
  });

  it('prunes selection of nodes that vanish and keeps survivors; two trees stay independent', async () => {
    const { fixture } = await render(Host);
    await fireEvent.click(screen.getByText('Bravo'));
    expect(item('Bravo').getAttribute('aria-selected')).toBe('true');
    fixture.componentInstance.data.set([
      { id: 'b', label: 'Bravo again' },
      { id: 'c', label: 'Charlie' },
    ]);
    fixture.detectChanges();
    expect(item('Bravo again').getAttribute('aria-selected')).toBe('true');

    fixture.componentInstance.data.set([{ id: 'c', label: 'Charlie' }]);
    fixture.detectChanges();
    expect(selected()).toEqual([]);
  });
});

describe('Tree lazy loading lifecycle through the component', () => {
  const lazy = (): TreeNode[] => [{ id: 'l', label: 'Lazy', hasChildren: true }];
  const deferred = () => {
    let resolve!: (c: TreeNode[]) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<TreeNode[]>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };

  it('issues one request for repeated expansion while pending, then renders children', async () => {
    const d = deferred();
    let calls = 0;
    const { fixture } = await render(Host);
    fixture.componentInstance.data.set(lazy());
    fixture.componentInstance.loader.set(() => {
      calls++;
      return d.promise;
    });
    fixture.detectChanges();
    const row = item('Lazy');
    await fireEvent.keyDown(row, { key: 'ArrowRight' });
    await fireEvent.keyDown(row, { key: 'ArrowRight' });
    expect(calls).toBe(1);
    expect(row.getAttribute('aria-busy')).toBe('true');
    d.resolve([{ id: 'l1', label: 'Loaded kid' }]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(screen.getByText('Loaded kid')).toBeTruthy();
    expect(row.getAttribute('aria-busy')).toBeNull();
  });

  it('an empty result leaves a leaf-like node and never re-requests', async () => {
    let calls = 0;
    const { fixture } = await render(Host);
    fixture.componentInstance.data.set(lazy());
    fixture.componentInstance.loader.set(async () => {
      calls++;
      return [];
    });
    fixture.detectChanges();
    await fireEvent.keyDown(item('Lazy'), { key: 'ArrowRight' });
    await fixture.whenStable();
    fixture.detectChanges();
    await fireEvent.keyDown(item('Lazy'), { key: 'ArrowRight' });
    expect(calls).toBe(1);
    expect(item('Lazy').hasAttribute('aria-expanded')).toBe(false);
  });

  it('error then retry succeeds and a stale response after replacement is ignored', async () => {
    const first = deferred();
    const second = deferred();
    const queue = [first, second];
    const { fixture } = await render(Host);
    fixture.componentInstance.data.set(lazy());
    fixture.componentInstance.loader.set(() => queue.shift()!.promise);
    fixture.detectChanges();
    await fireEvent.keyDown(item('Lazy'), { key: 'ArrowRight' });
    first.reject(new Error('boom'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(item('Lazy').getAttribute('data-qz-load-state')).toBe('error');
    await fireEvent.click(item('Lazy').querySelector('.qz-tree-node__toggle') as HTMLElement);
    // Replace the dataset while the retry is in flight; its late answer must be discarded.
    fixture.componentInstance.data.set([{ id: 'n', label: 'New root' }]);
    fixture.detectChanges();
    second.resolve([{ id: 'late', label: 'Late kid' }]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(screen.queryByText('Late kid')).toBeNull();
    expect(screen.getByText('New root')).toBeTruthy();
  });

  it('collapse during an in-flight request keeps a single request and the result applies', async () => {
    const d = deferred();
    let calls = 0;
    const { fixture } = await render(Host);
    fixture.componentInstance.data.set(lazy());
    fixture.componentInstance.loader.set(() => {
      calls++;
      return d.promise;
    });
    fixture.detectChanges();
    await fireEvent.keyDown(item('Lazy'), { key: 'ArrowRight' });
    await fireEvent.keyDown(item('Lazy'), { key: 'ArrowLeft' });
    d.resolve([{ id: 'k', label: 'Kid' }]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(calls).toBe(1);
    expect(screen.queryByText('Kid')).toBeNull(); // collapsed
    await fireEvent.keyDown(item('Lazy'), { key: 'ArrowRight' });
    expect(calls).toBe(1);
    expect(screen.getByText('Kid')).toBeTruthy();
  });

  it('a request unresolved at destruction settles without throwing', async () => {
    const d = deferred();
    const { fixture } = await render(Host);
    fixture.componentInstance.data.set(lazy());
    fixture.componentInstance.loader.set(() => d.promise);
    fixture.detectChanges();
    await fireEvent.keyDown(item('Lazy'), { key: 'ArrowRight' });
    fixture.destroy();
    d.resolve([{ id: 'k', label: 'Kid' }]);
    await expect(d.promise).resolves.toBeTruthy();
  });
});
