import { ChangeDetectionStrategy, Component, ViewEncapsulation, signal } from '@angular/core';
import {
  MenuDirective,
  MenuItemDirective,
  MenuTriggerDirective,
  PopoverDirective,
  PopoverTriggerDirective,
} from '@quartz-headless/primitives';

/**
 * Unreleased: 0.20.0 development only. `triggers`, `showDelay` and `hideDelay` do not exist in the
 * published 0.19.0: this file does not compile against it. A menu that opens on hover or focus
 * (without taking focus from another control), stays reachable from the keyboard, and a popover
 * whose click activation waits 200 ms.
 */
@Component({
  selector: 'app-hover-menu',
  imports: [
    MenuDirective,
    MenuItemDirective,
    MenuTriggerDirective,
    PopoverDirective,
    PopoverTriggerDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <button
      type="button"
      qzMenuTrigger
      [menu]="editMenu"
      [triggers]="['hover', 'focus']"
      [showDelay]="120"
      [hideDelay]="150"
    >
      Edit
    </button>
    <ng-template #editMenu>
      <div qzMenu aria-label="Edit">
        <button qzMenuItem (selected)="last.set('copy')">Copy</button>
        <button qzMenuItem [submenu]="pasteMenu">Paste special</button>
        <ng-template #pasteMenu>
          <div qzMenu aria-label="Paste special">
            <button qzMenuItem (selected)="last.set('plain')">Plain text</button>
          </div>
        </ng-template>
      </div>
    </ng-template>

    <button type="button" qzPopoverTrigger [popover]="details" [showDelay]="200">Details</button>
    <ng-template #details>
      <div qzPopover>Delayed details</div>
    </ng-template>

    <output>{{ last() }}</output>
  `,
})
export class HoverMenu {
  readonly last = signal('none');
}
