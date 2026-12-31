---
title: Tree
description: 'Headless tree component with expandable nodes, selection support, and full template customization. Perfect for file explorers, navigation menus, and nested lists.'
group: Primitives
order: 101
---

> **Differs in the published 0.21.0.** There, removing the focused node sends the focus to the page. In the 0.22.0 candidate it moves to the nearest node.

## At a glance

- **Expandable** — Toggle nodes open/closed
- **Selection** — Single & multi-select
- **Custom Templates** — Full control over rendering
- **Lazy Loading** — Fetch children per level, once
- **Headless** — You bring the styles

## Live examples

::demo[tree]

## Code

### Basic Tree

```ts
const nodes: TreeNode[] = [
  {
    id: 'src',
    label: 'src',
    children: [
      { id: 'app', label: 'app.component.ts' },
      { id: 'main', label: 'main.ts' },
    ],
  },
  { id: 'package', label: 'package.json' },
];

<qz-tree [nodes]="nodes" aria-label="Project files" />
```

### Pre-expanded Nodes

```ts
const nodes: TreeNode[] = [
  {
    id: 'docs',
    label: 'docs',
    expanded: true, // starts expanded
    children: [
      { id: 'readme', label: 'README.md' },
      { id: 'license', label: 'LICENSE' },
    ],
  },
];

<qz-tree [nodes]="nodes" aria-label="Project files" />
```

### Custom Node Template

```ts
// Project an <ng-template> into <qz-tree>, or pass one via [nodeTemplate].
// Quartz's <qz-tree-node> host already owns role="treeitem", tabindex, every aria-*,
// indentation, and click/keydown/focus — the template only supplies content/visuals.
// Don't add role, tabindex, aria-* or a row-level (click) handler here; that would
// duplicate what the host already provides.
// Keep the treeitem's name to the label: decorative glyphs are aria-hidden, and the toggle
// is pointer-only (the treeitem expands with ArrowRight/ArrowLeft) with a 24 x 24 px target.
<qz-tree [nodes]="nodes" aria-label="Project files">
  <ng-template let-node let-expanded="expanded" let-hasChildren="hasChildren" let-toggle="toggle">
    @if (hasChildren) {
      <span class="toggle" aria-hidden="true" (click)="toggle(); $event.stopPropagation()">
        {{ expanded ? '▼' : '▶' }}
      </span>
    }
    <span aria-hidden="true">{{ hasChildren ? (expanded ? '📂' : '📁') : '📄' }}</span>
    {{ node.label }}
  </ng-template>
</qz-tree>
```

### Lazy Loading (per level)

```ts
// Only the first level is in memory; children arrive per expand.
readonly nodes: TreeNode[] = [
  { id: 'assets', label: 'assets/', hasChildren: true },
  { id: 'robots.txt', label: 'robots.txt' },
];

readonly loadChildren: TreeLoadChildrenFn = async (node) => {
  const res = await fetch(`/api/list?prefix=${node.id}`);
  if (!res.ok) throw new Error(res.statusText);
  return res.json(); // TreeNode[]
};

<qz-tree
  [nodes]="nodes"
  [loadChildren]="loadChildren"
  [nodeTemplate]="tpl"
  aria-label="Storage bucket"
/>

<!-- aria-busy already comes from the host while loading() is true — the template only
     needs to render content/visuals, same as any other custom node template. -->
<ng-template
  #tpl
  let-node
  let-expanded="expanded"
  let-hasChildren="hasChildren"
  let-loading="loading"
  let-error="error"
  let-toggle="toggle"
  let-retry="retry"
>
  @if (hasChildren) {
    <!-- Pointer-only: ArrowRight on the treeitem expands, and retries a failed load. -->
    <span aria-hidden="true" (click)="error() ? retry() : toggle(); $event.stopPropagation()">
      {{ loading() ? '…' : error() ? '↻' : expanded ? '▼' : '▶' }}
    </span>
  }
  {{ node.label }}
  @if (error()) { <span>{{ $any(error()).message }}</span> }
</ng-template>
```

### API Usage

```ts
treeService.expandAll();
treeService.collapseAll();
treeService.toggle('node-id');
treeService.select('node-id');
treeService.clearSelection();
```

## Contract

> [!NOTE]
> In `0.16.0`, Enter or Space on a nested node also reaches the ancestor row, and a control inside a custom node template also selects the row. In the `0.17.0` release only the focused node handles its keys, a control keeps its own click, and `select()` is explicit.

**Event ownership.** Child nodes render _inside_ their parent's `treeitem`, so a node only reacts to events whose nearest `treeitem` is itself. Selecting, expanding or navigating a child never selects, toggles or moves its ancestors,
and one key press produces one movement and one type-ahead character. Interactive controls you put in a custom template (`button`, `a[href]`, `input`, `select`, `textarea`, `[role=button]`, …) keep their own events:
clicking them does not select or toggle the row, and typing, Space or arrows inside an input are not tree commands. To make a control act on the row, call `select()`/`toggle()` from the template context.

**Selection.** Selection may be empty (it starts empty). In single-select mode click, Enter or Space on a node selects it and replaces any previous selection; **activating the selected node again deselects it**, so the selection returns to
empty. In multi-select mode (`aria-multiselectable="true"`) the same gesture toggles only that node. Every treeitem exposes `aria-selected` (`true` or `false`). `select()` from a template context only selects (it never toggles);
`TreeService.toggleSelection()` / `deselect()` / `clearSelection()` are the programmatic equivalents. Disabled nodes cannot be selected. Clicking a parent row also expands or collapses it while `toggleOnClick` is on (default).
There is no "required selection" mode; if your app needs one, ignore the deselect by re-selecting from the `selectedIds` effect.

**Focus is not selection.** The tree uses roving `tabindex` (never `aria-activedescendant`). Arrow keys, Home/End, type-ahead and DOM focus move the tab stop only; click, Enter and Space change selection. Enter and Space never
expand a node (use ArrowRight/ArrowLeft), and arrows never select. Custom templates take part through the template context (`select`, `toggle`, `retry`, `expanded`, `loading`, `error`): the host already owns `role`, `tabindex` and `aria-*`.

**Focus.** Exactly one visible, enabled treeitem is tabbable: the active node while it is still visible and enabled, otherwise the first enabled node. When an ancestor collapses around the active node,
the ancestor becomes active. Disabled nodes are skipped by arrows, Home/End and type-ahead, are never tabbable, do not take the active state on click and ignore ArrowRight/Enter/Space. With no eligible node there is no tab stop.

**State when inputs change.** Replacing `nodes` (or `config`) re-initializes the tree: expansion returns to the `expanded` flags / `expandAll`, the active node and lazy-load states reset, in-flight loads are discarded, and selection is
kept only for ids that still exist (one id when single-select). Changing `loadChildren` identity resets nothing.

**Lazy loading.** One request per node while pending; collapse/re-expand never repeats a successful load; an empty result leaves a leaf-like node; a failure collapses the node and exposes `retry()`; a response that arrives after the dataset was
replaced or the tree was destroyed is discarded.

**ARIA.** `role="tree"` (+ `aria-multiselectable` when `multiSelect`), `treeitem` with `aria-level`, `aria-setsize`, `aria-posinset`, `aria-expanded` (only for nodes with children), `aria-selected`, `aria-disabled`, `aria-busy`
while loading, `role="group"` for children. Name the tree with `aria-label`/`aria-labelledby`. It has not been tested by hand with a screen reader.
