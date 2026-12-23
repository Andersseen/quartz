import { DOCUMENT } from '@angular/common';
import {
  Directive,
  ElementRef,
  OnDestroy,
  TemplateRef,
  ViewContainerRef,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Subscription } from 'rxjs';
import {
  type OverlayOptions,
  getOverlayScrollTargets,
  OverlayRef,
  OverlayService,
  createFocusRestorer,
  focusSafely,
  type FocusRestorer,
  type OverlayFlipAxis,
  type OverlayPlacement,
  QzIdGenerator,
} from '@quartz-headless/core';
import { InteractionScheduler, normalizeDelay } from '../interaction/interaction-scheduler';
import { MenuService } from './menu.service';
import { QZ_MENU_SERVICE_PROPERTY } from './menu.directive';
import {
  DEFAULT_MENU_TRIGGERS,
  MENU_POINTER_GRACE_MS,
  normalizeMenuTriggers,
  type MenuTriggerMode,
} from './menu.types';

/** Where focus goes when the menu opens: an item, or nowhere (hover and focus intent). */
export type MenuOpenFocus = 'first' | 'last' | 'none';

@Directive({
  selector: '[qzMenuTrigger]',
  exportAs: 'qzMenuTrigger',
  standalone: true,
  host: {
    '[attr.aria-haspopup]': '"menu"',
    '[attr.aria-expanded]': 'isOpen()',
    '[attr.aria-controls]': 'panelId()',
    '[attr.data-qz-open]': 'isOpen() ? "" : null',
    '(click)': 'onClick($event)',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointerenter)': 'onPointerEnter($event)',
    '(pointerleave)': 'onPointerLeave($event)',
    '(focusin)': 'onFocusIn()',
    '(focusout)': 'onFocusOut($event)',
    '(keydown)': 'onKeydown($event)',
  },
})
export class MenuTriggerDirective implements OnDestroy {
  private readonly ids = inject(QzIdGenerator);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private readonly overlayService = inject(OverlayService);
  private readonly document = inject(DOCUMENT);
  private overlayRef: OverlayRef | null = null;
  private mountedSubscription: Subscription | null = null;
  private closedSubscription: Subscription | null = null;
  private menuService: MenuService | null = null;
  private focusRestorer: FocusRestorer | null = null;
  private cancelFocusFrame: (() => void) | null = null;
  private stopObservingPanels: (() => void) | null = null;
  private readonly panelCleanups = new Map<HTMLElement, () => void>();
  private escapeListener: ((event: KeyboardEvent) => void) | null = null;
  private lastPointerType = 'mouse';
  /** Focus changes made by the trigger itself must not count as the user's focus intent. */
  private internalFocus = false;
  private nextFocus: MenuOpenFocus = 'first';
  /** `true` while `overlayRef.open()` runs: the menu exists but `isOpen` is not yet set. */
  private opening = false;
  private readonly scheduler = new InteractionScheduler({
    window: () => this.document.defaultView,
    isOpen: () => this.isOpen() || this.opening,
    open: () => this.openNow({ focus: this.nextFocus }),
    close: () => this.finishClose(true),
    showDelay: () => this.showDelay(),
    hideDelay: () => this.hideDelay(),
  });

  readonly menu = input.required<TemplateRef<unknown>>();
  /** Geometry and portal options applied on the next open. */
  readonly overlayOptions = input<OverlayOptions>({});
  readonly placement = input<OverlayPlacement>('bottom-start');
  readonly offset = input(4);
  readonly flip = input(true, { transform: booleanAttribute });
  readonly flipAxis = input<OverlayFlipAxis>('main');
  readonly matchAnchorWidth = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  /**
   * How the trigger opens the menu: `'click'` (default, the pre-0.20 behaviour), `'hover'`,
   * `'focus'`, or a combination (`['click', 'hover']`, `'hover focus'`). Keyboard activation
   * (Enter, Space, ArrowDown, ArrowUp) and touch/pen taps always work, whatever the modes.
   */
  readonly triggers = input<readonly MenuTriggerMode[], unknown>(DEFAULT_MENU_TRIGGERS, {
    transform: normalizeMenuTriggers,
  });
  /**
   * Milliseconds before a click, hover or focus opens the menu. Default `0` (immediate).
   * Negative, `NaN` and non-finite values count as `0`. Keyboard arrows, programmatic `open()`
   * and `close()` are never delayed.
   */
  readonly showDelay = input(0, { transform: normalizeDelay });
  /**
   * Milliseconds before a click or an ended hover/focus closes the menu. Default `0`. Pointer
   * exits wait at least 100 ms so the pointer can reach the portaled panel. Escape, outside
   * press, item selection, disabling and destruction close immediately.
   */
  readonly hideDelay = input(0, { transform: normalizeDelay });
  readonly opened = output<void>();
  readonly closed = output<void>();

