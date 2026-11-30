import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import {
  FormFieldControlDirective,
  FormFieldDescriptionDirective,
  FormFieldDirective,
  FormFieldErrorDirective,
  FormFieldLabelDirective,
} from './form-field.directive';

@Component({
  standalone: true,
  imports: [
    FormFieldDirective,
    FormFieldControlDirective,
    FormFieldLabelDirective,
    FormFieldDescriptionDirective,
    FormFieldErrorDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div qzFormField id="email-field" [invalid]="invalid()">
      <label qzFormFieldLabel for="email-field-control">Email</label>
      <p qzFormFieldDescription id="email-hint">Use your work address.</p>
      @if (invalid()) {
        <p qzFormFieldError id="email-error">Enter a valid email.</p>
      }
      <input qzFormFieldControl type="email" />
    </div>
    <div qzFormField id="phone-field">
      <label qzFormFieldLabel for="phone-field-control">Phone</label>
      <p qzFormFieldDescription id="phone-hint">Include your country code.</p>
      <input qzFormFieldControl id="phone-field-control" type="tel" />
    </div>
  `,
})
class FormFieldHost {
  readonly invalid = signal(false);
}

describe('FormField', () => {
  it('connects a native control to its label and dynamically projected descriptions', async () => {
    const { fixture } = await render(FormFieldHost);
    const control = screen.getByRole('textbox', { name: 'Email' });
    expect(control).toHaveAttribute('id', 'email-field-control');
    expect(control).toHaveAttribute(
      'aria-labelledby',
      expect.stringContaining('email-field-label'),
    );
    expect(control).toHaveAttribute('aria-describedby', 'email-hint');
    expect(control).not.toHaveAttribute('aria-invalid');

    fixture.componentInstance.invalid.set(true);
    await fixture.whenStable();
    expect(control).toHaveAttribute('aria-describedby', 'email-hint email-error');
    expect(control).toHaveAttribute('aria-invalid', 'true');
    expect(document.getElementById('email-error')).toBeTruthy();
  });

  it('uses the explicit ids unchanged for deterministic server/client relationships', async () => {
    await render(FormFieldHost);
    const control = screen.getByRole('textbox', { name: 'Email' });
    expect(
      document.getElementById(control.getAttribute('aria-labelledby')!.split(' ')[0]!),
    ).toBeTruthy();
    expect(document.getElementById('email-hint')).toBeTruthy();
  });

  it('keeps relationships unique across multiple fields in one application view', async () => {
    await render(FormFieldHost);
    const email = screen.getByRole('textbox', { name: 'Email' });
    const phone = screen.getByRole('textbox', { name: 'Phone' });
    expect(email).toHaveAttribute('aria-describedby', 'email-hint');
    expect(phone).toHaveAttribute('aria-describedby', 'phone-hint');
    expect(email).toHaveAttribute('aria-labelledby', 'email-field-label');
    expect(phone).toHaveAttribute('aria-labelledby', 'phone-field-label');
    expect(document.querySelectorAll('#email-field-label')).toHaveLength(1);
    expect(document.querySelectorAll('#phone-field-label')).toHaveLength(1);
  });

  it('references an always-rendered error only while the field is invalid', async () => {
    const { fixture } = await render(PersistentErrorHost);
    const control = screen.getByRole('textbox', { name: 'Code' });
    // The error stays in the DOM (hidden by consumer CSS via data-invalid). A described-by
    // reference to it would make assistive technology read the error on a valid field.
    expect(control).toHaveAttribute('aria-describedby', 'code-hint code-format');
    expect(control).not.toHaveAttribute('aria-invalid');

    fixture.componentInstance.invalid.set(true);
    await fixture.whenStable();
    expect(control).toHaveAttribute('aria-describedby', 'code-hint code-format code-error');
    expect(control).toHaveAttribute('aria-invalid', 'true');
    expect(document.getElementById('code-error')).toHaveAttribute('data-invalid');

    fixture.componentInstance.invalid.set(false);
    await fixture.whenStable();
    expect(control).toHaveAttribute('aria-describedby', 'code-hint code-format');
    expect(control).not.toHaveAttribute('aria-invalid');
  });

  it("keeps nested fields from collecting each other's labels, descriptions and errors", async () => {
    await render(NestedHost);
    const start = screen.getByRole('textbox', { name: 'Start' });
    expect(start).toHaveAttribute('aria-labelledby', 'start-field-label');
    expect(start).toHaveAttribute('aria-describedby', 'start-hint start-error');
    const group = screen.getByTestId('outer-control');
    expect(group).toHaveAttribute('aria-labelledby', 'range-field-label');
    expect(group).toHaveAttribute('aria-describedby', 'range-hint');
    expect(group).not.toHaveAttribute('aria-invalid');
  });

  it('leaves no dangling references while descriptions are added and removed', async () => {
    const { fixture } = await render(PersistentErrorHost);
    const control = screen.getByRole('textbox', { name: 'Code' });
    const dangling = () =>
      (control.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .filter((id) => id && !document.getElementById(id));
    for (const [hint, invalid] of [
      [false, true],
      [true, true],
      [false, false],
      [true, false],
    ] as const) {
      fixture.componentInstance.showFormat.set(hint);
      fixture.componentInstance.invalid.set(invalid);
      await fixture.whenStable();
      expect(dangling()).toEqual([]);
    }
  });
});

@Component({
  standalone: true,
  imports: [
    FormFieldDirective,
    FormFieldControlDirective,
    FormFieldLabelDirective,
    FormFieldDescriptionDirective,
    FormFieldErrorDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div qzFormField id="code-field" [invalid]="invalid()">
      <label qzFormFieldLabel for="code-field-control">Code</label>
      <p qzFormFieldDescription id="code-hint">Six characters.</p>
      @if (showFormat()) {
        <p qzFormFieldDescription id="code-format">Letters and digits.</p>
      }
      <p qzFormFieldError id="code-error">Use six characters.</p>
      <input qzFormFieldControl />
    </div>
  `,
})
class PersistentErrorHost {
  readonly invalid = signal(false);
  readonly showFormat = signal(true);
}

@Component({
  standalone: true,
  imports: [
    FormFieldDirective,
    FormFieldControlDirective,
    FormFieldLabelDirective,
    FormFieldDescriptionDirective,
    FormFieldErrorDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset qzFormField id="range-field">
      <span qzFormFieldLabel>Range</span>
      <p qzFormFieldDescription id="range-hint">Pick both ends.</p>
      <div qzFormFieldControl role="group" data-testid="outer-control">
        <div qzFormField id="start-field" invalid>
          <label qzFormFieldLabel for="start-field-control">Start</label>
          <p qzFormFieldDescription id="start-hint">YYYY-MM-DD.</p>
          <p qzFormFieldError id="start-error">Invalid date.</p>
          <input qzFormFieldControl />
        </div>
      </div>
    </fieldset>
  `,
})
class NestedHost {}
