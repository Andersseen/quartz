import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PopoverDirective } from './popover.directive';
import { PopoverTriggerDirective } from './popover-trigger.directive';

@Component({
  standalone: true,
  imports: [PopoverDirective, PopoverTriggerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      qzPopoverTrigger
      [popover]="popover"
      [(open)]="open"
      [showDelay]="showDelay()"
      [hideDelay]="hideDelay()"
      [disabled]="disabled()"
      (opened)="opened = opened + 1"
      (closed)="closed = closed + 1"
    >
      Details
    </button>
    <button>Other</button>
    <ng-template #popover><div qzPopover>Body</div></ng-template>
  `,
})
class DelayHost {
  readonly open = signal(false);
  readonly showDelay = signal<number>(200);
  readonly hideDelay = signal<number>(300);
  readonly disabled = signal(false);
  opened = 0;
  closed = 0;
}

describe('Popover showDelay / hideDelay', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.querySelectorAll('[data-qz-overlay-container]').forEach((el) => el.remove());
  });

  const body = () => screen.queryByText('Body');
  const advance = (ms: number) => vi.advanceTimersByTime(ms);

  it('keeps opening and closing synchronous by default', async () => {
    const { fixture } = await render(DelayHost);
    fixture.componentInstance.showDelay.set(0);
    fixture.componentInstance.hideDelay.set(0);
    fixture.detectChanges();
    const trigger = screen.getByText('Details');
    fireEvent.click(trigger);
    expect(body()).not.toBeNull();
    fireEvent.click(trigger);
    expect(body()).toBeNull();
    expect([fixture.componentInstance.opened, fixture.componentInstance.closed]).toEqual([1, 1]);
  });

  it('opens a click after showDelay and closes a click after hideDelay, once each', async () => {
    const { fixture } = await render(DelayHost);
    const host = fixture.componentInstance;
    const trigger = screen.getByText('Details');
    fireEvent.click(trigger);
    advance(199);
    expect(body()).toBeNull();
    expect(host.open()).toBe(false);
    advance(1);
    fixture.detectChanges();
    expect(body()).not.toBeNull();
    expect(host.open()).toBe(true);
    fireEvent.click(trigger);
    advance(299);
    expect(body()).not.toBeNull();
    advance(1);
    expect(body()).toBeNull();
    expect([host.opened, host.closed]).toEqual([1, 1]);
  });

  it('a second click while the open is pending cancels it', async () => {
    const { fixture } = await render(DelayHost);
    const trigger = screen.getByText('Details');
    fireEvent.click(trigger);
    advance(100);
    fireEvent.click(trigger);
    advance(1000);
    expect(body()).toBeNull();
    expect(fixture.componentInstance.opened).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('Escape and an outside press cancel a pending open', async () => {
    const { fixture } = await render(DelayHost);
    const trigger = screen.getByText('Details');
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: 'Escape' });
    advance(1000);
    expect(body()).toBeNull();

    fireEvent.click(trigger);
    fireEvent.pointerDown(screen.getByText('Other'));
    advance(1000);
    expect(body()).toBeNull();
    expect(fixture.componentInstance.opened).toBe(0);
  });

  it('Escape closes an open popover immediately, ignoring hideDelay, and cancels a pending close', async () => {
    const { fixture } = await render(DelayHost);
    const host = fixture.componentInstance;
    host.showDelay.set(0);
    fixture.detectChanges();
    const trigger = screen.getByText('Details');
    fireEvent.click(trigger);
    expect(body()).not.toBeNull();
    fireEvent.click(trigger); // pending close
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(body()).toBeNull();
    advance(1000);
    expect(host.closed).toBe(1);
  });

  it('programmatic open and close are immediate and supersede pending clicks', async () => {
    const { fixture } = await render(DelayHost);
    const host = fixture.componentInstance;
    fireEvent.click(screen.getByText('Details'));
    host.open.set(true);
    fixture.detectChanges();
    expect(body()).not.toBeNull();
    advance(1000);
    expect(host.opened).toBe(1);
    host.open.set(false);
    fixture.detectChanges();
    expect(body()).toBeNull();
  });

  it('disabling the trigger cancels a pending open for good', async () => {
    const { fixture } = await render(DelayHost);
    const host = fixture.componentInstance;
    fireEvent.click(screen.getByText('Details'));
    host.disabled.set(true);
    fixture.detectChanges();
    advance(1000);
    host.disabled.set(false);
    fixture.detectChanges();
    advance(1000);
    expect(body()).toBeNull();
    expect(host.opened).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('leaves no timer when destroyed while a transition is pending', async () => {
    const { fixture } = await render(DelayHost);
    fireEvent.click(screen.getByText('Details'));
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    fixture.destroy();
    expect(vi.getTimerCount()).toBe(0);
    advance(1000);
    expect(document.querySelector('[data-qz-overlay-container]')?.children.length ?? 0).toBe(0);
    expect(fixture.componentInstance.opened).toBe(0);
  });

  it('treats invalid delays as 0', async () => {
    const { fixture } = await render(DelayHost);
    const host = fixture.componentInstance;
    host.showDelay.set(-50);
    host.hideDelay.set(NaN);
    fixture.detectChanges();
    const trigger = screen.getByText('Details');
    fireEvent.click(trigger);
    expect(body()).not.toBeNull();
    fireEvent.click(trigger);
    expect(body()).toBeNull();
  });
});
