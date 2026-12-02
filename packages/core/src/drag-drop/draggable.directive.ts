import {
  Directive,
  ElementRef,
  inject,
  signal,
  booleanAttribute,
  computed,
  input,
  output,
  Renderer2,
  PLATFORM_ID,
  DestroyRef,
} from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DragDropService } from './drag-drop.service';
import type { DragDropConfig, QzDragInfo, QzDragEndInfo } from './drag-drop.types';

/** `dragstart` events already claimed by an inner draggable. */
const handledDragStarts = new WeakSet<Event>();

/**
 * Wraps native HTML5 Drag and Drop (`dragstart`/`dragend`/`dragenter`/`dragleave`/`dragover`/
 * `drop`). This is pointer-only, low-level infrastructure — native browser drag-and-drop is not
 * keyboard-operable by design, and this directive does not attempt to provide a keyboard
 * alternative. Applications that need keyboard/AT-accessible reordering should provide an
 * alternative interaction (e.g. move-up/move-down buttons) alongside this.
 */
@Directive({
  selector: '[qzDraggable]',
  standalone: true,
  host: {
    '[draggable]': '!isDisabled()',
    '[class.qz-draggable]': 'true',
    '[class.qz-dragging]': 'isDragging()',
    '[class.qz-disabled]': 'isDisabled()',
    '[attr.data-qz-dragging]': 'isDragging() ? "" : null',
    '[attr.data-qz-disabled]': 'isDisabled() ? "" : null',
    '(pointerdown)': 'onPress($event)',
    '(mousedown)': 'onPress($event)',
    '(dragstart)': 'onDragStart($event)',
    '(dragend)': 'onDragEnd($event)',
  },
})
export class DraggableDirective {
  private destroyRef = inject(DestroyRef);
  private elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private dragDropService = inject(DragDropService);
  private renderer = inject(Renderer2);
  private document = inject(DOCUMENT);
  private platformId = inject(PLATFORM_ID);
  private isBrowser = isPlatformBrowser(this.platformId);

  /** Configuration object */
  readonly qzDraggable = input<DragDropConfig | string>({});
  /** Data to transfer during drag */
  readonly qzDraggableData = input<unknown>(undefined);
  /** Drag type for categorization */
  readonly qzDraggableType = input('default');
  /** Whether dragging is disabled */
  readonly qzDraggableDisabled = input(false, {
    transform: booleanAttribute,
  });
  /** Drag handle selector */
  readonly qzDraggableHandle = input<string | null>(null);

  /** Emitted when drag starts */
  readonly qzDragStart = output<QzDragInfo>();
  /** Emitted when drag ends */
  readonly qzDragEnd = output<QzDragEndInfo>();

  readonly isDragging = signal(false);
  private dragImage: HTMLElement | null = null;
  /** Element that received the last press: native `dragstart` targets the draggable, not the handle. */
  private pressTarget: EventTarget | null = null;

  constructor() {
    // A source removed mid-drag never receives `dragend`: release the global drag state and
    // the off-screen drag image here so nothing outlives the element.
    this.destroyRef.onDestroy(() => {
      this.removeDragImage();
      this.endOwnDrag(false);
    });
  }

  /** An explicit input wins; the object config remains a convenient shorthand. */
  readonly isDisabled = computed(
    () => this.qzDraggableDisabled() || this.getConfig().disabled === true,
  );

  private getConfig(): DragDropConfig {
    const cfg = this.qzDraggable();
    return typeof cfg === 'object' && cfg !== null ? cfg : {};
  }

  /**
   * Host listener for `pointerdown`/`mousedown` (records which element was pressed so `qzDraggableHandle`
   * can accept or cancel a native drag).
   *
   * Implementation detail: it is public only because it is an Angular host-listener target. It is not a
   * supported consumer API and is listed for the pre-freeze review in `docs/api/accidental-public-api.md`.
   */
  onPress(event: Event): void {
    this.pressTarget = event.target;
  }

  onDragStart(event: DragEvent): void {
    // `dragstart` bubbles: only the innermost draggable owns the gesture.
    if (handledDragStarts.has(event)) return;

    const pressTarget = this.pressTarget;
    this.pressTarget = null;
    if (this.isDisabled() || !this.isAllowedHandle(event, pressTarget)) {
      event.preventDefault();
      return;
    }
    handledDragStarts.add(event);

    this.isDragging.set(true);
    const element = this.elementRef.nativeElement;

    const config = this.getConfig();
    const dragData = this.qzDraggableData() ?? config.data;
    this.dragDropService.startDrag(dragData, element, this.qzDraggableType());

    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', JSON.stringify({ type: this.qzDraggableType() }));

      this.createDragImage(element);
      if (this.dragImage) {
        event.dataTransfer.setDragImage(this.dragImage, 0, 0);
      }
    }

    this.qzDragStart.emit({
      data: dragData,
      element,
      event,
    });
  }

  onDragEnd(event: DragEvent): void {
    // `dragend` bubbles from nested draggables; only the element that started the drag ends it.
    if (!this.isDragging()) return;
    this.isDragging.set(false);
    const element = this.elementRef.nativeElement;

    this.removeDragImage();

    const dropped = event.dataTransfer?.dropEffect !== 'none';

    this.qzDragEnd.emit({
      data: this.dragDropService.dragData(),
      element,
      event,
      dropped,
    });

    this.endOwnDrag(dropped);
  }

  /** Ends the global drag only if this element still owns it — never a newer drag. */
  private endOwnDrag(dropped: boolean): void {
    if (this.dragDropService.sourceElement() === this.elementRef.nativeElement) {
      this.dragDropService.endDrag(dropped);
    }
  }

  private createDragImage(original: HTMLElement): void {
    this.removeDragImage();

    if (!this.isBrowser || !this.document.body) {
      return;
    }

    this.dragImage = original.cloneNode(true) as HTMLElement;
    this.renderer.setStyle(this.dragImage, 'position', 'fixed');
    this.renderer.setStyle(this.dragImage, 'top', '-1000px');
    this.renderer.setStyle(this.dragImage, 'pointer-events', 'none');
    this.renderer.setStyle(this.dragImage, 'z-index', '9999');
    this.renderer.setStyle(this.dragImage, 'width', original.offsetWidth + 'px');
    // The clone is a picture, not content: keep ids unique and hide it from assistive technology.
    this.dragImage.removeAttribute('id');
    this.dragImage.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    this.renderer.setAttribute(this.dragImage, 'aria-hidden', 'true');

    this.renderer.appendChild(this.document.body, this.dragImage);
  }

  private removeDragImage(): void {
    if (!this.dragImage) {
      return;
    }

    if (this.document.body) {
      this.renderer.removeChild(this.document.body, this.dragImage);
    }
    this.dragImage = null;
  }

  private isAllowedHandle(event: DragEvent, pressTarget: EventTarget | null): boolean {
    const selector = this.qzDraggableHandle() ?? this.getConfig().handle;
    if (!selector) return true;

    // Real browsers target `dragstart` at the draggable itself; the handle is whatever was
    // pressed. Synthetic events (and some engines) target the handle directly.
    const target = pressTarget instanceof Element ? pressTarget : event.target;
    if (!(target instanceof Element)) return false;

    const handle = target.closest(selector);
    return !!handle && this.elementRef.nativeElement.contains(handle);
  }
}
