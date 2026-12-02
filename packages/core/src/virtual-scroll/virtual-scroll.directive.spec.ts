import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import { VirtualScrollDirective } from './virtual-scroll.directive';

@Component({
  imports: [VirtualScrollDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="viewport"
      qzVirtualScroll
      [items]="items()"
      [itemSize]="itemSize()"
      [buffer]="buffer()"
      #vs="qzVirtualScroll"
      data-testid="viewport"
    >
      <div class="content" [style.height.px]="vs.contentHeight()">
        @for (row of vs.visibleItems(); track row.index) {
          <div
            class="item"
            [style.transform]="'translateY(' + row.offset + 'px)'"
            data-testid="item"
          >
            {{ row.item }}
          </div>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .viewport {
        height: 200px;
        overflow: auto;
        position: relative;
      }
      .content {
        position: relative;
      }
      .item {
        height: 50px;
        position: absolute;
        left: 0;
        right: 0;
      }
    `,
  ],
})
class TestHost {
  readonly items = signal(Array.from({ length: 100 }, (_, i) => `Item ${i}`));
  readonly itemSize = signal(50);
  readonly buffer = signal(2);
  readonly vs = viewChild.required('vs', { read: VirtualScrollDirective });
}

describe('VirtualScrollDirective', () => {
  it('should compute contentHeight based on item count and itemSize', async () => {
    const { fixture } = await render(TestHost);
    const vs = fixture.componentInstance.vs();

    expect(vs.contentHeight()).toBe(100 * 50);
  });

  it('should render a subset of items, not the full list', async () => {
    const { fixture } = await render(TestHost);
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    const items = screen.queryAllByTestId('item');
    // Should render far fewer than 100 items
    expect(items.length).toBeLessThan(50);
    expect(items.length).toBeGreaterThan(0);
  });

  it('should update visible items on scroll', async () => {
    const { fixture } = await render(TestHost);
    const viewport = screen.getByTestId('viewport') as HTMLElement;
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    viewport.scrollTop = 500;
    viewport.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 10));
    fixture.detectChanges();

    const items = screen.queryAllByTestId('item');
    expect(items.length).toBeGreaterThan(0);
    expect(items[0].textContent?.trim()).toContain('Item');
  });

  it('does not throw while measuring on a server DOM without layout (prerender)', async () => {
    const original = HTMLElement.prototype.getBoundingClientRect;
    // jsdom has layout stubs; a server DOM (Domino) has no getBoundingClientRect at all.
    (
      HTMLElement.prototype as unknown as { getBoundingClientRect?: unknown }
    ).getBoundingClientRect = undefined;
    try {
      const { fixture } = await render(TestHost);
      await fixture.whenStable();
      expect(fixture.componentInstance.vs().contentHeight()).toBe(100 * 50);
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original;
    }
  });

  describe('geometry contract', () => {
    async function setup() {
      const result = await render(TestHost);
      await result.fixture.whenStable();
      const vs = result.fixture.componentInstance.vs();
      const host = result.fixture.componentInstance;
      const viewport = screen.getByTestId('viewport') as HTMLElement;
      const scrollTo = (top: number) => {
        viewport.scrollTop = top;
        viewport.dispatchEvent(new Event('scroll'));
      };
      return { ...result, vs, host, viewport, scrollTo };
    }

    it('renders nothing for an empty collection and never reports NaN', async () => {
      const { host, vs, fixture } = await setup();
      host.items.set([]);
      fixture.detectChanges();
      expect(vs.contentHeight()).toBe(0);
      expect(vs.count()).toBe(0);
      expect(vs.visibleItems()).toEqual([]);
      expect(vs.endIndex()).toBe(-1);
      expect(vs.startIndex()).toBe(0);
    });

    it('renders a single item', async () => {
      const { host, vs, fixture } = await setup();
      host.items.set(['only']);
      fixture.detectChanges();
      expect(vs.visibleItems().map((r) => r.index)).toEqual([0]);
      expect(vs.contentHeight()).toBe(50);
    });

    it('supports fractional positive item sizes', async () => {
      const { host, vs, fixture } = await setup();
      host.itemSize.set(24.5);
      fixture.detectChanges();
      expect(vs.contentHeight()).toBe(100 * 24.5);
      const rows = vs.visibleItems();
      expect(rows[1].offset).toBe(24.5);
      expect(rows.every((r) => Number.isFinite(r.offset))).toBe(true);
    });

    it.each([0, -10, NaN, Infinity, -Infinity])(
      'treats itemSize %s as invalid: no rows, zero height, no NaN',
      async (size) => {
        const { host, vs, fixture } = await setup();
        host.itemSize.set(size);
        fixture.detectChanges();
        expect(vs.contentHeight()).toBe(0);
        expect(vs.visibleItems()).toEqual([]);
        expect(vs.startIndex()).toBe(0);
        expect(vs.endIndex()).toBe(-1);
      },
    );

    it.each([
      [-3, 0],
      [2.9, 2],
      [NaN, 5],
      [Infinity, 5],
    ])('normalizes buffer %s to %s', async (input, effective) => {
      const { host, vs, fixture, scrollTo } = await setup();
      scrollTo(2000); // index 40, so the buffer is visible in startIndex
      host.buffer.set(input);
      fixture.detectChanges();
      expect(vs.startIndex()).toBe(40 - effective);
    });

    it('clamps an out-of-range scroll position instead of rendering a blank window', async () => {
      const { vs, fixture, scrollTo } = await setup();
      scrollTo(10_000_000);
      fixture.detectChanges();
      const rows = vs.visibleItems();
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.at(-1)?.index).toBe(99);
      scrollTo(-500);
      fixture.detectChanges();
      expect(vs.visibleItems()[0].index).toBe(0);
    });

    it('never leaves a blank viewport when the collection shrinks while scrolled to the bottom', async () => {
      const { host, vs, fixture, scrollTo } = await setup();
      scrollTo(100 * 50);
      fixture.detectChanges();
      expect(vs.visibleItems().at(-1)?.index).toBe(99);

      // The browser has not yet fired a scroll event for the clamped position.
      host.items.set(Array.from({ length: 6 }, (_, i) => `Item ${i}`));
      fixture.detectChanges();
      const rows = vs.visibleItems();
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.index >= 0 && r.index < 6)).toBe(true);
      expect(vs.endIndex()).toBe(5);
      expect(vs.startIndex()).toBeLessThanOrEqual(vs.endIndex());
    });

    it('re-windows when itemSize changes', async () => {
      const { host, vs, fixture, scrollTo } = await setup();
      scrollTo(1000);
      fixture.detectChanges();
      expect(vs.startIndex()).toBe(20 - 2);
      host.itemSize.set(100);
      fixture.detectChanges();
      expect(vs.startIndex()).toBe(10 - 2);
      expect(vs.contentHeight()).toBe(10_000);
    });

    it('adopts the host scroll position at first measurement (initial scroll offset)', async () => {
      const { fixture, vs, viewport } = await setup();
      viewport.scrollTop = 1500;
      // No scroll event: a resize/visibility change triggers a re-measure which adopts it.
      window.dispatchEvent(new Event('resize'));
      // jsdom has no ResizeObserver; the fallback listens to the host window.
      fixture.detectChanges();
      if (typeof ResizeObserver === 'undefined') {
        expect(vs.startIndex()).toBe(30 - 2);
      }
    });

    describe('imperative scrolling', () => {
      it('clamps scrollToIndex and ignores invalid input', async () => {
        const { vs, viewport } = await setup();
        const spy = vi.fn();
        (viewport as unknown as { scrollTo: typeof spy }).scrollTo = spy;
        vs.scrollToIndex(10, 'auto');
        expect(spy).toHaveBeenLastCalledWith({ top: 500, behavior: 'auto' });
        vs.scrollToIndex(10_000, 'auto');
        // Bounded by the maximum scroll offset: 5000 content - 320 default viewport (jsdom has no layout).
        expect(spy).toHaveBeenLastCalledWith({ top: 4680, behavior: 'auto' });
        vs.scrollToIndex(-4, 'auto');
        expect(spy).toHaveBeenLastCalledWith({ top: 0, behavior: 'auto' });
        spy.mockClear();
        vs.scrollToIndex(NaN);
        vs.scrollToOffset(Infinity);
        expect(spy).not.toHaveBeenCalled();
      });

      it('clamps scrollToOffset into the scrollable range', async () => {
        const { vs, viewport } = await setup();
        const spy = vi.fn();
        (viewport as unknown as { scrollTo: typeof spy }).scrollTo = spy;
        vs.scrollToOffset(-20, 'auto');
        expect(spy).toHaveBeenLastCalledWith({ top: 0, behavior: 'auto' });
        vs.scrollToOffset(1e9, 'auto');
        const top = spy.mock.calls.at(-1)?.[0].top as number;
        expect(top).toBeLessThanOrEqual(100 * 50);
        expect(top).toBeGreaterThan(0);
      });

      it('does nothing on an empty collection', async () => {
        const { host, vs, viewport, fixture } = await setup();
        const spy = vi.fn();
        (viewport as unknown as { scrollTo: typeof spy }).scrollTo = spy;
        host.items.set([]);
        fixture.detectChanges();
        vs.scrollToIndex(0);
        expect(spy).not.toHaveBeenCalled();
      });
    });
  });

  describe('lifecycle', () => {
    it('removes its listeners on destroy and keeps two viewports independent', async () => {
      const first = await render(TestHost);
      const secondFixture = TestBed.createComponent(TestHost);
      document.body.appendChild(secondFixture.nativeElement);
      secondFixture.detectChanges();
      const a = first.fixture.componentInstance.vs();
      const b = secondFixture.componentInstance.vs();
      const viewports = [first.fixture.nativeElement, secondFixture.nativeElement].map(
        (el: HTMLElement) => el.querySelector('[data-testid="viewport"]') as HTMLElement,
      );

      viewports[0].scrollTop = 1000;
      viewports[0].dispatchEvent(new Event('scroll'));
      expect(a.startIndex()).toBe(18);
      expect(b.startIndex()).toBe(0);

      const remove = vi.spyOn(viewports[0], 'removeEventListener');
      first.fixture.destroy();
      expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function), expect.anything());

      // A scroll event after destruction is inert.
      viewports[0].scrollTop = 2000;
      viewports[0].dispatchEvent(new Event('scroll'));
      expect(a.startIndex()).toBe(18);
    });

    it('disconnects its ResizeObserver exactly once on destroy', async () => {
      const disconnect = vi.fn();
      const observe = vi.fn();
      class FakeObserver {
        constructor(public cb: () => void) {}
        observe = observe;
        disconnect = disconnect;
        unobserve = vi.fn();
      }
      vi.stubGlobal('ResizeObserver', FakeObserver);
      try {
        const { fixture } = await render(TestHost);
        expect(observe).toHaveBeenCalledTimes(1);
        fixture.destroy();
        expect(disconnect).toHaveBeenCalledTimes(1);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('re-measures when a hidden container becomes visible', async () => {
      let callback: () => void = () => undefined;
      class FakeObserver {
        constructor(cb: () => void) {
          callback = cb;
        }
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
      }
      vi.stubGlobal('ResizeObserver', FakeObserver);
      try {
        const { fixture } = await render(TestHost);
        await fixture.whenStable();
        const vs = fixture.componentInstance.vs();
        const viewport = screen.getByTestId('viewport') as HTMLElement;
        const rect = vi
          .spyOn(viewport, 'getBoundingClientRect')
          .mockReturnValue({ height: 100 } as DOMRect);
        callback();
        fixture.detectChanges();
        // 100px viewport + 2 buffer rows = ceil(100 / 50) + 2.
        expect(vs.endIndex()).toBe(4);
        rect.mockReturnValue({ height: 400 } as DOMRect);
        callback();
        fixture.detectChanges();
        expect(vs.endIndex()).toBe(10);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('never renders every row of a large collection', async () => {
      const { fixture } = await render(TestHost);
      fixture.componentInstance.items.set(Array.from({ length: 100_000 }, (_, i) => `Item ${i}`));
      fixture.detectChanges();
      expect(screen.queryAllByTestId('item').length).toBeLessThan(50);
      expect(fixture.componentInstance.vs().contentHeight()).toBe(5_000_000);
    });
  });
});
