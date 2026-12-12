import {
  Directive,
  ElementRef,
  TemplateRef,
  ViewContainerRef,
  inject,
  input,
  OnDestroy,
  signal,
  effect,
  type InputSignal,
  type Signal,
  untracked,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Subscription } from 'rxjs';
import { TooltipService } from './tooltip.service';
import {
  TooltipPlacement,
  DEFAULT_TOOLTIP_CONFIG,
  type TooltipContext,
  type TooltipConfig,
} from './tooltip.types';
import {
  OverlayRef,
  createDismissController,
  getOverlayScrollTargets,
  type DismissController,
  type OverlayArrowGeometry,
  QzIdGenerator,
} from '@quartz-headless/core';

/** Minimum ms a tooltip stays after the pointer leaves, so the pointer can reach the tooltip. */
const TOOLTIP_POINTER_GRACE_MS = 100;

/**
 * Headless tooltip directive. Attach to any element to show a tooltip on hover/focus.
 *
 * Usage with string:
 * ```html
 * <button qzTooltip="Save changes" tooltipPlacement="bottom">Save</button>
 * ```
 *
 * Usage with template:
 * ```html
 * <button [qzTooltip]="richTpl" tooltipPlacement="right">Info</button>
 * <ng-template #richTpl>
 *   <div class="my-tooltip"><strong>Rich</strong> content</div>
 * </ng-template>
 * ```
 */
@Directive({
  selector: '[qzTooltip]',
  exportAs: 'qzTooltip',
  standalone: true,
  host: {
    '(mouseenter)': 'onMouseEnter()',
    '(mouseleave)': 'onMouseLeave()',
    '(pointerdown)': 'handlePointerDown()',
    '(focusin)': 'handleFocusIn($event)',
    '(focusout)': 'handleBlur($event)',
  },
})
export class TooltipDirective implements OnDestroy {
  private readonly ids = inject(QzIdGenerator);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private readonly tooltipService = inject(TooltipService);
  private readonly document = inject(DOCUMENT);

  // ── Inputs ──────────────────────────────────────────────────────────────

  /** Tooltip content — plain string or TemplateRef for rich HTML */
  readonly qzTooltip = input<string | TemplateRef<unknown>>('');

  readonly overlayOptions = input<
    Partial<
      Pick<
        TooltipConfig,
        | 'portalContainer'
        | 'scrollPolicy'
        | 'axisOffset'
        | 'collisionPadding'
        | 'shift'
        | 'fallbackPlacements'
        | 'flip'
        | 'flipAxis'
      >
    >
  >({});
  readonly tooltipPlacement = input<TooltipPlacement>('top');
  readonly tooltipDelay = input<number>(DEFAULT_TOOLTIP_CONFIG.showDelay);
  readonly tooltipHideDelay = input<number>(DEFAULT_TOOLTIP_CONFIG.hideDelay);
  readonly tooltipOffset = input<number>(DEFAULT_TOOLTIP_CONFIG.offset);
  readonly tooltipDisabled = input<boolean>(false);
  /**
   * Opts into arrow geometry: the length in px of the arrow you render along the tooltip edge.
   * Leave unset for no arrow data. See {@link TooltipDirective.arrow}.
   */
  readonly tooltipArrowSize: InputSignal<number | undefined> = input<number | undefined>(undefined);
  /** Minimum px between the arrow and either end of the tooltip edge. */
  readonly tooltipArrowPadding = input<number>(0);

  // ── State ────────────────────────────────────────────────────────────────

  private overlayRef: OverlayRef | null = null;
  private templateTooltipChild: HTMLElement | null = null;
  private showTimer: number | null = null;
  private hideTimer: number | null = null;
  private overlayClosedSubscription: Subscription | null = null;
  private overlayMountedSubscription: Subscription | null = null;
  private dismissController: DismissController | null = null;
  // Interaction sources are tracked separately so one ending (pointer leaves, focus leaves)
  // cannot hide a tooltip the other source still asks for.
  private hovered = false;
  private focused = false;
  // The pointer is over the open tooltip itself (WCAG 1.4.13: hoverable content).
  private tooltipHovered = false;
  // The element inside the host that holds focus; it carries the description. `null` = the host.
  private focusTarget: HTMLElement | null = null;
  private removeTooltipHoverListeners: (() => void) | null = null;
  // Set by pressing the trigger (and by focus moving into a modal): hover and the focus that the
  // press itself causes must not reopen the tooltip. Cleared when the pointer leaves the trigger
  // or focus leaves it within the page, so the next enter or keyboard focus shows it again.
  private suppressed = false;
  private removeWindowBlur: (() => void) | null = null;
  // The id this tooltip appended to the host's `aria-describedby` (removed again on teardown).
  private describedId: string | null = null;
  private describedElement: HTMLElement | null = null;

