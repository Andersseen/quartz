import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it } from 'vitest';
import { SelectContentDirective } from './select-content.directive';
import { SelectListboxDirective } from './select-listbox.directive';
import { SelectOptionDirective } from './select-option.directive';
import { SelectTriggerDirective } from './select-trigger.directive';
import { SelectDirective } from './select.directive';

@Component({
  imports: [
    SelectDirective,
    SelectTriggerDirective,
    SelectContentDirective,
    SelectListboxDirective,
    SelectOptionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div qzSelect>
      <button qzSelectTrigger>Fruit</button>
      <ng-template qzSelectContent>
        <div data-testid="wrapper" id="consumer-wrapper">
          @if (ready()) {
            <div qzSelectListbox>
              <div qzSelectOption="apple">Apple</div>
            </div>
          } @else {
            Loading
          }
        </div>
      </ng-template>
    </div>
  `,
})
class Host {
  readonly ready = signal(true);
}

/** `aria-controls` must resolve to the listbox, and no other element may carry the same id. */
function expectListboxOwnsControlledId(): void {
  const id = screen.getByRole('button').getAttribute('aria-controls')!;
  expect(document.getElementById(id)).toBe(screen.getByRole('listbox'));
  expect(document.querySelectorAll(`[id="${id}"]`)).toHaveLength(1);
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

describe('Select popup with a wrapped listbox', () => {
  afterEach(() => {
    document.querySelectorAll('[data-qz-overlay-container]').forEach((el) => el.remove());
  });

  it('keeps the consumer wrapper id and gives the controlled id to the listbox only', async () => {
    const { fixture } = await render(Host);
    const trigger = screen.getByRole('button');
    for (let opening = 0; opening < 2; opening++) {
      fireEvent.click(trigger);
      await fixture.whenStable();
      await nextFrame();
      expectListboxOwnsControlledId();
      expect(screen.getByTestId('wrapper')).toHaveAttribute('id', 'consumer-wrapper');
      fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
      await fixture.whenStable();
      expect(trigger).toHaveFocus();
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(trigger).not.toHaveAttribute('aria-controls');
    }
  });

  it('hands the id over when the listbox renders after the popup opened', async () => {
    const { fixture } = await render(Host);
    fixture.componentInstance.ready.set(false);
    fireEvent.click(screen.getByRole('button'));
    await fixture.whenStable();
    fixture.componentInstance.ready.set(true);
    await fixture.whenStable();
    expectListboxOwnsControlledId();
  });
});
