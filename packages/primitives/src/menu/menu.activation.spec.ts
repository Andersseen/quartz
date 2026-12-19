import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MenuDirective } from './menu.directive';
import { MenuItemDirective } from './menu-item.directive';
import { MenuTriggerDirective } from './menu-trigger.directive';
import { normalizeMenuTriggers, type MenuTriggers } from './menu.types';

@Component({
  standalone: true,
  imports: [MenuDirective, MenuTriggerDirective, MenuItemDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button id="unrelated">Unrelated</button>
    <button
      qzMenuTrigger
      [menu]="menu"
      [triggers]="triggers()"
      [showDelay]="showDelay()"
      [hideDelay]="hideDelay()"
      [disabled]="disabled()"
      (opened)="opened = opened + 1"
      (closed)="closed = closed + 1"
    >
      Actions
    </button>
    <ng-template #menu>
      <div qzMenu>
        <button qzMenuItem (selected)="selected = selected + 1">Alpha</button>
        <button qzMenuItem [submenu]="sub">More</button>
        <ng-template #sub>
          <div qzMenu><button qzMenuItem>Deep</button></div>
        </ng-template>
      </div>
    </ng-template>
  `,
})
class ActivationHost {
  readonly triggers = signal<MenuTriggers>('hover');
  readonly showDelay = signal(100);
  readonly hideDelay = signal(150);
  readonly disabled = signal(false);
  opened = 0;
  closed = 0;
  selected = 0;
}

function pointer(el: Element, type: string, pointerType = 'mouse'): void {
  const event = new Event(type, { bubbles: type !== 'pointerenter' && type !== 'pointerleave' });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  el.dispatchEvent(event);
}

describe('Menu trigger modes and delays', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.querySelectorAll('[data-qz-overlay-container]').forEach((el) => el.remove());
  });

  const advance = (ms: number) => vi.advanceTimersByTime(ms);
  const panel = () => screen.queryByText('Alpha')?.closest('[qzMenu]') ?? null;

  async function setup(mode: MenuTriggers, show = 100, hide = 150) {
    const view = await render(ActivationHost);
    const host = view.fixture.componentInstance;
    host.triggers.set(mode);
    host.showDelay.set(show);
    host.hideDelay.set(hide);
    view.fixture.detectChanges();
    return {
      ...view,
      host,
      trigger: screen.getByText('Actions'),
      other: screen.getByText('Unrelated'),
    };
  }

  it('normalizes trigger input: strings, arrays, duplicates, unknown, empty', () => {
    expect(normalizeMenuTriggers('hover focus')).toEqual(['hover', 'focus']);
    expect(normalizeMenuTriggers(['focus', 'click', 'click'])).toEqual(['click', 'focus']);
    expect(normalizeMenuTriggers('bogus')).toEqual(['click']);
    expect(normalizeMenuTriggers([])).toEqual(['click']);
    expect(normalizeMenuTriggers(undefined)).toEqual(['click']);
  });

  it('click mode (default): nothing opens on hover or focus', async () => {
    const { trigger } = await setup('click');
    pointer(trigger, 'pointerenter');
    fireEvent.focusIn(trigger);
    advance(1000);
    expect(panel()).toBeNull();
  });

  it('click mode honours showDelay and hideDelay', async () => {
    const { trigger, host } = await setup('click', 100, 150);
    fireEvent.click(trigger, { detail: 1 });
    advance(99);
    expect(panel()).toBeNull();
    advance(1);
    expect(panel()).not.toBeNull();
    fireEvent.click(trigger, { detail: 1 });
    advance(149);
    expect(panel()).not.toBeNull();
    advance(1);
    expect(panel()).toBeNull();
    expect([host.opened, host.closed]).toEqual([1, 1]);
  });

  it('click mode: a full press on the trigger of an open menu closes it (no close-then-reopen)', async () => {
    const { trigger, host } = await setup('click', 0, 0);
    pointer(trigger, 'pointerdown');
    fireEvent.click(trigger, { detail: 1 });
    expect(panel()).not.toBeNull();
    pointer(trigger, 'pointerdown');
    fireEvent.click(trigger, { detail: 1 });
    expect(panel()).toBeNull();
    expect([host.opened, host.closed]).toEqual([1, 1]);
  });

  it('hover opens after showDelay without taking focus from an unrelated control', async () => {
    const { trigger, other, fixture } = await setup('hover');
    other.focus();
    pointer(trigger, 'pointerenter');
    advance(99);
    expect(panel()).toBeNull();
    advance(1);
    expect(panel()).not.toBeNull();
    expect(document.activeElement).toBe(other);
    fixture.detectChanges();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  it('leaving before showDelay cancels the open', async () => {
    const { trigger, host } = await setup('hover');
    pointer(trigger, 'pointerenter');
    advance(50);
    pointer(trigger, 'pointerleave');
    advance(1000);
    expect(panel()).toBeNull();
    expect(host.opened).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('leaving the trigger closes after hideDelay, floored by the pointer grace', async () => {
    const { trigger, host } = await setup('hover', 0, 0);
    pointer(trigger, 'pointerenter');
    expect(panel()).not.toBeNull();
    pointer(trigger, 'pointerleave');
    advance(99);
    expect(panel()).not.toBeNull();
    advance(1);
    expect(panel()).toBeNull();
    expect([host.opened, host.closed]).toEqual([1, 1]);
  });

  it('moving from the trigger into the portaled panel keeps it open; leaving the panel closes', async () => {
    const { trigger } = await setup('hover', 0, 0);
    pointer(trigger, 'pointerenter');
    pointer(trigger, 'pointerleave');
    advance(60);
    pointer(panel()!, 'pointerenter');
    advance(1000);
    expect(panel()).not.toBeNull();
    pointer(panel()!, 'pointerleave');
    advance(100);
    expect(panel()).toBeNull();
  });

  it('keyboard ArrowDown on a hover-opened menu moves focus in and the pointer leaving no longer closes it', async () => {
    const { trigger } = await setup('hover', 0, 0);
    trigger.focus();
    pointer(trigger, 'pointerenter');
    expect(document.activeElement).toBe(trigger);
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(panel()!.contains(document.activeElement)).toBe(true);
    pointer(trigger, 'pointerleave');
    advance(1000);
    expect(panel()).not.toBeNull();
  });

  it('Escape while focus is elsewhere closes a hover-opened menu and hover cannot reopen it', async () => {
    const { trigger, other, host } = await setup('hover', 0, 0);
    other.focus();
    pointer(trigger, 'pointerenter');
    expect(panel()).not.toBeNull();
    fireEvent.keyDown(other, { key: 'Escape' });
    expect(panel()).toBeNull();
    advance(1000);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(other);
    // The pointer stays on the trigger: its stale leave does nothing, only a new enter reopens.
    pointer(trigger, 'pointerleave');
    advance(1000);
    pointer(trigger, 'pointerenter');
    expect(panel()).not.toBeNull();
    expect([host.opened, host.closed]).toEqual([2, 1]);
  });

  it('Escape pending open (during showDelay) cancels it', async () => {
    const { trigger, host } = await setup('hover');
    pointer(trigger, 'pointerenter');
    fireEvent.keyDown(trigger, { key: 'Escape' });
    advance(1000);
    expect(panel()).toBeNull();
    expect(host.opened).toBe(0);
  });

  it('focus mode opens on focus, keeps focus on the trigger and closes on blur', async () => {
    const { trigger, other, host } = await setup('focus', 0, 0);
    trigger.focus();
    expect(panel()).not.toBeNull();
    expect(document.activeElement).toBe(trigger);
    other.focus();
    expect(panel()).toBeNull();
    expect([host.opened, host.closed]).toEqual([1, 1]);
  });

  it('focus mode: Escape closes, returns nothing to the trigger loop and does not reopen', async () => {
    const { trigger, host } = await setup('focus', 0, 0);
    trigger.focus();
    expect(panel()).not.toBeNull();
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(panel()).toBeNull();
    advance(1000);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect([host.opened, host.closed]).toEqual([1, 1]);
  });

  it('focus mode: selecting an item closes and restoring focus to the trigger does not reopen', async () => {
    const { trigger, host } = await setup('focus', 0, 0);
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const alpha = screen.getByText('Alpha');
    fireEvent.click(alpha);
    expect(host.selected).toBe(1);
    expect(panel()).toBeNull();
    advance(1000);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(host.opened).toBe(1);
  });

  it('combined hover + focus: neither source closes while the other holds', async () => {
    const { trigger, other } = await setup(['hover', 'focus'], 0, 0);
    trigger.focus();
    pointer(trigger, 'pointerenter');
    pointer(trigger, 'pointerleave');
    advance(1000);
    expect(panel()).not.toBeNull();
    other.focus();
    expect(panel()).toBeNull();
  });

  it('hover + click: a mouse click confirms a hover-opened menu instead of toggling it shut', async () => {
    const { trigger } = await setup(['click', 'hover'], 0, 0);
    pointer(trigger, 'pointerenter');
    expect(panel()).not.toBeNull();
    fireEvent.click(trigger, { detail: 1 });
    expect(panel()).not.toBeNull();
    pointer(trigger, 'pointerleave');
    advance(1000);
    expect(panel()).not.toBeNull();
    fireEvent.click(trigger, { detail: 1 });
    expect(panel()).toBeNull();
  });

  it('hover-only: keyboard activation and touch taps still toggle', async () => {
    const { trigger } = await setup('hover', 0, 0);
    fireEvent.click(trigger, { detail: 0 });
    expect(panel()).not.toBeNull();
    expect(panel()!.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(panel()).toBeNull();
    pointer(trigger, 'pointerdown', 'touch');
    pointer(trigger, 'pointerenter', 'touch');
    expect(panel()).toBeNull();
    fireEvent.click(trigger, { detail: 1 });
    expect(panel()).not.toBeNull();
    pointer(trigger, 'pointerdown', 'touch');
    fireEvent.click(trigger, { detail: 1 });
    expect(panel()).toBeNull();
  });

  it('hover-only: a plain mouse click opens a closed menu but never closes an open one', async () => {
    const { trigger } = await setup('hover', 0, 0);
    fireEvent.click(trigger, { detail: 1 });
    expect(panel()).not.toBeNull();
    fireEvent.click(trigger, { detail: 1 });
    expect(panel()).not.toBeNull();
  });

  it('a menu opened by hover stays open while the pointer is over a submenu panel', async () => {
    const { trigger } = await setup('hover', 0, 0);
    pointer(trigger, 'pointerenter');
    pointer(trigger, 'pointerleave');
    pointer(panel()!, 'pointerenter');
    pointer(screen.getByText('More'), 'pointerenter');
    advance(100); // submenu open delay
    const deep = screen.getByText('Deep');
    const submenuPanel = deep.closest('[qzMenu]')!;
    pointer(panel()!, 'pointerleave');
    pointer(submenuPanel, 'pointerenter');
    advance(1000);
    expect(panel()).not.toBeNull();
    pointer(submenuPanel, 'pointerleave');
    advance(100);
    expect(panel()).toBeNull();
    expect(screen.queryByText('Deep')).toBeNull();
  });

  it('disabling while a hover open is pending cancels it for good', async () => {
    const { trigger, host, fixture } = await setup('hover');
    pointer(trigger, 'pointerenter');
    host.disabled.set(true);
    fixture.detectChanges();
    advance(1000);
    host.disabled.set(false);
    fixture.detectChanges();
    advance(1000);
    expect(panel()).toBeNull();
    expect(host.opened).toBe(0);
  });

  it('destroying with a pending timer leaves nothing behind', async () => {
    const { trigger, fixture } = await setup('hover');
    pointer(trigger, 'pointerenter');
    fixture.destroy();
    advance(1000);
    expect(panel()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('destroying an open hover menu removes its listeners, panel and timers', async () => {
    const { trigger, fixture } = await setup('hover', 0, 0);
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    pointer(trigger, 'pointerenter');
    expect(panel()).not.toBeNull();
    const panelEl = panel()!;
    const panelRemove = vi.spyOn(panelEl, 'removeEventListener');
    fixture.destroy();
    expect(panel()).toBeNull();
    // Angular's own render scheduler may hold a timer; once it has run nothing of Quartz's is left.
    advance(1000);
    expect(vi.getTimerCount()).toBe(0);
    const added = add.mock.calls.map(([type]) => `${type}`).sort();
    const removed = remove.mock.calls.map(([type]) => `${type}`);
    for (const type of new Set(added)) expect(removed).toContain(type);
    expect(panelRemove.mock.calls.map(([type]) => type)).toEqual(
      expect.arrayContaining(['focusin', 'focusout', 'pointerenter', 'pointerleave']),
    );
  });

  it('emits opened and closed exactly once per real transition under rapid hover', async () => {
    const { trigger, host } = await setup('hover', 0, 0);
    for (let i = 0; i < 5; i++) {
      pointer(trigger, 'pointerenter');
      pointer(trigger, 'pointerleave');
    }
    advance(1000);
    expect([host.opened, host.closed]).toEqual([1, 1]);
    expect(panel()).toBeNull();
  });
});
