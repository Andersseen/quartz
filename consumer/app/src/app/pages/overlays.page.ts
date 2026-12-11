import { Component, TemplateRef, ViewContainerRef, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import {
  ComboboxDirective,
  ComboboxContentDirective,
  ComboboxInputDirective,
  ComboboxListboxDirective,
  ComboboxOptionDirective,
  DialogRef,
  DialogService,
  DrawerService,
  MenuDirective,
  MenuItemDirective,
  MenuTriggerDirective,
  PopoverDirective,
  PopoverTriggerDirective,
  SelectContentDirective,
  SelectDirective,
  SelectListboxDirective,
  SelectOptionDirective,
  SelectTriggerDirective,
  ToastContainerComponent,
  ToastService,
  TooltipDirective,
} from '@quartz-headless/primitives';

@Component({
  selector: 'app-overlays-page',
  // Function keys drive toasts without moving focus, which a button click could not do.
  host: {
    '(document:keydown.f2)': 'focusToast()',
    '(document:keydown.f3)': 'timedToast()',
    '(document:keydown.f4)': 'toasts.dismissAll()',
    '(document:keydown.f8)': 'focusOpener.set(false)',
    '(document:keydown.f9)': 'leave()',
  },
  imports: [
    ComboboxDirective,
    ComboboxContentDirective,
    ComboboxInputDirective,
    ComboboxListboxDirective,
    ComboboxOptionDirective,
    MenuDirective,
    MenuItemDirective,
    MenuTriggerDirective,
    PopoverDirective,
    PopoverTriggerDirective,
    SelectContentDirective,
    SelectDirective,
    SelectListboxDirective,
    SelectOptionDirective,
    SelectTriggerDirective,
    ToastContainerComponent,
    TooltipDirective,
  ],
  template: `
    <h1>Overlays</h1>
    <section>
      <button type="button" data-testid="open-dialog" (click)="openDialog()">Open dialog</button>
      <output data-testid="dialog-choice">{{ choice() }}</output>
      <button type="button" data-testid="open-drawer" (click)="openDrawer()">Open drawer</button>
    </section>

    <ng-template
      #dialogTpl
      let-ref
      let-labelledBy="ariaLabelledBy"
      let-describedBy="ariaDescribedBy"
    >
      <div class="panel" data-testid="dialog">
        <h2 [id]="labelledBy">Pick a fruit</h2>
        <p [id]="describedBy">The choice closes the dialog.</p>
        <div #dialogPortal data-testid="dialog-portal"></div>
        <div
          qzSelect
          [(value)]="picked"
          [overlayOptions]="{ portalContainer: dialogPortal }"
          data-testid="dialog-select"
        >
          <button qzSelectTrigger [attr.aria-label]="'Dialog fruit: ' + (picked() ?? 'Choose')">
            {{ picked() ?? 'Choose' }}
          </button>
          <ng-template qzSelectContent>
            <div qzSelectListbox class="panel">
              <div qzSelectOption="apple">Apple</div>
              <div qzSelectOption="pear">Pear</div>
            </div>
          </ng-template>
        </div>
        <div
          qzCombobox
          #fruitSearch="qzCombobox"
          [options]="fruits"
          [overlayOptions]="{ portalContainer: dialogPortal }"
          [(value)]="searchedFruit"
        >
          <input qzComboboxInput aria-label="Search fruit in dialog" />
          <ng-template qzComboboxContent>
            <div qzComboboxListbox class="panel" aria-label="Fruit results">
              @for (fruit of fruitSearch.filteredOptions(); track fruit) {
                <div [qzComboboxOption]="fruit">{{ fruit }}</div>
              }
            </div>
          </ng-template>
        </div>
        <output data-testid="searched-fruit">{{ searchedFruit() }}</output>
        <button type="button" (click)="finish(ref)">Done</button>
        <button type="button" (click)="ref.close()">Cancel</button>
      </div>
    </ng-template>

    <ng-template
      #drawerTpl
      let-ref
      let-labelledBy="ariaLabelledBy"
      let-describedBy="ariaDescribedBy"
    >
      <div class="panel" data-testid="drawer">
        <h2 [id]="labelledBy">Drawer</h2>
        <p [id]="describedBy">Side panel.</p>
        <button type="button" (click)="ref.close()">Close drawer</button>
      </div>
    </ng-template>

    <section>
      <button qzTooltip="Saves your work" tooltipPlacement="bottom" data-testid="tooltip-anchor">
        Save
      </button>
      <button qzPopoverTrigger [popover]="pop" data-testid="popover-trigger">Popover</button>
      <ng-template #pop>
        <div qzPopover class="panel" data-testid="popover">
          Popover body <button>Inside</button>
        </div>
      </ng-template>
      <button qzMenuTrigger [menu]="menu" data-testid="menu-trigger">Menu</button>
      <ng-template #menu>
        <div qzMenu class="panel" data-testid="menu">
          <button qzMenuItem (selected)="menuChoice.set('one')">One</button>
          <button qzMenuItem (selected)="menuChoice.set('two')">Two</button>
        </div>
      </ng-template>
      <output data-testid="menu-choice">{{ menuChoice() }}</output>
    </section>

    <section
      #workspace
      style="position: relative; transform: translateX(16px) scale(.9); transform-origin: top left; overflow: auto; height: 210px; --workspace-accent: rgb(20, 40, 60)"
      data-testid="portal-workspace"
    >
      <div style="padding: 48px; min-height: 340px">
        <button
          qzPopoverTrigger
          [popover]="workspacePopover"
          placement="bottom-start"
          [flip]="false"
          [overlayOptions]="{
            portalContainer: workspace,
            scrollPolicy: 'reposition',
            axisOffset: { mainAxis: 12, crossAxis: 6 },
            shift: false,
          }"
          data-testid="workspace-trigger"
        >
          Workspace popover
        </button>
        <ng-template #workspacePopover>
          <div
            qzPopover
            class="panel"
            data-testid="workspace-popover"
            style="color: var(--workspace-accent)"
          >
            Local panel
          </div>
        </ng-template>
      </div>
    </section>

    <section>
      <button type="button" data-testid="toast" (click)="toast()">Show toast</button>
      <output data-testid="toast-undo">{{ undone() }}</output>
      @if (focusOpener()) {
        <button type="button" data-testid="toast-focus" (click)="focusToast()">
          Show focusable toast
        </button>
      }
      <qz-toast-container />
    </section>
  `,
})
export class OverlaysPage {
  private readonly dialogs = inject(DialogService);
  private readonly drawers = inject(DrawerService);
  protected readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  readonly focusOpener = signal(true);
  private readonly vcr = inject(ViewContainerRef);
  readonly dialogTpl = viewChild.required<TemplateRef<unknown>>('dialogTpl');
  readonly drawerTpl = viewChild.required<TemplateRef<unknown>>('drawerTpl');
  readonly fruits = ['Apple', 'Apricot', 'Grape', 'Pear'];
  readonly searchedFruit = signal<string | null>(null);
  readonly picked = signal<string | null>(null);
  readonly choice = signal('none');
  readonly menuChoice = signal('none');
  readonly undone = signal('no');

  openDialog(): void {
    this.picked.set(null);
    this.dialogs.open(this.dialogTpl(), this.vcr, { ariaLabel: 'Fruit' });
  }

  finish(ref: DialogRef): void {
    this.choice.set(this.picked() ?? 'none');
    ref.close();
  }

  openDrawer(): void {
    this.drawers.open(this.drawerTpl(), this.vcr, { side: 'inline-end' });
  }

  focusToast(): void {
    const index = this.toasts.toasts().length + 1;
    this.toasts.show({
      message: `Draft ${index} saved`,
      duration: 0,
      maxVisible: 2,
      closeLabel: `Close draft ${index}`,
      actions: [{ label: `Undo draft ${index}`, run: () => {}, dismiss: true }],
    });
  }

  leave(): void {
    void this.router.navigateByUrl('/forms');
  }

  timedToast(): void {
    this.toasts.show({ message: 'Expiring', duration: 1000 });
  }

  toast(): void {
    this.toasts.show({
      type: 'success',
      message: 'File archived',
      duration: 0,
      actions: [{ label: 'Undo', run: () => this.undone.set('yes') }],
    });
  }
}
