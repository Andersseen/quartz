import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  ViewEncapsulation,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  PopoverDirective,
  PopoverTriggerDirective,
  TabDirective,
  TabListDirective,
  TabPanelDirective,
  TabsDirective,
} from '@quartz-headless/primitives';

interface Item {
  readonly sku: string;
  readonly name: string;
  readonly stock: number;
}

/** Consumer-owned data. On a real server this would come from your API, rendered once on the server. */
@Injectable({ providedIn: 'root' })
export class InventoryStore {
  readonly items = signal<readonly Item[]>([
    { sku: 'A-1', name: 'Anchor bolt', stock: 120 },
    { sku: 'B-7', name: 'Bracket', stock: 0 },
    { sku: 'C-3', name: 'Clamp', stock: 14 },
  ]);
}

/**
 * Recipe: server-rendered, hydrated, zoneless. Everything here renders on the server (no browser API
 * at construction), hydrates without re-creating the DOM, and becomes interactive after hydration.
 * The Popover's overlay is created only in the browser, on demand, and removed when this route is
 * destroyed.
 */
@Component({
  selector: 'app-inventory-panel',
  imports: [
    TabsDirective,
    TabListDirective,
    TabDirective,
    TabPanelDirective,
    PopoverDirective,
    PopoverTriggerDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="inventory-title">Inventory</h2>
    <div qzTabs [(value)]="tab">
      <div qzTabList aria-labelledby="inventory-title">
        <button qzTab="all">All ({{ store.items().length }})</button>
        <button qzTab="out">Out of stock ({{ outOfStock().length }})</button>
      </div>
      <section qzTabPanel="all">
        <ul>
          @for (item of store.items(); track item.sku) {
            <li>{{ item.name }}: {{ item.stock }}</li>
          }
        </ul>
      </section>
      <section qzTabPanel="out">
        <ul>
          @for (item of outOfStock(); track item.sku) {
            <li>{{ item.name }}</li>
          }
        </ul>
      </section>
    </div>

    <!-- Your own ids are stable on every version: use them where a test or a link depends on one. -->
    <button type="button" id="restock-help" qzPopoverTrigger [popover]="help">
      How restocking works
    </button>
    <ng-template #help>
      <div qzPopover class="inventory-popover">
        <p>Orders placed before noon ship the same day.</p>
      </div>
    </ng-template>
  `,
  encapsulation: ViewEncapsulation.None,
  styles: `
    .inventory-popover {
      padding: 0.75rem;
      border: 1px solid #ccc;
      background: #fff;
    }
  `,
})
export class InventoryPanel {
  protected readonly store = inject(InventoryStore);
  readonly tab = signal<string | null>('all');
  readonly outOfStock = computed(() => this.store.items().filter((item) => item.stock === 0));
}
