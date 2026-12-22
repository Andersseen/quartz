import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  AutofillDirective,
  CheckboxDirective,
  ComboboxContentDirective,
  ComboboxDirective,
  ComboboxInputDirective,
  ComboboxListboxDirective,
  ComboboxOptionDirective,
  ComboboxStatusDirective,
  FileDropzoneDirective,
  FileUploadDirective,
  FormFieldControlDirective,
  FormFieldDescriptionDirective,
  FormFieldDirective,
  FormFieldErrorDirective,
  FormFieldLabelDirective,
  InputOtpComponent,
  RadioDirective,
  RadioGroupDirective,
  SelectContentDirective,
  SelectDirective,
  SelectListboxDirective,
  SelectOptionDirective,
  SelectTriggerDirective,
  SwitchDirective,
} from '@quartz-headless/primitives';
import { QUARTZ_FORMS } from '@quartz-headless/primitives/forms';

@Component({
  selector: 'app-forms-page',
  imports: [
    ReactiveFormsModule,
    AutofillDirective,
    CheckboxDirective,
    ComboboxContentDirective,
    ComboboxDirective,
    ComboboxInputDirective,
    ComboboxListboxDirective,
    ComboboxOptionDirective,
    ComboboxStatusDirective,
    FileDropzoneDirective,
    FileUploadDirective,
    FormFieldControlDirective,
    FormFieldDescriptionDirective,
    FormFieldDirective,
    FormFieldErrorDirective,
    FormFieldLabelDirective,
    InputOtpComponent,
    RadioDirective,
    RadioGroupDirective,
    SelectContentDirective,
    SelectDirective,
    SelectListboxDirective,
    SelectOptionDirective,
    SelectTriggerDirective,
    SwitchDirective,
    ...QUARTZ_FORMS,
  ],
  template: `
    <h1>Forms</h1>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate aria-label="Profile">
      <section>
        <div qzFormField id="email-field" required>
          <label qzFormFieldLabel for="email-field-control">Email</label>
          <p qzFormFieldDescription id="email-field-hint">Work address.</p>
          @if (showError('email')) {
            <p qzFormFieldError id="email-field-error" class="err">Enter a valid email.</p>
          }
          <input
            qzFormFieldControl
            qzAutofill
            type="email"
            formControlName="email"
            (autofilledChange)="autofilled.set($event)"
          />
        </div>
        <div qzFormField id="message-field" required>
          <label qzFormFieldLabel for="message-field-control">Message</label>
          @if (showError('message')) {
            <p qzFormFieldError id="message-field-error" class="err">Message needs 5 characters.</p>
          }
          <textarea qzFormFieldControl formControlName="message"></textarea>
        </div>
      </section>

      <section>
        <button qzCheckbox formControlName="terms" aria-label="Accept terms" data-testid="terms">
          Terms
        </button>
        <button qzSwitch formControlName="notify" aria-label="Notifications" data-testid="notify">
          Notify
        </button>
        <div qzRadioGroup formControlName="plan" aria-label="Plan">
          <button qzRadio="free">Free</button>
          <button qzRadio="pro">Pro</button>
        </div>
        <div qzSelect formControlName="fruit" data-testid="fruit">
          <button qzSelectTrigger [attr.aria-label]="'Fruit: ' + (fruit() ?? 'none')">
            {{ fruit() ?? '—' }}
          </button>
          <ng-template qzSelectContent>
            <div qzSelectListbox class="panel">
              <div qzSelectOption="apple">Apple</div>
              <div qzSelectOption="pear">Pear</div>
            </div>
          </ng-template>
        </div>
        <div qzCombobox formControlName="city" [options]="cities" #city="qzCombobox">
          <input aria-label="City" qzComboboxInput />
          <p
            qzComboboxStatus
            #cityStatus="qzComboboxStatus"
            [delay]="statusDelay"
            class="sr-only"
            data-testid="city-status"
          >
            @switch (cityStatus.status()) {
              @case ('empty') {
                No cities found
              }
              @case ('results') {
                {{ cityStatus.count() }}
                {{ cityStatus.count() === 1 ? 'city' : 'cities' }} available
              }
            }
          </p>
          <ng-template qzComboboxContent>
            <ul qzComboboxListbox class="panel">
              @for (c of city.filteredOptions(); track c) {
                <li [qzComboboxOption]="c">{{ c }}</li>
              }
            </ul>
          </ng-template>
        </div>
      </section>

      <section>
        <qz-input-otp
          class="otp"
          ariaLabel="One-time code"
          [length]="6"
          formControlName="otp"
          (completed)="otpDone.set($event)"
        />
        <output data-testid="otp-done">{{ otpDone() }}</output>
      </section>

      <section>
        <div qzFileDropzone data-testid="dropzone">
          <input
            #upload="qzFileUpload"
            type="file"
            qzFileUpload
            aria-label="Attachments"
            accept=".txt"
            multiple
            (filesChange)="files.set($event.length)"
          />
          <button type="button" (click)="upload.openPicker()">Browse files</button>
        </div>
        <output data-testid="file-count">{{ files() }}</output>
      </section>

      <button type="submit">Submit</button>
      <button type="button" (click)="reset()">Reset</button>
      <!--
        One persistent, polite summary instead of a role="alert" per field: it exists before it
        changes (so it is announced) and submitting with two errors says so once. Each error is
        still associated with its control (aria-describedby + aria-invalid) and read on focus.
      -->
      <p role="status" data-testid="status">{{ summary() }}</p>
    </form>
    <output data-testid="autofilled">{{ autofilled() }}</output>
  `,
})
export class FormsPage {
  readonly cities = ['Madrid', 'Paris', 'Prague'];
  /** `?statusDelay=500` lets a reviewer or test vary the announcement delay (default 300 ms). */
  readonly statusDelay = Number(
    inject(ActivatedRoute).snapshot.queryParamMap.get('statusDelay') ?? 300,
  );
  readonly submitted = signal(false);
  readonly summary = signal('');
  readonly autofilled = signal(false);
  readonly otpDone = signal('');
  readonly files = signal(0);

  readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    message: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(5)],
    }),
    terms: new FormControl<boolean | 'indeterminate'>(false, { nonNullable: true }),
    notify: new FormControl(true, { nonNullable: true }),
    plan: new FormControl<string | null>(null),
    fruit: new FormControl<string | null>('apple'),
    city: new FormControl<string | null>(null),
    otp: new FormControl('', { nonNullable: true }),
  });

  readonly fruit = toSignal(this.form.controls.fruit.valueChanges, {
    initialValue: 'apple' as string | null,
  });

  showError(name: 'email' | 'message'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  submit(): void {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    const errors = (['email', 'message'] as const).filter(
      (name) => this.form.controls[name].invalid,
    ).length;
    this.summary.set(
      errors === 0 ? 'Submitted' : `Please fix ${errors} ${errors === 1 ? 'error' : 'errors'}`,
    );
  }

  reset(): void {
    this.submitted.set(false);
    this.summary.set('');
    this.otpDone.set('');
    this.form.reset({ notify: true, fruit: 'apple', terms: false });
  }
}
