import {
  Directive,
  ElementRef,
  input,
  computed,
  signal,
  OnDestroy,
  inject,
  afterNextRender,
  PLATFORM_ID,
} from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import type { VirtualScrollRow } from './virtual-scroll.types';

const DEFAULT_BUFFER = 5;

/**
 * Virtual scroll directive that calculates which items should be rendered
 * based on the viewport size and scroll position.
 *
 * Apply it to the scrollable container. The consumer is responsible for
 * rendering the items using `visibleItems()` and setting the content height.
 *
 * When the rows contain nothing focusable, make the viewport itself focusable and name it
 * (`tabindex="0"`, `role="region"`, `aria-label`), so keyboard users can scroll it with the arrow
 * keys: Firefox and Safari do not make scroll containers focusable on their own (WCAG 2.1.1).
 * Leave them off when a composite widget owns focus, such as a virtual Select or Combobox listbox.
 *
 * @usage
 * ```html
 * <div
 *   qzVirtualScroll
 *   [items]="items"
 *   [itemSize]="50"
 *   #vs="qzVirtualScroll"
 *   class="viewport"
 *   tabindex="0"
 *   role="region"
 *   aria-label="Users"
 * >
 *   <div class="content" [style.height.px]="vs.contentHeight()">
 *     @for (row of vs.visibleItems(); track row.index) {
 *       <div class="item" [style.top.px]="row.offset">
 *         {{ row.item.name }}
 *       </div>
 *     }
 *   </div>
 * </div>
 * ```
 */
@Directive({
  selector: '[qzVirtualScroll]',
  exportAs: 'qzVirtualScroll',
  standalone: true,
})
export class VirtualScrollDirective<T> implements OnDestroy {
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  /** Full array of items to virtualize. */
  readonly items = input.required<T[]>();

  /** Fixed pixel height of each item. */
  readonly itemSize = input.required<number>();

  /** Extra items to render outside the viewport (default 5). */
  readonly buffer = input<number>(5);

  /** Current scroll top position of the viewport. */
  #scrollTop = signal(0);

  /** Measured height of the viewport element. */
  #viewportHeight = signal(0);

  #resizeObserver: ResizeObserver | null = null;

