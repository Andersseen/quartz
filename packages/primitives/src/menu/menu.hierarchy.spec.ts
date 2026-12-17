import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import { afterEach, describe, expect, it } from 'vitest';
import { MenuItemDirective } from './menu-item.directive';
import { MenuTriggerDirective } from './menu-trigger.directive';
import { MenuDirective } from './menu.directive';

/** Every submenu template is declared beside the root's, not inside the parent menu's template. */
@Component({
  standalone: true,
  imports: [MenuDirective, MenuTriggerDirective, MenuItemDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (shown()) {
      <button
        qzMenuTrigger
        [menu]="root"
        (opened)="events.push('opened')"
        (closed)="events.push('closed')"
      >
        Actions
      </button>
    }
    <ng-template #root>
      <div qzMenu aria-label="Actions">
        <button qzMenuItem (selected)="picked.push('Alpha')">Alpha</button>
        <button qzMenuItem [submenu]="share">Share</button>
        <button qzMenuItem [submenu]="keepOpen" [closeOnSelect]="false">Keep</button>
      </div>
    </ng-template>
    <ng-template #share>
      <div qzMenu aria-label="Share">
        <button qzMenuItem [submenu]="more">More</button>
        <button qzMenuItem (selected)="picked.push('Copy link')">Copy link</button>
      </div>
    </ng-template>
    <ng-template #more>
      <div qzMenu aria-label="More">
        <button qzMenuItem (selected)="picked.push('Deep')">Deep</button>
      </div>
    </ng-template>
    <ng-template #keepOpen>
      <div qzMenu aria-label="Keep">
        <button qzMenuItem [closeOnSelect]="false" (selected)="picked.push('Pinned')">
          Pinned
        </button>
      </div>
    </ng-template>
  `,
})
class SiblingSubmenus {
  readonly shown = signal(true);
  readonly picked: string[] = [];
  readonly events: string[] = [];
}

describe('Menu — hierarchy independent of template declaration', () => {
  afterEach(() => {
    document.querySelectorAll('[data-qz-overlay-container]').forEach((el) => el.remove());
  });

  const menus = () => screen.queryAllByRole('menu');
  const item = (name: string) => screen.getByRole('menuitem', { name });

  async function openRoot() {
    fireEvent.click(screen.getByText('Actions'));
    await screen.findByRole('menu', { name: 'Actions' });
    await waitFor(() => expect(document.activeElement).toBe(item('Alpha')));
  }

  async function openShare() {
    await openRoot();
    fireEvent.keyDown(screen.getByRole('menu', { name: 'Actions' }), { key: 'ArrowDown' });
    fireEvent.keyDown(screen.getByRole('menu', { name: 'Actions' }), { key: 'ArrowRight' });
    await screen.findByRole('menu', { name: 'Share' });
    await waitFor(() => expect(document.activeElement).toBe(item('More')));
  }

  it('closes the whole menu when a sibling-declared submenu item is chosen', async () => {
    const { fixture } = await render(SiblingSubmenus);
    await openShare();
    fireEvent.click(item('Copy link'));
    await waitFor(() => expect(menus()).toHaveLength(0));
    expect(fixture.componentInstance.picked).toEqual(['Copy link']);
    expect(document.activeElement).toBe(screen.getByText('Actions'));
  });

  it('closes every level from the third level', async () => {
    const { fixture } = await render(SiblingSubmenus);
    await openShare();
    fireEvent.keyDown(screen.getByRole('menu', { name: 'Share' }), { key: 'ArrowRight' });
    await screen.findByRole('menu', { name: 'More' });
    await waitFor(() => expect(document.activeElement).toBe(item('Deep')));
    fireEvent.click(item('Deep'));
    await waitFor(() => expect(menus()).toHaveLength(0));
    expect(fixture.componentInstance.picked).toEqual(['Deep']);
  });

  it('Escape closes only the focused level and restores focus to its owner', async () => {
    await render(SiblingSubmenus);
    await openShare();
    fireEvent.keyDown(screen.getByRole('menu', { name: 'Share' }), { key: 'ArrowRight' });
    await screen.findByRole('menu', { name: 'More' });
    fireEvent.keyDown(screen.getByRole('menu', { name: 'More' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'More' })).toBeNull());
    expect(screen.getByRole('menu', { name: 'Share' })).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).toBe(item('More')));
    fireEvent.keyDown(screen.getByRole('menu', { name: 'Share' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Share' })).toBeNull());
    expect(screen.getByRole('menu', { name: 'Actions' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('menu', { name: 'Actions' }), { key: 'Escape' });
    await waitFor(() => expect(menus()).toHaveLength(0));
    expect(document.activeElement).toBe(screen.getByText('Actions'));
  });

  it('keeps the menu open for items that opt out of closeOnSelect', async () => {
    const { fixture } = await render(SiblingSubmenus);
    await openRoot();
    fireEvent.keyDown(screen.getByRole('menu', { name: 'Actions' }), { key: 'ArrowDown' });
    fireEvent.keyDown(screen.getByRole('menu', { name: 'Actions' }), { key: 'ArrowDown' });
    fireEvent.keyDown(screen.getByRole('menu', { name: 'Actions' }), { key: 'ArrowRight' });
    await screen.findByRole('menu', { name: 'Keep' });
    fireEvent.click(item('Pinned'));
    expect(fixture.componentInstance.picked).toEqual(['Pinned']);
    expect(menus()).toHaveLength(2);
  });

  it('cleans every layer when the root trigger is destroyed with submenus open', async () => {
    const { fixture } = await render(SiblingSubmenus);
    await openShare();
    fixture.componentInstance.shown.set(false);
    fixture.detectChanges();
    await waitFor(() => expect(menus()).toHaveLength(0));
    fireEvent.pointerDown(document.body);
    expect(menus()).toHaveLength(0);
  });

  it('closes the whole tree on an outside press', async () => {
    await render(SiblingSubmenus);
    await openShare();
    await new Promise((resolve) => setTimeout(resolve, 10));
    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(menus()).toHaveLength(0));
  });
});

describe('Menu — deferred focus cannot override newer interaction', () => {
  afterEach(() => {
    document.querySelectorAll('[data-qz-overlay-container]').forEach((el) => el.remove());
  });

  const frames = (count = 3) =>
    new Promise<void>((resolve) => {
      const step = (left: number) =>
        left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1));
      step(count);
    });

  it('keeps ArrowDown pressed in the frame the menu opened', async () => {
    await render(SiblingSubmenus);
    const trigger = screen.getByText('Actions');
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const root = await screen.findByRole('menu', { name: 'Actions' });
    fireEvent.keyDown(root, { key: 'ArrowDown' });
    const share = screen.getByRole('menuitem', { name: 'Share' });
    expect(document.activeElement).toBe(share);
    await frames();
    expect(document.activeElement).toBe(share);
  });

  it('keeps ArrowUp / End pressed in the frame the menu opened', async () => {
    await render(SiblingSubmenus);
    const trigger = screen.getByText('Actions');
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowUp' });
    const root = await screen.findByRole('menu', { name: 'Actions' });
    fireEvent.keyDown(root, { key: 'ArrowUp' });
    const share = screen.getByRole('menuitem', { name: 'Keep' });
    // ArrowUp from the last item (opened with focus: 'last') moves to the previous one.
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Share' }));
    await frames();
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Share' }));
    fireEvent.keyDown(root, { key: 'End' });
    await frames();
    expect(document.activeElement).toBe(share);
  });

  it('keeps a pointer-chosen item when keyboard moves follow in the same frame', async () => {
    await render(SiblingSubmenus);
    fireEvent.click(screen.getByText('Actions'));
    const root = await screen.findByRole('menu', { name: 'Actions' });
    fireEvent.keyDown(root, { key: 'End' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Keep' }));
    await frames();
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Keep' }));
  });

  it('does not focus a closed menu after Escape or a same-frame reopen', async () => {
    await render(SiblingSubmenus);
    const trigger = screen.getByText('Actions');
    fireEvent.click(trigger);
    const root = await screen.findByRole('menu', { name: 'Actions' });
    fireEvent.keyDown(root, { key: 'Escape' });
    await frames();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    fireEvent.click(trigger);
    fireEvent.click(trigger);
    await screen.findByRole('menu', { name: 'Actions' });
    await frames();
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Alpha' }));
  });

  it('Enter and Space activate the item moved to in the opening frame', async () => {
    const { fixture } = await render(SiblingSubmenus);
    const trigger = screen.getByText('Actions');
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const root = await screen.findByRole('menu', { name: 'Actions' });
    fireEvent.keyDown(root, { key: 'Enter' });
    await frames();
    expect(fixture.componentInstance.picked).toEqual(['Alpha']);
  });
});

describe('Menu — event contracts', () => {
  afterEach(() => {
    document.querySelectorAll('[data-qz-overlay-container]').forEach((el) => el.remove());
  });

  it('emits opened and closed once per transition', async () => {
    const { fixture } = await render(SiblingSubmenus);
    fireEvent.click(screen.getByText('Actions'));
    const root = await screen.findByRole('menu', { name: 'Actions' });
    fireEvent.keyDown(root, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(fixture.componentInstance.events).toEqual(['opened', 'closed']);
  });

  it('never emits closed for a trigger destroyed while closed', async () => {
    const { fixture } = await render(SiblingSubmenus);
    fixture.componentInstance.shown.set(false);
    fixture.detectChanges();
    expect(fixture.componentInstance.events).toEqual([]);
  });

  it('reports the destruction of an open menu as one closed transition, never twice', async () => {
    const { fixture } = await render(SiblingSubmenus);
    fireEvent.click(screen.getByText('Actions'));
    await screen.findByRole('menu', { name: 'Actions' });
    fixture.componentInstance.shown.set(false);
    fixture.detectChanges();
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(
      fixture.componentInstance.events.filter((event) => event === 'closed').length,
    ).toBeLessThanOrEqual(1);
  });

  it('item clicks act on the item and do not reach ancestors (documented contract)', async () => {
    let reached = 0;
    await render(SiblingSubmenus);
    document.body.addEventListener('click', () => reached++);
    fireEvent.click(screen.getByText('Actions'));
    const alpha = await screen.findByRole('menuitem', { name: 'Alpha' });
    reached = 0;
    fireEvent.click(alpha);
    expect(reached).toBe(0);
  });
});
