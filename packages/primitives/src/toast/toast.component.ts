import { DOCUMENT, NgComponentOutlet, NgTemplateOutlet, isPlatformBrowser } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  input,
  output,
  ChangeDetectionStrategy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ToastFocusReturn } from './toast-focus-return';
import { Toast, ToastAction, ToastContentContext } from './toast.types';

@Component({
  selector: 'qz-toast',
  standalone: true,
  imports: [NgTemplateOutlet, NgComponentOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="qz-toast"
      [class]="'qz-toast--' + toast().type"
      [attr.data-qz-type]="toast().type"
      [attr.data-qz-announced]="announced() ? '' : null"
      (mouseenter)="onMouseEnter()"
      (mouseleave)="onMouseLeave()"
      (focusin)="focusReturn.focusIn($event); onFocusIn()"
      (focusout)="focusReturn.focusOut($event); onFocusOut($event)"
    >
      @if (toast().showProgress && toast().duration > 0) {
        <div class="qz-toast__progress" aria-hidden="true">
          <div class="qz-toast__progress-bar" [style.width.%]="progress()"></div>
        </div>
      }
      <div class="qz-toast__content">
        <!--
          The live region holds only what the toast says — not its actions or close button — and it
          is attached empty, then filled (see announced): a status region inserted together with
          its text is not reliably announced. error = alert (assertive), otherwise status (polite).
        -->
        <div
          class="qz-toast__body"
          [attr.role]="toast().type === 'error' ? 'alert' : 'status'"
          aria-atomic="true"
        >
          @if (announced()) {
            @if (toast().content; as content) {
              @if (isTemplate(content)) {
                <ng-container
                  [ngTemplateOutlet]="$any(content)"
                  [ngTemplateOutletContext]="templateContext()"
                />
              } @else {
                <ng-container *ngComponentOutlet="$any(content); inputs: componentInputs()" />
              }
            } @else {
              @if (toast().title) {
                <div class="qz-toast__title">{{ toast().title }}</div>
              }
              <div class="qz-toast__message">{{ toast().message }}</div>
            }
          }
        </div>
        @for (action of toast().actions; track action.label) {
          <button type="button" class="qz-toast__action" (click)="activate(action)">
            {{ action.label }}
          </button>
        }
      </div>
      @if (toast().closable) {
        <button
          type="button"
          class="qz-toast__close"
          (click)="dismiss.emit()"
          [attr.aria-label]="toast().closeLabel ?? 'Close notification'"
        >
          <span aria-hidden="true">&times;</span>
        </button>
      }
    </div>
  `,
  host: { '[class.qz-toast-wrapper]': 'true' },
})
export class ToastComponent {
  readonly toast = input.required<Toast>();
  readonly dismiss = output<void>();
  readonly action = output<ToastAction>();
  readonly paused = output<void>();
  readonly resumed = output<void>();
  readonly progress = input<number>(100);
  readonly dismissContext = input.required<() => void>();
  /** False for the first frames after insertion, so the live region exists before its text. */
  protected readonly announced = signal(false);
  private hovered = false;
  private focused = false;
  private pauseActive = false;
  readonly templateContext = computed(() => ({
    $implicit: this.toast(),
    toast: this.toast(),
    dismiss: this.dismissContext(),
  }));
  readonly componentInputs = computed(() => ({
    context: { toast: this.toast(), dismiss: this.dismissContext() } satisfies ToastContentContext,
  }));
  protected readonly focusReturn = new ToastFocusReturn(inject(ElementRef).nativeElement);
  constructor() {
    inject(DestroyRef).onDestroy(() => this.focusReturn.destroy());
    const view = inject(DOCUMENT).defaultView;
    if (!isPlatformBrowser(inject(PLATFORM_ID)) || !view?.requestAnimationFrame) {
      this.announced.set(true);
      return;
    }
    const reveal = () => this.announced.set(true);
    let inner = 0;
    // Two frames: the empty region is laid out (and exposed) before the text arrives. The timeout
    // covers hidden tabs, where animation frames are paused.
    const outer = view.requestAnimationFrame(() => (inner = view.requestAnimationFrame(reveal)));
    const fallback = view.setTimeout(reveal, 100);
    inject(DestroyRef).onDestroy(() => {
      view.cancelAnimationFrame(outer);
      view.cancelAnimationFrame(inner);
      view.clearTimeout(fallback);
    });
  }
  isTemplate(content: unknown): boolean {
    return typeof content === 'object' && content !== null && 'createEmbeddedView' in content;
  }
  activate(action: ToastAction): void {
    action.run();
    this.action.emit(action);
  }
  onMouseEnter(): void {
    this.hovered = true;
    this.updatePauseState();
  }
  onMouseLeave(): void {
    this.hovered = false;
    this.updatePauseState();
  }
  onFocusIn(): void {
    this.focused = true;
    this.updatePauseState();
  }
  onFocusOut(event: FocusEvent): void {
    const host = event.currentTarget as HTMLElement;
    if (!host.contains(event.relatedTarget as Node | null)) {
      this.focused = false;
      this.updatePauseState();
    }
  }
  private updatePauseState(): void {
    const shouldPause = (this.hovered && this.toast().pauseOnHover) || this.focused;
    if (shouldPause === this.pauseActive) return;
    this.pauseActive = shouldPause;
    if (shouldPause) this.paused.emit();
    else this.resumed.emit();
  }
}
