import { Injectable, TemplateRef, ViewContainerRef, inject, DOCUMENT } from '@angular/core';
import { OverlayService, OverlayRef, type OverlayConfig } from '@quartz-headless/core';
import { TooltipConfig, DEFAULT_TOOLTIP_CONFIG } from './tooltip.types';

@Injectable({ providedIn: 'root' })
export class TooltipService {
  private readonly document = inject(DOCUMENT);
  private readonly overlayService = inject(OverlayService);

  /**
   * Creates a tooltip using OverlayService. Useful for programmatic control.
   */
  create(
    templateRef: TemplateRef<unknown>,
    viewContainerRef: ViewContainerRef,
    anchorEl: HTMLElement,
    config: Partial<TooltipConfig> = {},
    context?: object,
  ): OverlayRef {
    return this.overlayService.create(
      templateRef,
      viewContainerRef,
      anchorEl,
      this.overlayConfig(config, context),
    );
  }

  createTextOverlay(
    text: string,
    viewContainerRef: ViewContainerRef,
    anchorEl: HTMLElement,
    config: Partial<TooltipConfig> = {},
  ): OverlayRef {
    const element = this.buildTextElement(text);
    // Hoverable (WCAG 1.4.13): the pointer can move onto the tooltip without it disappearing.
    element.style.pointerEvents = 'auto';
    return this.overlayService.createWithElement(
      element,
      viewContainerRef,
      anchorEl,
      this.overlayConfig(config),
    );
  }

  private overlayConfig(config: Partial<TooltipConfig>, context?: object): Partial<OverlayConfig> {
    const resolved: TooltipConfig = { ...DEFAULT_TOOLTIP_CONFIG, ...config };
    return {
      placement: resolved.placement,
      offset: resolved.offset,
      axisOffset: resolved.axisOffset,
      collisionPadding: resolved.collisionPadding,
      shift: resolved.shift,
      fallbackPlacements: resolved.fallbackPlacements,
      portalContainer: resolved.portalContainer,
      scrollPolicy: resolved.scrollPolicy,
      closeOnClickOutside: false,
      closeOnEscape: false,
      closeOnScroll: false,
      flip: resolved.flip ?? true,
      flipAxis: resolved.flipAxis ?? 'main',
      matchAnchorWidth: false,
      arrowSize: resolved.arrowSize,
      arrowPadding: resolved.arrowPadding,
      context,
    };
  }

  /**
   * Creates a simple text tooltip element for string-based tooltips.
   * Returns the HTMLElement that was created and appended to body.
   *
   * Safe to call during SSR: returns a detached element so the tooltip can be
   * positioned later in the browser without throwing on the server.
   */
  createTextElement(text: string): HTMLElement {
    const el = this.buildTextElement(text);
    el.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      z-index: 9999;
      pointer-events: none;
    `;

    if (this.document.defaultView && this.document.body) {
      this.document.body.appendChild(el);
    }

    return el;
  }

  private buildTextElement(text: string): HTMLElement {
    const el = this.document.createElement('div');
    el.textContent = text;
    el.className = 'qz-tooltip';
    el.setAttribute('role', 'tooltip');
    el.setAttribute('data-qz-tooltip', '');
    return el;
  }
}
