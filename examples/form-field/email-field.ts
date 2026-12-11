import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  FormFieldControlDirective,
  FormFieldDescriptionDirective,
  FormFieldDirective,
  FormFieldErrorDirective,
  FormFieldLabelDirective,
} from '@quartz-headless/primitives';
import { QUARTZ_FORMS } from '@quartz-headless/primitives/forms';

/**
 * FormField wires the label, description and error to the control. With Angular Forms it reads the
 * control state through `QUARTZ_FORMS`. When the error is shown is your decision; here: after the
 * user leaves the field or submits. Uses only API that exists in 0.16.0 and 0.17.0.
 */
@Component({
  selector: 'app-email-field',
  imports: [
    ReactiveFormsModule,
    FormFieldDirective,
    FormFieldLabelDirective,
    FormFieldDescriptionDirective,
    FormFieldErrorDirective,
    FormFieldControlDirective,
    ...QUARTZ_FORMS,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form (submit)="$event.preventDefault(); submitted.set(true)" novalidate aria-label="Account">
      <div qzFormField #field="qzFormField" id="account-email" required>
        <label qzFormFieldLabel>Email</label>
        <p qzFormFieldDescription id="account-email-hint">We never share it.</p>
        <input qzFormFieldControl type="email" [formControl]="email" />
        @if (field.isInvalid() && (field.isTouched() || submitted())) {
          <p qzFormFieldError id="account-email-error">Enter a valid email address.</p>
        }
      </div>
      <button type="submit">Continue</button>
    </form>
  `,
})
export class EmailField {
  readonly email = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });
  readonly submitted = signal(false);
}