  readonly tooltipId = signal<string | null>(null);

  readonly #arrow = signal<OverlayArrowGeometry | null>(null);
  readonly #resolvedPlacement = signal<TooltipPlacement | null>(null);
  /**
   * Geometry for a consumer-rendered arrow while the tooltip is open (requires
   * `tooltipArrowSize`). Follows the surface after flip, shift and resize. `null` when closed.
   * Check `available` before rendering: it is `false` when no safe position exists.
   */
  readonly arrow: Signal<OverlayArrowGeometry | null> = this.#arrow.asReadonly();
  /** Resolved physical placement after flip; `null` while closed. */
  readonly resolvedPlacement: Signal<TooltipPlacement | null> =
    this.#resolvedPlacement.asReadonly();
  /** Template context for `TemplateRef` content: `let-arrow="arrow" let-placement="placement"`. */
  readonly context: TooltipContext = { arrow: this.arrow, placement: this.resolvedPlacement };
  private positionSubscription: Subscription | null = null;

  // ── Host bindings ────────────────────────────────────────────────────────

  constructor() {
    effect(() => {
      const content = this.qzTooltip();
      const disabled = this.tooltipDisabled();
      untracked(() => {
        // Losing the content — or being disabled while open — must take the tooltip down.
        if (!content || disabled) {
          this.hideImmediately();
          return;
        }
        // Content changed while visible: swap it in place rather than showing stale text.
        if (this.isVisible()) this.render();
      });
    });
  }

  // ── Public API ───────────────────────────────────────────────────────────

  /** Programmatically show the tooltip */
  show(): void {
    if (this.tooltipDisabled()) return;
    this.clearHideTimer();
    if (this.isVisible()) return;

    const view = this.document.defaultView;
    if (!view) return;

    // Drop any pending show so repeated hovers cannot stack up timers.
    this.clearShowTimer();
    this.showTimer = view.setTimeout(() => {
      this.showTimer = null;
      this.render();
    }, this.tooltipDelay());
  }

  /** Programmatically hide the tooltip */
  hide(): void {
    this.scheduleHide(this.tooltipHideDelay());
  }

  private scheduleHide(delay: number): void {
    this.clearShowTimer();
    if (!this.isVisible()) return;

    const view = this.document.defaultView;
    if (!view) {
      this.destroyTooltip();
      return;
    }

    // One pending hide at a time: a second call must not orphan the first timer.
    this.clearHideTimer();
    this.hideTimer = view.setTimeout(() => {
      this.hideTimer = null;
      this.destroyTooltip();
    }, delay);
  }

  ngOnDestroy(): void {
    this.hideImmediately();
  }

  /** Tear the tooltip down now, skipping the hide delay (Escape, destroy, disable). */
  private hideImmediately(): void {
    this.clearShowTimer();
    this.clearHideTimer();
    this.destroyTooltip();
  }

  // ── Private ──────────────────────────────────────────────────────────────

  private isVisible(): boolean {
    return this.overlayRef?.isOpen === true;
  }

