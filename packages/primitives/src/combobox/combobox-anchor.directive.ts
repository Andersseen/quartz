import { Directive, ElementRef, OnDestroy, inject } from '@angular/core';
import { ComboboxDirective } from './combobox.directive';

/**
 * Marks the element the combobox popup is positioned against and sized from, when that element is
 * the whole field (input plus buttons, icons or chips) rather than the bare `<input>`.
 *
 * It is purely geometric: the semantic combobox stays the `<input qzComboboxInput>`, and clicks
 * inside the anchor do not dismiss the popup. Without an anchor the popup follows the input.
 * `ComboboxDirective.overlayAnchor` is the programmatic equivalent and takes precedence.
 */
@Directive({
  selector: '[qzComboboxAnchor]',
  exportAs: 'qzComboboxAnchor',
  standalone: true,
})
export class ComboboxAnchorDirective implements OnDestroy {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly combobox = inject(ComboboxDirective);

  constructor() {
    this.combobox.setAnchorElement(this.elementRef.nativeElement);
  }

  ngOnDestroy(): void {
    this.combobox.setAnchorElement(null, this.elementRef.nativeElement);
  }
}
