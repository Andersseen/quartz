import { ChangeDetectionStrategy, Component, ViewChild, signal } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OverlayTriggerDirective } from './overlay-trigger.directive';

/**
 * A template root is rarely a single element: `@if`, `@for` and `@switch` anchor their content on
 * comment nodes. If an anchor stays behind when the view moves to the overlay, every node Angular
 * renders later appears next to the trigger instead of inside the panel.
 */
@Component({
  imports: [OverlayTriggerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section data-testid="origin">
      <button qzOverlayTrigger [overlayTemplate]="tpl()" [matchAnchorWidth]="matchWidth()">
        Open
      </button>
      <ng-template #branches>
        @if (step() === 1) {
          <div id="one">Step one</div>
        } @else {
          <div id="two">Step two</div>
        }
      </ng-template>
      <ng-template #late>
        @if (loaded()) {
          <div id="late">Loaded</div>
        }
      </ng-template>
      <ng-template #list>
        @for (item of items(); track item) {
          <p class="item">{{ item }}</p>
        }
        <footer class="item">end</footer>
      </ng-template>
      <ng-template #text>Loose {{ step() }}</ng-template>
      <ng-template #mixed>
        Before
        <svg id="icon"><circle r="1" /></svg>
        After
      </ng-template>
    </section>
  `,
})
class Host {
  @ViewChild(OverlayTriggerDirective, { static: true }) trigger!: OverlayTriggerDirective;
  @ViewChild('branches', { static: true }) branches!: never;
  @ViewChild('late', { static: true }) late!: never;
  @ViewChild('list', { static: true }) list!: never;
  @ViewChild('text', { static: true }) text!: never;
  @ViewChild('mixed', { static: true }) mixed!: never;
  readonly tpl = signal<never | null>(null);
  readonly step = signal(1);
  readonly loaded = signal(false);
  readonly items = signal(['a', 'b']);
  readonly matchWidth = signal(false);
}

class FakeResizeObserver {
  static last: FakeResizeObserver;
  readonly observed = new Set<Element>();
  constructor(readonly callback: () => void) {
    FakeResizeObserver.last = this;
  }
  observe(element: Element) {
    this.observed.add(element);
  }
  unobserve(element: Element) {
    this.observed.delete(element);
  }
  disconnect() {
    this.observed.clear();
  }
}

const container = () => document.querySelector<HTMLElement>('[data-qz-overlay-container]')!;
const wrapper = () => container().firstElementChild as HTMLElement;
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

describe('overlay template root nodes', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', FakeResizeObserver));
  afterEach(() => {
    vi.unstubAllGlobals();
    container()?.remove();
  });

  async function open(name: 'branches' | 'late' | 'list' | 'text' | 'mixed', matchWidth = false) {
    const { fixture } = await render(Host);
    const host = fixture.componentInstance;
    const origin = screen.getByTestId('origin');
    const before = origin.innerHTML;
    host.tpl.set(host[name]);
    host.matchWidth.set(matchWidth);
    await fixture.whenStable();
    host.trigger.open();
    await fixture.whenStable();
    await frame();
    return { fixture, host, origin, before };
  }

  it('renders a branch switched at the root inside the panel, interactive and tracked', async () => {
    const { fixture, host, origin } = await open('branches', true);
    expect(FakeResizeObserver.last.observed).toContain(document.getElementById('one'));

    host.step.set(2);
    await fixture.whenStable();

    const two = document.getElementById('two')!;
    expect(wrapper().contains(two)).toBe(true);
    expect(origin.contains(two)).toBe(false);
    expect(document.getElementById('one')).toBeNull();
    expect(two.style.pointerEvents).toBe('auto');
    expect(FakeResizeObserver.last.observed).toContain(two);
    // matchAnchorWidth is applied by updatePosition(): it ran for the new surface.
    expect(two.style.width).not.toBe('');
  });

  it('renders a block that appears after opening inside the panel and announces it once', async () => {
    const { fixture, host } = await open('late', true);
    expect(wrapper().firstElementChild).toBeNull();

    host.loaded.set(true);
    await fixture.whenStable();

    const late = document.getElementById('late')!;
    expect(wrapper().contains(late)).toBe(true);
    expect(late.style.pointerEvents).toBe('auto');
    expect(late.style.width).not.toBe('');
    expect(FakeResizeObserver.last.observed).toContain(late);
  });

  it('keeps document order for @for items added later', async () => {
    const { fixture, host } = await open('list');
    host.items.set(['z', 'a', 'b', 'c']);
    await fixture.whenStable();
    expect([...wrapper().querySelectorAll('.item')].map((el) => el.textContent)).toEqual([
      'z',
      'a',
      'b',
      'c',
      'end',
    ]);
    for (const el of wrapper().querySelectorAll<HTMLElement>('.item')) {
      expect(el.style.pointerEvents).toBe('auto');
    }
  });

  it('moves loose text, which receives events through the wrapper', async () => {
    const { fixture, host, origin } = await open('text');
    expect(wrapper().textContent).toContain('Loose 1');
    expect(origin.textContent).not.toContain('Loose');
    expect(wrapper().style.pointerEvents).toBe('auto');
    host.step.set(2);
    await fixture.whenStable();
    expect(wrapper().textContent).toContain('Loose 2');
  });

  it('moves text and SVG in template order', async () => {
    await open('mixed');
    expect(wrapper().textContent?.replace(/\s+/g, ' ').trim()).toBe('Before After');
    const icon = document.getElementById('icon')!;
    expect(icon.parentNode).toBe(wrapper());
    expect(icon.style.pointerEvents).toBe('auto');
    expect(icon.previousSibling?.textContent).toContain('Before');
  });

  it('leaves nothing behind after closing, whichever branch is showing', async () => {
    const { fixture, host, origin, before } = await open('branches');
    host.step.set(2);
    await fixture.whenStable();
    host.trigger.close();
    await fixture.whenStable();
    expect(container().childNodes.length).toBe(0);
    expect(document.getElementById('two')).toBeNull();
    expect(origin.querySelectorAll('div').length).toBe(0);
    expect(origin.childNodes.length).toBe(
      Object.assign(document.createElement('div'), { innerHTML: before }).childNodes.length,
    );
  });
});
