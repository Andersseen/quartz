import { Component, TemplateRef, ViewContainerRef, inject, signal, viewChild } from '@angular/core';
import {
  DialogRef,
  DialogService,
  MenuDirective,
  MenuItemDirective,
  MenuTriggerDirective,
  PopoverDirective,
  PopoverTriggerDirective,
} from '@quartz-headless/primitives';

/**
 * 0.40 native overlay interactions through the installed packages: delayed Popover, click / hover /
 * focus / combined Menu activation, nested submenus, programmatic and controlled state, and the
 * same controls inside a modal Dialog. Verified by `consumer/e2e/overlay-interactions.spec.ts`.
 */
@Component({
  selector: 'app-overlay-interactions-page',
  imports: [
    MenuDirective,
    MenuItemDirective,
    MenuTriggerDirective,
    PopoverDirective,
    PopoverTriggerDirective,
  ],
  template: `
    <h1>Overlay interactions</h1>
    <button type="button" data-testid="unrelated">Unrelated control</button>

    <section aria-label="Delayed popover">
      <button
        type="button"
        data-testid="popover-trigger"
        qzPopoverTrigger
        [popover]="popoverTpl"
        [(open)]="popoverOpen"
        [showDelay]="150"
        [hideDelay]="100"
        (opened)="popoverEvents.set(popoverEvents() + 1)"
      >
        Delayed popover
      </button>
      <ng-template #popoverTpl>
        <div qzPopover data-testid="popover-body">Delayed body</div>
      </ng-template>
      <output data-testid="popover-state">{{ popoverOpen() ? 'open' : 'closed' }}</output>
      <output data-testid="popover-events">{{ popoverEvents() }}</output>
      <button type="button" data-testid="popover-programmatic" (click)="popoverOpen.set(true)">
        Open popover now
      </button>
    </section>

    <section aria-label="Click menu">
      <button type="button" data-testid="click-trigger" qzMenuTrigger [menu]="clickMenu">
        Click menu
      </button>
      <ng-template #clickMenu>
        <div qzMenu data-testid="click-panel">
          <button qzMenuItem (selected)="choice.set('click-one')">Click one</button>
        </div>
      </ng-template>
    </section>

    <section aria-label="Hover menu">
      <button
        type="button"
        data-testid="hover-trigger"
        qzMenuTrigger
        [menu]="hoverMenu"
        triggers="hover"
        [showDelay]="120"
        [hideDelay]="120"
        (opened)="hoverOpened.set(hoverOpened() + 1)"
        (closed)="hoverClosed.set(hoverClosed() + 1)"
      >
        Hover menu
      </button>
      <ng-template #hoverMenu>
        <div qzMenu data-testid="hover-panel">
          <button qzMenuItem (selected)="choice.set('hover-one')">Hover one</button>
          <button qzMenuItem [submenu]="hoverSub">Hover more</button>
          <ng-template #hoverSub>
            <div qzMenu data-testid="hover-sub-panel">
              <button qzMenuItem (selected)="choice.set('hover-deep')">Hover deep</button>
            </div>
          </ng-template>
        </div>
      </ng-template>
      <output data-testid="hover-counts">{{ hoverOpened() }}/{{ hoverClosed() }}</output>
    </section>

    <section aria-label="Combined menu">
      <button
        type="button"
        data-testid="combo-trigger"
        qzMenuTrigger
        [menu]="comboMenu"
        [triggers]="['click', 'hover', 'focus']"
        [showDelay]="80"
        [hideDelay]="80"
      >
        Combined menu
      </button>
      <ng-template #comboMenu>
        <div qzMenu data-testid="combo-panel">
          <button qzMenuItem (selected)="choice.set('combo-one')">Combined one</button>
        </div>
      </ng-template>
    </section>

    <section aria-label="Controlled menu">
      <button
        type="button"
        data-testid="programmatic-open"
        (click)="programmatic.openWithoutFocus()"
      >
        Open menu programmatically
      </button>
      <button type="button" data-testid="programmatic-close" (click)="programmatic.close(false)">
        Close menu programmatically
      </button>
      <button
        type="button"
        #programmatic="qzMenuTrigger"
        data-testid="programmatic-trigger"
        qzMenuTrigger
        [menu]="progMenu"
        triggers="hover"
        [showDelay]="400"
      >
        Programmatic menu
      </button>
      <ng-template #progMenu>
        <div qzMenu data-testid="programmatic-panel">
          <button qzMenuItem>Programmatic one</button>
        </div>
      </ng-template>
    </section>

    <button type="button" data-testid="open-dialog" (click)="openDialog()">Open dialog</button>
    <ng-template #dialogTpl let-ref>
      <div role="document" data-testid="dialog-body">
        <h2>Dialog</h2>
        <button
          type="button"
          data-testid="dialog-menu-trigger"
          qzMenuTrigger
          [menu]="dialogMenu"
          triggers="hover focus"
          [showDelay]="50"
          [hideDelay]="50"
        >
          Dialog menu
        </button>
        <ng-template #dialogMenu>
          <div qzMenu data-testid="dialog-menu-panel">
            <button qzMenuItem (selected)="choice.set('dialog-one')">Dialog one</button>
          </div>
        </ng-template>
        <button
          type="button"
          data-testid="dialog-popover-trigger"
          qzPopoverTrigger
          [popover]="dialogPopover"
          [showDelay]="50"
        >
          Dialog popover
        </button>
        <ng-template #dialogPopover>
          <div qzPopover data-testid="dialog-popover-body">Dialog popover body</div>
        </ng-template>
        <button type="button" (click)="ref.close()">Close dialog</button>
      </div>
    </ng-template>

    <output data-testid="choice">{{ choice() }}</output>
  `,
})
export class OverlayInteractionsPage {
  private readonly dialogs = inject(DialogService);
  private readonly vcr = inject(ViewContainerRef);
  readonly dialogTpl = viewChild.required<TemplateRef<{ $implicit: DialogRef }>>('dialogTpl');

  readonly popoverOpen = signal(false);
  readonly popoverEvents = signal(0);
  readonly hoverOpened = signal(0);
  readonly hoverClosed = signal(0);
  readonly choice = signal('none');

  openDialog(): void {
    this.dialogs.open(this.dialogTpl(), this.vcr, { ariaLabel: 'Interactions dialog' });
  }
}
