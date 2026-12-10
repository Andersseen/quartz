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
import { type DialogRef, DialogService } from '@quartz-headless/primitives';

/**
 * A modal confirmation. `DialogService` traps focus, closes on Escape and returns focus to the
 * button that opened it; the template receives the `DialogRef` as `$implicit`.
 */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" (click)="confirmArchive()">Archive project</button>
    <p>Result: {{ result() }}</p>

    <ng-template #confirm let-dialog let-titleId="ariaLabelledBy">
      <div class="confirm-dialog">
        <h2 [id]="titleId">Archive this project?</h2>
        <p>You can restore it later from the archive.</p>
        <button type="button" (click)="answer(dialog, 'cancelled')">Cancel</button>
        <button type="button" (click)="answer(dialog, 'archived')">Archive</button>
      </div>
    </ng-template>
  `,
  // Consumer-owned styling: the dialog renders in an overlay attached to <body>.
  encapsulation: ViewEncapsulation.None,
  styles: `
    .confirm-dialog {
      max-width: 24rem;
      padding: 1.5rem;
      border-radius: 0.5rem;
      background: #fff;
    }
  `,
})
export class ConfirmDialog {
  readonly #dialogs = inject(DialogService);
  readonly #viewContainer = inject(ViewContainerRef);
  readonly confirm = viewChild.required<TemplateRef<unknown>>('confirm');
  readonly result = signal('none');

  confirmArchive(): void {
    this.#dialogs.open(this.confirm(), this.#viewContainer);
  }

  answer(dialog: DialogRef, result: 'cancelled' | 'archived'): void {
    this.result.set(result);
    dialog.close();
  }
}
