import { DestroyRef, TemplateRef, ViewContainerRef, EmbeddedViewRef } from '@angular/core';
import { Subject } from 'rxjs';
import {
  OverlayAnchor,
  OverlayConfig,
  OverlayPosition,
  OverlayVirtualAnchor,
} from './overlay.types';
import { calculateOverlayPosition } from './overlay-position';
import { calculateArrowGeometry } from './overlay-arrow';
import { createDismissController, type DismissController } from '../dismiss';
import { resolveDirection } from '../directionality';
import type { OverlayArrowGeometry } from './overlay-arrow';

export class OverlayRef {
  private viewRef: EmbeddedViewRef<unknown> | null = null;
  private wrapperEl: HTMLElement | null = null;
  private anchor: OverlayAnchor;
  private clickOutsideTimer: ReturnType<typeof setTimeout> | null = null;
  private dismissController: DismissController | null = null;
  // Bumped on every open/close/destroy. Deferred work captures the value it was scheduled
  // under and bails out when it no longer matches, so a callback from an earlier opening
  // session can never touch a later one.
  #session = 0;
  #cancelFrame: (() => void) | null = null;
  #outsideArmed = false;
  #scrollArmed = false;
  #destroyed = false;
  #unregisterElementOwner: (() => void) | null = null;
  #untrack: (() => void) | null = null;
  #surface: HTMLElement | null = null;
  #rootObserver: MutationObserver | null = null;
  #resizeObserver: ResizeObserver | null = null;

  /**
   * Plain `Subject` on purpose: an overlay is reusable (open/close/open), so replaying
   * the last close would fire immediately on every new subscription and read as a close
   * that never happened. `DialogRef` is one-shot and uses `ReplaySubject(1)` instead.
   */
  #closed$ = new Subject<void>();
  readonly closed$ = this.#closed$.asObservable();

  #mounted$ = new Subject<HTMLElement>();
  readonly mounted$ = this.#mounted$.asObservable();

  #position$ = new Subject<OverlayPosition>();
  readonly position$ = this.#position$.asObservable();

  #lastPosition: OverlayPosition | null = null;
  /** The most recent position while open (`null` before the first measurement and after close). */
  get position(): OverlayPosition | null {
    return this.#lastPosition;
  }

  constructor(
    private templateRef: TemplateRef<unknown> | HTMLElement,
    private viewContainerRef: ViewContainerRef,
    anchor: OverlayAnchor,
    private containerEl: HTMLElement | null,
    private config: OverlayConfig,
    private document: Document,
  ) {
    this.anchor = anchor;
  }

  get isOpen(): boolean {
    return this.wrapperEl !== null;
  }

