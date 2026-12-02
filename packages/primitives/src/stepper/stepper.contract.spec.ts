import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import {
  StepDirective,
  StepPanelDirective,
  StepTriggerDirective,
  StepperDirective,
  StepperNextDirective,
  StepperPreviousDirective,
} from './index';

const IMPORTS = [
  StepperDirective,
  StepDirective,
  StepTriggerDirective,
  StepPanelDirective,
  StepperNextDirective,
  StepperPreviousDirective,
];

interface StepDef {
  id: string;
  complete?: boolean;
  disabled?: boolean;
  panel?: boolean;
}

@Component({
  imports: IMPORTS,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      qzStepper
      [(value)]="value"
      [linear]="linear()"
      [activationMode]="mode()"
      [disabled]="stepperDisabled()"
      [compareWith]="compare"
    >
      @for (step of steps(); track step.id) {
        <div
          [qzStep]="step.id"
          [qzStepCompleted]="!!step.complete"
          [qzStepDisabled]="!!step.disabled"
        >
          <button qzStepTrigger [attr.data-testid]="'t-' + step.id">{{ step.id }}</button>
          @if (step.panel !== false) {
            <section qzStepPanel [attr.data-testid]="'p-' + step.id">
              panel {{ step.id }} <input [attr.data-testid]="'in-' + step.id" />
            </section>
          }
        </div>
      }
      <button qzStepperPrevious>Prev</button>
      <button qzStepperNext>Next</button>
    </div>
  `,
})
class Host {
  static initial: { steps?: StepDef[]; linear?: boolean; value?: string | null } = {};
  readonly value = signal<string | null>(Host.initial.value ?? null);
  readonly linear = signal(Host.initial.linear ?? false);
  readonly mode = signal<'manual' | 'automatic'>('manual');
  readonly stepperDisabled = signal(false);
  readonly steps = signal<StepDef[]>(
    Host.initial.steps ?? [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
  );
  compare = (x: string, y: string) => x.toLowerCase() === y.toLowerCase();
}

const t = (id: string) => screen.getByTestId('t-' + id);
const active = () =>
  screen
    .getAllByRole('button')
    .filter((b) => b.getAttribute('aria-current') === 'step')
    .map((b) => b.textContent?.trim());

async function setup(
  patch: Partial<{ steps: StepDef[]; linear: boolean; value: string | null }> = {},
) {
  Host.initial = patch;
  const result = await render(Host);
  result.fixture.detectChanges();
  return { ...result, host: result.fixture.componentInstance };
}

describe('Stepper contract', () => {
  it('initial active step is the first enabled one', async () => {
    const { host } = await setup({
      steps: [{ id: 'a', disabled: true }, { id: 'b' }, { id: 'c' }],
    });
    expect(host.value()).toBe('b');
    expect(active()).toEqual(['b']);
  });

  it('a controlled value (and compareWith) selects the matching step', async () => {
    const { host, fixture } = await setup({ value: 'C' }); // compareWith is case-insensitive
    fixture.detectChanges();
    expect(active()).toEqual(['c']);
    expect(host.value()).toBe('C');
    expect(screen.getByTestId('p-c').hasAttribute('hidden')).toBe(false);
    expect(screen.getByTestId('p-a').hasAttribute('hidden')).toBe(true);
  });

  it('an unknown controlled value activates nothing and does not rewrite the value', async () => {
    const { host, fixture } = await setup({ value: 'zzz' });
    fixture.detectChanges();
    expect(active()).toEqual([]);
    expect(host.value()).toBe('zzz');
    // Exactly one trigger remains in the tab order.
    expect(
      screen
        .getAllByRole('button')
        .filter((b) => b.tabIndex === 0 && b.hasAttribute('data-qz-step-trigger')),
    ).toHaveLength(1);
  });

  it('empty and all-disabled steppers are inert, not broken', async () => {
    const { host, fixture } = await setup({ steps: [] });
    expect(host.value()).toBeNull();
    fireEvent.click(screen.getByText('Next'));
    fireEvent.click(screen.getByText('Prev'));
    expect(host.value()).toBeNull();
    host.steps.set([
      { id: 'x', disabled: true },
      { id: 'y', disabled: true },
    ]);
    fixture.detectChanges();
    expect(host.value()).toBeNull();
    expect(active()).toEqual([]);
  });

  it('linear: Next stops at the first incomplete step, goTo cannot skip ahead', async () => {
    const { host, fixture } = await setup({
      linear: true,
      steps: [{ id: 'a', complete: true }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
    });
    fireEvent.click(screen.getByText('Next'));
    expect(host.value()).toBe('b');
    fireEvent.click(screen.getByText('Next'));
    expect(host.value()).toBe('b'); // b incomplete: c is blocked
    fireEvent.click(t('d'));
    expect(host.value()).toBe('b');
    host.steps.update((s) => s.map((x) => (x.id === 'b' ? { ...x, complete: true } : x)));
    fixture.detectChanges();
    fireEvent.click(screen.getByText('Next'));
    expect(host.value()).toBe('c');
    // Going back is always allowed.
    fireEvent.click(t('a'));
    expect(host.value()).toBe('a');
  });

  it('linear: completion flipping back to incomplete closes the way forward again', async () => {
    const { host, fixture } = await setup({
      linear: true,
      steps: [{ id: 'a', complete: true }, { id: 'b' }, { id: 'c' }],
    });
    fireEvent.click(t('b'));
    expect(host.value()).toBe('b');
    host.steps.update((s) => s.map((x) => (x.id === 'a' ? { ...x, complete: false } : x)));
    fixture.detectChanges();
    fireEvent.click(t('c'));
    expect(host.value()).toBe('b');
  });

  it('Next/Previous never walk backwards from a disabled active step', async () => {
    const { host, fixture } = await setup({
      steps: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
    });
    fireEvent.click(t('c'));
    host.steps.update((s) => s.map((x) => (x.id === 'c' ? { ...x, disabled: true } : x)));
    fixture.detectChanges();
    expect(host.value()).toBe('c'); // consumer owns the value: stays on the disabled step
    fireEvent.click(screen.getByText('Next'));
    expect(host.value()).toBe('d');
    fireEvent.click(t('c')); // disabled, refused
    expect(host.value()).toBe('d');
  });

  it('removing the active step recovers to the nearest preceding step', async () => {
    const { host, fixture } = await setup();
    fireEvent.click(t('c'));
    host.steps.update((s) => s.filter((x) => x.id !== 'c'));
    fixture.detectChanges();
    expect(host.value()).toBe('b');
    expect(active()).toEqual(['b']);
  });

  it('linear recovery never lands on a step that goTo would refuse', async () => {
    // a incomplete, but the consumer controlled the value to c (their authority). Removing c
    // must not jump forward to d, nor to b whose predecessor a is incomplete: only a is reachable.
    const { host, fixture } = await setup({
      linear: true,
      steps: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
      value: 'c',
    });
    fixture.detectChanges();
    expect(host.value()).toBe('c');
    host.steps.update((s) => s.filter((x) => x.id !== 'c'));
    fixture.detectChanges();
    expect(host.value()).toBe('a');
  });

  it('removing the only/first step recovers forward, and the last step leaves no active step', async () => {
    const { host, fixture } = await setup({ steps: [{ id: 'a' }, { id: 'b' }] });
    host.steps.update((s) => s.filter((x) => x.id !== 'a'));
    fixture.detectChanges();
    expect(host.value()).toBe('b');
    host.steps.set([]);
    fixture.detectChanges();
    expect(host.value()).toBeNull();
  });

  it('dynamic insertion: new steps, completion and panels react', async () => {
    const { host, fixture } = await setup({
      linear: true,
      steps: [{ id: 'a', complete: true }, { id: 'b' }],
    });
    host.steps.update((s) => [...s.slice(0, 1), { id: 'mid', complete: true }, ...s.slice(1)]);
    fixture.detectChanges();
    fireEvent.click(t('mid'));
    expect(host.value()).toBe('mid'); // DOM order, not insertion order
    fireEvent.click(screen.getByText('Next'));
    expect(host.value()).toBe('b');
  });

  it('aria-controls always references an existing panel; steps without a panel have none', async () => {
    const { host, fixture } = await setup({ steps: [{ id: 'a' }, { id: 'b', panel: false }] });
    expect(t('a').getAttribute('aria-controls')).toBe(screen.getByTestId('p-a').id);
    expect(t('b').hasAttribute('aria-controls')).toBe(false);
    host.steps.set([{ id: 'a' }, { id: 'b' }]);
    fixture.detectChanges();
    expect(t('b').getAttribute('aria-controls')).toBe(screen.getByTestId('p-b').id);
    expect(screen.getByTestId('p-b').getAttribute('aria-labelledby')).toBe(t('b').id);
  });

  it('keys typed inside a panel control are not step navigation', async () => {
    await setup();
    const input = screen.getByTestId('in-a');
    for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      input.dispatchEvent(event);
      expect(event.defaultPrevented, key).toBe(false);
    }
  });

  it('manual activation: arrows move focus only; automatic activation selects', async () => {
    const { host, fixture } = await setup();
    t('a').focus();
    fireEvent.keyDown(t('a'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(t('b'));
    expect(host.value()).toBe('a');

    host.mode.set('automatic');
    fixture.detectChanges();
    fireEvent.keyDown(t('b'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(t('c'));
    expect(host.value()).toBe('c');
  });

  it('a disabled stepper refuses navigation', async () => {
    const { host, fixture } = await setup();
    host.stepperDisabled.set(true);
    fixture.detectChanges();
    fireEvent.click(t('c'));
    expect(host.value()).toBe('a');
  });

  it('two steppers do not share state', async () => {
    @Component({
      imports: IMPORTS,
      changeDetection: ChangeDetectionStrategy.OnPush,
      template: `
        <div qzStepper id="s1">
          <div qzStep="x">
            <button qzStepTrigger>x1</button>
            <section qzStepPanel>X1</section>
          </div>
          <div qzStep="y">
            <button qzStepTrigger>y1</button>
            <section qzStepPanel>Y1</section>
          </div>
        </div>
        <div qzStepper id="s2">
          <div qzStep="x">
            <button qzStepTrigger>x2</button>
            <section qzStepPanel>X2</section>
          </div>
          <div qzStep="y">
            <button qzStepTrigger>y2</button>
            <section qzStepPanel>Y2</section>
          </div>
        </div>
      `,
    })
    class Two {}
    const { fixture } = await render(Two);
    fireEvent.click(screen.getByText('y1'));
    fixture.detectChanges();
    expect(screen.getByText('y1').getAttribute('aria-current')).toBe('step');
    expect(screen.getByText('x2').getAttribute('aria-current')).toBe('step');
    expect(screen.getByText('y2').hasAttribute('aria-current')).toBe(false);
  });
});
