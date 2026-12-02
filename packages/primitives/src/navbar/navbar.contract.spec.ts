import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ViewportService } from '@quartz-headless/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NavbarDirective, NavbarMenuDirective, NavbarTriggerDirective } from './index';

@Component({
  imports: [NavbarDirective, NavbarMenuDirective, NavbarTriggerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="scroller" data-testid="scroller" style="overflow:auto;height:100px">
      <nav
        qzNavbar
        data-testid="nav"
        [(menuOpen)]="open"
        [scrollLock]="lock()"
        [trapFocus]="trap()"
        [closeMenuOnDesktop]="closeOnDesktop()"
        [breakpoint]="768"
        [directionThreshold]="2"
        [scrollThreshold]="8"
        reveal="scroll-up"
      >
        <button qzNavbarTrigger>Menu</button>
        @if (showMenu()) {
          <div qzNavbarMenu data-testid="menu"><a href="#a">First</a><a href="#b">Second</a></div>
        }
      </nav>
      <div data-testid="inner-scroller" style="overflow:auto;height:30px"></div>
    </div>
    <button data-testid="outside">outside</button>
  `,
})
class Host {
  readonly open = signal(false);
  readonly lock = signal(true);
  readonly trap = signal(false);
  readonly showMenu = signal(true);
  readonly closeOnDesktop = signal(true);
}

const flush = async (fixture: {
  detectChanges: () => void;
  whenStable: () => Promise<unknown>;
}) => {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
};

describe('Navbar responsive and lifecycle contract', () => {
  afterEach(() => {
    document.body.style.overflow = '';
    vi.restoreAllMocks();
  });

  it('only references a menu that exists: aria-controls is absent without a menu', async () => {
    const { fixture } = await render(Host);
    const trigger = screen.getByRole('button', { name: 'Menu' });
    const menu = screen.getByTestId('menu');
    expect(trigger.getAttribute('aria-controls')).toBe(menu.id);

    fixture.componentInstance.showMenu.set(false);
    await flush(fixture);
    expect(trigger.hasAttribute('aria-controls')).toBe(false);

    fixture.componentInstance.showMenu.set(true);
    await flush(fixture);
    expect(trigger.getAttribute('aria-controls')).toBe(screen.getByTestId('menu').id);
  });

  it('is a disclosure button: no aria-haspopup, native button semantics, expanded state follows the menu', async () => {
    const { fixture } = await render(Host);
    TestBed.inject(ViewportService).setSize(500, 800);
    await flush(fixture);
    const trigger = screen.getByRole('button', { name: 'Menu' });
    // 0.28: the panel is a disclosure of plain links, not a role="menu" widget, so the trigger must not
    // announce a menu popup (and must not advertise a different popup type either).
    expect(trigger.hasAttribute('aria-haspopup')).toBe(false);
    expect(trigger.tagName).toBe('BUTTON');
    expect(trigger.hasAttribute('role')).toBe(false);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByTestId('menu').hasAttribute('role')).toBe(false);

    fireEvent.click(trigger);
    await flush(fixture);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.hasAttribute('aria-haspopup')).toBe(false);
    expect(trigger.getAttribute('aria-controls')).toBe(screen.getByTestId('menu').id);
  });

  it('a closed menu is display:none (not focusable) and aria-hidden', async () => {
    await render(Host);
    const menu = screen.getByTestId('menu');
    expect(menu.style.display).toBe('none');
    expect(menu.getAttribute('aria-hidden')).toBe('true');
  });

  it('closes on crossing to desktop, releases scroll lock and restores focus; repeated transitions are stable', async () => {
    const { fixture } = await render(Host);
    const viewport = TestBed.inject(ViewportService);
    viewport.setSize(500, 800);
    await flush(fixture);

    for (let round = 0; round < 3; round++) {
      const trigger = screen.getByRole('button', { name: 'Menu' });
      trigger.focus();
      fireEvent.click(trigger);
      await flush(fixture);
      expect(fixture.componentInstance.open()).toBe(true);
      expect(document.body.style.overflow).toBe('hidden');

      viewport.setSize(1200, 800);
      await flush(fixture);
      expect(fixture.componentInstance.open()).toBe(false);
      expect(document.body.style.overflow).toBe('');
      expect(document.activeElement).toBe(trigger);
      viewport.setSize(500, 800);
      await flush(fixture);
    }
  });

  it('closeMenuOnDesktop=false keeps an open menu across the breakpoint', async () => {
    const { fixture } = await render(Host);
    fixture.componentInstance.closeOnDesktop.set(false);
    const viewport = TestBed.inject(ViewportService);
    viewport.setSize(500, 800);
    await flush(fixture);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    await flush(fixture);
    viewport.setSize(1200, 800);
    await flush(fixture);
    expect(fixture.componentInstance.open()).toBe(true);
  });

  it('reports open/close through the model, with Escape, outside pointer and trigger', async () => {
    const { fixture } = await render(Host);
    TestBed.inject(ViewportService).setSize(500, 800);
    const trigger = screen.getByRole('button', { name: 'Menu' });
    const changes: boolean[] = [];
    fixture.componentInstance.open.set(false);

    for (const closer of ['escape', 'outside', 'trigger'] as const) {
      fireEvent.click(trigger);
      await flush(fixture);
      changes.push(fixture.componentInstance.open());
      if (closer === 'escape') fireEvent.keyDown(document, { key: 'Escape' });
      if (closer === 'outside') fireEvent.pointerDown(screen.getByTestId('outside'));
      if (closer === 'trigger') fireEvent.click(trigger);
      await flush(fixture);
      changes.push(fixture.componentInstance.open());
    }
    expect(changes).toEqual([true, false, true, false, true, false]);
  });

  it('controlled menuOpen from the parent opens, locks and closes', async () => {
    const { fixture } = await render(Host);
    TestBed.inject(ViewportService).setSize(500, 800);
    fixture.componentInstance.open.set(true);
    await flush(fixture);
    expect(screen.getByRole('button', { name: 'Menu' }).getAttribute('aria-expanded')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    fixture.componentInstance.open.set(false);
    await flush(fixture);
    expect(document.body.style.overflow).toBe('');
  });

  it('turning scrollLock off while open releases the lock', async () => {
    const { fixture } = await render(Host);
    TestBed.inject(ViewportService).setSize(500, 800);
    fixture.componentInstance.open.set(true);
    await flush(fixture);
    expect(document.body.style.overflow).toBe('hidden');
    fixture.componentInstance.lock.set(false);
    await flush(fixture);
    expect(document.body.style.overflow).toBe('');
  });

  it('removing the menu while open tears down lock and dismiss handling', async () => {
    const { fixture } = await render(Host);
    TestBed.inject(ViewportService).setSize(500, 800);
    fixture.componentInstance.open.set(true);
    await flush(fixture);
    fixture.componentInstance.showMenu.set(false);
    await flush(fixture);
    expect(document.body.style.overflow).toBe('');
  });

  it('destroying while open releases the scroll lock, listeners and animation frame', async () => {
    const { fixture } = await render(Host);
    TestBed.inject(ViewportService).setSize(500, 800);
    fixture.componentInstance.open.set(true);
    await flush(fixture);
    const remove = vi.spyOn(document, 'removeEventListener');
    fixture.destroy();
    expect(document.body.style.overflow).toBe('');
    expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function), true);
  });

  it('follows scrolling of the nested container the navbar lives in, ignores unrelated scrollers', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) =>
      window.setTimeout(() => cb(0), 0),
    );
    const { fixture } = await render(Host);
    const nav = screen.getByTestId('nav');
    const scroller = screen.getByTestId('scroller');
    const unrelated = screen.getByTestId('inner-scroller');

    unrelated.scrollTop = 200;
    fireEvent.scroll(unrelated);
    await new Promise((r) => setTimeout(r, 5));
    fixture.detectChanges();
    expect(nav.hasAttribute('data-qz-scrolled')).toBe(false);

    scroller.scrollTop = 100;
    fireEvent.scroll(scroller);
    await new Promise((r) => setTimeout(r, 5));
    fixture.detectChanges();
    expect(nav.hasAttribute('data-qz-scrolled')).toBe(true);
    expect(nav.getAttribute('data-qz-scroll-direction')).toBe('down');

    scroller.scrollTop = 40;
    fireEvent.scroll(scroller);
    await new Promise((r) => setTimeout(r, 5));
    fixture.detectChanges();
    expect(nav.getAttribute('data-qz-scroll-direction')).toBe('up');
    expect(nav.hasAttribute('data-qz-visible')).toBe(true);
  });

  it('an open menu stays visible under scroll-up reveal even while scrolling down', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) =>
      window.setTimeout(() => cb(0), 0),
    );
    const { fixture } = await render(Host);
    TestBed.inject(ViewportService).setSize(500, 800);
    const scroller = screen.getByTestId('scroller');
    fixture.componentInstance.open.set(true);
    await flush(fixture);
    scroller.scrollTop = 120;
    fireEvent.scroll(scroller);
    await new Promise((r) => setTimeout(r, 5));
    fixture.detectChanges();
    expect(screen.getByTestId('nav').hasAttribute('data-qz-visible')).toBe(true);
  });

  it('two navbars keep independent state', async () => {
    @Component({
      imports: [NavbarDirective, NavbarMenuDirective, NavbarTriggerDirective],
      changeDetection: ChangeDetectionStrategy.OnPush,
      template: `
        <nav qzNavbar id="n1">
          <button qzNavbarTrigger id="t1">1</button>
          <div qzNavbarMenu id="m1">a</div>
        </nav>
        <nav qzNavbar id="n2">
          <button qzNavbarTrigger id="t2">2</button>
          <div qzNavbarMenu id="m2">b</div>
        </nav>
      `,
    })
    class Two {}
    const { fixture } = await render(Two);
    TestBed.inject(ViewportService).setSize(500, 800);
    await flush(fixture);
    const t1 = document.getElementById('t1') as HTMLElement;
    const t2 = document.getElementById('t2') as HTMLElement;
    fireEvent.click(t1);
    await flush(fixture);
    expect(t1.getAttribute('aria-expanded')).toBe('true');
    expect(t2.getAttribute('aria-expanded')).toBe('false');
    expect(t1.getAttribute('aria-controls')).toBe(
      document.querySelector('#n1 [data-qz-navbar-menu]')?.id,
    );
    expect(t2.getAttribute('aria-controls')).toBe(
      document.querySelector('#n2 [data-qz-navbar-menu]')?.id,
    );
    expect(t1.getAttribute('aria-controls')).not.toBe(t2.getAttribute('aria-controls'));
  });

  it('with trapFocus, Tab at the last menu item wraps to the first', async () => {
    const { fixture } = await render(Host);
    TestBed.inject(ViewportService).setSize(500, 800);
    fixture.componentInstance.trap.set(true);
    fixture.componentInstance.open.set(true);
    await flush(fixture);
    const links = screen.getByTestId('menu').querySelectorAll('a');
    (links[1] as HTMLElement).focus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    links[1].dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(links[0]);
  });
});
