// 0.40 native overlay interactions, as COPIED SOURCE (`quartz add popover menu`). Only the
// candidate build includes this file: the published 0.19.0 source has no `showDelay`, `hideDelay`
// or `triggers`, so the published-path build keeps the base app (see scripts/consumer/cli.mjs).
import { Component, TemplateRef, ViewContainerRef, inject, signal, viewChild } from '@angular/core';
import { DialogService } from './quartz sources/dialog';
import { MenuDirective, MenuItemDirective, MenuTriggerDirective } from './quartz sources/menu';
import { PopoverDirective, PopoverTriggerDirective } from './quartz sources/popover';

@Component({
  selector: 'app-interactions',
  imports: [
    MenuDirective,
    MenuItemDirective,
    MenuTriggerDirective,
    PopoverDirective,
    PopoverTriggerDirective,
  ],
  template: `
    <button type="button" data-testid="unrelated">Unrelated</button>

    <button
      type="button"
      data-testid="popover-trigger"
      qzPopoverTrigger
      [popover]="popoverTpl"
      [(open)]="popoverOpen"
      [showDelay]="150"
    >
      Delayed popover
    </button>
    <ng-template #popoverTpl
      ><div qzPopover data-testid="popover-body">Popover body</div></ng-template
    >
    <output data-testid="popover-state">{{ popoverOpen() ? 'open' : 'closed' }}</output>
    <button type="button" data-testid="popover-now" (click)="popoverOpen.set(true)">
      Open popover now
    </button>

    <button type="button" data-testid="click-trigger" qzMenuTrigger [menu]="clickMenu">
      Click menu
    </button>
    <ng-template #clickMenu>
      <div qzMenu data-testid="click-panel">
        <button qzMenuItem (selected)="choice.set('click')">Click item</button>
      </div>
    </ng-template>

    <button
      type="button"
      data-testid="hover-trigger"
      qzMenuTrigger
      [menu]="hoverMenu"
      [triggers]="['hover', 'focus']"
      [showDelay]="100"
      [hideDelay]="100"
    >
      Hover menu
    </button>
    <ng-template #hoverMenu>
      <div qzMenu data-testid="hover-panel">
        <button qzMenuItem (selected)="choice.set('hover')">Hover item</button>
        <button qzMenuItem [submenu]="sub">More</button>
        <ng-template #sub>
          <div qzMenu data-testid="sub-panel">
            <button qzMenuItem (selected)="choice.set('deep')">Deep item</button>
          </div>
        </ng-template>
      </div>
    </ng-template>

    <button type="button" data-testid="dialog-open" (click)="openDialog()">Open dialog</button>
    <ng-template #dialogTpl let-ref>
      <div role="document" data-testid="dialog-interactions">
        <button
          type="button"
          data-testid="dialog-menu"
          qzMenuTrigger
          [menu]="dialogMenu"
          triggers="hover"
          [showDelay]="50"
        >
          Dialog menu
        </button>
        <ng-template #dialogMenu>
          <div qzMenu data-testid="dialog-panel">
            <button qzMenuItem (selected)="choice.set('dialog')">Dialog item</button>
          </div>
        </ng-template>
        <button type="button" (click)="ref.close()">Close</button>
      </div>
    </ng-template>
    <output data-testid="choice">{{ choice() }}</output>
  `,
})
export class Interactions {
  private readonly dialogs = inject(DialogService);
  private readonly vcr = inject(ViewContainerRef);
  readonly dialogTpl = viewChild.required<TemplateRef<unknown>>('dialogTpl');
  readonly popoverOpen = signal(false);
  readonly choice = signal('none');

  openDialog(): void {
    this.dialogs.open(this.dialogTpl(), this.vcr, { ariaLabel: 'Interactions' });
  }
}
