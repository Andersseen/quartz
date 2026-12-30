import { DOCUMENT } from '@angular/common';
import {
  Directive,
  ElementRef,
  Injector,
  OnDestroy,
  TemplateRef,
  ViewContainerRef,
  afterNextRender,
  booleanAttribute,
  computed,
  contentChild,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  type Signal,
  untracked,
} from '@angular/core';
import {
  type OverlayOptions,
  getOverlayScrollTargets,
  CollectionStore,
  OverlayRef,
  OverlayService,
  createDismissController,
  focusSafely,
  type CollectionItem,
  type DismissController,
  type OverlayFlipAxis,
  type OverlayPlacement,
  QzIdGenerator,
} from '@quartz-headless/core';
import { Subscription } from 'rxjs';
import { ComboboxContentDirective } from './combobox-content.directive';
import type { ComboboxOptionDirective } from './combobox-option.directive';
import {
  DEFAULT_COMBOBOX_CONFIG,
  defaultComboboxDisplayWith,
  defaultComboboxFilter,
  type ComboboxAutocomplete,
  type ComboboxCloseReason,
  type ComboboxCompareWith,
  type ComboboxConfig,
  type ComboboxDisplayWith,
  type ComboboxFilter,
  type ComboboxOpenReason,
} from './combobox.types';

import {
  VirtualSelection,
  uniqueVirtualOptions,
  type VirtualSelectionConfig,
} from '@quartz-headless/core';

