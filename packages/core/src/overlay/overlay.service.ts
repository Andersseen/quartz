import {
  DestroyRef,
  Injectable,
  TemplateRef,
  ViewContainerRef,
  inject,
  DOCUMENT,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { OverlayRef } from './overlay-ref';
import {
  OverlayAnchor,
  OverlayConfig,
  OverlayVirtualAnchor,
  DEFAULT_OVERLAY_CONFIG,
} from './overlay.types';

@Injectable({ providedIn: 'root' })
export class OverlayService {
  private document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  #containerEl: HTMLElement | null = null;
  // The portal container belongs to this application: destroying the application removes it.
  readonly #releaseContainer = inject(DestroyRef).onDestroy(() => {
    this.#containerEl?.remove();
    this.#containerEl = null;
  });

  private get containerEl(): HTMLElement | null {
    // SSR guard: do not create DOM elements when there is no browser window.
    if (!this.browser || !this.document.defaultView) {
      return null;
    }

    if (!this.#containerEl) {
      this.#containerEl = this.document.createElement('div');
      this.#containerEl.setAttribute('data-qz-overlay-container', '');

      const style = this.#containerEl.style;
      style.setProperty('position', 'fixed');
      style.setProperty('top', '0');
      style.setProperty('left', '0');
      style.setProperty('width', '0');
      style.setProperty('height', '0');
      style.setProperty('z-index', 'var(--qz-overlay-z-index, 9999)');
      style.setProperty('pointer-events', 'none');

      this.document.body.appendChild(this.#containerEl);
    }
    return this.#containerEl;
  }

  /**
   * Creates an OverlayRef for a given anchor element or virtual coordinate anchor and template.
   * Call .open() / .close() / .toggle() on the returned ref.
   *
   * Safe to call during SSR: the overlay is not attached to the DOM until the browser environment
   * is available.
   */
  create(
    templateRef: TemplateRef<unknown>,
    viewContainerRef: ViewContainerRef,
    anchor: OverlayAnchor,
    config: Partial<OverlayConfig> = {},
  ): OverlayRef {
    return this.createRef(templateRef, viewContainerRef, anchor, config);
  }

  /** Mounts a DOM element for the lifetime of the overlay. Supply a detached element. */
  createWithElement(
    element: HTMLElement,
    viewContainerRef: ViewContainerRef,
    anchor: OverlayAnchor,
    config: Partial<OverlayConfig> = {},
  ): OverlayRef {
    return this.createRef(element, viewContainerRef, anchor, config);
  }

  private createRef(
    content: TemplateRef<unknown> | HTMLElement,
    viewContainerRef: ViewContainerRef,
    anchor: OverlayAnchor,
    config: Partial<OverlayConfig>,
  ): OverlayRef {
    const resolvedConfig: OverlayConfig = { ...DEFAULT_OVERLAY_CONFIG, ...config };
    const portal = config.portalContainer;
    const customPortal =
      this.browser && portal?.isConnected && portal.ownerDocument === this.document;
    return new OverlayRef(
      content,
      viewContainerRef,
      anchor,
      customPortal ? portal : this.containerEl,
      resolvedConfig,
      this.document,
    );
  }

  /**
   * Convenience helper for context menus and pointer-driven popovers.
   * Coordinates are viewport-relative, matching MouseEvent.clientX/clientY.
   */
  createAt(
    templateRef: TemplateRef<unknown>,
    viewContainerRef: ViewContainerRef,
    anchor: OverlayVirtualAnchor,
    config: Partial<OverlayConfig> = {},
  ): OverlayRef {
    return this.create(templateRef, viewContainerRef, anchor, config);
  }
}
