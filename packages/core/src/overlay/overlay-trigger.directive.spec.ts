import { Component, ChangeDetectionStrategy, ViewChild, signal } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { vi, describe, it, expect, afterEach } from 'vitest';
import { OverlayTriggerDirective } from './overlay-trigger.directive';

@Component({
  standalone: true,
  imports: [OverlayTriggerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button qzOverlayTrigger [overlayTemplate]="tpl" [closeOnClickOutside]="true">Open</button>
    <ng-template #tpl>
      <div class="overlay-content">Overlay body</div>
    </ng-template>
  `,
})
class TestHost {
  @ViewChild(OverlayTriggerDirective, { static: true })
  trigger!: OverlayTriggerDirective;
}

@Component({
  standalone: true,
  imports: [OverlayTriggerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button qzOverlayTrigger [overlayTemplate]="tpl" [closeOnEscape]="true">Open</button>
    <ng-template #tpl>
      <div class="overlay-content">Overlay body</div>
    </ng-template>
  `,
})
class EscapeHost {
  @ViewChild(OverlayTriggerDirective, { static: true })
  trigger!: OverlayTriggerDirective;
}

@Component({
  standalone: true,
  imports: [OverlayTriggerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div tabindex="0" qzOverlayTrigger [overlayTemplate]="tpl">Open</div>
    <ng-template #tpl>
      <div class="overlay-content">Overlay body</div>
    </ng-template>
  `,
})
class DivHost {}

@Component({
  standalone: true,
  imports: [OverlayTriggerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button qzOverlayTrigger [overlayTemplate]="tpl" aria-haspopup="dialog">Static</button>
    <button qzOverlayTrigger [overlayTemplate]="tpl" [attr.aria-haspopup]="popup()">Bound</button>
    <a href="#here" qzOverlayTrigger [overlayTemplate]="tpl">Link</a>
    <ng-template #tpl><div class="overlay-content">Overlay body</div></ng-template>
  `,
})
class SemanticsHost {
  readonly popup = signal('listbox');
}

describe('OverlayTriggerDirective', () => {
  afterEach(() => {
    document.querySelector('[data-qz-overlay-container]')?.remove();
  });

  it('should open and close overlay on trigger click', async () => {
    await render(TestHost);
    const button = screen.getByText('Open');

    expect(document.querySelector('.overlay-content')).toBeNull();

    button.click();
    await waitForOverlayFrame();

    expect(document.querySelector('.overlay-content')).not.toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('true');

    button.click();
    await waitForOverlayFrame();

    expect(document.querySelector('.overlay-content')).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('claims no popup type and no controlled element on its own', async () => {
    await render(TestHost);
    const button = screen.getByText('Open');
    for (const attribute of ['aria-haspopup', 'aria-controls']) {
      expect(button.hasAttribute(attribute)).toBe(false);
    }
    button.click();
    await waitForOverlayFrame();
    expect(button.hasAttribute('aria-haspopup')).toBe(false);
    expect(button.hasAttribute('aria-controls')).toBe(false);
    expect(document.querySelector('.overlay-content')!.hasAttribute('role')).toBe(false);
  });

  it('preserves a consumer-supplied aria-haspopup, static or bound, while opening and closing', async () => {
    const { fixture } = await render(SemanticsHost);
    const fixed = screen.getByText('Static');
    const bound = screen.getByText('Bound');
    expect(fixed.getAttribute('aria-haspopup')).toBe('dialog');
    expect(bound.getAttribute('aria-haspopup')).toBe('listbox');

    fixed.click();
    await waitForOverlayFrame();
    expect(fixed.getAttribute('aria-expanded')).toBe('true');
    expect(fixed.getAttribute('aria-haspopup')).toBe('dialog');
    fixed.click();
    await waitForOverlayFrame();
    expect(fixed.getAttribute('aria-expanded')).toBe('false');
    expect(fixed.getAttribute('aria-haspopup')).toBe('dialog');

    fixture.componentInstance.popup.set('grid');
    fixture.detectChanges();
    expect(bound.getAttribute('aria-haspopup')).toBe('grid');
  });

  it('resets aria-expanded when the overlay is dismissed from outside the trigger', async () => {
    await render(EscapeHost);
    const button = screen.getByText('Open');
    button.click();
    await waitForOverlayFrame();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await waitForOverlayFrame();
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it.each([['Enter'], [' ']])('toggles a non-native host on %j, once per press', async (key) => {
    await render(DivHost);
    const host = screen.getByText('Open');
    const press = () => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      host.dispatchEvent(event);
      return event;
    };
    expect(press().defaultPrevented).toBe(true);
    await waitForOverlayFrame();
    expect(host.getAttribute('aria-expanded')).toBe('true');
    press();
    await waitForOverlayFrame();
    expect(host.getAttribute('aria-expanded')).toBe('false');
  });

  it('leaves Enter on a native anchor to the browser click (no double toggle)', async () => {
    await render(SemanticsHost);
    const link = screen.getByText('Link');
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    link.dispatchEvent(event);
    await waitForOverlayFrame();
    expect(event.defaultPrevented).toBe(false);
    expect(link.getAttribute('aria-expanded')).toBe('false');
  });

  it('should emit closed exactly once per close when opened multiple times', async () => {
    const { fixture } = await render(TestHost);
    const trigger = fixture.componentInstance.trigger;
    const closedSpy = vi.fn();

    trigger.closed.subscribe(closedSpy);

    for (let i = 0; i < 3; i++) {
      trigger.open();
      await waitForOverlayFrame();
      trigger.close();
      await waitForOverlayFrame();
    }

    expect(closedSpy).toHaveBeenCalledTimes(3);
  });

  it('should open on Enter for a non-native host', async () => {
    await render(DivHost);
    const host = screen.getByText('Open');

    expect(document.querySelector('.overlay-content')).toBeNull();

    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await waitForOverlayFrame();

    expect(document.querySelector('.overlay-content')).not.toBeNull();
  });

  it('should not activate on Enter for a native button (avoids double toggle)', async () => {
    await render(TestHost);
    const button = screen.getByText('Open');

    // Native buttons already synthesize a click from Enter/Space, so the
    // directive must ignore keydown on them. In jsdom no click is synthesized,
    // so the overlay must stay closed.
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await waitForOverlayFrame();

    expect(document.querySelector('.overlay-content')).toBeNull();
  });

  it('should close on Escape key', async () => {
    const { fixture } = await render(EscapeHost);
    const trigger = fixture.componentInstance.trigger;

    trigger.open();
    await waitForOverlayFrame();
    expect(document.querySelector('.overlay-content')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await waitForOverlayFrame();

    expect(document.querySelector('.overlay-content')).toBeNull();
  });
});

function waitForOverlayFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 20));
}