  /** Item size normalized to a usable value: finite and strictly positive, otherwise 0. */
  readonly #size = computed(() => {
    const size = this.itemSize();
    return Number.isFinite(size) && size > 0 ? size : 0;
  });

  /** Buffer normalized to a non-negative integer. Non-finite values fall back to the default. */
  readonly #buffer = computed(() => {
    const buffer = this.buffer();
    if (typeof buffer !== 'number' || Number.isNaN(buffer)) return DEFAULT_BUFFER;
    if (buffer === Infinity) return DEFAULT_BUFFER;
    return Math.max(0, Math.floor(buffer));
  });

  /**
   * Total scrollable content height in pixels (`count * itemSize`).
   * `0` for an empty collection or when `itemSize` is not a finite positive number.
   */
  readonly contentHeight = computed(() => this.items().length * this.#size());

  /** Largest meaningful scroll offset for the current geometry. */
  readonly #maxScroll = computed(() => Math.max(0, this.contentHeight() - this.#viewportHeight()));

  /**
   * Scroll offset used for windowing: the raw host offset clamped into the valid range, so a
   * collection that shrinks (or a stale/overscrolled value) can never push the window past
   * the end and leave a blank viewport.
   */
  readonly #effectiveScrollTop = computed(() =>
    Math.min(Math.max(0, this.#scrollTop()), this.#maxScroll()),
  );

  /**
   * First index that should be rendered (includes the buffer). Always within `[0, count - 1]`
   * for a non-empty collection; `0` otherwise.
   */
  readonly startIndex = computed(() => {
    const size = this.#size();
    const count = this.items().length;
    if (size === 0 || count === 0) return 0;

    const rawIndex = Math.floor(this.#effectiveScrollTop() / size);
    return Math.min(count - 1, Math.max(0, rawIndex - this.#buffer()));
  });

  /**
   * Last index that should be rendered (includes the buffer). `-1` when there is nothing to
   * render (empty collection or invalid `itemSize`); otherwise within `[0, count - 1]`.
   */
  readonly endIndex = computed(() => {
    const size = this.#size();
    const count = this.items().length;
    if (size === 0 || count === 0) return -1;

    const rawIndex = Math.ceil((this.#effectiveScrollTop() + this.#viewportHeight()) / size);
    return Math.min(count - 1, Math.max(0, rawIndex + this.#buffer()));
  });

  /** Items currently visible (plus buffer) with their pixel offsets. */
  readonly visibleItems = computed<VirtualScrollRow<T>[]>(() => {
    const items = this.items();
    const size = this.#size();
    const start = this.startIndex();
    const end = this.endIndex();

    if (size === 0 || start > end || items.length === 0) return [];

    const result: VirtualScrollRow<T>[] = [];
    for (let i = start; i <= end; i++) {
      result.push({
        item: items[i],
        index: i,
        offset: i * size,
      });
    }
    return result;
  });

  /** Number of items in the data set. */
  readonly count = computed(() => this.items().length);

  #onResize = (): void => this.#measure();
  #scrollOptions: AddEventListenerOptions = { passive: true };
  #resizeView: Window | null = null;

  constructor() {
    const host = this.elementRef.nativeElement;

    // Listen to scroll events
    host.addEventListener('scroll', this.#onScroll, this.#scrollOptions);

    // Measure after first render so layout exists; also adopts an initial scroll position.
    afterNextRender(() => this.#measure());

    if (this.isBrowser) {
      if (typeof ResizeObserver !== 'undefined') {
        // The observer owns container size changes (CSS, sidebars, hidden → visible).
        this.#resizeObserver = new ResizeObserver(() => this.#measure());
        this.#resizeObserver.observe(host);
      } else {
        // Environments without ResizeObserver fall back to the host document's window.
        this.#resizeView = host.ownerDocument?.defaultView ?? this.document.defaultView;
        this.#resizeView?.addEventListener('resize', this.#onResize);
      }
    }
  }

  ngOnDestroy(): void {
    const host = this.elementRef.nativeElement;
    host.removeEventListener('scroll', this.#onScroll, this.#scrollOptions);
    this.#resizeView?.removeEventListener('resize', this.#onResize);
    this.#resizeView = null;
    this.#resizeObserver?.disconnect();
    this.#resizeObserver = null;
  }

  /**
   * Scroll the viewport so that the item at `index` is at the top. The index is clamped into
   * `[0, count - 1]` (fractional values are floored); a non-finite index, an empty collection
   * or an invalid `itemSize` is a no-op.
   */
  scrollToIndex(index: number, behavior: ScrollBehavior = 'smooth'): void {
    const size = this.#size();
    const count = this.items().length;
    if (size === 0 || count === 0 || !Number.isFinite(index)) return;
    const clamped = Math.min(count - 1, Math.max(0, Math.floor(index)));
    this.#scrollTo(clamped * size, behavior);
  }

  /**
   * Scroll to a pixel offset, clamped into `[0, contentHeight - viewportHeight]`. A non-finite
   * offset is a no-op.
   */
  scrollToOffset(offset: number, behavior: ScrollBehavior = 'smooth'): void {
    if (!Number.isFinite(offset)) return;
    this.#scrollTo(offset, behavior);
  }

  #scrollTo(offset: number, behavior: ScrollBehavior): void {
    const top = Math.min(Math.max(0, offset), this.#maxScroll());
    this.elementRef.nativeElement.scrollTo({ top, behavior });
  }

  #onScroll = (): void => {
    this.#scrollTop.set(this.elementRef.nativeElement.scrollTop);
  };

  #measure(): void {
    const host = this.elementRef.nativeElement;
    // Server DOMs (prerender) have no layout: keep the default viewport height instead of throwing.
    if (!this.isBrowser || typeof host.getBoundingClientRect !== 'function') return;
    const rect = host.getBoundingClientRect();
    // Fallback chain: border-box height → clientHeight → 320 (sensible default)
    const h = rect.height || host.clientHeight || 320;
    this.#viewportHeight.set(h);
    // Adopt the real scroll offset (initial scroll position, restored scroll, visibility change).
    this.#scrollTop.set(host.scrollTop);
  }
}
