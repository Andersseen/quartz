import { afterNextRender, ElementRef, inject, InjectionToken, Injector } from '@angular/core';
import { dateDomKey } from './date-operations';
import type { CalendarDay } from './date-picker.types';

/** Shared behavior contract used by the calendar grid and date-button directives. */
export abstract class CalendarContext {
  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly #injector = inject(Injector);
  #pendingFocus: Date | null = null;

  abstract readonly monthLabel: () => string;
  abstract readonly weekdays: () => string[];
  abstract readonly days: () => CalendarDay[];
  abstract readonly weeks: () => CalendarDay[][];
  abstract readonly focusedDate: () => Date | null;
  abstract readonly disabled: () => boolean;
  abstract isFocused(date: Date): boolean;
  abstract moveFocus(date: Date): void;
  abstract onDateButtonKeydown(date: Date, event: KeyboardEvent): void;
  abstract chooseDate(date: Date): void;
  abstract setPreview(date: Date | null): void;
  abstract previousMonth(): void;
  abstract nextMonth(): void;

  /** The day a key press starts from: the one about to take focus, if a render is still due. */
  protected keyboardOrigin(date: Date): Date {
    return this.#pendingFocus ?? date;
  }

  /** Focuses a day of the displayed month, after its render if that is still due. */
  protected focusDay(date: Date): void {
    if (this.#pendingFocus) this.#pendingFocus = date;
    else this.#dayButton(date)?.focus();
  }

  /**
   * Moves DOM focus to `date` once its month is rendered: the render removes the button that has
   * it now. Only when a day has the focus, so month buttons keep theirs.
   */
  protected followFocus(date: Date): void {
    const document = this.#host.ownerDocument;
    if (!this.#isDay(document.activeElement)) return;
    const scheduled = this.#pendingFocus !== null;
    this.#pendingFocus = date;
    if (scheduled) return;
    afterNextRender(
      () => {
        const target = this.#pendingFocus;
        this.#pendingFocus = null;
        const active = document.activeElement;
        // Removing the focused button leaves the focus on the body. Anything else outside the
        // grid is where the user went in the meantime.
        const lost = !active || active === document.body || active === document.documentElement;
        if (target && (lost || this.#isDay(active))) this.focusDay(target);
      },
      { injector: this.#injector },
    );
  }

  #dayButton(date: Date): HTMLElement | null {
    return this.#host.querySelector<HTMLElement>(`[data-qz-date="${dateDomKey(date)}"]`);
  }

  #isDay(element: Element | null): boolean {
    return !!element?.hasAttribute('data-qz-date') && this.#host.contains(element);
  }
}

export const CALENDAR_CONTEXT = new InjectionToken<CalendarContext>('QZ_CALENDAR_CONTEXT');
