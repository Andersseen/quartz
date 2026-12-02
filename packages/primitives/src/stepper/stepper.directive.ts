import { DOCUMENT } from '@angular/common';
import {
  Directive,
  ElementRef,
  OnDestroy,
  booleanAttribute,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import {
  CollectionStore,
  resolveDirection,
  type CollectionItem,
  QzIdGenerator,
} from '@quartz-headless/core';
import type { StepDirective } from './step.directive';
import type { StepPanelDirective } from './step-panel.directive';
import type { StepTriggerDirective } from './step-trigger.directive';
import {
  DEFAULT_STEPPER_CONFIG,
  type StepperActivationMode,
  type StepperOrientation,
} from './stepper.types';

/**
 * What the Collection sees for a trigger. `StepTriggerDirective.disabled` is only the trigger's
 * own input; a step can also be disabled through `qzStepDisabled`, so the collection must ask
 * `stepDisabled()` — otherwise default selection and arrow keys land on disabled steps.
 */
interface StepItem<T> extends CollectionItem {
  readonly trigger: StepTriggerDirective<T>;
  stepValue(): T;
  stepDisabled(): boolean;
}

@Directive({
  selector: '[qzStepper]',
  exportAs: 'qzStepper',
  standalone: true,
  host: {
    '[attr.data-qz-stepper]': '""',
    '[attr.data-qz-orientation]': 'orientation()',
    '[attr.data-qz-linear]': 'linear() ? "" : null',
    '(keydown)': 'handleKeydown($event)',
  },
})
export class StepperDirective<T> implements OnDestroy {
  private readonly ids = inject(QzIdGenerator);
  private readonly document = inject(DOCUMENT);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly generatedId = this.ids.next('qz-stepper');
  private readonly collection = new CollectionStore<StepItem<T>>(
    { focusStrategy: 'roving-tabindex', orientation: 'horizontal' },
    this.document,
  );
  // Signals (not plain Sets) so `completed`, `aria-controls` and panel ids react to steps and
  // panels that are inserted or removed after the first render.
  private readonly items = new Map<StepTriggerDirective<T>, StepItem<T>>();
  private readonly steps = signal<readonly StepDirective<T>[]>([]);
  private readonly panels = signal<readonly StepPanelDirective<T>[]>([]);
  private defaultedValue = false;

  readonly value = model<T | null>(null);
  readonly orientation = input<StepperOrientation>(DEFAULT_STEPPER_CONFIG.orientation);
  readonly activationMode = input<StepperActivationMode>(DEFAULT_STEPPER_CONFIG.activationMode);
  readonly linear = input(DEFAULT_STEPPER_CONFIG.linear, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly compareWith = input<(a: T, b: T) => boolean>(
    DEFAULT_STEPPER_CONFIG.compareWith as (a: T, b: T) => boolean,
  );

  readonly activeTrigger = computed(
    () => this.collection.activeItem()?.trigger as StepTriggerDirective<T> & CollectionItem,
  );

  registerStep(step: StepDirective<T>): void {
    this.steps.update((steps) => [...steps, step]);
    this.ensureValue();
  }

  unregisterStep(step: StepDirective<T>): void {
    const wasActive = this.matchesValue(step.stepValue(), this.value());
    this.steps.update((steps) => steps.filter((current) => current !== step));
    // A step normally owns a trigger whose own teardown performs the recovery with its
    // position known; only recover here when no trigger carries that value.
    if (wasActive && !this.triggerForValue(step.stepValue())) this.recoverActiveValue(-1);
  }

  registerTrigger(trigger: StepTriggerDirective<T>): void {
    this.configureCollection();
    const item: StepItem<T> = {
      id: trigger.id,
      trigger,
      element: trigger.element,
      label: trigger.label,
      disabled: () => trigger.stepDisabled(),
      stepValue: () => trigger.stepValue(),
      stepDisabled: () => trigger.stepDisabled(),
    };
    this.items.set(trigger, item);
    this.collection.register(item);
    if ((this.value() === null || this.defaultedValue) && !trigger.stepDisabled()) {
      const first = this.collection.enabledItems()[0];
      if (first) {
        this.defaultedValue = true;
        this.value.set(first.stepValue());
        this.collection.setActive(first.id);
      }
    } else if (this.matchesValue(trigger.stepValue(), this.value())) {
      this.collection.setActive(trigger.id);
    }
  }

  unregisterTrigger(trigger: StepTriggerDirective<T>): void {
    const item = this.items.get(trigger);
    if (!item) return;
    const wasActive = this.matchesValue(trigger.stepValue(), this.value());
    const removedIndex = this.collection.items().indexOf(item);
    this.items.delete(trigger);
    this.collection.unregister(item);
    if (wasActive) this.recoverActiveValue(removedIndex);
  }

  registerPanel(panel: StepPanelDirective<T>): void {
    this.panels.update((panels) => [...panels, panel]);
  }

  unregisterPanel(panel: StepPanelDirective<T>): void {
    this.panels.update((panels) => panels.filter((current) => current !== panel));
  }

  goTo(value: T, options: { focus?: boolean } = {}): boolean {
    const trigger = this.triggerForValue(value);
    if (!trigger || this.disabled() || trigger.stepDisabled() || !this.canActivate(trigger)) {
      return false;
    }
    this.collection.setActive(trigger.id, options);
    this.defaultedValue = false;
    this.value.set(trigger.stepValue());
    return true;
  }

  next(options: { focus?: boolean } = {}): boolean {
    const triggers = this.collection.items();
    for (let index = this.activeIndex() + 1; index < triggers.length; index += 1) {
      if (this.goTo(triggers[index].stepValue(), options)) return true;
    }
    return false;
  }

  previous(options: { focus?: boolean } = {}): boolean {
    const triggers = this.collection.items();
    const start = this.activeIndex();
    for (let index = (start === -1 ? triggers.length : start) - 1; index >= 0; index -= 1) {
      if (this.goTo(triggers[index].stepValue(), options)) return true;
    }
    return false;
  }

  activate(trigger: StepTriggerDirective<T>, options: { focus?: boolean } = {}): void {
    this.goTo(trigger.stepValue(), options);
  }

  setActive(trigger: StepTriggerDirective<T>, options: { focus?: boolean } = {}): void {
    if (this.disabled() || trigger.stepDisabled()) return;
    this.collection.setActive(trigger.id, options);
    if (this.activationMode() === 'automatic') this.goTo(trigger.stepValue(), options);
  }

  activeTabIndex(id: string): 0 | -1 {
    return this.collection.activeTabIndex(id);
  }

  isActiveValue(value: T): boolean {
    return this.matchesValue(value, this.value());
  }

  /**
   * Whether a rendered panel exists for the trigger's step (`aria-controls` needs a real target).
   *
   * Implementation-facing: called by `StepTriggerDirective`. Consumers should not depend on it (see
   * `docs/api/accidental-public-api.md`).
   */
  hasPanelFor(trigger: StepTriggerDirective<T>): boolean {
    return this.panels().some((panel) =>
      this.compareWith()(panel.stepValue(), trigger.stepValue()),
    );
  }

  isCompletedValue(value: T): boolean {
    return this.stepForValue(value)?.completed() ?? false;
  }

  isDisabledValue(value: T): boolean {
    return this.stepForValue(value)?.disabled() ?? false;
  }

  panelIdFor(trigger: StepTriggerDirective<T>): string {
    const panel = this.panels().find((current) =>
      this.compareWith()(current.stepValue(), trigger.stepValue()),
    );
    return panel?.id ?? `${this.generatedId}-panel-${trigger.id}`;
  }

  triggerIdFor(panel: StepPanelDirective<T>): string | null {
    return (
      this.collection
        .items()
        .find((trigger) => this.compareWith()(trigger.stepValue(), panel.stepValue()))?.id ?? null
    );
  }

  handleKeydown(event: KeyboardEvent): void {
    if (this.disabled()) return;
    // The stepper element usually contains the panels: arrows, Home/End and typing inside a
    // form control in a panel must not move step focus or be cancelled. Only keys pressed on
    // one of this stepper's triggers are step navigation.
    const target = event.target;
    if (!(target instanceof Element)) return;
    const onTrigger = this.collection
      .items()
      .some((item) => item.trigger.element().contains(target));
    if (!onTrigger) return;
    this.configureCollection();
    const handled = this.collection.handleKeydown(event, { focus: true });
    if (!handled || this.activationMode() !== 'automatic') return;
    const active = this.collection.activeItem();
    if (active) this.goTo(active.stepValue());
  }

  ngOnDestroy(): void {
    this.collection.destroy();
  }

  private configureCollection(): void {
    this.collection.configure({
      focusStrategy: 'roving-tabindex',
      orientation: this.orientation(),
      direction: resolveDirection(this.elementRef.nativeElement),
    });
  }

  private ensureValue(): void {
    if (this.value() !== null) return;
    const first = this.collection.enabledItems()[0];
    if (first) {
      this.defaultedValue = true;
      this.value.set(first.stepValue());
    }
  }

  /**
   * The active step disappeared. Recover to the nearest step that the linear contract allows
   * (closest preceding first, then the closest following), never to a step that
   * `goTo` would refuse. No reachable step → no active step.
   * @param removedIndex position the removed trigger had (-1 when unknown).
   */
  private recoverActiveValue(removedIndex: number): void {
    const triggers = this.collection.items();
    const eligible = (trigger: StepItem<T>) => !trigger.stepDisabled() && this.canActivate(trigger);
    const anchor = removedIndex < 0 ? triggers.length : Math.min(removedIndex, triggers.length);

    let fallback: StepItem<T> | null = null;
    for (let index = anchor - 1; index >= 0 && !fallback; index -= 1) {
      if (eligible(triggers[index])) fallback = triggers[index];
    }
    for (let index = anchor; index < triggers.length && !fallback; index += 1) {
      if (eligible(triggers[index])) fallback = triggers[index];
    }

    this.defaultedValue = true;
    if (!fallback) {
      this.value.set(null);
      return;
    }
    this.value.set(fallback.stepValue());
    this.collection.setActive(fallback.id);
  }

  private canActivate(trigger: { id: string }): boolean {
    if (!this.linear()) return true;
    const triggers = this.collection.items();
    const targetIndex = triggers.findIndex((current) => current.id === trigger.id);
    if (targetIndex <= 0) return true;
    for (let index = 0; index < targetIndex; index += 1) {
      const current = triggers[index];
      if (current.stepDisabled()) continue;
      if (!this.isCompletedValue(current.stepValue())) return false;
    }
    return true;
  }

  /** Position of the active step among all triggers (disabled ones included), or -1. */
  private activeIndex(): number {
    const active = this.value();
    return this.collection
      .items()
      .findIndex((trigger) => this.matchesValue(trigger.stepValue(), active));
  }

  private triggerForValue(value: T): StepItem<T> | null {
    return (
      this.collection.items().find((trigger) => this.compareWith()(trigger.stepValue(), value)) ??
      null
    );
  }

  private stepForValue(value: T): StepDirective<T> | null {
    return this.steps().find((step) => this.compareWith()(step.stepValue(), value)) ?? null;
  }

  private matchesValue(value: T, active: T | null): boolean {
    return active !== null && this.compareWith()(value, active);
  }
}
