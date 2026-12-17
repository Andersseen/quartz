import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import { afterEach, describe, expect, it } from 'vitest';
import { ComboboxAnchorDirective } from './combobox-anchor.directive';
import { ComboboxContentDirective } from './combobox-content.directive';
import { ComboboxInputDirective } from './combobox-input.directive';
import { ComboboxListboxDirective } from './combobox-listbox.directive';
import { ComboboxOptionDirective } from './combobox-option.directive';
import { ComboboxTriggerDirective } from './combobox-trigger.directive';
import { ComboboxDirective } from './combobox.directive';

const rect = (left: number, top: number, width: number, height: number): DOMRect =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  }) as DOMRect;

@Component({
  standalone: true,
  imports: [
    ComboboxDirective,
    ComboboxAnchorDirective,
    ComboboxInputDirective,
    ComboboxTriggerDirective,
    ComboboxContentDirective,
    ComboboxListboxDirective,
    ComboboxOptionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div qzCombobox [options]="items" [overlayAnchor]="explicit()">
      <div #field data-testid="field" [qzComboboxAnchor] [attr.dir]="dir()">
        <span aria-hidden="true">icon</span>
        <input aria-label="Fruit" qzComboboxInput />
        <button type="button" qzComboboxTrigger>v</button>
      </div>
      <div data-testid="other">other</div>
      <ng-template qzComboboxContent>
        <ul qzComboboxListbox aria-label="Fruits">
          @for (item of items; track item) {
            <li [qzComboboxOption]="item">{{ item }}</li>
          }
        </ul>
      </ng-template>
    </div>
  `,
})
class Host {
  readonly items = ['Apple', 'Apricot', 'Banana'];
  readonly explicit = signal<HTMLElement | null>(null);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
}

describe('Combobox — popup anchor', () => {
  afterEach(() => {
    document.querySelectorAll('[data-qz-overlay-container]').forEach((el) => el.remove());
  });

  const input = () => screen.getByRole('combobox') as HTMLInputElement;
  const field = () => screen.getByTestId('field');
  const panel = () => document.querySelector('[role="listbox"]')!.parentElement as HTMLElement;

  function layout(fieldRect: DOMRect, inputRect: DOMRect): void {
    field().getBoundingClientRect = () => fieldRect;
    input().getBoundingClientRect = () => inputRect;
  }

  async function open() {
    input().focus();
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    await waitFor(() => expect(screen.getAllByRole('option').length).toBe(3));
  }

  it('anchors to the wrapping field and matches its width, not the input width', async () => {
    await render(Host);
    layout(rect(20, 40, 300, 36), rect(60, 44, 200, 28));
    await open();
    await waitFor(() => expect(panel().firstElementChild).toBeTruthy());
    const surface = panel().firstElementChild as HTMLElement;
    await waitFor(() => expect(surface.style.width).toBe('300px'));
  });

  it('keeps the input as the semantic combobox', async () => {
    await render(Host);
    await open();
    expect(input().getAttribute('aria-expanded')).toBe('true');
    expect(field().getAttribute('role')).toBeNull();
    expect(field().hasAttribute('aria-expanded')).toBe(false);
  });

  it('does not dismiss when pressing inside the anchor outside the input', async () => {
    await render(Host);
    await open();
    await new Promise((resolve) => setTimeout(resolve, 5));
    fireEvent.pointerDown(field().querySelector('span')!);
    expect(input().getAttribute('aria-expanded')).toBe('true');
    fireEvent.pointerDown(screen.getByTestId('other'));
    await waitFor(() => expect(input().getAttribute('aria-expanded')).toBe('false'));
  });

  it('falls back to the input when no anchor is declared', async () => {
    const view = await render(
      `
      <div qzCombobox [options]="['A']">
        <input aria-label="Plain" qzComboboxInput />
        <ng-template qzComboboxContent><ul qzComboboxListbox aria-label="x"><li qzComboboxOption="A">A</li></ul></ng-template>
      </div>`,
      {
        imports: [
          ComboboxDirective,
          ComboboxInputDirective,
          ComboboxContentDirective,
          ComboboxListboxDirective,
          ComboboxOptionDirective,
        ],
      },
    );
    const plain = screen.getByRole('combobox') as HTMLInputElement;
    plain.getBoundingClientRect = () => rect(0, 0, 123, 30);
    plain.focus();
    fireEvent.keyDown(plain, { key: 'ArrowDown' });
    await waitFor(() => expect(screen.getAllByRole('option').length).toBe(1));
    const surface = document.querySelector('[role="listbox"]')!.parentElement!
      .firstElementChild as HTMLElement;
    await waitFor(() => expect(surface.style.width).toBe('123px'));
    view.fixture.destroy();
  });

  it('prefers overlayAnchor over qzComboboxAnchor and follows it while open', async () => {
    const { fixture } = await render(Host);
    layout(rect(0, 0, 300, 36), rect(40, 4, 200, 28));
    const alt = document.createElement('div');
    document.body.append(alt);
    alt.getBoundingClientRect = () => rect(0, 0, 410, 36);
    await open();
    const surface = panel().firstElementChild as HTMLElement;
    await waitFor(() => expect(surface.style.width).toBe('300px'));
    fixture.componentInstance.explicit.set(alt);
    fixture.detectChanges();
    await waitFor(() => expect(surface.style.width).toBe('410px'));
    alt.remove();
  });

  it('re-measures when the anchor changes size while open', async () => {
    await render(Host);
    layout(rect(0, 0, 300, 36), rect(40, 4, 200, 28));
    await open();
    const surface = panel().firstElementChild as HTMLElement;
    await waitFor(() => expect(surface.style.width).toBe('300px'));
    layout(rect(0, 0, 360, 36), rect(40, 4, 200, 28));
    fireEvent(window, new Event('resize'));
    await waitFor(() => expect(surface.style.width).toBe('360px'));
  });

  it('places the popup at the field edge in a right-to-left field', async () => {
    const { fixture } = await render(Host);
    fixture.componentInstance.dir.set('rtl');
    fixture.detectChanges();
    layout(rect(100, 40, 300, 36), rect(140, 44, 200, 28));
    await open();
    const surface = panel().firstElementChild as HTMLElement;
    await waitFor(() => expect(surface.style.width).toBe('300px'));
    // jsdom has no layout, so the surface is 0px wide: `bottom-start` in a right-to-left field
    // starts at the field's right edge (100 + 300), not the input's (140 + 200 = 340) or left edge.
    const x = /translate\((-?[\d.]+)px/.exec(panel().style.transform)?.[1];
    expect(Math.round(Number(x))).toBe(400);
  });

  it('renders into a portal container while keeping the anchor geometry', async () => {
    const view = await render(
      `
      <div id="portal" style="position: relative"></div>
      <div qzCombobox [options]="['A', 'B']" [overlayOptions]="{ portalContainer: portal }">
        <div qzComboboxAnchor data-testid="wide">
          <input aria-label="Plain" qzComboboxInput />
        </div>
        <ng-template qzComboboxContent>
          <ul qzComboboxListbox aria-label="x"><li qzComboboxOption="A">A</li></ul>
        </ng-template>
      </div>`,
      {
        imports: [
          ComboboxDirective,
          ComboboxAnchorDirective,
          ComboboxInputDirective,
          ComboboxContentDirective,
          ComboboxListboxDirective,
          ComboboxOptionDirective,
        ],
        componentProperties: { portal: document.createElement('div') },
      },
    );
    const portal = view.fixture.componentInstance as unknown as { portal: HTMLElement };
    document.body.append(portal.portal);
    const wide = screen.getByTestId('wide');
    wide.getBoundingClientRect = () => rect(0, 0, 222, 30);
    const plain = screen.getByRole('combobox') as HTMLInputElement;
    plain.focus();
    fireEvent.keyDown(plain, { key: 'ArrowDown' });
    await waitFor(() => expect(portal.portal.querySelector('[role="listbox"]')).toBeTruthy());
    const surface = portal.portal.querySelector('[role="listbox"]')!.parentElement!
      .firstElementChild as HTMLElement;
    await waitFor(() => expect(surface.style.width).toBe('222px'));
    portal.portal.remove();
  });
});
