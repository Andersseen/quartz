import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it } from 'vitest';
import { DragDropService } from './drag-drop.service';
import { DraggableDirective } from './draggable.directive';
import { DropZoneDirective } from './drop-zone.directive';
import type { QzDragEndInfo, QzDropInfo } from './drag-drop.types';

/**
 * Regression coverage for the native drag lifecycle. These tests dispatch SYNTHETIC drag
 * events (jsdom has no real drag session); real browser behaviour is covered by the consumer
 * scenarios in `consumer/e2e`.
 */
function dragEvent(type: string, init: { clientX?: number; clientY?: number } = {}): DragEvent {
  const event = new Event(type, { bubbles: true, cancelable: true }) as DragEvent;
  Object.assign(event, init, {
    dataTransfer: { setData: () => undefined, setDragImage: () => undefined, dropEffect: 'move' },
  });
  return event;
}

@Component({
  imports: [DraggableDirective, DropZoneDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      id="outer-zone"
      qzDropZone
      [qzDropZoneAccept]="['card']"
      (qzDrop)="outerDrops.push($event)"
    >
      <div
        id="inner-zone"
        qzDropZone
        [qzDropZoneAccept]="['card']"
        (qzDrop)="innerDrops.push($event)"
      >
        <span id="inner-child">child</span>
      </div>
    </div>
    <div id="picky-zone" qzDropZone [qzDropZoneAccept]="['image']">
      <span id="picky-child">picky</span>
    </div>
    @if (showSource()) {
      <div
        id="source"
        qzDraggable
        qzDraggableType="card"
        [qzDraggableData]="{ id: 1 }"
        (qzDragEnd)="ends.push($event)"
      >
        source
      </div>
    }
    <div
      id="card"
      qzDraggable
      qzDraggableType="card"
      [qzDraggableData]="{ id: 'outer' }"
      (qzDragEnd)="ends.push($event)"
    >
      <span id="chip" qzDraggable qzDraggableType="chip" [qzDraggableData]="{ id: 'inner' }"
        >chip</span
      >
    </div>
  `,
})
class Host {
  readonly showSource = signal(true);
  readonly outerDrops: QzDropInfo[] = [];
  readonly innerDrops: QzDropInfo[] = [];
  readonly ends: QzDragEndInfo[] = [];
}

describe('native drag lifecycle (synthetic events)', () => {
  afterEach(() => TestBed.inject(DragDropService).endDrag(false));

  const el = (id: string) => document.getElementById(id) as HTMLElement;

  it('releases global drag state and the drag image when the source is destroyed mid-drag', async () => {
    const { fixture } = await render(Host);
    const service = TestBed.inject(DragDropService);

    el('source').dispatchEvent(dragEvent('dragstart'));
    expect(service.isDragging()).toBe(true);

    fixture.componentInstance.showSource.set(false);
    fixture.detectChanges();

    expect(service.isDragging()).toBe(false);
    expect(service.sourceElement()).toBeNull();
    expect(document.body.querySelectorAll('body > #source').length).toBe(0);
  });

  it('removes the drag image on dragend and never duplicates ids in the document', async () => {
    await render(Host);
    el('source').dispatchEvent(dragEvent('dragstart'));
    const clones = Array.from(document.body.children).filter(
      (child) =>
        child.textContent?.trim() === 'source' && child.getAttribute('aria-hidden') === 'true',
    );
    expect(clones).toHaveLength(1);
    expect(document.querySelectorAll('#source')).toHaveLength(1);
    el('source').dispatchEvent(dragEvent('dragend'));
    expect(
      Array.from(document.body.children).filter((c) => c.getAttribute('aria-hidden') === 'true'),
    ).toHaveLength(0);
  });

  it('a rejected zone never unbalances its counter: the next accepted drag highlights', async () => {
    const { fixture } = await render(Host);
    const picky = el('picky-zone');

    // First drag: type "card" is rejected by the "image"-only zone; enter is ignored,
    // but bubbling leaves from the child used to drive the counter negative.
    el('source').dispatchEvent(dragEvent('dragstart'));
    picky.dispatchEvent(dragEvent('dragenter'));
    el('picky-child').dispatchEvent(dragEvent('dragleave'));
    el('picky-child').dispatchEvent(dragEvent('dragleave'));
    el('source').dispatchEvent(dragEvent('dragend'));

    // Second drag with an accepted type must still highlight.
    const accepting = el('inner-zone');
    el('source').dispatchEvent(dragEvent('dragstart'));
    accepting.dispatchEvent(dragEvent('dragenter'));
    fixture.detectChanges();
    expect(accepting.hasAttribute('data-qz-drag-over')).toBe(true);
    el('source').dispatchEvent(dragEvent('dragend'));
    fixture.detectChanges();
    expect(accepting.hasAttribute('data-qz-drag-over')).toBe(false);
  });

  it('resets a zone left in the over state when the drag ends elsewhere', async () => {
    const { fixture } = await render(Host);
    const zone = el('inner-zone');
    el('source').dispatchEvent(dragEvent('dragstart'));
    zone.dispatchEvent(dragEvent('dragenter'));
    fixture.detectChanges();
    expect(zone.hasAttribute('data-qz-drag-over')).toBe(true);
    el('source').dispatchEvent(dragEvent('dragend'));
    fixture.detectChanges();
    expect(zone.hasAttribute('data-qz-drag-over')).toBe(false);
  });

  it('nested zones: only the innermost accepting zone receives the drop', async () => {
    const { fixture } = await render(Host);
    el('source').dispatchEvent(dragEvent('dragstart'));
    el('inner-child').dispatchEvent(dragEvent('drop'));
    expect(fixture.componentInstance.innerDrops).toHaveLength(1);
    expect(fixture.componentInstance.outerDrops).toHaveLength(0);
  });

  it('nested draggables: the inner element owns dragstart and dragend', async () => {
    const { fixture } = await render(Host);
    const service = TestBed.inject(DragDropService);
    el('chip').dispatchEvent(dragEvent('dragstart'));
    expect(service.dragType()).toBe('chip');
    expect(service.dragData()).toEqual({ id: 'inner' });

    el('chip').dispatchEvent(dragEvent('dragend'));
    // The bubbled dragend must not make the outer card report a drag it never started.
    expect(fixture.componentInstance.ends).toHaveLength(0);
    expect(service.isDragging()).toBe(false);
  });

  it('a stale dragend from another element cannot clear a newer drag', async () => {
    await render(Host);
    const service = TestBed.inject(DragDropService);
    el('source').dispatchEvent(dragEvent('dragstart'));
    // `card` never started a drag: its (bubbled or stale) dragend must not end the source's drag.
    el('card').dispatchEvent(dragEvent('dragend'));
    expect(service.isDragging()).toBe(true);
    expect(service.sourceElement()).toBe(el('source'));
  });

  it('dragover without a DataTransfer (synthetic or unusual engines) does not throw', async () => {
    await render(Host);
    el('source').dispatchEvent(dragEvent('dragstart'));
    expect(() => el('inner-zone').dispatchEvent(dragEvent('dragover'))).not.toThrow();
  });

  it('drag handle: the pressed element, not the dragstart target, decides (native behaviour)', async () => {
    @Component({
      imports: [DraggableDirective],
      changeDetection: ChangeDetectionStrategy.OnPush,
      template: `<div id="h-host" qzDraggable qzDraggableHandle=".grip">
        <button class="grip" id="grip">grip</button><span id="body">body</span>
      </div>`,
    })
    class HandleHost {}
    await render(HandleHost);
    const service = TestBed.inject(DragDropService);

    // Native: the dragstart target is the draggable host; the press target is the handle.
    el('grip').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    el('h-host').dispatchEvent(dragEvent('dragstart'));
    expect(service.isDragging()).toBe(true);
    el('h-host').dispatchEvent(dragEvent('dragend'));

    el('body').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const blocked = dragEvent('dragstart');
    el('h-host').dispatchEvent(blocked);
    expect(blocked.defaultPrevented).toBe(true);
    expect(service.isDragging()).toBe(false);
  });

  it('keeps independent drop zones independent', async () => {
    await render(Host);
    el('source').dispatchEvent(dragEvent('dragstart'));
    el('inner-zone').dispatchEvent(dragEvent('dragenter'));
    expect(el('picky-zone').hasAttribute('data-qz-drag-over')).toBe(false);
    expect(screen.getByText('picky')).toBeTruthy();
  });
});