  readonly #isOpen = signal(false);
  readonly #panelId = signal<string | null>(null);
  readonly isOpen = this.#isOpen.asReadonly();
  readonly panelId = computed(() => (this.isOpen() ? this.#panelId() : null));

  /** Opens immediately, superseding any pending delayed transition. */
  open(options: { focus?: 'first' | 'last' } = { focus: 'first' }): void {
    this.scheduler.cancel();
    this.openNow(options);
  }

  /**
   * Opens immediately without moving focus: the way hover and focus intent open the menu, and the
   * way to open it programmatically while leaving an unrelated control focused. Arrow Down / Arrow
   * Up on the trigger (or a click) then move focus into it.
   */
  openWithoutFocus(): void {
    this.scheduler.cancel();
    this.openNow({ focus: 'none' });
  }

  private openNow(options: { focus?: MenuOpenFocus }): void {
    if (this.disabled() || this.isOpen() || this.opening) return;
    if (!this.document.defaultView) return;

    if (options.focus !== 'none') {
      this.withInternalFocus(() => focusSafely(this.elementRef.nativeElement));
      this.focusRestorer = createFocusRestorer(this.document);
    }
    this.overlayRef = this.overlayService.create(
      this.menu(),
      this.viewContainerRef,
      this.elementRef.nativeElement,
      {
        placement: this.placement(),
        offset: this.offset(),
        flip: this.flip(),
        flipAxis: this.flipAxis(),
        ...this.overlayOptions(),
        matchAnchorWidth: this.matchAnchorWidth(),
        closeOnClickOutside: false,
        closeOnEscape: false,
        closeOnScroll: false,
        scrollPolicy: this.overlayOptions().scrollPolicy === 'ignore' ? 'ignore' : 'reposition',
      },
    );
    this.mountedSubscription = this.overlayRef.mounted$.subscribe((panel) => {
      const id = panel.id || this.ids.next('qz-menu-panel');
      panel.id = id;
      this.#panelId.set(id);
      this.menuService = getMenuService(panel);
      this.observePanels();
      this.menuService?.setRootExclusions(() => [this.elementRef.nativeElement]);
      this.menuService?.registerPanel(panel);
      const { portalContainer, scrollPolicy } = this.overlayOptions();
      this.menuService?.registerRootCloseWithScrollPolicy(
        this.closeFromService,
        (scrollPolicy ?? 'close') === 'close',
        scrollPolicy === 'close'
          ? () =>
              getOverlayScrollTargets(this.elementRef.nativeElement, this.document, portalContainer)
          : undefined,
      );
      if (options.focus === 'none') return;
      // Content that arrives after opening must not pull focus from where the user went since.
      const active = this.document.activeElement;
      if (
        this.isOpen() &&
        active !== this.document.body &&
        active !== this.elementRef.nativeElement
      )
        return;
      if (options.focus === 'last') this.menuService?.focusLast();
      else this.menuService?.focusFirst();
      // Re-focus after layout: the panel may not be focusable on the first synchronous attempt.
      // Cancelled on close so a menu closed and reopened within one frame cannot be focused
      // by the previous opening's callback.
      this.cancelFocusFrame?.();
      const service = this.menuService;
      const epoch = service?.interactionEpoch;
      this.cancelFocusFrame = queueFrame(this.document, () => {
        this.cancelFocusFrame = null;
        // A key press or pointer-driven focus move since opening supersedes this initial focus.
        if (!this.isOpen() || service !== this.menuService || service?.interactionEpoch !== epoch) {
          return;
        }
        if (options.focus === 'last') this.menuService?.focusLast();
        else this.menuService?.focusFirst();
      });
    });
    this.closedSubscription = this.overlayRef.closed$.subscribe(() => this.finishClose(true));
    this.opening = true;
    try {
      this.overlayRef.open();
    } finally {
      this.opening = false;
    }
    if (!this.overlayRef?.isOpen) {
      if (this.overlayRef) this.finishClose(false);
      return;
    }
    this.#isOpen.set(true);
    this.addEscapeListener();
    this.opened.emit();
  }

  /** Closes immediately, superseding any pending delayed transition. */
  close(restoreFocus = true): void {
    this.scheduler.cancel();
    if (!this.isOpen()) return;
    this.finishClose(restoreFocus);
  }

  /** Immediate toggle (no delay). Clicks use {@link onClick}, which honours the delays. */
  toggle(): void {
    this.isOpen() ? this.close(true) : this.open({ focus: 'first' });
  }

  onPointerDown(event: PointerEvent): void {
    this.lastPointerType = event.pointerType || 'mouse';
  }

  /**
   * Click on the trigger, or keyboard activation (Enter / Space fire a click with `detail` 0).
   * Keyboard and touch/pen activation always toggle; a mouse click toggles when `click` is a
   * mode, and otherwise only confirms a menu that hover or focus opened ("pins" it).
   */
  onClick(event: MouseEvent): void {
    if (this.disabled()) return;
    const keyboard = event.detail === 0;
    const toggles =
      keyboard || this.lastPointerType !== 'mouse' || this.triggers().includes('click');
    this.lastPointerType = 'mouse';
    this.nextFocus = 'first';
    const scheduler = this.scheduler;
    if (this.isOpen()) {
      if (scheduler.pending === 'close' && !scheduler.engaged) {
        scheduler.cancel();
        return;
      }
      if (scheduler.engaged && !scheduler.pinned) {
        // The hover or focus that opened it is confirmed by the click: keep it open.
        scheduler.cancel();
        scheduler.pin();
        if (keyboard) this.moveFocusIntoMenu('first');
        return;
      }
      if (toggles) scheduler.request('close', this.hideDelay());
      return;
    }
    if (scheduler.pending === 'open') {
      if (scheduler.engaged) {
        scheduler.pin();
        scheduler.openNow();
      } else scheduler.cancel();
      return;
    }
    // A click is an explicit decision: with hover or focus modes it ends pointer intent, so the
    // pointer leaving afterwards does not close what the user asked for.
    if (this.hasIntent()) scheduler.pin();
    scheduler.request('open', this.showDelay());
  }

  onPointerEnter(event: PointerEvent): void {
    if (this.disabled() || !this.hovers(event)) return;
    this.nextFocus = 'none';
    this.scheduler.engage('pointer');
  }

  onPointerLeave(event: PointerEvent): void {
    if (!this.hovers(event)) return;
    this.scheduler.disengage('pointer', MENU_POINTER_GRACE_MS);
  }

  onFocusIn(): void {
    if (this.disabled() || this.internalFocus || !this.triggers().includes('focus')) return;
    this.nextFocus = 'none';
    this.scheduler.engage('focus');
  }

  onFocusOut(event: FocusEvent): void {
    if (this.holdsFocus(event.relatedTarget)) return;
    this.scheduler.disengage('focus');
  }

  onKeydown(event: KeyboardEvent): void {
    if (this.disabled()) return;
    if (event.key === 'Escape') {
      if (this.isOpen()) {
        event.preventDefault();
        event.stopPropagation();
        this.finishClose(true);
      } else if (this.scheduler.pending) {
        this.scheduler.dismiss();
        event.stopPropagation();
      }
      return;
    }
    const focus: MenuOpenFocus | null =
      event.key === 'ArrowDown' ? 'first' : event.key === 'ArrowUp' ? 'last' : null;
    if (!focus) return;
    event.preventDefault();
    this.scheduler.cancel();
    if (this.isOpen()) this.moveFocusIntoMenu(focus);
    else this.openNow({ focus });
  }

  ngOnDestroy(): void {
    this.scheduler.destroy();
    this.finishClose(false);
  }

  private hovers(event: PointerEvent): boolean {
    return this.triggers().includes('hover') && event.pointerType !== 'touch';
  }

  private hasIntent(): boolean {
    const triggers = this.triggers();
    return triggers.includes('hover') || triggers.includes('focus');
  }

  /** `true` for the trigger or any panel of the menu tree. */
  private holdsFocus(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) return false;
    if (this.elementRef.nativeElement.contains(target)) return true;
    for (const panel of this.panelCleanups.keys()) if (panel.contains(target)) return true;
    return false;
  }

  private moveFocusIntoMenu(which: 'first' | 'last'): void {
    const service = this.menuService;
    if (!service) return;
    // The trigger holds focus now; closing the menu returns it there.
    this.focusRestorer ??= createFocusRestorer(this.document);
    if (which === 'last') service.focusLast();
    else service.focusFirst();
  }

  private withInternalFocus(action: () => void): void {
    this.internalFocus = true;
    try {
      action();
    } finally {
      this.internalFocus = false;
    }
  }

  /**
   * Hover and focus intent follow the whole menu tree: moving from the trigger into the portaled
   * panel (or into a submenu panel), or focusing inside it, keeps the menu open. Focus inside the
   * menu counts in every mode, so a keyboard user is never closed on by a pointer that left.
   */
  private observePanels(): void {
    this.stopObservingPanels?.();
    this.stopObservingPanels = null;
    if (!this.hasIntent() || !this.menuService) return;
    this.stopObservingPanels = this.menuService.observePanels((panel, present) => {
      if (!present) {
        this.panelCleanups.get(panel)?.();
        this.panelCleanups.delete(panel);
        return;
      }
      if (this.panelCleanups.has(panel)) return;
      const hover = this.triggers().includes('hover');
      const onEnter = (event: Event) => {
        if ((event as PointerEvent).pointerType === 'touch') return;
        this.nextFocus = 'none';
        this.scheduler.engage('pointer');
      };
      const onLeave = (event: Event) => {
        if ((event as PointerEvent).pointerType === 'touch') return;
        this.scheduler.disengage('pointer', MENU_POINTER_GRACE_MS);
      };
      const onFocusIn = () => this.scheduler.engage('focus');
      const onFocusOut = (event: FocusEvent) => {
        if (!this.holdsFocus(event.relatedTarget)) this.scheduler.disengage('focus');
      };
      if (hover) {
        panel.addEventListener('pointerenter', onEnter);
        panel.addEventListener('pointerleave', onLeave);
      }
      panel.addEventListener('focusin', onFocusIn);
      panel.addEventListener('focusout', onFocusOut);
      this.panelCleanups.set(panel, () => {
        panel.removeEventListener('pointerenter', onEnter);
        panel.removeEventListener('pointerleave', onLeave);
        panel.removeEventListener('focusin', onFocusIn);
        panel.removeEventListener('focusout', onFocusOut);
      });
    });
  }

  /**
   * A menu opened by hover or focus may leave focus elsewhere, where the menu's own Escape
   * handling cannot see the key. While it is open, Escape anywhere dismisses it (bubble phase:
   * a handler that already consumed the key, such as a submenu level, wins).
   */
  private addEscapeListener(): void {
    this.removeEscapeListener();
    if (!this.hasIntent()) return;
    const listener = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      this.finishClose(this.holdsFocus(this.document.activeElement));
    };
    this.escapeListener = listener;
    this.document.addEventListener('keydown', listener);
  }

