import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Subject, map, take } from 'rxjs';
import { fireEvent, render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import {
  FormFieldControlDirective,
  FormFieldDescriptionDirective,
  FormFieldDirective,
  FormFieldErrorDirective,
  FormFieldLabelDirective,
  CheckboxDirective,
} from '@quartz-headless/primitives';
import { CheckboxControlDirective } from './checkbox-control.directive';
import { FormFieldStateDirective } from './form-field-state.directive';

@Component({
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FormFieldDirective,
    FormFieldControlDirective,
    FormFieldLabelDirective,
    FormFieldDescriptionDirective,
    FormFieldErrorDirective,
    FormFieldStateDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div qzFormField id="name-field">
      <label qzFormFieldLabel for="name-field-control">Name</label>
      <p qzFormFieldDescription id="name-hint">Required.</p>
      <p qzFormFieldError id="name-error">Name is invalid.</p>
      @if (showControl()) {
        <input qzFormFieldControl [formControl]="name" />
      }
    </div>
  `,
})
class FormStateHost {
  readonly name = new FormControl('', { nonNullable: true });
  readonly showControl = signal(true);
}

describe('FormFieldStateDirective', () => {
  it('tracks invalid/touched/dirty/disabled and reset transitions from Angular Forms', async () => {
    const { fixture } = await render(FormStateHost);
    const host = fixture.componentInstance;
    host.name.setErrors({ required: true });
    await fixture.whenStable();
    const input = screen.getByRole('textbox', { name: 'Name' });
    // Invalid but not yet attempted: styling hooks see it, assistive technology does not.
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(document.querySelector('[qzFormField]')).toHaveAttribute('data-invalid');

    host.name.markAsTouched();
    await fixture.whenStable();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    fireEvent.input(input, { target: { value: 'Ada' } });
    await fixture.whenStable();
    expect(document.querySelector('[qzFormField]')).toHaveAttribute('data-touched');
    expect(document.querySelector('[qzFormField]')).toHaveAttribute('data-dirty');

    host.name.disable();
    await fixture.whenStable();
    expect(input).toHaveAttribute('aria-disabled', 'true');
    host.name.reset('');
    await fixture.whenStable();
    expect(document.querySelector('[qzFormField]')).not.toHaveAttribute('data-touched');
    expect(document.querySelector('[qzFormField]')).not.toHaveAttribute('data-dirty');
    expect(input).toHaveAttribute('aria-disabled', 'true');
    host.name.enable();
    await fixture.whenStable();
    expect(input).not.toHaveAttribute('aria-disabled');
  });

  it('clears mirrored state when its projected Angular control is removed', async () => {
    const { fixture } = await render(FormStateHost);
    const host = fixture.componentInstance;
    host.name.markAsTouched();
    await fixture.whenStable();
    expect(document.querySelector('[qzFormField]')).toHaveAttribute('data-touched');

    host.showControl.set(false);
    await fixture.whenStable();
    expect(document.querySelector('[qzFormField]')).not.toHaveAttribute('data-touched');
    expect(document.querySelector('[qzFormField]')).not.toHaveAttribute('data-dirty');
  });

  it('tracks pending validation and clears it when validation settles', async () => {
    const { fixture } = await render(FormStateHost);
    const host = fixture.componentInstance;
    host.name.markAsPending();
    await fixture.whenStable();
    expect(document.querySelector('[qzFormField]')).toHaveAttribute('data-pending');

    host.name.setErrors(null);
    await fixture.whenStable();
    expect(document.querySelector('[qzFormField]')).not.toHaveAttribute('data-pending');
  });

  it('does not flag an untouched required field; touch, edit or submit (markAllAsTouched) does', async () => {
    const { fixture } = await render(RequiredHost);
    const host = fixture.componentInstance;
    const email = screen.getByRole('textbox', { name: 'Email' });
    expect(host.form.controls.email.invalid).toBe(true);
    expect(email).not.toHaveAttribute('aria-invalid');
    expect(email).toHaveAttribute('aria-required', 'true');
    expect(email).toHaveAttribute('aria-describedby', 'email-hint');

    // writeValue is silent: a programmatic value is neither dirty nor touched.
    host.form.controls.email.setValue('not-an-email');
    await fixture.whenStable();
    expect(email).not.toHaveAttribute('aria-invalid');

    // Typing (dirty) exposes the invalid state.
    fireEvent.input(email, { target: { value: 'still-wrong' } });
    await fixture.whenStable();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAttribute('aria-describedby', 'email-hint email-error');

    // Reset restores the pristine relationships.
    host.form.reset();
    await fixture.whenStable();
    expect(email).not.toHaveAttribute('aria-invalid');
    expect(email).toHaveAttribute('aria-describedby', 'email-hint');

    // A submit handler that marks everything touched exposes it again — native and Quartz alike.
    host.form.markAllAsTouched();
    await fixture.whenStable();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    const terms = screen.getByRole('checkbox', { name: 'Terms' });
    expect(terms).toHaveAttribute('aria-invalid', 'true');
    expect(terms).toHaveAttribute('aria-describedby', 'terms-error');

    fireEvent.click(terms);
    await fixture.whenStable();
    expect(terms).toHaveAttribute('aria-checked', 'true');
    expect(terms).not.toHaveAttribute('aria-invalid');
    expect(terms).not.toHaveAttribute('aria-describedby');
  });

  it('async validation: pending is silent and the result is exposed exactly once', async () => {
    const { fixture } = await render(AsyncHost);
    const host = fixture.componentInstance;
    const input = screen.getByRole('textbox', { name: 'Username' });
    const changes: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        changes.push(`${record.attributeName}=${input.getAttribute(record.attributeName!)}`);
      }
    });
    observer.observe(input, { attributeFilter: ['aria-invalid', 'aria-describedby'] });

    fireEvent.input(input, { target: { value: 'taken' } });
    await fixture.whenStable();
    expect(host.name.pending).toBe(true);
    expect(document.querySelector('[qzFormField]')).toHaveAttribute('data-pending');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).toHaveAttribute('aria-describedby', 'user-hint');
    expect(changes).toEqual([]);

    host.resolve();
    await fixture.whenStable();
    expect(host.name.hasError('taken')).toBe(true);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'user-hint user-error');
    // One transition per attribute: no flapping through pending.
    expect([...changes].sort()).toEqual([
      'aria-describedby=user-hint user-error',
      'aria-invalid=true',
    ]);

    fireEvent.input(input, { target: { value: 'free' } });
    await fixture.whenStable();
    host.resolve();
    await fixture.whenStable();
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).toHaveAttribute('aria-describedby', 'user-hint');
    observer.disconnect();
  });
});

@Component({
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FormFieldDirective,
    FormFieldControlDirective,
    FormFieldLabelDirective,
    FormFieldDescriptionDirective,
    FormFieldErrorDirective,
    FormFieldStateDirective,
    CheckboxDirective,
    CheckboxControlDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form">
      <div qzFormField id="email-field" required #email="qzFormField">
        <label qzFormFieldLabel for="email-field-control">Email</label>
        <p qzFormFieldDescription id="email-hint">Work address.</p>
        @if (email.showInvalid()) {
          <p qzFormFieldError id="email-error">Enter a valid email.</p>
        }
        <input qzFormFieldControl formControlName="email" />
      </div>
      <div qzFormField id="terms-field" #terms="qzFormField">
        <span qzFormFieldLabel>Terms</span>
        @if (terms.showInvalid()) {
          <p qzFormFieldError id="terms-error">Accept the terms.</p>
        }
        <button qzCheckbox qzFormFieldControl formControlName="terms" type="button">Terms</button>
      </div>
    </form>
  `,
})
class RequiredHost {
  readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    terms: new FormControl<boolean | 'indeterminate'>(false, {
      nonNullable: true,
      validators: [Validators.requiredTrue],
    }),
  });
}

@Component({
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FormFieldDirective,
    FormFieldControlDirective,
    FormFieldLabelDirective,
    FormFieldDescriptionDirective,
    FormFieldErrorDirective,
    FormFieldStateDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div qzFormField id="user-field">
      <label qzFormFieldLabel for="user-field-control">Username</label>
      <p qzFormFieldDescription id="user-hint">Checked as you type.</p>
      @if (name.hasError('taken')) {
        <p qzFormFieldError id="user-error">That name is taken.</p>
      }
      <input qzFormFieldControl [formControl]="name" />
    </div>
  `,
})
class AsyncHost {
  #pending: Subject<ValidationErrors | null> | null = null;
  readonly name = new FormControl('', {
    nonNullable: true,
    asyncValidators: [
      (control: AbstractControl) => {
        const value = control.value;
        this.#pending = new Subject<ValidationErrors | null>();
        return this.#pending.pipe(
          map(() => (value === 'taken' ? { taken: true } : null)),
          take(1),
        );
      },
    ],
  });
  resolve(): void {
    this.#pending?.next(null);
  }
}