@Directive({
  selector: '[qzCombobox]',
  exportAs: 'qzCombobox',
  standalone: true,
})
export class ComboboxDirective<T> implements OnDestroy {
  private readonly ids = inject(QzIdGenerator);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private readonly overlayService = inject(OverlayService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly collection = new CollectionStore<ComboboxOptionDirective<T> & CollectionItem>(
    { focusStrategy: 'aria-activedescendant', orientation: 'vertical' },
    this.document,
  );
  private overlayRef: OverlayRef | null = null;
  private mountedSubscription: Subscription | null = null;
  private closedSubscription: Subscription | null = null;
  private dismissController: DismissController | null = null;
  private dismissTimer: number | null = null;
  private contentTemplate: TemplateRef<unknown> | null = null;
  private inputElement: HTMLInputElement | null = null;
  private triggerElement: HTMLElement | null = null;
  private readonly declaredAnchor = signal<HTMLElement | null>(null);
  private panelElement = signal<HTMLElement | null>(null);
  private readonly internalOpenSync = signal(false);
  private readonly internalInputSync = signal(false);
  /**
   * Single-mode values the directive itself committed (option chosen, selection dropped by editing
   * the text, freeform commit). The `value` effect runs after the write, so a boolean flag would
   * already be cleared; the value is compared instead and each internal write is consumed once.
   */
  #internalValueWrite: { value: T | null } | null = null;
  /** Selection dropped by editing its text while the popup is open: what Escape gives back. */
  #editedValue: { value: T } | null = null;
  private readonly composing = signal(false);
  private readonly openState = signal(false);
  private readonly projectedContent = contentChild(ComboboxContentDirective);
  private readonly generatedId = this.ids.next('qz-combobox');
  private readonly generatedPanelId = `${this.generatedId}-listbox`;

  readonly #formDisabled = signal(false);
  /** Bumped whenever the user moves the active option; lets a pending post-typing reset stand down. */
  #activationEpoch = 0;

  /** Selected value in single mode. In `multiple` mode use `values`. */
  readonly value = model<T | null>(null);
  /** Selected values in `multiple` mode (controlled: write a new array to change the selection). */
  readonly values = model<readonly T[]>([]);
  /** The text in the input: a query, distinct from the committed selection. */
  readonly inputValue = model('');
  readonly open = model(false);

  readonly content = input<TemplateRef<unknown> | null>(null);
  readonly options = input<readonly T[] | null>(null);
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  /** Multiple selection: toggles options into `values`; the input stays a pure query. */
  readonly multiple = input(false, { transform: booleanAttribute });
  /** Single mode: choosing the selected option again clears the selection. */
  readonly allowDeselect = input(false, { transform: booleanAttribute });
  /**
   * The element the popup is positioned against and sized from. Defaults to the input; set it
   * (or place `qzComboboxAnchor` on the wrapper) when the visual field is larger than the input.
   * Changing it while open re-anchors the popup. Takes precedence over `qzComboboxAnchor`.
   */
  readonly overlayAnchor = input<HTMLElement | ElementRef<HTMLElement> | null>(null);
  /** Geometry and portal options applied on the next open. */
  readonly overlayOptions = input<OverlayOptions>({});
  readonly placement = input<OverlayPlacement>(DEFAULT_COMBOBOX_CONFIG.placement);
  readonly offset = input(DEFAULT_COMBOBOX_CONFIG.offset);
  readonly flip = input(DEFAULT_COMBOBOX_CONFIG.flip, { transform: booleanAttribute });
  readonly flipAxis = input<OverlayFlipAxis>(DEFAULT_COMBOBOX_CONFIG.flipAxis);
  readonly matchAnchorWidth = input(DEFAULT_COMBOBOX_CONFIG.matchAnchorWidth, {
    transform: booleanAttribute,
  });
  readonly autocomplete = input<ComboboxAutocomplete>(DEFAULT_COMBOBOX_CONFIG.autocomplete);
  readonly openOnFocus = input(DEFAULT_COMBOBOX_CONFIG.openOnFocus, {
    transform: booleanAttribute,
  });
  readonly openOnTyping = input(DEFAULT_COMBOBOX_CONFIG.openOnTyping, {
    transform: booleanAttribute,
  });
  /** Defaults to `true` in single mode and `false` when `multiple` is set. */
  readonly closeOnSelect = input<boolean | undefined>(undefined);
  readonly closeOnEscape = input(DEFAULT_COMBOBOX_CONFIG.closeOnEscape, {
    transform: booleanAttribute,
  });
  readonly closeOnOutsidePointer = input(DEFAULT_COMBOBOX_CONFIG.closeOnOutsidePointer, {
    transform: booleanAttribute,
  });
  readonly closeOnFocusOutside = input(DEFAULT_COMBOBOX_CONFIG.closeOnFocusOutside, {
    transform: booleanAttribute,
  });
  readonly closeOnScroll = input(DEFAULT_COMBOBOX_CONFIG.closeOnScroll, {
    transform: booleanAttribute,
  });
  readonly allowFreeform = input(DEFAULT_COMBOBOX_CONFIG.allowFreeform, {
    transform: booleanAttribute,
  });
  readonly resetActiveOnClose = input(DEFAULT_COMBOBOX_CONFIG.resetActiveOnClose, {
    transform: booleanAttribute,
  });
  readonly filter = input<ComboboxFilter<T> | null>(defaultComboboxFilter);
  readonly displayWith = input<ComboboxDisplayWith<T>>(defaultComboboxDisplayWith);
  readonly compareWith = input<ComboboxCompareWith<T>>(Object.is);
  readonly config = input<Partial<ComboboxConfig<T>>>({});

  readonly opened = output<void>();
  readonly closed = output<void>();
  readonly selected = output<T | null>();
  readonly inputValueChangeCommitted = output<string>();
  /**
   * Single mode: fires when the committed value changes through a user action (option chosen,
   * deselected, freeform committed, selection cleared by editing the text). Never for typing that
   * does not change the selection and never for programmatic writes.
   */
  readonly valueChangeCommitted = output<T | null>();
  /** Multiple mode: fires once per user toggle with the new array. Never for programmatic writes. */
  readonly valuesChangeCommitted = output<readonly T[]>();
  /** Fires with the new query after user typing (not during IME composition) or a query reset. */
  readonly queryChanged = output<string>();
  /** Fires when focus leaves the control. */
  readonly touched = output<void>();

  readonly virtualSelection = input<VirtualSelectionConfig<T> | null>(null);
  readonly virtualItems = computed(() => {
    const items = uniqueVirtualOptions(this.virtualSelection()?.items ?? []);
    const filter = this.resolvedFilter();
    return filter
      ? items.filter((item) => filter(item.value, this.inputValue(), item.label))
      : items;
  });
  private readonly logical = new VirtualSelection<T, ComboboxOptionDirective<T>>(
    this.virtualItems,
    this.collection.items,
    (option) => option.qzComboboxVirtualKey(),
    (index) => this.virtualSelection()?.scrollToIndex(index),
  );

  virtualPosition(key: string | null): number | null {
    return this.virtualSelection() ? this.logical.position(key) : null;
  }

  virtualDisabled(key: string | null): boolean {
    if (!this.virtualSelection()) return false;
    const position = this.logical.position(key);
    return position === null || !!this.virtualItems()[position - 1]?.disabled;
  }

  activateVirtualOption(key: string): void {
    if (!this.isOpen() || !this.virtualSelection() || this.virtualDisabled(key)) return;
    const epoch = ++this.#activationEpoch;
    const overlay = this.overlayRef;
    this.logical.activate(key);
    if (!this.logical.active()) {
      this.queueFrame(() => {
        if (epoch === this.#activationEpoch && overlay === this.overlayRef && this.isOpen()) {
          this.logical.activate(key);
        }
      });
    }
  }

  /** `null` while no option is active, and while a virtual option is still being mounted. */
  readonly activeOption: Signal<(ComboboxOptionDirective<T> & CollectionItem) | null> = computed(
    () =>
      this.virtualSelection()
        ? this.isOpen()
          ? this.logical.active()
          : null
        : this.collection.activeItem(),
  );
  readonly activeId: Signal<string | null> = computed(() => this.activeOption()?.id ?? null);
  /** Effective disabled state: the `disabled` input OR a disabled Angular Forms control. */
  readonly isDisabled = computed(() => this.disabled() || this.#formDisabled());
  readonly selectedValues = computed<readonly T[]>(() => {
    if (this.multiple()) return this.values();
    const value = this.value();
    return value === null ? [] : [value];
  });
  /** The element the popup is anchored to: `overlayAnchor`, else `qzComboboxAnchor`, else the input. */
  private readonly resolvedAnchor = computed<HTMLElement | null>(() => {
    const explicit = this.overlayAnchor();
    const element = explicit instanceof ElementRef ? explicit.nativeElement : explicit;
    return element ?? this.declaredAnchor();
  });
  readonly isOpen = this.openState.asReadonly();
  readonly panelId = computed(() => (this.isOpen() ? this.generatedPanelId : null));
  readonly filteredOptions = computed(() => {
    const options = this.options() ?? [];
    const filter = this.resolvedFilter();
    if (!filter) return options;
    const query = this.inputValue();
    return options.filter((option) => filter(option, query, this.displayOption(option)));
  });
  readonly empty = computed(() => {
    if (this.virtualSelection()) return this.virtualItems().length === 0;
    if (this.options()) return this.filteredOptions().length === 0;
    return this.optionCount() === 0;
  });
  /**
   * Number of `qzComboboxOption`s currently rendered in the open popup (0 while closed). Unlike
   * `filteredOptions().length` it also counts template-driven options and reflects any slicing
   * the consumer applies, so it matches what the user can navigate.
   */
  readonly optionCount = computed(() =>
    this.virtualSelection()
      ? this.isOpen()
        ? this.virtualItems().length
        : 0
      : this.collection.items().length,
  );
  readonly isComposing = this.composing.asReadonly();
  /** `loading` while the consumer fetches, `empty` with no options to show, otherwise `results`. */
  readonly status = computed<'loading' | 'empty' | 'results'>(() =>
    this.loading() ? 'loading' : this.empty() ? 'empty' : 'results',
  );

  constructor() {
    effect(() => {
      const shouldOpen = this.open();
      if (this.internalOpenSync()) return;
      untracked(() => {
        if (shouldOpen) this.openPopup('programmatic');
        else this.closePopup('programmatic');
      });
    });

    effect(() => {
      const anchor = this.resolvedAnchor();
      untracked(() => {
        if (this.overlayRef?.isOpen) this.overlayRef.setAnchor(anchor ?? this.inputElement!);
      });
    });

    effect(() => {
      const value = this.value();
      const internal = this.#internalValueWrite;
      if (internal) {
        this.#internalValueWrite = null;
        if (Object.is(internal.value, value)) return;
      }
      // The application chose the value: there is no edit left to undo.
      this.#editedValue = null;
      if (this.multiple() || untracked(this.composing)) return;
      untracked(() => {
        this.syncInputValue(value === null ? '' : this.displayOption(value as T));
      });
    });
  }

  /** Adapter hook for `@quartz-headless/primitives/forms` (`writeValue`); silent, never emits. */
  writeFormValue(value: unknown): void {
    if (this.multiple()) {
      this.values.set(Array.isArray(value) ? (value as T[]) : value == null ? [] : [value as T]);
      this.syncInputValue('');
      return;
    }
    const next = Array.isArray(value)
      ? ((value[0] as T | undefined) ?? null)
      : ((value ?? null) as T | null);
    this.value.set(next);
    this.syncInputValue(next === null ? '' : this.displayOption(next));
  }

  /** Adapter hook for `@quartz-headless/primitives/forms` (`setDisabledState`). */
  setFormDisabled(disabled: boolean): void {
    this.#formDisabled.set(disabled);
    if (disabled) this.closePopup('programmatic');
  }

  onInputBlur(): void {
    if (!this.isOpen()) this.touched.emit();
  }

  setContentTemplate(template: TemplateRef<unknown> | null): void {
    this.contentTemplate = template;
  }

  setInputElement(element: HTMLInputElement | null): void {
    this.inputElement = element;
    if (element) element.value = this.inputValue();
  }

  /** Adapter for `qzComboboxAnchor`. Passing `only` clears the anchor only if it is still that element. */
  setAnchorElement(element: HTMLElement | null, only?: HTMLElement): void {
    if (element === null && only && this.declaredAnchor() !== only) return;
    this.declaredAnchor.set(element);
  }

  setTriggerElement(element: HTMLElement | null): void {
    this.triggerElement = element;
  }

  register(option: ComboboxOptionDirective<T>): void {
    this.collection.register(option as ComboboxOptionDirective<T> & CollectionItem);
  }

  unregister(option: ComboboxOptionDirective<T>): void {
    this.collection.unregister(option as ComboboxOptionDirective<T> & CollectionItem);
  }

  setActive(id: string | null): void {
    this.#activationEpoch++;
    if (this.virtualSelection()) {
      const key = this.collection
        .items()
        .find((option) => option.id === id)
        ?.qzComboboxVirtualKey();
      if (key != null) this.logical.activate(key, false);
      else if (id === null) this.logical.clear();
    } else this.collection.setActive(id);
  }

  isSelected(option: ComboboxOptionDirective<T>): boolean {
    const compare = this.compareWith();
    const target = option.value();
    return this.selectedValues().some((value) => compare(value, target));
  }

  displayOption(value: T): string {
    return this.displayWith()(value);
  }

  /**
   * User typed. While an IME composition is active the query is neither filtered, committed nor
   * rewritten (the browser owns the input text); it is applied once on `compositionend`.
   */
  handleInput(value: string, composing = false): void {
    if (this.isDisabled()) return;
    if (composing || this.composing()) return;
    const changed = this.inputValue() !== value;
    this.syncInputValue(value);
    if (changed) this.queryChanged.emit(value);
    this.clearSelectedValueIfInputDiverged(value);
    if (this.resolvedOpenOnTyping()) this.openPopup('input', { activate: 'first' });
    // Re-activate the first option once the filtered list has rendered, unless the user already
    // moved the active option (arrow key / pointer) meanwhile: a lagging callback must not undo
    // navigation that happened after the keystroke. `afterNextRender` (not an animation frame)
    // guarantees the re-filtered options are in the DOM, so "first" is the first one shown.
    const epoch = ++this.#activationEpoch;
    afterNextRender(
      () => {
        if (epoch !== this.#activationEpoch) return;
        if (this.virtualSelection() && this.isOpen()) this.logical.open(null, false);
        else this.collection.first();
        this.overlayRef?.updatePosition();
      },
      { injector: this.injector },
    );
  }

  handleFocus(): void {
    if (this.isDisabled()) return;
    if (this.resolvedOpenOnFocus()) this.openPopup('focus', { activate: 'first' });
  }

  handleKeydown(event: KeyboardEvent): void {
    if (this.isDisabled()) return;
    // keyCode 229: Safari reports the Enter that ends a composition after `compositionend`.
    if (this.composing() || event.isComposing || event.keyCode === 229) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.#activationEpoch++;
      if (!this.isOpen()) this.openPopup('keyboard', { activate: 'first' });
      else if (this.virtualSelection()) this.logical.keydown(event);
      else this.collection.next();
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.#activationEpoch++;
      if (!this.isOpen()) this.openPopup('keyboard', { activate: 'last' });
      else if (this.virtualSelection()) this.logical.keydown(event);
      else this.collection.previous();
      return;
    }

    if (
      this.isOpen() &&
      this.virtualSelection() &&
      (event.ctrlKey || event.metaKey) &&
      (event.key === 'Home' || event.key === 'End')
    ) {
      this.#activationEpoch++;
      this.logical.keydown(event);
      return;
    }

    if (event.key === 'Enter') {
      if (this.isOpen() && this.virtualSelection()) event.preventDefault();
      const active = this.activeOption();
      if (!this.isOpen() || !active) return;
      event.preventDefault();
      this.selectOption(active);
      return;
    }

    if (event.key === 'Escape' && this.isOpen() && this.resolvedCloseOnEscape()) {
      event.preventDefault();
      event.stopPropagation();
      const edited = this.#editedValue;
      this.closePopup('escape');
      if (edited && !this.allowFreeform() && this.value() === null) {
        this.commitValue(edited.value);
        this.valueChangeCommitted.emit(edited.value);
      }
      this.restoreStrictInput();
      return;
    }

    if (event.key === 'Tab' && this.isOpen()) {
      this.closePopup('tab');
    }
  }

  startComposition(): void {
    this.composing.set(true);
  }

  endComposition(value: string): void {
    this.composing.set(false);
    this.handleInput(value);
  }

  openPopup(
    _reason: ComboboxOpenReason = 'programmatic',
    options: { activate?: 'first' | 'last' } = {},
  ): void {
    if (this.isDisabled() || this.isOpen()) return;
    const contentTemplate =
      this.content() ?? this.contentTemplate ?? this.projectedContent()?.templateRef ?? null;
    if (!this.document.defaultView || !this.inputElement || !contentTemplate) return;

    this.overlayRef = this.overlayService.create(
      contentTemplate,
      this.viewContainerRef,
      this.resolvedAnchor() ?? this.inputElement,
      {
        placement: this.resolvedPlacement(),
        offset: this.resolvedOffset(),
        flip: this.resolvedFlip(),
        flipAxis: this.resolvedFlipAxis(),
        ...this.overlayOptions(),
        matchAnchorWidth: this.resolvedMatchAnchorWidth(),
        closeOnClickOutside: false,
        closeOnEscape: false,
        closeOnScroll: false,
        scrollPolicy: this.overlayOptions().scrollPolicy === 'ignore' ? 'ignore' : 'reposition',
      },
    );
    this.#activationEpoch++;
    this.mountedSubscription = this.overlayRef.mounted$.subscribe((panel) => {
      // A listbox nested in a consumer wrapper carries the id itself; stamping the wrapper too
      // would duplicate it and point `aria-controls` at the wrapper.
      if (!panel.querySelector('[data-qz-combobox-listbox]')) panel.id ||= this.generatedPanelId;
      this.panelElement.set(panel);
      this.attachDismissController();
      if (this.virtualSelection()) {
        const epoch = this.#activationEpoch;
        const overlay = this.overlayRef;
        this.queueFrame(() => {
          if (epoch !== this.#activationEpoch || this.overlayRef !== overlay || !this.isOpen())
            return;
          const values = this.selectedValues();
          this.logical.open(
            options.activate
              ? null
              : (option) => values.some((value) => this.compareWith()(value, option)),
            options.activate === 'last',
          );
        });
      } else if (options.activate === 'last') this.collection.last();
      else if (options.activate === 'first') this.collection.first();
    });
    this.closedSubscription = this.overlayRef.closed$.subscribe(() =>
      this.finishClose('programmatic'),
    );
    this.overlayRef.open();
    if (!this.overlayRef?.isOpen) {
      if (this.overlayRef) this.finishClose('programmatic');
      return;
    }
    this.setOpenState(true);
    this.opened.emit();
  }

  closePopup(reason: ComboboxCloseReason = 'programmatic'): void {
    if (!this.isOpen() && !this.overlayRef) return;
    this.finishClose(reason);
  }

  togglePopup(): void {
    this.isOpen()
      ? this.closePopup('programmatic')
      : this.openPopup('trigger', { activate: 'first' });
  }

  selectActive(): void {
    const active = this.activeOption();
    if (active) this.selectOption(active);
  }

  selectOption(option: ComboboxOptionDirective<T>): void {
    if (this.isDisabled() || option.disabled()) return;
    this.setActive(option.id);
    const value = option.value();
    if (this.multiple()) {
      const compare = this.compareWith();
      const next = [...this.values()];
      const index = next.findIndex((item) => compare(item, value));
      if (index === -1) next.push(value);
      else next.splice(index, 1);
      this.values.set(next);
      this.selected.emit(value);
      this.valuesChangeCommitted.emit(next);
      this.resetQuery();
    } else {
      const previous = this.value();
      const same = previous !== null && this.compareWith()(previous, value);
      const committed = same && this.allowDeselect() ? null : value;
      this.commitValue(committed);
      const label = committed === null ? '' : option.label();
      this.syncInputValue(label);
      this.selected.emit(committed);
      this.inputValueChangeCommitted.emit(label);
      if (!same || committed === null) this.valueChangeCommitted.emit(committed);
    }
    if (this.resolvedCloseOnSelect()) this.closePopup('selection');
    const epoch = this.#activationEpoch;
    const activeElement = this.document.activeElement;
    this.queueFrame(() => {
      if (epoch === this.#activationEpoch && this.document.activeElement === activeElement) {
        focusSafely(this.inputElement);
      }
    });
  }

  commitFreeformValue(): void {
    if (!this.allowFreeform() || this.multiple()) return;
    const value = this.inputValue() as unknown as T;
    const previous = this.value();
    this.commitValue(value);
    this.selected.emit(value);
    this.inputValueChangeCommitted.emit(this.inputValue());
    if (previous === null || !this.compareWith()(previous, value)) {
      this.valueChangeCommitted.emit(value);
    }
  }

  ngOnDestroy(): void {
    // Route through closePopup()'s guard rather than calling finishClose() directly — a
    // combobox destroyed while never opened (or already closed) must not emit a spurious
    // `closed` event for a transition that never happened.
    this.closePopup('programmatic');
    this.#activationEpoch++;
    this.logical.destroy();
    this.collection.destroy();
  }

  private finishClose(reason: ComboboxCloseReason): void {
    this.#editedValue = null;
    this.#activationEpoch++;
    this.clearDismissTimer();
    this.dismissController?.destroy();
    this.dismissController = null;
    this.mountedSubscription?.unsubscribe();
    this.closedSubscription?.unsubscribe();
    this.mountedSubscription = null;
    this.closedSubscription = null;
    const overlay = this.overlayRef;
    this.overlayRef = null;
    this.panelElement.set(null);
    if (this.resetActiveOnClose()) {
      this.collection.setActive(null);
      this.logical.clear();
    }
    this.setOpenState(false);
    overlay?.destroy();
    if (reason === 'focus-outside' || reason === 'tab') {
      if (this.allowFreeform() && !this.multiple()) this.commitFreeformValue();
      else this.restoreStrictInput();
    }
    this.closed.emit();
    // Tab / blur-when-closed report touched from `onInputBlur`; these reasons moved focus away
    // while the popup was still open.
    if (reason === 'focus-outside' || reason === 'outside-pointer') this.touched.emit();
  }

  private attachDismissController(): void {
    this.clearDismissTimer();
    const view = this.document.defaultView;
    if (!view) return;
    this.dismissTimer = view.setTimeout(() => {
      this.dismissTimer = null;
      this.dismissController?.destroy();
      this.dismissController = createDismissController({
        document: this.document,
        outsidePointer: this.resolvedCloseOnOutsidePointer(),
        focusOutside: this.resolvedCloseOnFocusOutside(),
        scroll:
          (this.overlayOptions().scrollPolicy ??
            (this.resolvedCloseOnScroll() ? 'close' : 'reposition')) === 'close',
        scrollTargets: () =>
          this.overlayOptions().scrollPolicy === 'close' && this.inputElement
            ? getOverlayScrollTargets(
                this.resolvedAnchor() ?? this.inputElement,
                this.document,
                this.overlayOptions().portalContainer,
              )
            : [this.document],
        rootElements: () => [
          this.inputElement,
          this.triggerElement,
          this.resolvedAnchor(),
          this.panelElement(),
        ],
        onDismiss: (reason) => {
          if (reason === 'outside-pointer') this.closePopup('outside-pointer');
          else if (reason === 'focus-outside') this.closePopup('focus-outside');
          else if (reason === 'scroll') this.closePopup('scroll');
        },
      });
    });
  }

  private clearDismissTimer(): void {
    if (this.dismissTimer === null) return;
    this.document.defaultView?.clearTimeout(this.dismissTimer);
    this.dismissTimer = null;
  }

  private setOpenState(value: boolean): void {
    this.openState.set(value);
    this.internalOpenSync.set(true);
    this.open.set(value);
    this.internalOpenSync.set(false);
  }

  private syncInputValue(value: string): void {
    this.internalInputSync.set(true);
    this.inputValue.set(value);
    this.internalInputSync.set(false);
    if (this.inputElement && this.inputElement.value !== value) {
      this.inputElement.value = value;
    }
  }

  private clearSelectedValueIfInputDiverged(inputValue: string): void {
    if (this.multiple()) return;
    const value = this.value();
    if (value === null) return;
    if (this.displayOption(value as T) === inputValue) return;
    this.#editedValue = { value: value as T };
    this.commitValue(null);
    this.valueChangeCommitted.emit(null);
  }

  /**
   * Writes the committed selection on behalf of a user action. The input text is already the
   * authority (the user typed it, or the caller writes the label), so the `value` effect must not
   * write it again: doing so replaced the text being typed and moved the caret.
   */
  private commitValue(next: T | null): void {
    if (Object.is(this.value(), next)) return;
    this.#internalValueWrite = { value: next };
    this.value.set(next);
  }

  private resetQuery(): void {
    if (this.inputValue() === '') return;
    this.syncInputValue('');
    this.queryChanged.emit('');
  }

  private restoreStrictInput(): void {
    if (this.multiple()) {
      this.resetQuery();
      return;
    }
    if (this.allowFreeform()) return;
    const value = this.value();
    this.syncInputValue(value === null ? '' : this.displayOption(value));
  }

  private queueFrame(callback: () => void): void {
    const view = this.document.defaultView;
    if (view?.requestAnimationFrame) view.requestAnimationFrame(callback);
    else callback();
  }

  private resolvedConfig(): Partial<ComboboxConfig<T>> {
    return this.config();
  }

  private resolvedPlacement(): OverlayPlacement {
    return this.resolvedConfig().placement ?? this.placement();
  }

  private resolvedOffset(): number {
    return this.resolvedConfig().offset ?? this.offset();
  }

  private resolvedFlip(): boolean {
    return this.resolvedConfig().flip ?? this.flip();
  }

  private resolvedFlipAxis(): OverlayFlipAxis {
    return this.resolvedConfig().flipAxis ?? this.flipAxis();
  }

  private resolvedMatchAnchorWidth(): boolean {
    return this.resolvedConfig().matchAnchorWidth ?? this.matchAnchorWidth();
  }

  private resolvedOpenOnFocus(): boolean {
    return this.resolvedConfig().openOnFocus ?? this.openOnFocus();
  }

  private resolvedOpenOnTyping(): boolean {
    return this.resolvedConfig().openOnTyping ?? this.openOnTyping();
  }

  private resolvedCloseOnSelect(): boolean {
    return this.resolvedConfig().closeOnSelect ?? this.closeOnSelect() ?? !this.multiple();
  }

  private resolvedCloseOnEscape(): boolean {
    return this.resolvedConfig().closeOnEscape ?? this.closeOnEscape();
  }

  private resolvedCloseOnOutsidePointer(): boolean {
    return this.resolvedConfig().closeOnOutsidePointer ?? this.closeOnOutsidePointer();
  }

  private resolvedCloseOnFocusOutside(): boolean {
    return this.resolvedConfig().closeOnFocusOutside ?? this.closeOnFocusOutside();
  }

  private resolvedCloseOnScroll(): boolean {
    return this.resolvedConfig().closeOnScroll ?? this.closeOnScroll();
  }

  private resolvedFilter(): ComboboxFilter<T> | null {
    const config = this.resolvedConfig();
    return 'filter' in config ? (config.filter ?? null) : this.filter();
  }
}
