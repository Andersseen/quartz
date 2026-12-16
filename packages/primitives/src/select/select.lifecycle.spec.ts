import type { VirtualSelectionConfig } from '@quartz-headless/core';
import { ChangeDetectionStrategy, Component, TemplateRef, signal, viewChild } from '@angular/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import { afterEach, describe, expect, it } from 'vitest';
import { SelectContentDirective } from './select-content.directive';
import { SelectListboxDirective } from './select-listbox.directive';
import { SelectOptionDirective } from './select-option.directive';
import { SelectTriggerDirective } from './select-trigger.directive';
import { SelectDirective } from './select.directive';

/** Keeps the list element alive between openings: only the panel template is created and destroyed. */
@Component({
  selector: 'qz-persistent-shell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-content select="[qzSelectTrigger]" />
    <ng-template #panel><ng-content select="[qzSelectListbox]" /></ng-template>
  `,
})
class PersistentShell {
  readonly panel = viewChild.required<TemplateRef<unknown>>('panel');
}

@Component({
  standalone: true,
  imports: [
    PersistentShell,
    SelectDirective,
    SelectTriggerDirective,
    SelectListboxDirective,
    SelectOptionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <qz-persistent-shell
      #shell
      qzSelect
      #select="qzSelect"
      [content]="shell.panel()"
      [virtualSelection]="virtual"
      [(value)]="value"
    >
      <button qzSelectTrigger>{{ select.selectedLabel() || 'Choose' }}</button>
      <div qzSelectListbox aria-label="Countries">
        @for (item of items; track item) {
          <button [qzSelectOption]="item" [qzSelectVirtualKey]="item">{{ item }}</button>
        }
      </div>
    </qz-persistent-shell>
  `,
})
class PersistentHost {
  readonly items = ['Spain', 'France', 'Germany'];
  readonly value = signal<string | null>(null);
  readonly virtual: VirtualSelectionConfig<string> = {
    items: this.items.map((item) => ({ value: item, key: item, label: item })),
    scrollToIndex: () => undefined,
  };
}

@Component({
  standalone: true,
  imports: [
    SelectDirective,
    SelectTriggerDirective,
    SelectContentDirective,
    SelectListboxDirective,
    SelectOptionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div qzSelect #select="qzSelect" [(value)]="value">
      <button qzSelectTrigger>{{ select.selectedLabel() || 'Choose' }}</button>
      <ng-template qzSelectContent>
        @if (listed()) {
          <div qzSelectListbox aria-label="Countries">
            @for (item of items; track item) {
              <button [qzSelectOption]="item">{{ item }}</button>
            }
          </div>
        }
      </ng-template>
    </div>
  `,
})
class RecreatedHost {
  readonly items = ['Spain', 'France', 'Germany'];
  readonly value = signal<string | null>(null);
  readonly listed = signal(true);
}

describe('Select — listbox ownership across popup lifecycles', () => {
  afterEach(() => {
    document.querySelectorAll('[data-qz-overlay-container]').forEach((el) => el.remove());
  });

  const trigger = () => document.querySelector('[qzSelectTrigger]') as HTMLElement;
  const listbox = () => document.querySelector('[role="listbox"]') as HTMLElement | null;

  async function openWithKeyboard() {
    trigger().focus();
    fireEvent.keyDown(trigger(), { key: 'ArrowDown' });
    await waitFor(() => expect(trigger().getAttribute('aria-expanded')).toBe('true'));
    await waitFor(() => expect(listbox()?.contains(document.activeElement)).toBe(true));
  }

  it('puts focus on a persistent virtualized list on every opening, not only the first', async () => {
    await render(PersistentHost);
    for (let round = 0; round < 3; round++) {
      await openWithKeyboard();
      const list = listbox()!;
      expect(document.activeElement).toBe(list);
      fireEvent.keyDown(list, { key: 'ArrowDown' });
      await waitFor(() => expect(list.getAttribute('aria-activedescendant')).toBeTruthy());
      fireEvent.keyDown(list, { key: 'Escape' });
      await waitFor(() => expect(trigger().getAttribute('aria-expanded')).toBe('false'));
      expect(document.activeElement).toBe(trigger());
    }
  });

  it('keeps arrow navigation moving the active option after repeated openings', async () => {
    await render(PersistentHost);
    for (let round = 0; round < 2; round++) {
      await openWithKeyboard();
      const list = listbox()!;
      await waitFor(() => expect(list.getAttribute('aria-activedescendant')).toBeTruthy());
      const before = list.getAttribute('aria-activedescendant');
      fireEvent.keyDown(list, { key: 'ArrowDown' });
      await waitFor(() => expect(list.getAttribute('aria-activedescendant')).not.toBe(before));
      fireEvent.keyDown(list, { key: 'Escape' });
      await waitFor(() => expect(trigger().getAttribute('aria-expanded')).toBe('false'));
    }
  });

  it('survives rapid open/close transitions of a persistent list', async () => {
    await render(PersistentHost);
    for (let i = 0; i < 5; i++) {
      fireEvent.click(trigger());
      fireEvent.click(trigger());
    }
    fireEvent.click(trigger());
    await waitFor(() => expect(document.activeElement).toBe(listbox()));
    fireEvent.keyDown(listbox()!, { key: 'Escape' });
    await waitFor(() => expect(trigger().getAttribute('aria-expanded')).toBe('false'));
  });

  it('selects from a persistent list and reopens with it focused', async () => {
    const { fixture } = await render(PersistentHost);
    await openWithKeyboard();
    fireEvent.click(screen.getByRole('option', { name: 'France' }));
    await waitFor(() => expect(trigger().getAttribute('aria-expanded')).toBe('false'));
    expect(fixture.componentInstance.value()).toBe('France');
    await openWithKeyboard();
    expect(document.activeElement).toBe(listbox());
  });

  it('works for recreated lists and never keeps a reference to a destroyed one', async () => {
    const { fixture } = await render(RecreatedHost);
    await openWithKeyboard();
    const first = listbox();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(trigger().getAttribute('aria-expanded')).toBe('false'));
    await openWithKeyboard();
    expect(listbox()).not.toBe(first);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(trigger().getAttribute('aria-expanded')).toBe('false'));

    // A list that is absent on one opening must not leave the previous element behind.
    fixture.componentInstance.listed.set(false);
    fixture.detectChanges();
    trigger().focus();
    fireEvent.keyDown(trigger(), { key: 'ArrowDown' });
    await waitFor(() => expect(trigger().getAttribute('aria-expanded')).toBe('true'));
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(first!.isConnected).toBe(false);
    expect(document.activeElement).not.toBe(first);
    fireEvent.keyDown(trigger(), { key: 'Escape' });
  });
});
