import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import { SplitterContainerDirective } from './splitter-container.directive';
import { SplitterHandleDirective } from './splitter-handle.directive';
import type { SplitterOrientation } from './splitter.types';

/** The keyboard contract: plain Arrow/Home/End only; every modified combination is the host's. */
@Component({
  imports: [SplitterContainerDirective, SplitterHandleDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      qzSplitterContainer
      [attr.dir]="dir()"
      [orientation]="orientation()"
      [disabled]="disabled()"
      [minSize]="20"
      [maxSize]="80"
      [step]="5"
    >
      <div qzSplitterHandle data-testid="handle"></div>
    </div>
  `,
})
class Host {
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly orientation = signal<SplitterOrientation>('horizontal');
  readonly disabled = signal(false);
}

const layouts = [
  {
    name: 'horizontal LTR',
    orientation: 'horizontal',
    dir: 'ltr',
    grow: 'ArrowRight',
    shrink: 'ArrowLeft',
  },
  {
    name: 'horizontal RTL',
    orientation: 'horizontal',
    dir: 'rtl',
    grow: 'ArrowLeft',
    shrink: 'ArrowRight',
  },
  { name: 'vertical', orientation: 'vertical', dir: 'ltr', grow: 'ArrowDown', shrink: 'ArrowUp' },
] as const;

const modifiers: [string, KeyboardEventInit][] = [
  ['Alt', { altKey: true }],
  ['Ctrl', { ctrlKey: true }],
  ['Meta', { metaKey: true }],
  ['Shift', { shiftKey: true }],
  ['Ctrl+Alt (AltGr)', { ctrlKey: true, altKey: true }],
  ['Meta+Shift', { metaKey: true, shiftKey: true }],
];

const KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];

async function setup(layout: (typeof layouts)[number]) {
  const { fixture } = await render(Host);
  fixture.componentInstance.dir.set(layout.dir);
  fixture.componentInstance.orientation.set(layout.orientation);
  fixture.detectChanges();
  const handle = screen.getByTestId('handle');
  const press = (key: string, init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    handle.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  };
  const now = () => handle.getAttribute('aria-valuenow');
  return { fixture, handle, press, now };
}

describe.each(layouts)('Splitter keyboard, $name', (layout) => {
  it('moves by step and clamps at the limits', async () => {
    const { press, now } = await setup(layout);
    expect(press(layout.grow).defaultPrevented).toBe(true);
    expect(now()).toBe('55');
    press(layout.shrink);
    press(layout.shrink);
    expect(now()).toBe('45');
    press('End');
    press(layout.grow);
    expect(now()).toBe('80');
    press('Home');
    press(layout.shrink);
    expect(now()).toBe('20');
  });

  it.each(modifiers)('leaves %s combinations to the host application', async (_name, init) => {
    const { handle, press, now } = await setup(layout);
    for (const key of KEYS) {
      expect(press(key, init).defaultPrevented, key).toBe(false);
      expect(now(), key).toBe('50');
    }
    expect(handle.hasAttribute('data-qz-resizing')).toBe(false);
  });

  it('does nothing while disabled', async () => {
    const { fixture, press, now } = await setup(layout);
    fixture.componentInstance.disabled.set(true);
    fixture.detectChanges();
    for (const key of KEYS) expect(press(key).defaultPrevented, key).toBe(false);
    expect(now()).toBe('50');
  });
});

describe('Splitter keyboard and pointer', () => {
  it('a modified key neither moves nor ends an active drag; both inputs share the limits', async () => {
    const { handle, press, now, fixture } = await setup(layouts[0]);
    handle.setPointerCapture = () => undefined;
    handle.releasePointerCapture = () => undefined;
    const container = handle.parentElement as HTMLElement;
    container.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 100, height: 10 }) as DOMRect;
    const pointer = (type: string, clientX: number) => {
      const event = new MouseEvent(type, { clientX, clientY: 5, bubbles: true, cancelable: true });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      handle.dispatchEvent(event);
      fixture.detectChanges();
    };

    pointer('pointerdown', 50);
    pointer('pointermove', 99);
    expect(now()).toBe('80');
    press('ArrowLeft', { altKey: true });
    expect(now()).toBe('80');
    expect(handle.getAttribute('data-qz-resizing')).toBe('');
    pointer('pointerup', 99);
    press('End');
    expect(now()).toBe('80');
  });
});

describe('Splitter collapse without dragging (WCAG 2.5.7)', () => {
  it('Enter collapses the primary panel to minSize and restores the previous size', async () => {
    const { press, now } = await setup(layouts[0]);
    press('ArrowRight');
    expect(now()).toBe('55');
    expect(press('Enter').defaultPrevented).toBe(true);
    expect(now()).toBe('20');
    press('Enter');
    expect(now()).toBe('55');
  });

  it('a double click toggles the same way, and does nothing while disabled', async () => {
    const { fixture, handle, now } = await setup(layouts[0]);
    const dblclick = () => {
      handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
    };
    dblclick();
    expect(now()).toBe('20');
    dblclick();
    expect(now()).toBe('50');

    fixture.componentInstance.disabled.set(true);
    fixture.detectChanges();
    dblclick();
    expect(now()).toBe('50');
  });

  it('restoring a panel that starts collapsed opens it halfway between the limits', async () => {
    const { press, now } = await setup(layouts[0]);
    press('Home');
    press('Enter');
    expect(now()).toBe('50');
  });

  it('leaves a modified Enter to the host', async () => {
    const { press, now } = await setup(layouts[0]);
    expect(press('Enter', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(now()).toBe('50');
  });
});
