import { Directive, ElementRef, afterNextRender, inject } from '@angular/core';
import { ComboboxDirective } from './combobox.directive';

@Directive({
  selector: '[qzComboboxListbox]',
  exportAs: 'qzComboboxListbox',
  standalone: true,
  host: {
    '[attr.id]': 'combobox.panelId()',
    '[attr.role]': '"listbox"',
    '[attr.aria-multiselectable]': 'combobox.multiple() ? true : null',
    '[attr.aria-busy]': 'combobox.loading() || null',
    '[attr.data-qz-combobox-listbox]': '""',
    '[attr.data-qz-open]': 'combobox.isOpen() ? "" : null',
    '[attr.data-qz-empty]': 'combobox.status() === "empty" ? "" : null',
    '[attr.data-qz-loading]': 'combobox.loading() ? "" : null',
  },
})
export class ComboboxListboxDirective {
  readonly combobox = inject(ComboboxDirective);

  constructor() {
    const listbox: HTMLElement = inject(ElementRef).nativeElement;
    // Content rendered after opening (e.g. behind a loading state) leaves the wrapper stamped.
    afterNextRender(() => {
      for (let el = listbox.parentElement; el; el = el.parentElement) {
        if (el.id && el.id === this.combobox.panelId()) el.removeAttribute('id');
      }
    });
  }
}
