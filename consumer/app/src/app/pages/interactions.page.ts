import { Component, TemplateRef, ViewContainerRef, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { VirtualScrollDirective, type VirtualSelectionConfig } from '@quartz-headless/core';
import {
  ComboboxAnchorDirective,
  ComboboxContentDirective,
  ComboboxDirective,
  ComboboxInputDirective,
  ComboboxListboxDirective,
  ComboboxOptionDirective,
  ComboboxTriggerDirective,
  DialogRef,
  DialogService,
  MenuDirective,
  MenuItemDirective,
  MenuTriggerDirective,
  SelectContentDirective,
  SelectDirective,
  SelectListboxDirective,
  SelectOptionDirective,
  SelectTriggerDirective,
} from '@quartz-headless/primitives';
import { QUARTZ_FORMS } from '@quartz-headless/primitives/forms';

interface City {
  id: number;
  name: string;
}

/**
 * 0.39 consumer-driven interaction contracts, in application-shaped compositions (not isolated
 * directives): a compound Combobox field with an explicit anchor and Angular Forms, a virtualized
 * Select inside a modal Dialog, and a three-level Menu whose submenu templates are siblings.
 */
@Component({
  selector: 'app-interactions-page',
  imports: [
    ReactiveFormsModule,
    QUARTZ_FORMS,
    VirtualScrollDirective,
    ComboboxAnchorDirective,
    ComboboxContentDirective,
    ComboboxDirective,
    ComboboxInputDirective,
    ComboboxListboxDirective,
    ComboboxOptionDirective,
    ComboboxTriggerDirective,
    MenuDirective,
    MenuItemDirective,
    MenuTriggerDirective,
    SelectContentDirective,
    SelectDirective,
    SelectListboxDirective,
    SelectOptionDirective,
    SelectTriggerDirective,
  ],
  template: `
    <h1>Interaction contracts</h1>

    <section aria-label="Compound combobox field">
      <form [formGroup]="form">
        <div
          qzCombobox
          #cityCombo="qzCombobox"
          formControlName="city"
          (valueChangeCommitted)="cityCommits.set(cityCommits() + 1)"
          [options]="cities"
          [displayWith]="cityName"
          [compareWith]="sameCity"
        >
          <div
            qzComboboxAnchor
            data-testid="city-field"
            style="display: flex; align-items: center; gap: 8px; width: 360px; margin-left: 96px; padding: 8px 16px; border: 2px solid #444"
          >
            <span aria-hidden="true">City</span>
            <input qzComboboxInput aria-label="City" style="flex: 1; min-width: 0" />
            <button
              qzComboboxTrigger
              type="button"
              data-testid="city-toggle"
              aria-label="Show cities"
            >
              v
            </button>
          </div>
          <ng-template qzComboboxContent>
            <div
              qzComboboxListbox
              aria-label="City results"
              class="panel"
              style="box-sizing: border-box"
            >
              @for (city of cityCombo.filteredOptions(); track city.id) {
                <div [qzComboboxOption]="city">{{ city.name }}</div>
              }
            </div>
          </ng-template>
        </div>
      </form>
      <output data-testid="city-value">{{ form.controls.city.value?.name ?? 'none' }}</output>
      <output data-testid="city-dirty">{{
        form.controls.city.dirty ? 'dirty' : 'pristine'
      }}</output>
      <output data-testid="city-commits">{{ cityCommits() }}</output>
    </section>

    <section aria-label="Select in a modal">
      <button type="button" data-testid="open-modal" (click)="openModal()">Open modal</button>
      <output data-testid="modal-choice">{{ modalChoice() }}</output>
    </section>

    <ng-template #modalTpl let-ref let-labelledBy="ariaLabelledBy">
      <div class="panel" data-testid="modal">
        <h2 [id]="labelledBy">Pick an item</h2>
        <div qzSelect #sel="qzSelect" [virtualSelection]="dataset" [(value)]="modalPick">
          <button qzSelectTrigger type="button" data-testid="modal-select">
            {{ modalPick() ?? 'Choose item' }}
          </button>
          <ng-template qzSelectContent>
            <div
              qzSelectListbox
              qzVirtualScroll
              #vs="qzVirtualScroll"
              #modalViewport="qzVirtualScroll"
              [items]="sel.virtualItems()"
              [itemSize]="24"
              aria-label="Modal items"
              style="height: 120px; overflow: auto; width: 240px; background: white"
            >
              <div [style.height.px]="vs.contentHeight()" style="position: relative">
                @for (row of vs.visibleItems(); track row.item.key) {
                  <div
                    [qzSelectOption]="row.item.value"
                    [qzSelectVirtualKey]="row.item.key"
                    [style.top.px]="row.offset"
                    style="position: absolute; width: 100%; height: 24px"
                  >
                    {{ row.item.label }}
                  </div>
                }
              </div>
            </div>
          </ng-template>
        </div>
        <button type="button" (click)="finishModal(ref)">Done</button>
      </div>
    </ng-template>

    <section aria-label="Nested menu">
      <button
        qzMenuTrigger
        [menu]="rootMenu"
        data-testid="menu-trigger"
        (closed)="menuClosed.set(menuClosed() + 1)"
      >
        Actions
      </button>
      <output data-testid="menu-choice">{{ menuChoice() }}</output>
      <output data-testid="menu-closed">{{ menuClosed() }}</output>
    </section>

    <ng-template #rootMenu>
      <div qzMenu class="panel" aria-label="Actions">
        <button qzMenuItem (selected)="menuChoice.set('new')">New</button>
        <button qzMenuItem [submenu]="shareMenu">Share</button>
      </div>
    </ng-template>
    <ng-template #shareMenu>
      <div qzMenu class="panel" aria-label="Share">
        <button qzMenuItem [submenu]="moreMenu">More</button>
        <button qzMenuItem (selected)="menuChoice.set('copy link')">Copy link</button>
      </div>
    </ng-template>
    <ng-template #moreMenu>
      <div qzMenu class="panel" aria-label="More">
        <button qzMenuItem (selected)="menuChoice.set('deep')">Deep</button>
      </div>
    </ng-template>
  `,
})
export class InteractionsPage {
  private readonly dialogs = inject(DialogService);
  private readonly vcr = inject(ViewContainerRef);
  readonly modalTpl = viewChild.required<TemplateRef<unknown>>('modalTpl');
  private readonly modalViewport = viewChild<VirtualScrollDirective<unknown>>('modalViewport');

  readonly cities: City[] = [
    { id: 1, name: 'Lisbon' },
    { id: 2, name: 'Lima' },
    { id: 3, name: 'Madrid' },
    { id: 4, name: 'Malmo' },
  ];
  readonly cityName = (city: City) => city.name;
  readonly sameCity = (a: City, b: City) => a.id === b.id;
  readonly cityCommits = signal(0);
  readonly form = new FormGroup({ city: new FormControl<City | null>(null) });

  readonly modalPick = signal<string | null>(null);
  readonly modalChoice = signal('none');
  private readonly items = Array.from({ length: 2_000 }, (_, index) => ({
    key: String(index),
    value: `Item ${index}`,
    label: `Item ${index}`,
  }));
  readonly dataset: VirtualSelectionConfig<string> = {
    items: this.items,
    scrollToIndex: (index) => this.modalViewport()?.scrollToIndex(index, 'instant'),
  };

  readonly menuChoice = signal('none');
  readonly menuClosed = signal(0);

  openModal(): void {
    this.modalPick.set(null);
    this.dialogs.open(this.modalTpl(), this.vcr, { ariaLabel: 'Pick an item' });
  }

  finishModal(ref: DialogRef): void {
    this.modalChoice.set(this.modalPick() ?? 'none');
    ref.close();
  }
}
