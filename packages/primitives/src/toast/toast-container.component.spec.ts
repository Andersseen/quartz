import { render, screen } from '@testing-library/angular';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect, afterEach } from 'vitest';
import { ToastContainerComponent } from './toast-container.component';
import { ToastService } from './toast.service';

describe('ToastContainerComponent', () => {
  afterEach(() => {
    TestBed.inject(ToastService).dismissAll();
  });

  it('should render an aria-atomic container for every position, deferring live-region politeness to each toast', async () => {
    const { container } = await render(ToastContainerComponent);
    const regions = container.querySelectorAll('.qz-toast-container');

    expect(regions).toHaveLength(6);
    // Politeness must not be a function of visual position — every container is "off";
    // each qz-toast establishes its own live region via role (see toast.component.spec.ts).
    regions.forEach((region) => {
      expect(region.getAttribute('aria-live')).toBe('off');
    });
  });

  it('announces an error toast the same way regardless of its visual position', async () => {
    const { fixture, container } = await render(ToastContainerComponent);
    const service = TestBed.inject(ToastService);
    // Error at the "polite" bottom-left corner, info at the "assertive" top-left corner
    // under the old position-based logic — both must now be keyed off type, not position.
    service.error('Something broke', undefined, { position: 'bottom-left' });
    service.info('FYI', undefined, { position: 'top-left' });
    fixture.detectChanges();

    const errorToast = (await screen.findByText('Something broke')).closest('.qz-toast__body');
    const infoToast = (await screen.findByText('FYI')).closest('.qz-toast__body');

    expect(errorToast).toHaveAttribute('role', 'alert');
    expect(infoToast).toHaveAttribute('role', 'status');
    expect(container.querySelectorAll('qz-toast')).toHaveLength(2);
  });

  it('should render a toast inside its position container', async () => {
    const { fixture, container } = await render(ToastContainerComponent);
    TestBed.inject(ToastService).info('Hello', undefined, { position: 'bottom-right' });
    fixture.detectChanges();

    const toast = (await screen.findByText('Hello')).closest('qz-toast');
    expect(toast).not.toBeNull();
    expect(toast?.closest('.qz-toast-container--bottom-right')).not.toBeNull();
    expect(container.querySelectorAll('qz-toast')).toHaveLength(1);
  });

  it('dismisses an action toast only when its action requests dismissal', async () => {
    const { fixture } = await render(ToastContainerComponent);
    const service = TestBed.inject(ToastService);
    service.show({
      message: 'Undo available',
      duration: 0,
      actions: [{ label: 'Undo', run: () => {}, dismiss: true }],
    });
    fixture.detectChanges();
    screen.getByRole('button', { name: 'Undo' }).click();
    expect(service.toasts()).toHaveLength(0);
  });

  // NOTE: the "empty containers must stay click-through" guarantee is verified in
  // e2e/behavior.spec.ts — jsdom's getComputedStyle does not apply `pointer-events`
  // from a component stylesheet, so it cannot be asserted here.

  it('gives every toast exactly one live region and never nests live regions', async () => {
    const { fixture, container } = await render(ToastContainerComponent);
    const service = TestBed.inject(ToastService);
    service.success('Saved');
    service.info('Synced');
    service.error('Failed', undefined, { position: 'top-center' });
    fixture.detectChanges();
    await screen.findByText('Failed');

    const live = [...container.querySelectorAll('[role="status"], [role="alert"]')];
    expect(live.map((el) => el.textContent?.trim())).toEqual(['Failed', 'Saved', 'Synced']);
    for (const region of live) {
      expect(region.parentElement?.closest('[role="status"], [role="alert"]')).toBeNull();
      expect(region.querySelector('[role="status"], [role="alert"], [aria-live]')).toBeNull();
    }
  });

  it('does not move focus when toasts appear or are dismissed', async () => {
    const { fixture } = await render(ToastContainerComponent);
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    const service = TestBed.inject(ToastService);
    const id = service.show({
      message: 'Archived',
      duration: 0,
      actions: [{ label: 'Undo', run: () => {} }],
    });
    fixture.detectChanges();
    await screen.findByText('Archived');
    expect(document.activeElement).toBe(outside);
    service.dismiss(id);
    fixture.detectChanges();
    expect(screen.queryByText('Archived')).toBeNull();
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it('removes the live region with the toast (dismissAll, e.g. on route change)', async () => {
    const { fixture, container } = await render(ToastContainerComponent);
    const service = TestBed.inject(ToastService);
    service.info('One');
    service.error('Two');
    fixture.detectChanges();
    await screen.findByText('Two');
    service.dismissAll();
    fixture.detectChanges();
    expect(container.querySelectorAll('[role="status"], [role="alert"]')).toHaveLength(0);
    expect(container.querySelectorAll('.qz-toast-container')).toHaveLength(6);
  });
});
