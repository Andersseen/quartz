import {
  Directive,
  ElementRef,
  inject,
  signal,
  computed,
  booleanAttribute,
  effect,
  input,
  output,
} from '@angular/core';
import { DragDropService } from './drag-drop.service';
import type { DropZoneConfig, QzDropInfo, QzDragOverInfo } from './drag-drop.types';

/** `drop` events already consumed by an inner zone: only the innermost accepting zone handles a drop. */
const handledDrops = new WeakSet<Event>();

@Directive({
  selector: '[qzDropZone]',
  standalone: true,
  host: {
    '[class.qz-drop-zone]': 'true',
    '[class.qz-drag-over]': 'isDragOver()',
    '[class.qz-drop-disabled]': 'isDisabled()',
    '[class.qz-can-drop]': 'canDrop()',
    '[attr.data-qz-drag-over]': 'isDragOver() ? "" : null',
    '[attr.data-qz-can-drop]': 'canDrop() ? "" : null',
    '[attr.data-qz-disabled]': 'isDisabled() ? "" : null',
    '(dragenter)': 'onDragEnter($event)',
    '(dragleave)': 'onDragLeave($event)',
    '(dragover)': 'onDragOver($event)',
    '(drop)': 'onDrop($event)',
  },
})
export class DropZoneDirective {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dragDropService = inject(DragDropService);

  /** Configuration object */
  readonly config = input<DropZoneConfig | string>({}, { alias: 'qzDropZone' });
  /** Acceptable drag types */
  readonly accept = input<string[]>([], { alias: 'qzDropZoneAccept' });
  /** Whether drop is disabled */
  readonly disabled = input(false, {
    alias: 'qzDropZoneDisabled',
    transform: booleanAttribute,
  });
  /** Whether to allow sorting */
  readonly sortable = input(false, {
    alias: 'qzDropZoneSortable',
    transform: booleanAttribute,
  });
  /**
   * Explicit layout axis for before/after drop-position and sortable-index calculation.
   * When unset, falls back to the existing `width > height` measurement heuristic.
   */
  readonly orientation = input<'horizontal' | 'vertical' | undefined>(undefined, {
    alias: 'qzDropZoneOrientation',
  });

  /** Emitted when item is dropped */
  readonly qzDrop = output<QzDropInfo>();
  /** Emitted when drag enters */
  readonly qzDragEnter = output<QzDragOverInfo>();
  /** Emitted when drag leaves */
  readonly qzDragLeave = output<void>();
  /** Emitted when dragging over */
  readonly qzDragOver = output<QzDragOverInfo>();

  private readonly _isDragOver = signal(false);
  readonly isDragOver = this._isDragOver.asReadonly();

  private dragCounter = 0;

  constructor() {
    effect(() => {
      if (!this.dragDropService.isDragging() && this.dragCounter !== 0) {
        this.dragCounter = 0;
        this._isDragOver.set(false);
      }
    });
  }

  readonly canDrop = computed(() => {
    if (this.isDisabled()) return false;
    if (!this.dragDropService.isDragging()) return false;

    const dragType = this.dragDropService.dragType();
    const acceptedTypes = this.accept().length > 0 ? this.accept() : this.getConfig().accept;

    if (!acceptedTypes || acceptedTypes.length === 0) return true;
    if (!dragType) return true;

    return acceptedTypes.includes(dragType);
  });

  private getConfig(): DropZoneConfig {
    const cfg = this.config();
    return typeof cfg === 'object' && cfg !== null ? cfg : {};
  }

  /** An explicit input wins; config supports the same shorthand fields. */
  readonly isDisabled = computed(() => this.disabled() || this.getConfig().disabled === true);

  readonly isSortable = computed(() => this.sortable() || this.getConfig().sortable === true);

  onDragEnter(event: DragEvent): void {
    if (this.isDisabled() || !this.canDrop()) return;

    event.preventDefault();
    this.dragCounter++;

    if (this.dragCounter === 1) {
      this._isDragOver.set(true);
      this.qzDragEnter.emit({
        data: this.dragDropService.dragData(),
        element: this.elementRef.nativeElement,
        event,
        position: this.calculatePosition(event),
      });
    }
  }

  onDragLeave(_event: DragEvent): void {
    // Leaves of entries that were ignored (rejected type, disabled) must not unbalance the counter.
    if (this.dragCounter === 0) return;

    this.dragCounter--;

    if (this.dragCounter === 0) {
      this._isDragOver.set(false);
      this.qzDragLeave.emit();
    }
  }

  onDragOver(event: DragEvent): void {
    if (this.isDisabled() || !this.canDrop()) return;

    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';

    this.qzDragOver.emit({
      data: this.dragDropService.dragData(),
      element: this.elementRef.nativeElement,
      event,
      position: this.calculatePosition(event),
    });
  }

  onDrop(event: unknown): void {
    const dragEvent = event as DragEvent;
    if (this.isDisabled() || !this.canDrop()) {
      dragEvent.preventDefault();
      return;
    }

    dragEvent.preventDefault();
    if (handledDrops.has(dragEvent)) {
      // An inner zone already handled this drop; only reset this zone's hover state.
      this.dragCounter = 0;
      this._isDragOver.set(false);
      return;
    }
    handledDrops.add(dragEvent);
    this.dragCounter = 0;
    this._isDragOver.set(false);

    const data = this.dragDropService.dragData();
    const sourceElement = this.dragDropService.sourceElement();

    this.qzDrop.emit({
      data,
      source: sourceElement!,
      target: this.elementRef.nativeElement,
      event: dragEvent,
      index: this.calculateDropIndex(dragEvent),
    });
  }

  private calculatePosition(event: DragEvent): 'before' | 'after' | 'inside' {
    const rect = this.elementRef.nativeElement.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    if (this.isHorizontal(rect)) {
      return event.clientX < centerX ? 'before' : 'after';
    } else {
      return event.clientY < centerY ? 'before' : 'after';
    }
  }

  private isHorizontal(rect: DOMRect): boolean {
    const explicit = this.orientation() ?? this.getConfig().orientation;
    if (explicit) return explicit === 'horizontal';
    return rect.width > rect.height;
  }

  private calculateDropIndex(event: DragEvent): number | undefined {
    if (!this.isSortable()) return undefined;

    const element = this.elementRef.nativeElement;
    const children = Array.from(element.children);

    if (children.length === 0) return 0;

    const rect = element.getBoundingClientRect();
    const horizontal = this.isHorizontal(rect);

    for (let i = 0; i < children.length; i++) {
      const child = children[i] as HTMLElement;
      const childRect = child.getBoundingClientRect();

      if (horizontal) {
        if (event.clientX < childRect.left + childRect.width / 2) {
          return i;
        }
      } else {
        if (event.clientY < childRect.top + childRect.height / 2) {
          return i;
        }
      }
    }

    return children.length;
  }
}
