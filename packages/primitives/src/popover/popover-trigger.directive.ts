import { DOCUMENT } from '@angular/common';
import {
  Directive,
  ElementRef,
  OnDestroy,
  TemplateRef,
  ViewContainerRef,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  type InputSignal,
  type Signal,
} from '@angular/core';
import { Subscription } from 'rxjs';
import {
  type OverlayOptions,
  type OverlayAnchor,
  OverlayRef,
  OverlayService,
  createDismissController,
  createFocusRestorer,
  type DismissController,
  focusInitialElement,
  focusSafely,
  type FocusRestorer,
  type OverlayArrowGeometry,
  type OverlayFlipAxis,
  type OverlayPlacement,
  QzIdGenerator,
} from '@quartz-headless/core';
import {
  InteractionScheduler,
  normalizeDelay,
  type InteractionTransition,
} from '../interaction/interaction-scheduler';
import { returnFocusToLayerBelow, watchFocusLoss } from '../interaction/focus-loss';
import { DEFAULT_POPOVER_CONFIG, type PopoverContext } from './popover.types';

@Directive({
  selector: '[qzPopoverTrigger]',
  exportAs: 'qzPopoverTrigger',
  standalone: true,
  host: {
    '[attr.aria-expanded]': 'isOpen()',
    '[attr.aria-controls]': 'panelId()',
    '[attr.data-qz-open]': 'isOpen() ? "" : null',
    '(click)': 'onClick()',
    '(keydown)': 'onKeydown($event)',
  },
})
export class PopoverTriggerDirective implements OnDestroy {
  private readonly ids = inject(QzIdGenerator);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private readonly overlayService = inject(OverlayService);
  private readonly document = inject(DOCUMENT);
  private overlayRef: OverlayRef | null = null;
  private mountedSubscription: Subscription | null = null;
  private closedSubscription: Subscription | null = null;
  private focusRestorer: FocusRestorer | null = null;
  private readonly internalSync = signal(false);
  private cancelAutoFocus: (() => void) | null = null;
  private stopWatchingFocus: (() => boolean) | null = null;
  private destroying = false;
  private pendingDismiss: DismissController | null = null;
  private readonly scheduler = new InteractionScheduler({
    window: () => this.document.defaultView,
    isOpen: () => this.isOpen(),
    open: () => this.openNow(),
    close: () => this.finishClose(true),
    showDelay: () => this.showDelay(),
    hideDelay: () => this.hideDelay(),
    pendingChanged: (pending) => this.watchPending(pending),
  });

  readonly popover = input.required<TemplateRef<unknown>>();
  readonly openState = model(false, { alias: 'open' });
  /** Geometry and portal options applied on the next open. */
  readonly overlayAnchor = input<OverlayAnchor | null>(null);
  readonly overlayOptions = input<OverlayOptions>({});
  readonly placement = input<OverlayPlacement>(DEFAULT_POPOVER_CONFIG.placement);
  readonly offset = input(DEFAULT_POPOVER_CONFIG.offset);
  readonly flip = input(DEFAULT_POPOVER_CONFIG.flip, { transform: booleanAttribute });
  readonly flipAxis = input<OverlayFlipAxis>(DEFAULT_POPOVER_CONFIG.flipAxis);
  readonly matchAnchorWidth = input(DEFAULT_POPOVER_CONFIG.matchAnchorWidth, {
    transform: booleanAttribute,
  });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly closeOnEscape = input(DEFAULT_POPOVER_CONFIG.closeOnEscape, {
    transform: booleanAttribute,
  });
  readonly closeOnClickOutside = input(DEFAULT_POPOVER_CONFIG.closeOnClickOutside, {
    transform: booleanAttribute,
  });
  readonly autoFocus = input(DEFAULT_POPOVER_CONFIG.autoFocus, { transform: booleanAttribute });
  /** Arrow length in px for consumer-rendered arrows; unset means no arrow geometry. */
  readonly arrowSize: InputSignal<number | undefined> = input<number | undefined>(undefined);
  /** Minimum px between the arrow and either end of the popover edge. */
  readonly arrowPadding = input<number>(0);
  /**
   * Milliseconds between a trigger activation (click) and the popover opening. Default `0`:
   * synchronous, as before. Negative, `NaN` and non-finite values count as `0`. Programmatic
   * `open()` / `close()` and the `open` model are never delayed.
   */
  readonly showDelay = input(0, { transform: normalizeDelay });
  /**
   * Milliseconds between a trigger activation closing an open popover and it closing. Default
   * `0`. Escape, outside press, disabling and destruction always close immediately.
   */
  readonly hideDelay = input(0, { transform: normalizeDelay });
  readonly opened = output<void>();
  readonly closed = output<void>();

