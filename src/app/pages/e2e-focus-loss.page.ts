import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  PLATFORM_ID,
  TemplateRef,
  ViewContainerRef,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import {
  DialogService,
  DrawerService,
  MenuDirective,
  MenuItemDirective,
  MenuTriggerDirective,
  PopoverTriggerDirective,
  TreeComponent,
  type TreeNode,
} from '@quartz-headless/primitives';

const TREE: TreeNode[] = [
  {
    id: 'fruit',
    label: 'Fruit',
    expanded: true,
    children: [
      { id: 'apple', label: 'Apple' },
      { id: 'pear', label: 'Pear' },
      { id: 'plum', label: 'Plum' },
    ],
  },
  { id: 'bread', label: 'Bread' },
];

/** Browser-contract fixture: the focused element is removed while its surface stays open. */
@Component({
  selector: 'app-e2e-focus-loss',
  imports: [
    MenuDirective,
    MenuItemDirective,
    MenuTriggerDirective,
    PopoverTriggerDirective,
    TreeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Behaviour fixture: rendered on the client only.
  host: { ngSkipHydration: 'true' },
  template: `
    <main [attr.data-ready]="ready ? '' : null" style="padding: 24px; min-height: 2000px">
      <h1>Focus when its element disappears</h1>
      <button id="open-wizard" type="button" (click)="open(wizard)">Open wizard</button>
      <button id="open-drawer" type="button" (click)="openDrawer(wizard)">Open drawer</button>
      <button id="open-list" type="button" (click)="open(list)">Open list</button>
      <button id="open-popover" type="button" qzPopoverTrigger [popover]="popoverTpl">
        Open popover
      </button>
      <button id="open-menu" type="button" qzMenuTrigger [menu]="menuTpl">Open menu</button>

      <qz-tree id="tree" [nodes]="tree()" (keydown)="onTreeKey($event)" />
      <button id="unrelated" type="button">Unrelated</button>
    </main>

    <ng-template #wizard let-ref>
      <h2 id="wizard-title">Wizard</h2>
      <p id="empty-area">Step {{ step() }}</p>
      @switch (step()) {
        @case (1) {
          <button id="next" type="button" (click)="step.set(2)">Next</button>
          <button id="next-own" type="button" (click)="nextWithOwnFocus()">Next, own focus</button>
          <button id="next-text" type="button" (click)="step.set(3)">Next, text only</button>
          <button id="next-later" type="button" (click)="later()">Next, later</button>
        }
        @case (2) {
          <input id="name" aria-label="Name" />
          <input id="email" aria-label="Email" />
        }
        @case (3) {
          <p>Done</p>
        }
      }
    </ng-template>

    <ng-template #popoverTpl>
      <div role="dialog" aria-label="Popover">
        @if (step() === 1) {
          <button id="popover-next" type="button" (click)="step.set(2)">Next</button>
        } @else {
          <input id="popover-name" aria-label="Name" />
        }
      </div>
    </ng-template>

    <ng-template #menuTpl>
      <div qzMenu aria-label="Fruit">
        @for (item of items(); track item) {
          <button type="button" qzMenuItem [closeOnSelect]="false" (selected)="remove(item)">
            {{ item }}
          </button>
        }
      </div>
    </ng-template>

    <ng-template #list>
      <h2 id="list-title">List</h2>
      <button id="list-first" type="button">First of the list</button>
      @for (item of items(); track item) {
        <div>
          <button type="button" [id]="'delete-' + item" (click)="ask(item, confirm)">
            Delete {{ item }}
          </button>
          <button type="button" [id]="'actions-' + item" qzMenuTrigger [menu]="rowMenu">
            Actions {{ item }}
          </button>
          <ng-template #rowMenu>
            <div qzMenu aria-label="Actions">
              <button type="button" qzMenuItem (selected)="remove(item)">Remove {{ item }}</button>
            </div>
          </ng-template>
        </div>
      }
    </ng-template>

    <ng-template #confirm let-ref>
      <h2 id="confirm-title">Confirm</h2>
      <button id="confirm-yes" type="button" (click)="remove(asked()); ref.close()">Yes</button>
      <button id="confirm-behind" type="button" (click)="remove(asked())">Remove behind</button>
      <button id="confirm-close" type="button" (click)="ref.close()">Close</button>
    </ng-template>
  `,
})
export default class E2eFocusLossPage {
  readonly #dialogs = inject(DialogService);
  readonly #drawers = inject(DrawerService);
  readonly #view = inject(ViewContainerRef);
  readonly #injector = inject(Injector);
  readonly #document = inject(DOCUMENT);
  protected readonly ready = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly step = signal(1);
  protected readonly items = signal(['Apple', 'Pear', 'Plum']);
  protected readonly asked = signal('');
  protected readonly tree = signal(TREE);

  protected open(template: TemplateRef<unknown>): void {
    this.#dialogs.open(template, this.#view, { ariaLabel: 'Dialog' });
  }

  protected openDrawer(template: TemplateRef<unknown>): void {
    this.#drawers.open(template, this.#view, { ariaLabel: 'Drawer' });
  }

  protected nextWithOwnFocus(): void {
    this.step.set(2);
    afterNextRender(() => this.#document.getElementById('email')?.focus(), {
      injector: this.#injector,
    });
  }

  protected later(): void {
    setTimeout(() => this.step.set(2), 300);
  }

  protected ask(item: string, template: TemplateRef<unknown>): void {
    this.asked.set(item);
    this.open(template);
  }

  protected remove(item: string): void {
    this.items.update((items) => items.filter((current) => current !== item));
  }

  /** Delete removes the focused node, as a file tree does. */
  protected onTreeKey(event: KeyboardEvent): void {
    if (event.key !== 'Delete') return;
    const label = this.#document.activeElement
      ?.querySelector(':scope > .qz-tree-node__label')
      ?.textContent?.trim();
    const without = (nodes: TreeNode[]): TreeNode[] =>
      nodes
        .filter((node) => node.label !== label)
        .map((node) => (node.children ? { ...node, children: without(node.children) } : node));
    this.tree.update(without);
  }
}
