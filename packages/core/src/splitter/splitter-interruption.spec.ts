import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import { SplitterContainerDirective } from './splitter-container.directive';
import { SplitterHandleDirective } from './splitter-handle.directive';
import { SplitterPanelDirective } from './splitter-panel.directive';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SplitterContainerDirective, SplitterHandleDirective, SplitterPanelDirective],
  template: `
    <div qzSplitterContainer [disabled]="disabled()">
      <div qzSplitterPanel>a</div>
      <div qzSplitterHandle aria-label="Resize">handle</div>
      <div [qzSplitterPanel]="false">b</div>
    </div>
  `,
})
class Host {
  readonly disabled = signal(false);
  readonly container = viewChild.required(SplitterContainerDirective);
}

async function setup() {
  const result = await render(Host);
  const handle = screen.getByText('handle') as HTMLElement;
  handle.setPointerCapture = () => undefined;
  handle.releasePointerCapture = () => undefined;
  const container = result.fixture.nativeElement.querySelector(
    '[qzSplitterContainer]',
  ) as HTMLElement;
  const size = { width: 200 };
  container.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      right: size.width,
      bottom: 100,
      width: size.width,
      height: 100,
    }) as DOMRect;
  const service = result.fixture.componentInstance.container().splitterService;
  const pointer = (type: string, clientX: number) => {
    const event = new MouseEvent(type, { clientX, button: 0, bubbles: true, cancelable: true });
    Object.defineProperty(event, 'pointerId', { value: 1 });
    handle.dispatchEvent(event);
    result.fixture.detectChanges();
  };
  return { ...result, handle, service, size, pointer, host: result.fixture.componentInstance };
}

describe('splitter: interrupted drags', () => {
  it('ends the drag when resizing is disabled mid-drag and can drag again later', async () => {
    const { handle, service, pointer, host, fixture } = await setup();
    pointer('pointerdown', 100);
    pointer('pointermove', 120);
    expect(service.position()).toBe(60);

    host.disabled.set(true);
    fixture.detectChanges();
    pointer('pointermove', 160);
    expect(service.position()).toBe(60);
    expect(handle.hasAttribute('data-qz-resizing')).toBe(false);

    host.disabled.set(false);
    fixture.detectChanges();
    pointer('pointermove', 180);
    expect(service.position(), 'the old drag must not resume').toBe(60);

    pointer('pointerdown', 100);
    expect(service.isDragging()).toBe(true);
    pointer('pointermove', 80);
    expect(service.position()).toBe(40);
  });

  it('measures against the current container size during a drag', async () => {
    const { service, size, pointer } = await setup();
    pointer('pointerdown', 100);
    size.width = 400;
    pointer('pointermove', 100);
    expect(service.position()).toBe(25);
  });
});
