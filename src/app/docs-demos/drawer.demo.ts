import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  ViewContainerRef,
  ViewEncapsulation,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DrawerService, type DialogRef, type DrawerSide } from '@quartz-headless/primitives';
import { DEMO_STYLES } from './floating.demo-styles';

@Component({
  selector: 'app-drawer-demo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styles: DEMO_STYLES,
  template: `
    <div class="d16" role="group" aria-label="Drawer sides">
      @for (side of sides; track side) {
        <button type="button" (click)="open(side)">{{ side }}</button>
      }
    </div>
    <div class="d16">
      <label
        ><input type="checkbox" [checked]="escape()" (change)="escape.set(!escape())" /> Close on
        Escape</label
      >
      <label
        ><input
          type="checkbox"
          [checked]="backdropDismiss()"
          (change)="backdropDismiss.set(!backdropDismiss())"
        />
        Close on backdrop click</label
      >
      <label
        ><input type="checkbox" [checked]="presence()" (change)="presence.set(!presence())" /> Exit
        presence</label
      >
    </div>
    <output aria-live="polite">{{ status() }}</output>

    <ng-template #tpl let-ref let-labelledBy="ariaLabelledBy" let-describedBy="ariaDescribedBy">
      <h2 [id]="labelledBy">Account</h2>
      <p [id]="describedBy">
        A modal panel anchored to a viewport edge. Focus returns to the button that opened it.
      </p>
      <label>Name <input type="text" /></label>
      <p><button type="button" (click)="ref.close()">Close</button></p>
    </ng-template>
  `,
})
export class DrawerDemoComponent {
  private readonly drawers = inject(DrawerService);
  private readonly vcr = inject(ViewContainerRef);
  private readonly tpl = viewChild.required<TemplateRef<unknown>>('tpl');

  readonly sides: readonly DrawerSide[] = [
    'left',
    'right',
    'top',
    'bottom',
    'inline-start',
    'inline-end',
  ];
  readonly escape = signal(true);
  readonly backdropDismiss = signal(true);
  readonly presence = signal(true);
  readonly status = signal('Closed');

  open(side: DrawerSide): void {
    const ref: DialogRef = this.drawers.open(this.tpl(), this.vcr, {
      side,
      closeOnEscape: this.escape(),
      closeOnBackdropClick: this.backdropDismiss(),
      presence: this.presence(),
      panelClass: 'd16-drawer',
      backdropClass: 'd16-backdrop',
    });
    this.status.set(`Open on ${side}`);
    ref.closed$.subscribe(() => this.status.set('Closed'));
  }
}
