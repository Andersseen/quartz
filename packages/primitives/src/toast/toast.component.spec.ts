import { render, screen } from '@testing-library/angular';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { vi, describe, it, expect } from 'vitest';
import { ToastComponent } from './toast.component';
import { Toast, ToastContentContext } from './toast.types';

@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<button type="button" (click)="context().dismiss()">Custom close</button>',
})
class CustomToastContent {
  readonly context = input.required<ToastContentContext>();
}

describe('ToastComponent', () => {
  const mockToast: Toast = {
    id: '1',
    message: 'Test Message',
    type: 'success',
    duration: 3000,
    closable: true,
    pauseOnHover: true,
    showProgress: true,
    position: 'top-right',
    createdAt: new Date(),
    remainingTime: 3000,
    isPaused: false,
  };

  it('should render toast message', async () => {
    await render(ToastComponent, {
      inputs: {
        toast: mockToast,
        progress: 100,
      },
    });

    expect(await screen.findByText('Test Message')).toBeInTheDocument();
  });

  it('should have success class', async () => {
    const { fixture } = await render(ToastComponent, {
      inputs: {
        toast: mockToast,
        progress: 100,
      },
    });

    const toastElement = fixture.nativeElement.querySelector('.qz-toast');
    expect(toastElement).toHaveClass('qz-toast--success');
  });

  it('should emit paused on mouse enter', async () => {
    const { fixture } = await render(ToastComponent, {
      inputs: {
        toast: mockToast,
        progress: 100,
      },
    });

    const pauseSpy = vi.spyOn(fixture.componentInstance.paused, 'emit');
    const toastElement = fixture.nativeElement.querySelector('.qz-toast');

    toastElement.dispatchEvent(new MouseEvent('mouseenter'));
    expect(pauseSpy).toHaveBeenCalled();
  });

  it('should emit resumed on mouse leave', async () => {
    const { fixture } = await render(ToastComponent, {
      inputs: {
        toast: mockToast,
        progress: 100,
      },
    });

    const resumeSpy = vi.spyOn(fixture.componentInstance.resumed, 'emit');
    const toastElement = fixture.nativeElement.querySelector('.qz-toast');

    toastElement.dispatchEvent(new MouseEvent('mouseenter'));
    toastElement.dispatchEvent(new MouseEvent('mouseleave'));
    expect(resumeSpy).toHaveBeenCalled();
  });

  it.each([
    ['error', 'alert'],
    ['warning', 'status'],
    ['info', 'status'],
    ['success', 'status'],
  ] as const)('announces %s toasts with role=%s', async (type, role) => {
    await render(ToastComponent, { inputs: { toast: { ...mockToast, type }, progress: 100 } });
    expect(screen.getByRole(role)).toBeInTheDocument();
  });

  it('keeps the progress bar out of the accessibility tree so progress never re-announces', async () => {
    const { fixture } = await render(ToastComponent, {
      inputs: { toast: mockToast, progress: 40 },
    });
    expect(fixture.nativeElement.querySelector('.qz-toast__progress')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    await screen.findByText('Test Message');
    const region = screen.getByRole('status');
    const mutations: MutationRecord[] = [];
    const observer = new MutationObserver((records) => mutations.push(...records));
    observer.observe(region, { childList: true, subtree: true, characterData: true });
    fixture.componentRef.setInput('progress', 20);
    // The polling timer replaces the toast object (remainingTime, isPaused) without new text.
    fixture.componentRef.setInput('toast', { ...mockToast, remainingTime: 1200, isPaused: true });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(region).toHaveTextContent('Test Message');
    expect(mutations).toEqual([]);
    observer.disconnect();
  });

  it('exposes an accessibly named close button only when closable', async () => {
    const { rerender } = await render(ToastComponent, {
      inputs: { toast: mockToast, progress: 100 },
    });
    expect(screen.getByRole('button', { name: 'Close notification' })).toBeInTheDocument();
    await rerender({ inputs: { toast: { ...mockToast, closable: false }, progress: 100 } });
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders a custom content component with a callable dismiss context', async () => {
    const dismiss = vi.fn();
    const { fixture } = await render(ToastComponent, {
      inputs: {
        toast: { ...mockToast, content: CustomToastContent },
        dismissContext: dismiss,
      },
    });
    expect(fixture.componentInstance.componentInputs().context.dismiss).toBe(dismiss);
    expect(fixture.componentInstance.templateContext().dismiss).toBe(dismiss);
    (await screen.findByRole('button', { name: 'Custom close' })).click();
    expect(dismiss).toHaveBeenCalledOnce();
  });

  it('keeps the timer paused while either hover or focus remains active', async () => {
    const { fixture } = await render(ToastComponent, { inputs: { toast: mockToast } });
    const toastElement = fixture.nativeElement.querySelector('.qz-toast') as HTMLElement;
    const resumeSpy = vi.spyOn(fixture.componentInstance.resumed, 'emit');
    const pauseSpy = vi.spyOn(fixture.componentInstance.paused, 'emit');

    toastElement.dispatchEvent(new MouseEvent('mouseenter'));
    toastElement.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    toastElement.dispatchEvent(new MouseEvent('mouseleave'));
    expect(resumeSpy).not.toHaveBeenCalled();
    toastElement.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }),
    );
    expect(pauseSpy).toHaveBeenCalledOnce();
    expect(resumeSpy).toHaveBeenCalledOnce();
  });

  it('attaches the live region empty and fills it on a later frame', async () => {
    const { fixture } = await render(ToastComponent, {
      inputs: { toast: mockToast, progress: 100 },
    });
    const region = fixture.nativeElement.querySelector('.qz-toast__body') as HTMLElement;
    expect(region).toHaveAttribute('role', 'status');
    expect(region).toHaveAttribute('aria-atomic', 'true');
    expect(region.textContent?.trim()).toBe('');
    expect(fixture.nativeElement.querySelector('.qz-toast')).not.toHaveAttribute(
      'data-qz-announced',
    );
    await screen.findByText('Test Message');
    expect(region).toHaveTextContent('Test Message');
    expect(fixture.nativeElement.querySelector('.qz-toast')).toHaveAttribute('data-qz-announced');
  });

  it('keeps actions and the close button out of the announced text', async () => {
    await render(ToastComponent, {
      inputs: {
        toast: {
          ...mockToast,
          title: 'Archived',
          message: '3 files',
          actions: [{ label: 'Undo', run: () => {} }],
        },
        progress: 100,
      },
    });
    const region = await screen.findByRole('status');
    await screen.findByText('3 files');
    expect(region).toHaveTextContent('Archived');
    expect(region).toHaveTextContent('3 files');
    expect(region).not.toHaveTextContent('Undo');
    const undo = screen.getByRole('button', { name: 'Undo' });
    const close = screen.getByRole('button', { name: 'Close notification' });
    expect(region.contains(undo)).toBe(false);
    expect(region.contains(close)).toBe(false);
  });

  it('uses a consumer-provided close label (localization)', async () => {
    await render(ToastComponent, {
      inputs: { toast: { ...mockToast, closeLabel: 'Cerrar notificación' }, progress: 100 },
    });
    expect(screen.getByRole('button', { name: 'Cerrar notificación' })).toBeInTheDocument();
  });
});
