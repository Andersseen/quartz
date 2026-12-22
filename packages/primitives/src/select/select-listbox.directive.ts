import { Directive, ElementRef, OnDestroy, afterNextRender, inject } from '@angular/core';
import { SelectDirective } from './select.directive';

@Directive({
  selector: '[qzSelectListbox]',
  exportAs: 'qzSelectListbox',
  standalone: true,
  host: {
    '[attr.aria-activedescendant]': 'select.virtualSelection() ? select.activeId() : null',
    '[attr.role]': '"listbox"',
    '[attr.id]': 'select.panelId()',
    '[attr.aria-multiselectable]': 'select.multiple() ? true : null',
    '[attr.tabindex]': '-1',
    '(keydown)': 'select.handleListboxKeydown($event)',
  },
})
export class SelectListboxDirective implements OnDestroy {
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  protected readonly select = inject(SelectDirective);

  constructor() {
    this.select.setListboxElement(this.elementRef.nativeElement);
    // Runs after the consumer's own attribute bindings were applied, so an explicit
    // `aria-label` / `aria-labelledby` on the listbox always wins over the trigger's name.
    afterNextRender(() => {
      const listbox = this.elementRef.nativeElement;
      this.select.nameListbox(listbox);
      // Content rendered after opening (e.g. behind a loading state) leaves the wrapper stamped.
      for (let el = listbox.parentElement; el; el = el.parentElement) {
        if (el.id && el.id === this.select.panelId()) el.removeAttribute('id');
      }
    });
  }

  ngOnDestroy(): void {
    this.select.releaseListboxElement(this.elementRef.nativeElement);
  }
}