  open(): void {
    if (this.#destroyed || this.isOpen) return;

    // A disconnected anchor is closed on the initial measurement, allowing synchronous mounting.
    // SSR guard: do not attach to the DOM when there is no browser window.
    if (!this.document.defaultView || !this.containerEl?.isConnected) {
      return;
    }

    // Re-append the shared container to move it to the end of <body>'s children. Every
    // overlay-based primitive (Menu/Select/Popover/Tooltip) shares one persistent container;
    // without this, a container created before a given Dialog opens would stay earlier in
    // DOM order than the Dialog's own backdrop/wrapper (same z-index), so an overlay nested
    // inside that Dialog would render behind it. appendChild on an attached node moves it.
    if (this.containerEl !== this.config.portalContainer) {
      this.document.body.appendChild(this.containerEl);
    }

    // Create wrapper and append to container (body portal)
    this.wrapperEl = this.document.createElement('div');
    this.wrapperEl.style.cssText = `
      position: fixed;
      opacity: 0;
      top: 0;
      left: 0;
      z-index: var(--qz-overlay-z-index, 9999);
      pointer-events: none;
      width: max-content;
      max-width: 100vw;
    `;
    // `max-content` measures the surface by its own content, not by the space left in the
    // containing block. The overlay container is 0x0, and when an ancestor makes it the
    // containing block of the fixed wrapper (transform, contain, filter), shrink-to-fit would
    // otherwise collapse to the min-content width and wrap the text before it is positioned.
    this.containerEl.appendChild(this.wrapperEl);

    // Render template into the wrapper
    const session = ++this.#session;
    if (!('nodeType' in this.templateRef)) {
      this.viewRef = this.viewContainerRef.createEmbeddedView(
        this.templateRef,
        this.config.context,
      );
      this.viewRef.detectChanges();
      // Angular can tear down the consumer view without calling close (e.g. route change).
      this.viewRef.onDestroy(() => {
        if (this.#session === session) this.#close(true);
      });

      // Every root node moves, not only elements: control flow anchors (`@if`, `@for`, `@switch`)
      // are comments, and Angular renders later content next to its anchor.
      this.wrapperEl.append(...[...(this.viewRef.rootNodes as Node[])].sort(byDocumentOrder));
      this.#watchRootNodes(session);
    } else {
      this.wrapperEl.appendChild(this.templateRef);
      this.#unregisterElementOwner =
        this.viewContainerRef.injector.get(DestroyRef, null)?.onDestroy(() => {
          if (this.#session === session) this.close();
        }) ?? null;
    }

    // Register the dismiss layer synchronously so layer order matches open order even when
    // another layer opens before the next animation frame.
    this.attachListeners();

    this.#syncSurface();
    // A subscriber may have closed (or reopened) the overlay synchronously.
    if (this.#session !== session) return;

    // Position after render so we have real dimensions
    this.#cancelFrame = this.queueFrame(() => {
      this.#cancelFrame = null;
      if (!this.isOpen || this.#session !== session) return;
      this.#scrollArmed = true;
      this.updatePosition();
      if (this.#session === session) this.wrapperEl?.style.removeProperty('opacity');
      this.#startTracking(session);
    });
  }

  close(): void {
    this.#close(false);
  }

  /**
   * `viewDestroying`: Angular is already tearing the embedded view down (host destroyed). The
   * view must NOT be destroyed again from here — doing so re-entrantly detaches it from its
   * container while Angular is walking the view tree, which makes Angular skip the cleanup of
   * every ancestor view (a Dialog hosting this overlay would never close).
   */
  #close(viewDestroying: boolean): void {
    if (!this.isOpen) return;
    this.#session++;
    this.#cancelFrame?.();
    this.#cancelFrame = null;
    this.#untrack?.();
    this.#untrack = null;
    this.#rootObserver?.disconnect();
    this.#rootObserver = null;
    this.#surface = null;
    this.detachListeners();
    this.#unregisterElementOwner?.();
    this.#unregisterElementOwner = null;

    // Clear state before destroying the view: viewRef.destroy() re-enters close() through
    // the onDestroy hook above, which must see an already-closed overlay.
    const viewRef = this.viewRef;
    const wrapperEl = this.wrapperEl;
    this.viewRef = null;
    this.wrapperEl = null;
    this.#lastPosition = null;
    if (!viewDestroying) viewRef?.destroy();
    wrapperEl?.remove();

    this.#closed$.next();
  }

  toggle(): void {
    this.isOpen ? this.close() : this.open();
  }

  setVirtualAnchor(anchor: OverlayVirtualAnchor): void {
    this.setAnchor(anchor);
  }

  /**
   * Replaces the anchor and re-positions. While open, size tracking moves to the new anchor.
   * The scroll containers that dismiss the overlay (`closeOnScroll`) stay those found at open.
   */
  setAnchor(anchor: OverlayAnchor): void {
    const previous = this.getAnchorElement();
    this.anchor = anchor;
    if (this.#untrack && this.getAnchorElement() !== previous) {
      this.#untrack();
      this.#startTracking(this.#session);
    }
    this.updatePosition();
  }

  updatePosition(): void {
    if (!this.wrapperEl) return;

    // An element anchor that left the document has no geometry to follow: close.
    if (
      !this.wrapperEl.isConnected ||
      (!isVirtualAnchor(this.anchor) && !this.anchor.isConnected)
    ) {
      this.close();
      return;
    }

    const surface = this.#surface;
    if (!surface) return;

    const anchorRect = this.getAnchorRect();
    const portal = this.getPortalCoordinates();

    if (this.config.matchAnchorWidth) {
      surface.style.width = `${anchorRect.width / portal.x}px`;
    }

    const pos = calculateOverlayPosition(
      anchorRect,
      surface,
      this.config.placement,
      this.config.offset,
      this.config.flip,
      this.config.flipAxis,
      this.getViewport(),
      resolveDirection(this.getAnchorElement() ?? this.document.documentElement),
      this.config,
      portal,
    );

    const left = (pos.left - portal.left) / portal.x;
    const top = (pos.top - portal.top) / portal.y;
    this.wrapperEl.style.transform = `translate(${left}px, ${top}px)`;

    if (this.config.arrowSize !== undefined) {
      const arrow = calculateArrowGeometry(
        {
          left: (anchorRect.left - portal.left) / portal.x,
          width: anchorRect.width / portal.x,
          top: (anchorRect.top - portal.top) / portal.y,
          height: anchorRect.height / portal.y,
        },
        {
          left,
          top,
          width: surface.offsetWidth,
          height: surface.offsetHeight,
        },
        pos.placement,
        { size: this.config.arrowSize, padding: this.config.arrowPadding },
      );
      pos.arrow = arrow;
      applyArrowAttributes(surface, arrow);
    }
    this.#lastPosition = pos;
    this.#position$.next(pos);
  }

  // ── Surface ──────────────────────────────────────────────────────────────

  /** Follows root nodes that Angular adds, replaces or removes while the overlay is open. */
  #watchRootNodes(session: number): void {
    const ViewMutationObserver = this.document.defaultView?.MutationObserver;
    if (!ViewMutationObserver || !this.wrapperEl) return;
    this.#rootObserver = new ViewMutationObserver(() => {
      if (this.#session !== session) return;
      this.#syncSurface();
      // Before the first frame the pending initial measurement covers this change. Afterwards
      // measure now, before the browser paints the new content at the old position.
      if (this.#session === session && this.#untrack) this.updatePosition();
    });
    this.#rootObserver.observe(this.wrapperEl, { childList: true });
  }

  /**
   * The surface is the element that is measured, tracked and announced through `mounted$`: the
   * first root element or, for a template that renders only text, the wrapper itself.
   */
  #syncSurface(): void {
    const wrapper = this.wrapperEl;
    if (!wrapper) return;

    let hasText = false;
    for (const node of Array.from(wrapper.childNodes)) {
      if (isElementNode(node)) (node as HTMLElement).style.pointerEvents = 'auto';
      else if (node.nodeType === 3 && node.textContent?.trim()) hasText = true;
    }
    // The wrapper lets the pointer through; text has no box of its own to opt back in.
    wrapper.style.pointerEvents = hasText ? 'auto' : 'none';

    const previous = this.#surface;
    const surface = (wrapper.firstElementChild as HTMLElement | null) ?? (hasText ? wrapper : null);
    if (!surface || surface === previous) return;

    this.#surface = surface;
    if (previous) {
      // The replacement keeps the identity that `aria-controls` / `aria-describedby` point at.
      if (previous.id && !surface.id && !previous.isConnected) surface.id = previous.id;
      this.#resizeObserver?.unobserve(previous);
    }
    // Border box: padding and border changes move edges too, and the default content box
    // would not report them.
    this.#resizeObserver?.observe(surface, { box: 'border-box' });
    if (!previous) this.#mounted$.next(surface);
  }

  // ── Listeners ──────────────────────────────────────────────────────────────

  private attachListeners(): void {
    const { closeOnEscape, closeOnClickOutside } = this.config;
    const closeOnScroll = this.scrollPolicy === 'close';
    if (!closeOnEscape && !closeOnClickOutside && !closeOnScroll) return;

    // One controller for the whole open session, so the overlay keeps a single stable slot
    // in the layer stack. Outside-pointer is armed one tick later to avoid catching the very
    // gesture that opened the overlay.
    this.#outsideArmed = false;
    this.dismissController = createDismissController({
      document: this.document,
      escape: closeOnEscape,
      outsidePointer: closeOnClickOutside,
      scroll: closeOnScroll,
      rootElements: () => [this.wrapperEl],
      excludeElements: () => [this.getAnchorElement(), ...(this.config.dismissExclusions ?? [])],
      scrollTargets: () =>
        getOverlayScrollTargets(this.anchor, this.document, this.config.portalContainer),
      onDismiss: (reason, event) => {
        if (reason === 'outside-pointer' && !this.#outsideArmed) return;
        // Scrolls caused by opening itself (autofocus scrolling the panel into view) happen
        // before the first frame and must not dismiss it.
        if (reason === 'scroll' && !this.#scrollArmed) return;
        if (reason === 'escape') event.stopPropagation();
        this.close();
      },
    });

    if (closeOnClickOutside) {
      const session = this.#session;
      this.clickOutsideTimer = setTimeout(() => {
        this.clickOutsideTimer = null;
        if (this.#session === session) this.#outsideArmed = true;
      });
    }
  }

  private detachListeners(): void {
    if (this.clickOutsideTimer !== null) {
      clearTimeout(this.clickOutsideTimer);
      this.clickOutsideTimer = null;
    }
    this.#outsideArmed = false;
    this.#scrollArmed = false;

    this.dismissController?.destroy();
    this.dismissController = null;
  }

  /**
   * Geometry contract while open: the overlay re-positions on window resize, on size changes
   * of the overlay content or the anchor element (ResizeObserver) and — when `closeOnScroll`
   * is off — on scroll of any ancestor. Updates are coalesced to one per animation frame.
   * A removed anchor closes the overlay.
   */
  #startTracking(session: number): void {
    const view = this.document.defaultView;
    if (!view || this.#session !== session) return;

    let pending: (() => void) | null = null;
    const schedule = () => {
      if (pending) return;
      pending = this.queueFrame(() => {
        pending = null;
        if (this.#session === session) this.updatePosition();
      });
    };

    const cleanups: Array<() => void> = [() => pending?.()];

    view.addEventListener('resize', schedule);
    cleanups.push(() => view.removeEventListener('resize', schedule));

    if (this.scrollPolicy === 'reposition') {
      this.document.addEventListener('scroll', schedule, { capture: true, passive: true });
      cleanups.push(() =>
        this.document.removeEventListener('scroll', schedule, {
          capture: true,
        } as EventListenerOptions),
      );
    }

    const ViewResizeObserver = view.ResizeObserver;
    if (ViewResizeObserver) {
      const observer = new ViewResizeObserver(schedule);
      this.#resizeObserver = observer;
      if (this.#surface) observer.observe(this.#surface, { box: 'border-box' });
      const anchorEl = this.getAnchorElement();
      if (anchorEl) observer.observe(anchorEl, { box: 'border-box' });
      if (this.config.portalContainer && this.containerEl === this.config.portalContainer) {
        observer.observe(this.config.portalContainer, { box: 'border-box' });
      }
      cleanups.push(() => {
        observer.disconnect();
        this.#resizeObserver = null;
      });
    }

    const ViewMutationObserver = view.MutationObserver;
    if (ViewMutationObserver) {
      const anchor = this.getAnchorElement();
      const container = this.containerEl;
      const observer = new ViewMutationObserver(() => {
        if (this.#session !== session) return;
        if (!container?.isConnected || (anchor && !anchor.isConnected)) this.close();
      });
      // Watch the ancestry for removal without observing unrelated subtree mutations.
      for (const element of [anchor, container]) {
        for (let node: Node | null = element?.parentNode ?? null; node; node = node.parentNode) {
          observer.observe(node, { childList: true });
        }
      }
      cleanups.push(() => observer.disconnect());
    }

    this.#untrack = () => cleanups.forEach((cleanup) => cleanup());
  }

  private get scrollPolicy(): NonNullable<OverlayConfig['scrollPolicy']> {
    return this.config.scrollPolicy ?? (this.config.closeOnScroll ? 'close' : 'reposition');
  }

  private getPortalCoordinates(): { left: number; top: number; x: number; y: number } {
    const wrapper = this.wrapperEl;
    if (!wrapper || this.containerEl !== this.config.portalContainer) {
      return { top: 0, left: 0, x: 1, y: 1 };
    }
    // A fixed descendant can be relative to a transformed ancestor instead of the viewport.
    // Measure its local origin and the size of one local unit along each viewport axis.
    wrapper.style.transform = 'none';
    const origin = wrapper.getBoundingClientRect();
    wrapper.style.transform = 'translate(100px, 100px)';
    const translated = wrapper.getBoundingClientRect();
    return {
      top: origin.top,
      left: origin.left,
      x: (translated.left - origin.left) / 100 || 1,
      y: (translated.top - origin.top) / 100 || 1,
    };
  }

  private getAnchorElement(): HTMLElement | null {
    return isVirtualAnchor(this.anchor) ? null : this.anchor;
  }

  private getAnchorRect(): DOMRect {
    if (!isVirtualAnchor(this.anchor)) {
      return this.anchor.getBoundingClientRect();
    }

    const width = this.anchor.width ?? 0;
    const height = this.anchor.height ?? 0;
    const ViewDOMRect = this.document.defaultView?.DOMRect;

    if (ViewDOMRect) {
      return new ViewDOMRect(this.anchor.x, this.anchor.y, width, height);
    }

    return {
      x: this.anchor.x,
      y: this.anchor.y,
      top: this.anchor.y,
      left: this.anchor.x,
      right: this.anchor.x + width,
      bottom: this.anchor.y + height,
      width,
      height,
      toJSON: () => ({}),
    } as DOMRect;
  }

  private getViewport(): { width: number; height: number } {
    const view = this.document.defaultView;
    return {
      width: view?.innerWidth ?? this.document.documentElement.clientWidth,
      height: view?.innerHeight ?? this.document.documentElement.clientHeight,
    };
  }

  /** Schedules `callback` for the next frame and returns a function that cancels it. */
  private queueFrame(callback: () => void): () => void {
    const view = this.document.defaultView;
    if (view?.requestAnimationFrame) {
      const id = view.requestAnimationFrame(callback);
      return () => view.cancelAnimationFrame(id);
    }
    const id = setTimeout(callback);
    return () => clearTimeout(id);
  }

  destroy(): void {
    if (this.#destroyed) return;
    this.#destroyed = true;
    this.close();
    this.#closed$.complete();
    this.#mounted$.complete();
    this.#position$.complete();
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Mirrors arrow geometry onto a surface element so consumers can style an arrow in plain CSS:
 * `data-side`, `data-placement` and `--qz-arrow-x`/`--qz-arrow-y` (px; removed while the arrow is
 * unavailable, with `data-qz-arrow="hidden"`).
 */
export function applyArrowAttributes(el: HTMLElement, arrow: OverlayArrowGeometry): void {
  el.setAttribute('data-side', arrow.side);
  el.setAttribute('data-placement', arrow.placement);
  if (arrow.available && arrow.offset !== null) {
    el.removeAttribute('data-qz-arrow');
    const axisProp = arrow.axis === 'x' ? '--qz-arrow-x' : '--qz-arrow-y';
    const otherProp = arrow.axis === 'x' ? '--qz-arrow-y' : '--qz-arrow-x';
    el.style.setProperty(axisProp, `${arrow.offset}px`);
    el.style.removeProperty(otherProp);
  } else {
    el.setAttribute('data-qz-arrow', 'hidden');
    el.style.removeProperty('--qz-arrow-x');
    el.style.removeProperty('--qz-arrow-y');
  }
}

function isVirtualAnchor(anchor: OverlayAnchor): anchor is OverlayVirtualAnchor {
  return !('getBoundingClientRect' in anchor);
}

/** `rootNodes` lists a control flow anchor before its content; the DOM has it after. */
function byDocumentOrder(a: Node, b: Node): number {
  const position = a.compareDocumentPosition(b);
  if (position & 1) return 0; // Disconnected from each other: no order to preserve.
  return position & 4 ? -1 : position & 2 ? 1 : 0;
}

function isElementNode(node: unknown): node is Element {
  return !!node && typeof node === 'object' && 'nodeType' in node && node.nodeType === 1;
}

export function getScrollParents(
  anchor: OverlayAnchor,
  document: Document,
): (Element | Document)[] {
  return getOverlayScrollTargets(anchor, document);
}

export function getOverlayScrollTargets(
  anchor: OverlayAnchor,
  document: Document,
  portal?: HTMLElement | null,
): (Element | Document)[] {
  const targets = new Set<Element | Document>();
  const anchorParent = isVirtualAnchor(anchor) ? null : anchor.parentElement;

  for (const element of [anchorParent, portal]) {
    let current = element;
    while (current && current !== document.body) {
      const style = document.defaultView?.getComputedStyle(current);
      if (!style) break;

      const { overflow, overflowX, overflowY } = style;
      if (/auto|scroll|overlay/.test(overflow + overflowX + overflowY)) {
        targets.add(current);
      }
      current = current.parentElement;
    }
  }

  targets.add(document);
  return [...targets];
}