  readonly #isOpen = signal(false);
  readonly #panelId = signal<string | null>(null);
  readonly isOpen = this.#isOpen.asReadonly();
  readonly #arrow = signal<OverlayArrowGeometry | null>(null);
  readonly #resolvedPlacement = signal<OverlayPlacement | null>(null);
  /**
   * Geometry for a consumer-rendered arrow (requires `arrowSize`). Follows the surface after
   * flip, shift, scroll-less repositioning and resize; `null` while closed. Check `available`.
   */
  readonly arrow: Signal<OverlayArrowGeometry | null> = this.#arrow.asReadonly();
  /** Resolved physical placement after flip; `null` while closed. */
  readonly resolvedPlacement: Signal<OverlayPlacement | null> =
    this.#resolvedPlacement.asReadonly();
  /** Template context: `let-arrow="arrow" let-placement="placement" let-open="open"`. */
  readonly context: PopoverContext = {
    arrow: this.arrow,
    placement: this.resolvedPlacement,
    open: this.isOpen,
  };
  private positionSubscription: Subscription | null = null;
  readonly panelId = computed(() => (this.isOpen() ? this.#panelId() : null));

  constructor() {
    effect(() => {
      const shouldOpen = this.openState();
      if (this.internalSync()) return;
      untracked(() => {
        if (shouldOpen) {
          this.open();
          // The model must never claim "open" while the DOM is closed: a disabled trigger
          // refuses to open, so push the real state back.
          if (!this.isOpen() && this.disabled()) this.syncOpenState(false);
        } else this.close(false);
      });
    });
    // Disabling a trigger while its popover is open closes it (no focus move: the user did not
    // ask for one).
    effect(() => {
      if (this.disabled()) {
        untracked(() => {
          this.scheduler.dismiss();
          this.close(false);
        });
      }
    });
  }

  /** Opens immediately, superseding any pending delayed transition. */
  open(): void {
    this.scheduler.cancel();
    this.openNow();
  }

  private openNow(): void {
    if (this.disabled() || this.isOpen()) return;
    if (!this.document.defaultView) return;
    focusSafely(this.elementRef.nativeElement);
    this.focusRestorer = createFocusRestorer(this.document);
    this.overlayRef = this.overlayService.create(
      this.popover(),
      this.viewContainerRef,
      this.overlayAnchor() ?? this.elementRef.nativeElement,
      {
        placement: this.placement(),
        offset: this.offset(),
        flip: this.flip(),
        flipAxis: this.flipAxis(),
        ...this.overlayOptions(),
        matchAnchorWidth: this.matchAnchorWidth(),
        dismissExclusions: [this.elementRef.nativeElement],
        closeOnEscape: this.closeOnEscape(),
        closeOnClickOutside: this.closeOnClickOutside(),
        closeOnScroll: true,
        arrowSize: this.arrowSize(),
        arrowPadding: this.arrowPadding(),
        context: this.context,
      },
    );
    this.positionSubscription = this.overlayRef.position$.subscribe((pos) => {
      this.#resolvedPlacement.set(pos.placement);
      this.#arrow.set(pos.arrow ?? null);
    });
    this.mountedSubscription = this.overlayRef.mounted$.subscribe((panel) => {
      const id = panel.id || this.ids.next('qz-popover');
      panel.id = id;
      this.#panelId.set(id);
      // The wrapper, not the panel: a template whose root is an `@if` replaces its panel.
      // Text content has no panel of its own and is announced through the wrapper itself.
      const parent = panel.parentElement;
      const isWrapper =
        !parent ||
        parent === this.overlayOptions().portalContainer ||
        parent.hasAttribute('data-qz-overlay-container');
      const root = isWrapper ? panel : parent;
      this.stopWatchingFocus?.();
      this.stopWatchingFocus = watchFocusLoss(root, {
        layer: true,
        recover: () => {
          const surface = root.firstElementChild as HTMLElement | null;
          return !!surface && focusInitialElement(surface) !== null;
        },
      });
      // Content that arrives after opening must not pull focus from where the user went since.
      if (this.autoFocus() && (!this.isOpen() || this.focusStillOutside())) {
        // The frame is cancelled on close, so a popover that closed (or was destroyed) before
        // it fires can never pull focus.
        this.cancelAutoFocus = queueFrame(this.document, () => {
          this.cancelAutoFocus = null;
          if (this.overlayRef) focusInitialElement(panel);
        });
      }
    });
    this.closedSubscription = this.overlayRef.closed$.subscribe(() => this.finishClose(true));
    this.overlayRef.open();
    if (!this.overlayRef?.isOpen) {
      if (this.overlayRef) this.finishClose(false);
      return;
    }
    this.#isOpen.set(true);
    this.syncOpenState(true);
    this.opened.emit();
  }

  /** Closes immediately, superseding any pending delayed transition. */
  close(restoreFocus = true): void {
    this.scheduler.cancel();
    if (!this.isOpen() && !this.overlayRef) return;
    this.finishClose(restoreFocus);
  }

  /** Immediate toggle (no delay). Clicks use {@link onClick}, which honours the delays. */
  toggle(): void {
    this.isOpen() ? this.close(true) : this.open();
  }

  /** Trigger click or keyboard activation: toggles through `showDelay` / `hideDelay`. */
  onClick(): void {
    if (this.disabled()) return;
    // A second activation while a transition waits cancels it instead of queueing another.
    if (this.scheduler.pending) {
      this.scheduler.cancel();
      return;
    }
    if (this.isOpen()) this.scheduler.request('close', this.hideDelay());
    else this.scheduler.request('open', this.showDelay());
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    if (!this.isOpen()) {
      // Escape cancels an open that is still waiting on its delay.
      if (this.scheduler.pending) {
        this.scheduler.dismiss();
        event.stopPropagation();
      }
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.close(true);
  }

  ngOnDestroy(): void {
    this.destroying = true;
    this.scheduler.destroy();
    this.pendingDismiss?.destroy();
    this.pendingDismiss = null;
    // Route through close()'s guard rather than calling finishClose() directly — a trigger
    // that was destroyed while never opened (or already closed) must not emit a spurious
    // `closed` event for a transition that never happened.
    this.close(false);
  }

  private focusStillOutside(): boolean {
    const active = this.document.activeElement;
    return !active || active === this.document.body || active === this.elementRef.nativeElement;
  }

  /** While an open waits on its delay, Escape or a press outside the trigger cancels it. */
  private watchPending(pending: InteractionTransition | null): void {
    this.pendingDismiss?.destroy();
    this.pendingDismiss = null;
    if (pending !== 'open') return;
    this.pendingDismiss = createDismissController({
      document: this.document,
      escape: true,
      outsidePointer: true,
      rootElements: () => [this.elementRef.nativeElement],
      onDismiss: () => this.scheduler.dismiss(),
    });
  }

  private finishClose(restoreFocus: boolean): void {
    this.scheduler.cancel();
    const overlay = this.overlayRef;
    this.cancelAutoFocus?.();
    this.cancelAutoFocus = null;
    const heldFocus = this.stopWatchingFocus?.() ?? false;
    this.stopWatchingFocus = null;
    this.mountedSubscription?.unsubscribe();
    this.closedSubscription?.unsubscribe();
    this.positionSubscription?.unsubscribe();
    this.positionSubscription = null;
    this.#arrow.set(null);
    this.#resolvedPlacement.set(null);
    this.mountedSubscription = null;
    this.closedSubscription = null;
    this.overlayRef = null;
    this.#isOpen.set(false);
    this.#panelId.set(null);
    overlay?.destroy();
    this.syncOpenState(false);
    if (restoreFocus) this.focusRestorer?.restore();
    this.focusRestorer = null;
    // The trigger may be gone (its row was deleted from this popover, for example).
    if (heldFocus && (restoreFocus || this.destroying)) returnFocusToLayerBelow(this.document);
    this.closed.emit();
  }

  private syncOpenState(value: boolean): void {
    this.internalSync.set(true);
    this.openState.set(value);
    this.internalSync.set(false);
  }
}

/** Schedules `callback` for the next frame and returns a function that cancels it. */
function queueFrame(document: Document, callback: () => void): () => void {
  const view = document.defaultView;
  if (view?.requestAnimationFrame) {
    const id = view.requestAnimationFrame(callback);
    return () => view.cancelAnimationFrame(id);
  }
  callback();
  return () => undefined;
}
