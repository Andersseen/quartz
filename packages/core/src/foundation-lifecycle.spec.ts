import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CollectionStore } from './collection';
import { createDismissController } from './dismiss';
import { createFocusTrap } from './focus';
import { OverlayService } from './overlay';
import { createScrollLock } from './scroll-lock';
import {
  SplitterContainerDirective,
  SplitterHandleDirective,
  SplitterPanelDirective,
} from './splitter';
import { ViewportService } from './viewport';

/**
 * Ownership ledger: every listener, observer, frame and timer Core creates on the window or the
 * document must be gone after teardown. Instrumentation is installed per test and restored.
 */
function createLedger() {
  const listeners = new Set<string>();
  const frames = new Set<number>();
  const timers = new Set<unknown>();
  const observers = new Set<object>();
  const ids = new WeakMap<object, number>();
  let sequence = 0;
  const idOf = (value: object) => ids.get(value) ?? (ids.set(value, ++sequence), sequence);

  for (const [name, target] of [
    ['window', window],
    ['document', document],
  ] as const) {
    const add = target.addEventListener.bind(target);
    const remove = target.removeEventListener.bind(target);
    const key = (type: string, listener: object, options: unknown) =>
      `${name}:${type}:${idOf(listener)}:${typeof options === 'boolean' ? options : !!(options as AddEventListenerOptions)?.capture}`;
    vi.spyOn(target, 'addEventListener').mockImplementation(((
      type: string,
      listener: EventListener,
      options?: boolean,
    ) => {
      listeners.add(key(type, listener, options));
      add(type, listener, options);
    }) as never);
    vi.spyOn(target, 'removeEventListener').mockImplementation(((
      type: string,
      listener: EventListener,
      options?: boolean,
    ) => {
      listeners.delete(key(type, listener, options));
      remove(type, listener, options);
    }) as never);
  }

  let frameId = 0;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(
    () => (frames.add(++frameId), frameId),
  );
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => void frames.delete(id));

  const realSetTimeout = window.setTimeout.bind(window);
  const realClearTimeout = window.clearTimeout.bind(window);
  vi.spyOn(window, 'setTimeout').mockImplementation(((handler: () => void, ms?: number) => {
    const id: unknown = realSetTimeout(() => {
      timers.delete(id);
      handler();
    }, ms);
    timers.add(id);
    return id;
  }) as never);
  vi.spyOn(window, 'clearTimeout').mockImplementation(((id: number) => {
    timers.delete(id);
    realClearTimeout(id);
  }) as never);

  const OriginalResizeObserver = window.ResizeObserver;
  window.ResizeObserver = class {
    observe() {
      observers.add(this);
    }
    unobserve() {
      return;
    }
    disconnect() {
      observers.delete(this);
    }
  } as unknown as typeof ResizeObserver;

  return {
    snapshot: () => ({
      listeners: listeners.size,
      frames: frames.size,
      timers: timers.size,
      observers: observers.size,
    }),
    reset: () => {
      listeners.clear();
      frames.clear();
      timers.clear();
      observers.clear();
    },
    restore: () => {
      window.ResizeObserver = OriginalResizeObserver;
      vi.restoreAllMocks();
    },
  };
}

const NOTHING = { listeners: 0, frames: 0, timers: 0, observers: 0 };

describe('Core resource ownership', () => {
  let ledger: ReturnType<typeof createLedger>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    ledger = createLedger();
  });

  afterEach(() => {
    ledger.restore();
    document.body.innerHTML = '';
    document.body.removeAttribute('style');
  });

  const session = () => {
    const container = document.body.appendChild(document.createElement('div'));
    const trap = createFocusTrap(container, document);
    const lock = createScrollLock(document);
    lock.lock();
    const dismiss = createDismissController({
      document,
      escape: true,
      outsidePointer: true,
      focusOutside: true,
      scroll: true,
      rootElements: () => [container],
      onDismiss: () => undefined,
    });
    const collection = new CollectionStore({}, document);
    collection.register({ id: 'a', label: 'Alpha' });
    collection.typeahead('a');
    return [
      () => trap.destroy(),
      () => lock.destroy(),
      () => dismiss.destroy(),
      () => collection.destroy(),
    ];
  };

  it.each([
    ['creation order', [0, 1, 2, 3]],
    ['reverse order', [3, 2, 1, 0]],
    ['interleaved order', [2, 0, 3, 1]],
  ])('releases focus, dismiss, scroll lock and collection resources in %s', (_, order) => {
    for (let cycle = 0; cycle < 25; cycle++) {
      const first = session();
      const second = session();
      for (const index of order) first[index]();
      for (const index of order) second[index]();
      for (const index of order) first[index](); // double destroy is a no-op
    }
    expect(ledger.snapshot()).toEqual(NOTHING);
    expect(document.body.hasAttribute('style')).toBe(false);
  });

  it('releases overlay resources when each ref is destroyed before its first frame', () => {
    const anchor = document.body.appendChild(document.createElement('button'));
    const overlays = TestBed.inject(OverlayService);
    ledger.reset();

    for (let cycle = 0; cycle < 25; cycle++) {
      const content = document.createElement('div');
      const ref = overlays.create(
        {} as never,
        {
          createEmbeddedView: () => ({
            rootNodes: [content],
            detectChanges: () => undefined,
            onDestroy: () => undefined,
            destroy: () => content.remove(),
          }),
        } as never,
        anchor,
      );
      ref.open();
      ref.destroy(); // before the first frame and before outside-pointer is armed
    }

    expect(ledger.snapshot()).toEqual(NOTHING);
    TestBed.resetTestingModule();
    expect(document.querySelector('[data-qz-overlay-container]')).toBeNull();
  });

  it('releases viewport listeners when the application is destroyed', () => {
    const before = ledger.snapshot().listeners;
    TestBed.inject(ViewportService);
    expect(ledger.snapshot().listeners).toBeGreaterThan(before);

    TestBed.resetTestingModule();

    expect(ledger.snapshot().listeners).toBe(before);
  });

  it('releases a splitter destroyed in the middle of a drag', () => {
    @Component({
      changeDetection: ChangeDetectionStrategy.OnPush,
      imports: [SplitterContainerDirective, SplitterHandleDirective, SplitterPanelDirective],
      template: `
        @if (mounted()) {
          <div qzSplitterContainer>
            <div qzSplitterPanel></div>
            <div qzSplitterHandle></div>
            <div [qzSplitterPanel]="false"></div>
          </div>
        }
      `,
    })
    class Host {
      readonly mounted = signal(true);
    }
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const handle = fixture.nativeElement.querySelector('[qzSplitterHandle]') as HTMLElement;
    const captured = new Set<number>();
    handle.setPointerCapture = (id) => void captured.add(id);
    handle.releasePointerCapture = (id) => void captured.delete(id);
    handle.hasPointerCapture = (id) => captured.has(id);
    const down = new MouseEvent('pointerdown', { button: 0, cancelable: true });
    Object.defineProperty(down, 'pointerId', { value: 7 });
    handle.dispatchEvent(down);
    expect(captured.size).toBe(1);

    fixture.componentInstance.mounted.set(false);
    fixture.detectChanges();

    expect(captured.size).toBe(0);
  });
});
