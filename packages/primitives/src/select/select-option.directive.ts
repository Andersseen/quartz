import {
  Directive,
  ElementRef,
  OnDestroy,
  OnInit,
  booleanAttribute,
  computed,
  inject,
  input,
} from '@angular/core';
import { QzIdGenerator } from '@quartz-headless/core';
import { SelectDirective } from './select.directive';

@Directive({
  selector: '[qzSelectOption]',
  exportAs: 'qzSelectOption',
  standalone: true,
  host: {
    '[attr.id]': 'id',
    '[attr.aria-posinset]': 'select.virtualPosition(virtualKey())',
    '[attr.aria-setsize]':
      'select.virtualPosition(virtualKey()) === null ? null : select.virtualItems().length',
    '[attr.role]': '"option"',
    '[attr.tabindex]': 'tabIndex()',
    '[attr.aria-selected]': 'selected()',
    '[attr.aria-disabled]': 'optionDisabled() || null',
    '[attr.data-qz-selected]': 'selected() ? "" : null',
    '[attr.data-qz-highlighted]': 'highlighted() ? "" : null',
    '[attr.data-qz-disabled]': 'optionDisabled() ? "" : null',
    '(click)': 'onClick($event)',
    '(focus)': 'onFocus()',
    '(pointerenter)': 'onPointerEnter()',
  },
})
export class SelectOptionDirective<T> implements OnInit, OnDestroy {
  private readonly ids = inject(QzIdGenerator);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  protected readonly select = inject(SelectDirective<T>);

  readonly value = input.required<T>({ alias: 'qzSelectOption' });
  readonly disabled = input(false, {
    alias: 'qzSelectOptionDisabled',
    transform: booleanAttribute,
  });
  /** Explicit typeahead label; defaults to the option's text content. */
  readonly qzSelectOptionLabel = input<string | null>(null);

  readonly virtualKey = input<string | null>(null, { alias: 'qzSelectVirtualKey' });
  readonly id = this.ids.next('qz-select-option');
  readonly element = () => this.elementRef.nativeElement;
  readonly label = () =>
    this.qzSelectOptionLabel() ?? this.elementRef.nativeElement.textContent?.trim() ?? '';
  readonly optionDisabled = computed(
    () => this.disabled() || this.select.virtualDisabled(this.virtualKey()),
  );
  readonly selected = computed(() => this.select.isSelected(this));
  readonly highlighted = computed(() => this.select.activeId() === this.id);
  readonly tabIndex = computed(() =>
    this.optionDisabled() ? -1 : this.select.activeTabIndex(this.id),
  );

  ngOnInit(): void {
    this.select.register(this);
  }

  ngOnDestroy(): void {
    this.select.unregister(this);
  }

  onClick(event: MouseEvent): void {
    event.preventDefault();
    this.select.selectOption(this);
  }

  onFocus(): void {
    if (!this.optionDisabled()) this.select.setActive(this);
  }

  onPointerEnter(): void {
    if (!this.select.virtualSelection() && !this.optionDisabled()) this.select.setActive(this);
  }
}