  private render(): void {
    const content = this.qzTooltip();
    if (!content) return;

    this.destroyTooltip();
    const config: Partial<TooltipConfig> = {
      ...this.overlayOptions(),
      // Keep scroll dismissal in the tooltip layer that also owns Escape.
      scrollPolicy: this.overlayOptions().scrollPolicy === 'ignore' ? 'ignore' : 'reposition',
      placement: this.tooltipPlacement(),
      offset: this.tooltipOffset(),
      arrowSize: this.tooltipArrowSize(),
      arrowPadding: this.tooltipArrowPadding(),
    };
    const anchor = this.elementRef.nativeElement;
    this.overlayRef =
      typeof content === 'string'
        ? this.tooltipService.createTextOverlay(content, this.viewContainerRef, anchor, config)
        : this.tooltipService.create(content, this.viewContainerRef, anchor, config, this.context);
    this.positionSubscription = this.overlayRef.position$.subscribe((pos) => {
      this.#resolvedPlacement.set(pos.placement);
      this.#arrow.set(pos.arrow ?? null);
    });

    this.overlayMountedSubscription = this.overlayRef.mounted$.subscribe((child) => {
      child.id = child.id || this.generateId();
      this.tooltipId.set(child.id);
      this.addDescription(child.id);
      child.setAttribute('role', 'tooltip');
      this.templateTooltipChild = child;
      this.watchTooltipHover(child);
    });

    this.overlayClosedSubscription = this.overlayRef.closed$.subscribe(() => this.destroyTooltip());
    this.overlayRef.open();
    if (this.overlayRef?.isOpen) this.attachDismissListeners();
  }

  private destroyTooltip(): void {
    this.removeDescription();
    this.removeTooltipHoverListeners?.();
    this.removeTooltipHoverListeners = null;
    this.tooltipHovered = false;
    this.overlayClosedSubscription?.unsubscribe();
    this.overlayClosedSubscription = null;
    this.overlayMountedSubscription?.unsubscribe();
    this.overlayMountedSubscription = null;
    this.positionSubscription?.unsubscribe();
    this.positionSubscription = null;
    this.#arrow.set(null);
    this.#resolvedPlacement.set(null);

    this.templateTooltipChild = null;

    if (this.overlayRef) {
      this.overlayRef.destroy();
      this.overlayRef = null;
    }

    this.detachDismissListeners();
    this.tooltipId.set(null);
  }

  private attachDismissListeners(): void {
    this.dismissController?.destroy();
    this.dismissController = createDismissController({
      document: this.document,
      escape: true,
      scroll: (this.overlayOptions().scrollPolicy ?? 'close') === 'close',
      scrollTargets: () =>
        getOverlayScrollTargets(
          this.elementRef.nativeElement,
          this.document,
          this.overlayOptions().portalContainer,
        ),
      rootElements: () => [this.templateTooltipChild],
      excludeElements: () => [this.elementRef.nativeElement],
      onDismiss: (reason) => {
        // A focused trigger keeps its tooltip through a scroll (the layer repositions): moving
        // focus with Tab scrolls the trigger into view, which must not close what focus opened.
        if (reason === 'scroll' && this.focused) return;
        this.hideImmediately();
      },
    });
    // The window losing focus (another tab, app or an iframe) takes the tooltip down.
    this.removeWindowBlur?.();
    const view = this.document.defaultView;
    if (view) {
      const onWindowBlur = () => this.hideImmediately();
      view.addEventListener('blur', onWindowBlur);
      this.removeWindowBlur = () => view.removeEventListener('blur', onWindowBlur);
    }
  }

  private detachDismissListeners(): void {
    this.dismissController?.destroy();
    this.dismissController = null;
    this.removeWindowBlur?.();
    this.removeWindowBlur = null;
  }

  private clearShowTimer(): void {
    if (this.showTimer !== null) {
      clearTimeout(this.showTimer);
      this.showTimer = null;
    }
  }

