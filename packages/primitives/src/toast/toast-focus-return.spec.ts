import { render, screen } from '@testing-library/angular';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ToastContainerComponent } from './toast-container.component';
import { ToastService } from './toast.service';
import { ToastOptions } from './toast.types';

const outside: HTMLElement[] = [];

function button(label: string): HTMLButtonElement {
  const element = document.createElement('button');
  element.textContent = label;
  document.body.appendChild(element);
  outside.push(element);
  return element;
}

async function setup() {
  const { fixture } = await render(ToastContainerComponent);
  const service = TestBed.inject(ToastService);
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const show = async (message: string, options: ToastOptions = {}) => {
    const id = service.show({
      message,
      duration: 0,
      closeLabel: `Close ${message}`,
      actions: [{ label: `Act ${message}`, run: () => {}, dismiss: true }],
      ...options,
    });
    await settle();
    return id;
  };
  const close = (message: string) => screen.getByRole('button', { name: `Close ${message}` });
  const action = (message: string) => screen.getByRole('button', { name: `Act ${message}` });
  return { service, settle, show, close, action };
}

describe('Toast focus return', () => {
  afterEach(() => {
    TestBed.inject(ToastService).dismissAll();
    outside.splice(0).forEach((element) => element.remove());
  });

  it('does not move focus when a toast appears', async () => {
    const opener = button('Opener');
    opener.focus();
    const { show } = await setup();
    await show('one');
    expect(document.activeElement).toBe(opener);
  });

  it.each(['close', 'action'] as const)(
    'returns focus to the origin after %s dismissal',
    async (control) => {
      const opener = button('Opener');
      const toast = await setup();
      await toast.show('one');
      opener.focus();
      toast.action('one').focus();
      toast.close('one').focus();
      const target = toast[control]('one');
      target.focus();
      target.click();
      await toast.settle();
      expect(document.activeElement).toBe(opener);
    },
  );

  it('does not restore after focus has left the toast', async () => {
    const opener = button('Opener');
    const elsewhere = button('Elsewhere');
    const { show, close, service, settle } = await setup();
    const id = await show('one');
    opener.focus();
    close('one').focus();
    elsewhere.focus();
    service.dismiss(id);
    await settle();
    expect(document.activeElement).toBe(elsewhere);
  });

  it('does not restore after a blur to nothing', async () => {
    const opener = button('Opener');
    const { show, close, service, settle } = await setup();
    const id = await show('one');
    opener.focus();
    close('one').focus();
    close('one').blur();
    await Promise.resolve();
    service.dismiss(id);
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('does not move focus on programmatic or timed dismissal from outside', async () => {
    const opener = button('Opener');
    const elsewhere = button('Elsewhere');
    const { show, service, settle } = await setup();
    const id = await show('one');
    await show('timed', { duration: 50 });
    opener.focus();
    elsewhere.focus();
    service.dismiss(id);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await settle();
    expect(service.toasts()).toHaveLength(0);
    expect(document.activeElement).toBe(elsewhere);
  });

  it('returns to the origin on dismissAll() with focus inside one of several toasts', async () => {
    const opener = button('Opener');
    const { show, close, service, settle } = await setup();
    await show('one');
    await show('two');
    opener.focus();
    close('one').focus();
    close('two').focus();
    service.dismissAll();
    await settle();
    expect(document.activeElement).toBe(opener);
  });

  it('inherits the outside origin when tabbing from one toast into another', async () => {
    const opener = button('Opener');
    const { show, close, service, settle } = await setup();
    const first = await show('one');
    const second = await show('two');
    opener.focus();
    close('one').focus();
    close('two').focus();
    service.dismiss(first);
    await settle();
    expect(document.activeElement).toBe(close('two'));
    service.dismiss(second);
    await settle();
    expect(document.activeElement).toBe(opener);
  });

  it('returns focus when maxVisible evicts the focused toast', async () => {
    const opener = button('Opener');
    const { show, close, settle } = await setup();
    await show('one', { maxVisible: 1 });
    opener.focus();
    close('one').focus();
    await show('two', { maxVisible: 1 });
    await settle();
    expect(screen.queryByRole('button', { name: 'Close one' })).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it.each([
    ['removed', (element: HTMLButtonElement) => element.remove()],
    ['disabled', (element: HTMLButtonElement) => (element.disabled = true)],
    ['hidden', (element: HTMLButtonElement) => (element.hidden = true)],
    ['inert', (element: HTMLButtonElement) => element.setAttribute('inert', '')],
  ])('never focuses an origin that was %s', async (_state, invalidate) => {
    const opener = button('Opener');
    const { show, close, service, settle } = await setup();
    const id = await show('one');
    opener.focus();
    close('one').focus();
    invalidate(opener);
    service.dismiss(id);
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('keeps no origin between toast instances', async () => {
    const opener = button('Opener');
    const { show, close, service, settle } = await setup();
    const first = await show('one');
    opener.focus();
    close('one').focus();
    service.dismiss(first);
    await settle();
    opener.blur();
    const second = await show('two');
    close('two').focus();
    service.dismiss(second);
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('leaves focus where a toast action moved it', async () => {
    const opener = button('Opener');
    const destination = button('Destination');
    const { show, action, settle } = await setup();
    await show('one', {
      actions: [{ label: 'Act one', run: () => destination.focus(), dismiss: true }],
    });
    opener.focus();
    action('one').focus();
    action('one').click();
    await settle();
    expect(document.activeElement).toBe(destination);
  });
});
