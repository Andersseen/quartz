import { Directive, ElementRef, OnDestroy, inject, input } from '@angular/core';
import { ComboboxDirective } from './combobox.directive';

@Directive({
  selector: '[qzComboboxTrigger]',
  exportAs: 'qzComboboxTrigger',
  standalone: true,
  host: {
    '[attr.tabindex]': '-1',
    '[attr.aria-label]': 'accessibleLabel()',
    '[attr.aria-controls]': 'combobox.panelId()',
    '[attr.aria-expanded]': 'combobox.isOpen()',
    '[attr.data-qz-open]': 'combobox.isOpen() ? "" : null',
    '(click)': 'onClick($event)',
  },
})
export class ComboboxTriggerDirective implements OnDestroy {
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  readonly combobox = inject(ComboboxDirective);
  /**
   * Accessible name of the trigger. When unset, a trigger with visible text is named by that
   * text (WCAG 2.5.3 Label in Name) and an icon-only trigger falls back to "Toggle suggestions".
   */
  readonly ariaLabel = input<string | undefined>(undefined);

  constructor() {
    this.combobox.setTriggerElement(this.elementRef.nativeElement);
  }

  /** The `aria-label` to render: `null` lets visible text name the button. */
  protected accessibleLabel(): string | null {
    const label = this.ariaLabel();
    if (label) return label;
    const text = (this.elementRef.nativeElement as HTMLElement).textContent?.trim();
    return text ? null : 'Toggle suggestions';
  }

  onClick(event: MouseEvent): void {
    event.preventDefault();
    this.combobox.togglePopup();
  }

  ngOnDestroy(): void {
    this.combobox.setTriggerElement(null);
  }
}
