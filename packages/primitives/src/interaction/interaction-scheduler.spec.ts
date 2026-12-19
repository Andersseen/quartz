import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  InteractionScheduler,
  normalizeDelay,
  type InteractionSchedulerHost,
  type InteractionTransition,
} from './interaction-scheduler';

function setup(delays = { show: 100, hide: 200 }, view: Window | null = window) {
  const state = {
    open: false,
    opened: 0,
    closed: 0,
    pending: [] as (InteractionTransition | null)[],
  };
  const host: InteractionSchedulerHost = {
    window: () => view,
    isOpen: () => state.open,
    open: () => {
      state.open = true;
      state.opened++;
    },
    close: () => {
      state.open = false;
      state.closed++;
    },
    showDelay: () => delays.show,
    hideDelay: () => delays.hide,
    pendingChanged: (pending) => state.pending.push(pending),
  };
  return { state, scheduler: new InteractionScheduler(host) };
}

describe('InteractionScheduler', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('opens after showDelay and closes after hideDelay', () => {
    const { state, scheduler } = setup();
    scheduler.engage('pointer');
    expect(scheduler.pending).toBe('open');
    vi.advanceTimersByTime(99);
    expect(state.open).toBe(false);
    vi.advanceTimersByTime(1);
    expect(state.open).toBe(true);
    scheduler.disengage('pointer');
    vi.advanceTimersByTime(199);
    expect(state.open).toBe(true);
    vi.advanceTimersByTime(1);
    expect(state.open).toBe(false);
    expect([state.opened, state.closed]).toEqual([1, 1]);
  });

  it('runs a zero delay synchronously', () => {
    const { state, scheduler } = setup({ show: 0, hide: 0 });
    scheduler.engage('focus');
    expect(state.open).toBe(true);
    scheduler.disengage('focus');
    expect(state.open).toBe(false);
  });

  it('cancels a pending open when the intent ends first', () => {
    const { state, scheduler } = setup();
    scheduler.engage('pointer');
    vi.advanceTimersByTime(50);
    scheduler.disengage('pointer');
    vi.advanceTimersByTime(1000);
    expect(state.opened).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('supersedes a pending close when intent returns', () => {
    const { state, scheduler } = setup({ show: 0, hide: 200 });
    scheduler.engage('pointer');
    scheduler.disengage('pointer');
    expect(scheduler.pending).toBe('close');
    scheduler.engage('pointer');
    expect(scheduler.pending).toBeNull();
    vi.advanceTimersByTime(1000);
    expect(state.open).toBe(true);
    expect(state.closed).toBe(0);
  });

  it('keeps pointer and focus independent', () => {
    const { state, scheduler } = setup({ show: 0, hide: 0 });
    scheduler.engage('pointer');
    scheduler.engage('focus');
    scheduler.disengage('pointer');
    expect(state.open).toBe(true);
    scheduler.disengage('focus');
    expect(state.open).toBe(false);
    expect(state.opened).toBe(1);
  });

  it('applies the pointer grace as a floor under hideDelay', () => {
    const { state, scheduler } = setup({ show: 0, hide: 0 });
    scheduler.engage('pointer');
    scheduler.disengage('pointer', 100);
    vi.advanceTimersByTime(99);
    expect(state.open).toBe(true);
    vi.advanceTimersByTime(1);
    expect(state.open).toBe(false);
  });

  it('ignores a leave that was never engaged (stale after dismissal)', () => {
    const { state, scheduler } = setup({ show: 0, hide: 0 });
    scheduler.engage('pointer');
    scheduler.dismiss();
    state.open = false;
    scheduler.disengage('pointer');
    expect(state.closed).toBe(0);
    expect(scheduler.engaged).toBe(false);
  });

  it('dismiss drops intent and pending work so held state cannot reopen', () => {
    const { state, scheduler } = setup();
    scheduler.engage('pointer');
    scheduler.dismiss();
    vi.advanceTimersByTime(1000);
    expect(state.opened).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a request supersedes pending work; programmatic transitions are immediate', () => {
    const { state, scheduler } = setup();
    scheduler.request('open', 100);
    scheduler.request('open', 300);
    vi.advanceTimersByTime(299);
    expect(state.opened).toBe(0);
    vi.advanceTimersByTime(1);
    expect(state.opened).toBe(1);
    scheduler.request('close', 100);
    scheduler.openNow();
    vi.advanceTimersByTime(1000);
    expect(state.closed).toBe(0);
    scheduler.closeNow();
    expect(state.open).toBe(false);
  });

  it('pinning ends pointer intent until the next dismissal', () => {
    const { state, scheduler } = setup({ show: 0, hide: 0 });
    scheduler.engage('pointer');
    scheduler.pin();
    scheduler.disengage('pointer');
    scheduler.engage('pointer');
    expect(state.open).toBe(true);
    expect(scheduler.pinned).toBe(true);
    scheduler.dismiss();
    expect(scheduler.pinned).toBe(false);
  });

  it('never runs a callback after destroy and leaves no timer', () => {
    const { state, scheduler } = setup();
    scheduler.engage('pointer');
    scheduler.destroy();
    vi.advanceTimersByTime(1000);
    scheduler.engage('pointer');
    scheduler.request('open', 0);
    expect(state.opened).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reports every pending change, ending with none', () => {
    const { state, scheduler } = setup();
    scheduler.engage('pointer');
    vi.advanceTimersByTime(100);
    expect(state.pending).toEqual(['open', null]);
  });

  it('does not schedule on the server (no window) but runs explicit transitions', () => {
    const { state, scheduler } = setup({ show: 100, hide: 100 }, null);
    scheduler.engage('pointer');
    expect(scheduler.pending).toBeNull();
    expect(state.opened).toBe(0);
    scheduler.openNow();
    expect(state.open).toBe(true);
  });

  it('normalizes invalid delays to 0', () => {
    expect([
      normalizeDelay(-5),
      normalizeDelay(NaN),
      normalizeDelay(Infinity),
      normalizeDelay('x'),
    ]).toEqual([0, 0, 0, 0]);
    expect([normalizeDelay(250), normalizeDelay('300'), normalizeDelay(null)]).toEqual([
      250, 300, 0,
    ]);
  });
});
