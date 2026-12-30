import { ChangeDetectionStrategy, Component, ViewEncapsulation, signal } from '@angular/core';
import {
  MenuCheckboxItemDirective,
  MenuDirective,
  MenuGroupDirective,
  MenuItemDirective,
  MenuLabelDirective,
  MenuRadioGroupDirective,
  MenuRadioItemDirective,
  MenuSeparatorDirective,
  MenuTriggerDirective,
} from '@quartz-headless/primitives';
import { DEMO_STYLES } from './floating.demo-styles';

@Component({
  selector: 'app-menu-groups-demo',
  standalone: true,
  imports: [
    MenuTriggerDirective,
    MenuDirective,
    MenuGroupDirective,
    MenuLabelDirective,
    MenuItemDirective,
    MenuSeparatorDirective,
    MenuCheckboxItemDirective,
    MenuRadioGroupDirective,
    MenuRadioItemDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styles: DEMO_STYLES,
  template: `
    <div class="d16">
      <button type="button" qzMenuTrigger [menu]="menu">Workspace</button>
      <output>{{ last() }}</output>
    </div>
    <ng-template #menu>
      <div qzMenu class="d16-menu" aria-label="Workspace">
        <div qzMenuGroup>
          <div qzMenuLabel>Account</div>
          <button qzMenuItem (selected)="last.set('Profile')">Profile</button>
          <button qzMenuItem [disabled]="true">Billing</button>
        </div>
        <div qzMenuSeparator></div>
        <div qzMenuGroup>
          <div qzMenuLabel>View</div>
          <button qzMenuCheckboxItem [(checked)]="toolbar">Show toolbar</button>
        </div>
        <div qzMenuSeparator></div>
        <div qzMenuRadioGroup [(value)]="density">
          <div qzMenuLabel>Density</div>
          <button qzMenuRadioItem value="compact">Compact</button>
          <button qzMenuRadioItem value="comfortable">Comfortable</button>
        </div>
        <div qzMenuSeparator></div>
        <button qzMenuItem [submenu]="share">Share…</button>
        <ng-template #share>
          <div qzMenu class="d16-menu" aria-label="Share">
            <button qzMenuItem (selected)="last.set('Email')">Email</button>
            <button qzMenuItem (selected)="last.set('Link')">Copy link</button>
          </div>
        </ng-template>
      </div>
    </ng-template>
  `,
})
export class MenuGroupsDemoComponent {
  readonly last = signal('Nothing selected');
  readonly toolbar = signal(true);
  readonly density = signal<string | null>('comfortable');
}
