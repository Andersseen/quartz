import { JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ViewEncapsulation, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  SelectContentDirective,
  SelectDirective,
  SelectListboxDirective,
  SelectOptionDirective,
  SelectTriggerDirective,
  SwitchDirective,
} from '@quartz-headless/primitives';
import { QUARTZ_FORMS } from '@quartz-headless/primitives/forms';

type Plan = 'free' | 'team' | 'enterprise';

const PLANS: Record<Plan, string> = { free: 'Free', team: 'Team', enterprise: 'Enterprise' };

/**
 * Reactive Forms through the optional `@quartz-headless/primitives/forms` entry point. The form owns
 * the values; Quartz controls only render and report them.
 */
@Component({
  selector: 'app-subscription-form',
  imports: [
    JsonPipe,
    ReactiveFormsModule,
    SelectDirective,
    SelectTriggerDirective,
    SelectContentDirective,
    SelectListboxDirective,
    SelectOptionDirective,
    SwitchDirective,
    ...QUARTZ_FORMS,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" novalidate aria-label="Subscription">
      <span id="plan-label">Plan</span>
      <div qzSelect #plan="qzSelect" formControlName="plan" [displayWith]="planName">
        <button qzSelectTrigger class="sub-trigger" aria-labelledby="plan-label plan-value">
          <span id="plan-value">{{ plan.selectedLabel() || 'Choose a plan' }}</span>
        </button>
        <ng-template qzSelectContent>
          <div qzSelectListbox class="sub-panel">
            <div qzSelectOption="free">Free</div>
            <div qzSelectOption="team">Team</div>
            <div qzSelectOption="enterprise">Enterprise</div>
          </div>
        </ng-template>
      </div>

      <button type="button" qzSwitch formControlName="newsletter">Product newsletter</button>

      <p>
        <button type="button" (click)="chooseTeam()">Set plan to Team</button>
        <button type="button" (click)="toggleDisabled()">
          {{ form.controls.plan.disabled ? 'Enable plan' : 'Disable plan' }}
        </button>
        <button type="button" (click)="form.reset()">Reset</button>
        <button type="submit">Save</button>
      </p>

      <output data-testid="form-state"
        >{{ form.getRawValue() | json }} {{ form.controls.plan.disabled ? 'disabled' : 'enabled' }}
        {{ form.valid ? 'valid' : 'invalid' }}</output
      >
      <output data-testid="saved">{{ saved() }}</output>
    </form>
  `,
  // Consumer-owned styling (the listbox is rendered in an overlay attached to <body>).
  encapsulation: ViewEncapsulation.None,
  styles: `
    .sub-panel [data-qz-highlighted] {
      background: #eef;
    }
    [qzSwitch][aria-checked='true'] {
      font-weight: 600;
    }
  `,
})
export class SubscriptionForm {
  readonly planName = (plan: Plan) => PLANS[plan];
  readonly form = new FormGroup({
    plan: new FormControl<Plan | null>('free', Validators.required),
    newsletter: new FormControl(true, { nonNullable: true }),
  });
  readonly saved = signal('');

  chooseTeam(): void {
    this.form.controls.plan.setValue('team');
  }

  toggleDisabled(): void {
    const plan = this.form.controls.plan;
    if (plan.disabled) plan.enable();
    else plan.disable();
  }

  save(): void {
    this.form.markAllAsTouched();
    this.saved.set(this.form.valid ? `Saved ${this.form.controls.plan.value}` : 'Choose a plan');
  }
}