  private removeEscapeListener(): void {
    if (!this.escapeListener) return;
    this.document.removeEventListener('keydown', this.escapeListener);
    this.escapeListener = null;
  }

  private readonly closeFromService = (restoreFocus: boolean): void => {
    this.finishClose(restoreFocus);
  };

  private finishClose(restoreFocus: boolean): void {
    // Dismissal drops hover and focus intent, so what still "holds" the menu cannot reopen it.
    this.scheduler.dismiss();
    if (!this.overlayRef && !this.#isOpen()) return;
    const overlay = this.overlayRef;
    const focusInside = this.holdsFocus(this.document.activeElement);
    this.removeEscapeListener();
    this.stopObservingPanels?.();
    this.stopObservingPanels = null;
    this.cancelFocusFrame?.();
    this.cancelFocusFrame = null;
    const panel = overlay
      ? (this.document.getElementById(this.#panelId() ?? '') as HTMLElement | null)
      : null;
    this.menuService?.closeOpenSubmenu();
    if (panel) this.menuService?.unregisterPanel(panel);
    this.menuService?.unregisterRootClose(this.closeFromService);
    this.menuService = null;
    this.mountedSubscription?.unsubscribe();
    this.closedSubscription?.unsubscribe();
    this.mountedSubscription = null;
    this.closedSubscription = null;
    this.overlayRef = null;
    this.#isOpen.set(false);
    this.#panelId.set(null);
    overlay?.destroy();
    if (restoreFocus) {
      // Focusing the trigger again is not new focus intent: it must not reopen a focus menu.
      this.withInternalFocus(() => {
        if (this.focusRestorer) this.focusRestorer.restore();
        else if (focusInside) focusSafely(this.elementRef.nativeElement);
      });
    }
    this.focusRestorer = null;
    this.closed.emit();
  }
}

function getMenuService(panel: HTMLElement): MenuService | null {
  return (
    (panel as unknown as Record<string, MenuService | undefined>)[QZ_MENU_SERVICE_PROPERTY] ?? null
  );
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