  private clearHideTimer(): void {
    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  /**
   * Keeps the tooltip open while the pointer is over it, so it can be read or magnified
   * (WCAG 1.4.13). Leaving the tooltip hides it unless the trigger is still hovered or focused.
   */
  private watchTooltipHover(element: HTMLElement): void {
    this.removeTooltipHoverListeners?.();
    const onEnter = () => {
      this.tooltipHovered = true;
      this.clearHideTimer();
    };
    const onLeave = () => {
      this.tooltipHovered = false;
      if (!this.hovered && !this.focused) this.scheduleHide(this.pointerHideDelay());
    };
    element.addEventListener('mouseenter', onEnter);
    element.addEventListener('mouseleave', onLeave);
    this.removeTooltipHoverListeners = () => {
      element.removeEventListener('mouseenter', onEnter);
      element.removeEventListener('mouseleave', onLeave);
    };
  }

  /** Hide delay after the pointer leaves: never shorter than the time needed to cross the gap. */
  private pointerHideDelay(): number {
    return Math.max(this.tooltipHideDelay(), TOOLTIP_POINTER_GRACE_MS);
  }

  private generateId(): string {
    return this.ids.next('qz-tooltip');
  }

  /** Appends `id` to the host's `aria-describedby`, keeping any descriptions it already has. */
  private addDescription(id: string): void {
    this.removeDescription();
    const host: HTMLElement = this.focusTarget ?? this.elementRef.nativeElement;
    const tokens = (host.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    if (!tokens.includes(id)) tokens.push(id);
    host.setAttribute('aria-describedby', tokens.join(' '));
    this.describedId = id;
    this.describedElement = host;
  }

  /** Removes only this tooltip's id; the attribute goes away only if nothing else remains. */
  private removeDescription(): void {
    if (this.describedId === null || this.describedElement === null) return;
    const host = this.describedElement;
    const tokens = (host.getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .filter((token) => token && token !== this.describedId);
    if (tokens.length) host.setAttribute('aria-describedby', tokens.join(' '));
    else host.removeAttribute('aria-describedby');
    this.describedId = null;
    this.describedElement = null;
  }

  /** Moves the open tooltip's description to the element that now holds focus. */
  private moveDescription(): void {
    const id = this.describedId;
    if (id !== null) this.addDescription(id);
  }

  // ── Host event handlers (declared in host to avoid decorator bloat) ──────

  /** @internal */
  onMouseEnter(): void {
    this.hovered = true;
    if (!this.suppressed) this.show();
  }

  /** @internal */
  onMouseLeave(): void {
    this.hovered = false;
    this.suppressed = false;
    // The grace delay lets the pointer cross the gap onto the tooltip, which then keeps it open.
    if (!this.focused && !this.tooltipHovered) this.scheduleHide(this.pointerHideDelay());
  }

  /**
   * Pressing the trigger (to open a dialog, menu…) hides the tooltip at once and keeps it hidden
   * while the pointer stays on the trigger, even though `hovered` is still true.
   */
  protected handlePointerDown(): void {
    this.suppressed = true;
    this.hideImmediately();
  }

  /** @internal */
  onFocus(): void {
    this.focused = true;
    if (!this.suppressed) this.show();
  }

  /**
   * Focus entering the host or any element inside it (a wrapped native button) shows the
   * tooltip; the description goes on the element that holds focus.
   */
  protected handleFocusIn(event?: FocusEvent): void {
    const host: HTMLElement = this.elementRef.nativeElement;
    const target = event?.target;
    this.focusTarget =
      target instanceof HTMLElement && target !== host && host.contains(target) ? target : null;
    this.moveDescription();
    if (this.focused) return;
    this.onFocus();
  }

  /** @internal */
  onBlur(): void {
    this.handleBlur();
  }

  protected handleBlur(event?: FocusEvent): void {
    // Focus moving between elements inside the host does not leave the trigger.
    const next = event?.relatedTarget;
    const host: HTMLElement = this.elementRef.nativeElement;
    if (next instanceof Node && host.contains(next)) return;
    this.focused = false;
    this.focusTarget = null;
    if (this.movedIntoModal(event)) {
      // A modal now covers the trigger: the hovered pointer must not keep the tooltip above it.
      this.suppressed = true;
      this.hideImmediately();
      return;
    }
    // Focus left within the page, so a later focus is a new one (keyboard, focus return) and may
    // show the tooltip. A blur caused by the window losing focus is not: it returns on refocus.
    if (this.document.hasFocus()) this.suppressed = false;
    if (!this.hovered && !this.tooltipHovered) this.hide();
  }

  private movedIntoModal(event?: FocusEvent): boolean {
    const target = event?.relatedTarget;
    if (!target || typeof (target as Element).closest !== 'function') return false;
    const element = target as Element;
    if (element.closest('[aria-modal="true"]')) return true;
    const dialog = element.closest('dialog');
    if (!dialog) return false;
    try {
      return dialog.matches(':modal');
    } catch {
      // Engines without `:modal`: an open native dialog is the best available signal.
      return dialog.hasAttribute('open');
    }
  }
}
