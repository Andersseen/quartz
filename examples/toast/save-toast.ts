import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastContainerComponent, ToastService } from '@quartz-headless/primitives';

/**
 * Toasts are announced through a live region without moving focus. Render one container in your
 * layout; here it is in the same component to keep the example complete.
 */
@Component({
  selector: 'app-save-toast',
  imports: [ToastContainerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" (click)="save()">Save draft</button>
    <button type="button" (click)="toasts.dismissAll()">Dismiss all</button>
    <qz-toast-container />
  `,
})
export class SaveToast {
  protected readonly toasts = inject(ToastService);

  save(): void {
    this.toasts.show({
      type: 'success',
      title: 'Draft saved',
      message: 'Your changes are stored on this device.',
      duration: 0, // stays until dismissed: easier to test and to read
      actions: [{ label: 'Undo', run: () => this.toasts.show({ message: 'Save undone' }) }],
    });
  }
}
