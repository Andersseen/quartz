import { ChangeDetectionStrategy, Component, ViewEncapsulation, signal } from '@angular/core';
import {
  NavbarDirective,
  NavbarMenuDirective,
  NavbarTriggerDirective,
  NavigationMenuContentDirective,
  NavigationMenuDirective,
  NavigationMenuItemDirective,
  NavigationMenuLinkDirective,
  NavigationMenuListDirective,
  NavigationMenuTriggerDirective,
  PopoverDirective,
  PopoverTriggerDirective,
} from '@quartz-headless/primitives';

/**
 * Recipe: a responsive application shell. Desktop: inline NavigationMenu with a flyout and an
 * account Popover. Mobile: the same destinations in the Navbar disclosure. Which one is visible is
 * YOUR CSS (the media queries below); Quartz reports the breakpoint in `data-qz-responsive` and owns
 * the open state, dismissal and focus return.
 */
@Component({
  selector: 'app-shell',
  imports: [
    NavbarDirective,
    NavbarMenuDirective,
    NavbarTriggerDirective,
    NavigationMenuDirective,
    NavigationMenuListDirective,
    NavigationMenuItemDirective,
    NavigationMenuTriggerDirective,
    NavigationMenuContentDirective,
    NavigationMenuLinkDirective,
    PopoverDirective,
    PopoverTriggerDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <nav qzNavbar class="shell-bar" aria-label="Main" [breakpoint]="768" [(menuOpen)]="menuOpen">
        <a href="#home" class="shell-brand">Acme</a>

        <div qzNavigationMenu class="shell-desktop" aria-label="Sections" [(value)]="section">
          <ul qzNavigationMenuList class="shell-links">
            <li qzNavigationMenuItem="products">
              <button qzNavigationMenuTrigger>Products</button>
              <ng-template qzNavigationMenuContent>
                <div class="shell-flyout">
                  <a qzNavigationMenuLink href="#analytics">Analytics</a>
                  <a qzNavigationMenuLink href="#billing">Billing</a>
                </div>
              </ng-template>
            </li>
            <li qzNavigationMenuItem="docs">
              <a qzNavigationMenuLink href="#docs">Docs</a>
            </li>
          </ul>
        </div>

        <button
          type="button"
          class="shell-desktop"
          qzPopoverTrigger
          [popover]="account"
          placement="bottom-end"
        >
          Account
        </button>

        <button type="button" class="shell-mobile" qzNavbarTrigger>Menu</button>
        <div qzNavbarMenu class="shell-menu">
          <a href="#analytics">Analytics</a>
          <a href="#billing">Billing</a>
          <a href="#docs">Docs</a>
          <a href="#account">Account</a>
        </div>
      </nav>
    </header>
    <main id="main">
      <h1>Dashboard</h1>
    </main>

    <ng-template #account>
      <div qzPopover class="shell-popover">
        <p>Signed in as Ada</p>
        <a href="#settings">Settings</a>
        <button type="button">Sign out</button>
      </div>
    </ng-template>
  `,
  // Consumer-owned responsive styling. Quartz hides a CLOSED Navbar menu at every width; showing the
  // desktop links and hiding the trigger is the application's job.
  encapsulation: ViewEncapsulation.None,
  styles: `
    .shell-bar {
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 0.5rem 1rem;
    }
    .shell-links {
      display: flex;
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .shell-flyout,
    .shell-popover {
      display: grid;
      gap: 0.5rem;
      padding: 0.75rem;
      border: 1px solid #ccc;
      background: #fff;
    }
    .shell-menu {
      display: grid;
      gap: 0.5rem;
    }
    @media (max-width: 767.98px) {
      .shell-desktop {
        display: none;
      }
    }
    @media (min-width: 768px) {
      .shell-mobile {
        display: none;
      }
    }
  `,
})
export class AppShell {
  readonly menuOpen = signal(false);
  readonly section = signal(''); // '' = no flyout open
}
