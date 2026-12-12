---
title: Drag & Drop
description: 'Sortable lists, between-container transfers and drop zones built on the native HTML5 drag-and-drop API. Pointer infrastructure: accessible keyboard and touch alternatives are composed by the consumer.'
group: Core
order: 35
---

## At a glance

- **Native DnD** — HTML5 Drag & Drop API, pointer-driven
- **Sortable** — Reorder within a list
- **Typed drops** — Accept only matching types
- **Not a keyboard engine** — pair it with buttons (recipe below)

## Live examples

::demo[drag-drop]

## Code

### File Upload Zone

```html
<!-- Draggable file chip, with a keyboard / single-click alternative -->
<div qzDraggable [qzDraggableData]="file" qzDraggableType="file">
  {{ file.name }}
  <button type="button" [attr.aria-label]="'Upload ' + file.name" (click)="uploadFile(file)">
    Upload
  </button>
</div>

<!-- Upload drop zone — accepts only 'file' type -->
<div qzDropZone [qzDropZoneAccept]="['file']" (qzDrop)="onFileDrop($event)">
  Drop files to upload
</div>
```

### Sortable List

```html
<!-- Sortable List -->
<div qzDropZone [qzDropZoneSortable]="true" (qzDrop)="onReorder($event)">
  <div qzDraggable [qzDraggableData]="item">{{ item.text }}</div>
</div>
```

### Between Containers (Kanban)

```html
<!-- Draggable Task -->
<div qzDraggable [qzDraggableData]="task" qzDraggableType="task">{{ task.title }}</div>

<!-- Drop Zone Column -->
<div qzDropZone [qzDropZoneAccept]="['task']" (qzDrop)="onTaskDrop($event, column.id)">
  <!-- Tasks here -->
</div>
```

### Free Position Drag

```html
<!-- Bounded container -->
<div class="canvas" (pointermove)="onMove($event)" (pointerup)="onRelease()">
  <!-- Freely positioned token -->
  @for (node of nodes(); track node.id) {
  <div
    class="token"
    [style.left.px]="node.x"
    [style.top.px]="node.y"
    (pointerdown)="onGrab($event, node.id)"
  >
    {{ node.label }}
  </div>
  }
</div>
```

## Contract

Quartz wraps the browser's **native HTML drag-and-drop** (`dragstart`, `dragenter`, `dragover`, `drop`, `dragend`). That is pointer infrastructure:

- **Supported:** mouse and pen drags in desktop browsers; typed accept lists; drag handles; sortable index and before/after position (`qzDropZoneOrientation`);
  transfers between zones; nested zones (the innermost accepting zone receives the drop) and nested draggables (the innermost element owns the gesture);
  disabled draggables and zones; the drag state and drag image are released when the source or the zone is destroyed mid-drag.
- **Not provided:** keyboard dragging, screen-reader drag announcements, a touch drag gesture. Native drag-and-drop does not start from a touch screen on most
  mobile browsers, and Quartz does not add a gesture or sensor engine. Quartz also does **not** emit `aria-grabbed` / `aria-dropeffect` (obsolete in ARIA 1.1).
- **Consumer responsibility:** every operation a drag can do must also be reachable without dragging. Put the data change in **one function** and call it from both
  the `(qzDrop)` handler and ordinary buttons.
- **Handles:** with `qzDraggableHandle`, the element that was pressed decides, because a native `dragstart` is dispatched on the draggable, not on the handle.
- **Evidence:** unit tests dispatch _synthetic_ drag events (they prove the logic, not a device). Real pointer-driven drags are exercised against the installed
  package in Chromium, Firefox and WebKit by `consumer/e2e/surface.spec.ts`. Physical touch devices and assistive technology are **not** verified.

## Accessible composition recipe

The same `move()` powers dragging, keyboard and touch. Buttons announce through a polite live region and keep focus on the control that was used.

```html
<ul
  qzDropZone
  qzDropZoneSortable
  qzDropZoneOrientation="vertical"
  [qzDropZoneAccept]="['task']"
  (qzDrop)="onDrop('todo', $event)"
>
  @for (task of tasks().todo; track task.id; let i = $index; let n = $count) {
  <li
    qzDraggable
    qzDraggableType="task"
    qzDraggableHandle=".grip"
    [qzDraggableData]="task"
    [attr.data-task]="task.id"
  >
    <span class="grip" aria-hidden="true">⠿</span>
    <span>{{ task.title }}</span>
    <button
      type="button"
      data-action="up"
      [disabled]="i === 0"
      [attr.aria-label]="'Move ' + task.title + ' up'"
      (click)="move(task.id, 'todo', i - 1, 'up')"
    >
      ↑
    </button>
    <button
      type="button"
      data-action="down"
      [disabled]="i === n - 1"
      [attr.aria-label]="'Move ' + task.title + ' down'"
      (click)="move(task.id, 'todo', i + 1, 'down')"
    >
      ↓
    </button>
    <button
      type="button"
      data-action="transfer"
      [attr.aria-label]="'Move ' + task.title + ' to Done'"
      (click)="move(task.id, 'done', 0, 'transfer')"
    >
      →
    </button>
  </li>
  }
</ul>
<p role="status" aria-live="polite">{{ status() }}</p>
```

```ts
move(id: string, to: ListName, index: number, via: 'drag' | 'up' | 'down' | 'transfer'): void {
  // 1. update the data (single source of truth), 2. set the status text,
  // 3. after the next render, focus the control that was used (not for drags).
}

onDrop(list: ListName, info: QzDropInfo): void {
  const task = info.data as Task;
  let index = info.index ?? this.tasks()[list].length;
  // Reordering inside the same list: removing the item shifts the target index.
  this.move(task.id, list, index, 'drag');
}
```

The complete, compiled example lives in the installed-package consumer (`consumer/app/src/app/pages/surface.page.ts`).
