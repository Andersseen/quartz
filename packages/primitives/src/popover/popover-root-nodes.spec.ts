import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PopoverTriggerDirective } from './popover-trigger.directive';
import { PopoverDirective } from './popover.directive';

@Component({
  imports: [PopoverDirective, PopoverTriggerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button qzPopoverTrigger #a="qzPopoverTrigger" [popover]="branches">Branches</button>
    <button qzPopoverTrigger autoFocus [popover]="late">Late</button>
    <button qzPopoverTrigger [popover]="text">Text</button>
    <input aria-label="Elsewhere" />
    <ng-template #branches>
      @if (step() === 1) {
        <div qzPopover><button (click)="step.set(2)">Next</button></div>
      } @else {
        <div qzPopover><button (click)="done.set(true)">Finish</button></div>
      }
    </ng-template>
    <ng-template #late>
      @if (loaded()) {
        <div qzPopover><button>Loaded</button></div>
      }
    </ng-template>
    <ng-template #text>Just text</ng-template>
  `,
})
class Host {
  readonly trigger = viewChild.required<PopoverTriggerDirective>('a');
  readonly step = signal(1);
  readonly loaded = signal(false);
  readonly done = signal(false);
}

const container = () => document.querySelector<HTMLElement>('[data-qz-overlay-container]')!;
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const controlled = (name: string) =>
  document.getElementById(screen.getByText(name).getAttribute('aria-controls') ?? '');

describe('popover template root nodes', () => {
  afterEach(() => container()?.remove());

  async function open(name: string) {
    const { fixture } = await render(Host);
    screen.getByText(name).click();
    await fixture.whenStable();
    await frame();
    return { fixture, host: fixture.componentInstance };
  }

  it('switches the root branch inside the panel and keeps aria-controls resolvable', async () => {
    const { fixture, host } = await open('Branches');
    screen.getByText('Next').click();
    await fixture.whenStable();

    const finish = screen.getByText('Finish');
    expect(container().contains(finish)).toBe(true);
    expect(controlled('Branches')).toBe(finish.parentElement);
    finish.click();
    expect(host.done()).toBe(true);

    host.trigger().close();
    await fixture.whenStable();
    expect(screen.queryByText('Finish')).toBeNull();
    expect(container().childNodes.length).toBe(0);
  });

  it('identifies and focuses content that appears after opening', async () => {
    const { fixture, host } = await open('Late');
    host.loaded.set(true);
    await fixture.whenStable();
    const loaded = screen.getByText('Loaded');
    expect(controlled('Late')).toBe(loaded.parentElement);
    await vi.waitFor(() => expect(document.activeElement).toBe(loaded));
  });

  it('does not pull focus to late content when the user already moved on', async () => {
    const { fixture, host } = await open('Late');
    const elsewhere = screen.getByLabelText('Elsewhere');
    elsewhere.focus();
    host.loaded.set(true);
    await fixture.whenStable();
    // Longer than the frame that would move focus.
    await frame();
    await frame();
    expect(container().contains(screen.getByText('Loaded'))).toBe(true);
    expect(document.activeElement).toBe(elsewhere);
  });

  it('shows a text-only template inside the panel', async () => {
    await open('Text');
    expect(container().textContent).toContain('Just text');
    expect(controlled('Text')?.textContent).toContain('Just text');
  });
});
