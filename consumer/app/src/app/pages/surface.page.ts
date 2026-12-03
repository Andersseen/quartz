import {
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { startWith } from 'rxjs';
import {
  DraggableDirective,
  DropZoneDirective,
  VirtualScrollDirective,
  type QzDropInfo,
} from '@quartz-headless/core';
import {
  NavbarDirective,
  NavbarMenuDirective,
  NavbarTriggerDirective,
  StepDirective,
  StepPanelDirective,
  StepTriggerDirective,
  StepperDirective,
  StepperNextDirective,
  StepperPreviousDirective,
  TreeComponent,
  type TreeNode,
} from '@quartz-headless/primitives';

interface Row {
  id: number;
  label: string;
}

interface Task {
  id: string;
  title: string;
}

type ListName = 'todo' | 'done';

/**
 * Additional public surface (0.27): Virtual Scroll, native Drag & Drop with accessible
 * alternatives, Tree, Navbar and Stepper. These families are NOT Volt-required rows; this page
 * is verified by `consumer/e2e/surface.spec.ts` and is deliberately absent from the Volt
 * evidence map.
 */
@Component({
  selector: 'app-surface-page',
  host: { '(document:keydown.f9)': 'finishLazyLoad()' },
  imports: [
    DraggableDirective,
    DropZoneDirective,
    NavbarDirective,
    NavbarMenuDirective,
    NavbarTriggerDirective,
    ReactiveFormsModule,
    StepDirective,
    StepPanelDirective,
    StepTriggerDirective,
    StepperDirective,
    StepperNextDirective,
    StepperPreviousDirective,
    TreeComponent,
    VirtualScrollDirective,
  ],
  styles: `
    .vs {
      overflow: auto;
      position: relative;
      border: 1px solid #595959;
    }
    .vs-content {
      position: relative;
    }
    .vs-row {
      position: absolute;
      left: 0;
      right: 0;
      height: 40px;
      box-sizing: border-box;
      padding: 0.5rem;
      border-bottom: 1px solid #d0d0d0;
    }
    .dnd {
      display: flex;
      gap: 1rem;
    }
    .dnd ul {
      min-width: 16rem;
      min-height: 4rem;
      margin: 0;
      padding: 0.5rem;
      list-style: none;
      border: 1px dashed #595959;
    }
    .dnd ul[data-qz-drag-over] {
      background: #eef;
    }
    .dnd li {
      display: flex;
      gap: 0.25rem;
      align-items: center;
      padding: 0.25rem;
    }
    .dnd li[data-qz-dragging] {
      opacity: 0.5;
    }
    .grip {
      cursor: grab;
      padding: 0 0.5rem;
    }
    .nb {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
      background: #fff;
      border-bottom: 1px solid #595959;
      padding: 0.5rem;
    }
    .nb-desktop {
      display: none;
      gap: 0.75rem;
    }
    [qzNavbarMenu] {
      flex-basis: 100%;
    }
    @media (min-width: 768px) {
      .nb-desktop {
        display: flex;
      }
      .nb-trigger {
        display: none;
      }
    }
    .stepper-steps {
      display: flex;
      gap: 0.5rem;
      margin-bottom: 0.5rem;
    }
    [qzStepTrigger][data-qz-active] {
      font-weight: 700;
    }
  `,
  template: `
    <h1>Surface</h1>

    <section aria-labelledby="vs-h">
      <h2 id="vs-h">Virtual scroll</h2>
      <p>
        Rendered rows:
        <output data-testid="vs-rendered">{{ vsRendered() }}</output>
        of
        <output data-testid="vs-count">{{ rows().length }}</output
        >; first rendered index <output data-testid="vs-start">{{ vsStart() }}</output
        >; content height <output data-testid="vs-height">{{ vsHeight() }}</output>
      </p>
      <p>
        <button type="button" (click)="scrollTo(5000)">Scroll to 5000</button>
        <button type="button" (click)="scrollToBottom()">Scroll to bottom</button>
        <button type="button" (click)="shrink()">Shrink to 12 rows</button>
        <button type="button" (click)="replace()">Replace items</button>
        <button type="button" (click)="toggleTall()">Resize viewport</button>
        <button type="button" (click)="toggleVsHidden()">Toggle hidden</button>
        <button type="button" (click)="toggleVs()">Mount / unmount</button>
      </p>
      @if (vsMounted()) {
        <div
          class="vs"
          qzVirtualScroll
          #vs="qzVirtualScroll"
          role="region"
          aria-label="Virtual rows"
          tabindex="0"
          data-testid="vs-viewport"
          [items]="rows()"
          [itemSize]="40"
          [buffer]="3"
          [style.height.px]="vsTall() ? 320 : 160"
          [style.display]="vsHidden() ? 'none' : null"
        >
          <div class="vs-content" [style.height.px]="vs.contentHeight()">
            @for (row of vs.visibleItems(); track row.index) {
              <div class="vs-row" data-testid="vs-row" [style.top.px]="row.offset">
                {{ row.item.label }}
              </div>
            }
          </div>
        </div>
      }
    </section>

    <section aria-labelledby="dnd-h">
      <h2 id="dnd-h">Drag and drop with accessible alternatives</h2>
      <p>
        Pointer users drag the grip. Everyone can use the buttons: both call the same
        <code>move()</code> operation.
      </p>
      <div class="dnd">
        @for (list of lists; track list) {
          <div>
            <h3 [id]="'dnd-' + list + '-h'">{{ list === 'todo' ? 'To do' : 'Done' }}</h3>
            <ul
              qzDropZone
              qzDropZoneSortable
              qzDropZoneOrientation="vertical"
              [qzDropZoneAccept]="['task']"
              [attr.aria-labelledby]="'dnd-' + list + '-h'"
              [attr.data-testid]="'dnd-' + list"
              (qzDrop)="onDrop(list, $event)"
            >
              @for (task of tasks()[list]; track task.id; let i = $index; let n = $count) {
                <li
                  qzDraggable
                  qzDraggableType="task"
                  qzDraggableHandle=".grip"
                  [qzDraggableData]="task"
                  [attr.data-task]="task.id"
                >
                  <span class="grip" aria-hidden="true" [attr.data-testid]="'grip-' + task.id"
                    >⠿</span
                  >
                  <span>{{ task.title }}</span>
                  <button
                    type="button"
                    data-action="up"
                    [disabled]="i === 0"
                    [attr.aria-label]="'Move ' + task.title + ' up'"
                    (click)="move(task.id, list, i - 1, 'up')"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    data-action="down"
                    [disabled]="i === n - 1"
                    [attr.aria-label]="'Move ' + task.title + ' down'"
                    (click)="move(task.id, list, i + 1, 'down')"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    data-action="transfer"
                    [attr.aria-label]="
                      'Move ' + task.title + ' to ' + (list === 'todo' ? 'Done' : 'To do')
                    "
                    (click)="move(task.id, list === 'todo' ? 'done' : 'todo', 0, 'transfer')"
                  >
                    {{ list === 'todo' ? '→' : '←' }}
                  </button>
                </li>
              }
            </ul>
          </div>
        }
      </div>
      <p role="status" aria-live="polite" data-testid="dnd-status">{{ dndStatus() }}</p>
    </section>

    <section aria-labelledby="tree-h">
      <h2 id="tree-h">Tree</h2>
      <p>
        Loads: <output data-testid="tree-lazy-calls">{{ lazyCalls() }}</output> lazy,
        <output data-testid="tree-flaky-calls">{{ flakyCalls() }}</output> flaky. Actions:
        <output data-testid="tree-actions">{{ treeActions() }}</output>
      </p>
      <qz-tree [nodes]="treeNodes" [loadChildren]="loadChildren" aria-label="Project">
        <ng-template let-node let-loading="loading" let-error="error" let-retry="retry">
          <span>{{ node.label }}</span>
          @if (loading()) {
            <span> (loading)</span>
          }
          @if (error()) {
            <button type="button" (click)="retry()">Retry {{ node.label }}</button>
          }
          <button type="button" (click)="treeAction(node.id)">Action {{ node.label }}</button>
        </ng-template>
      </qz-tree>
    </section>

    <section aria-labelledby="nb-h">
      <h2 id="nb-h">Navbar</h2>
      <p>
        Responsive state: <output data-testid="nb-state">{{ navState() }}</output>
      </p>
      <nav
        class="nb"
        qzNavbar
        aria-label="Surface navigation"
        data-testid="navbar"
        [(menuOpen)]="menuOpen"
        [breakpoint]="768"
        [scrollLock]="false"
      >
        <a href="/surface">Brand</a>
        <div class="nb-desktop"><a href="/forms">Forms</a><a href="/overlays">Overlays</a></div>
        <button type="button" class="nb-trigger" qzNavbarTrigger data-testid="nb-trigger">
          Menu
        </button>
        <div qzNavbarMenu data-testid="nb-menu">
          <a href="/forms">Forms (menu)</a>
          <a href="/overlays">Overlays (menu)</a>
        </div>
      </nav>
    </section>

    <section aria-labelledby="stepper-h">
      <h2 id="stepper-h">Linear stepper with Angular Forms validation</h2>
      <p>
        Active step: <output data-testid="stepper-value">{{ step() }}</output>
      </p>
      <div qzStepper linear [(value)]="step" data-testid="stepper">
        <div class="stepper-steps">
          <div qzStep="account" [qzStepCompleted]="accountValid()">
            <button type="button" qzStepTrigger>Account</button>
          </div>
          @if (withExtra()) {
            <div qzStep="extra" [qzStepCompleted]="extraDone()">
              <button type="button" qzStepTrigger>Extra</button>
            </div>
          }
          <div qzStep="review" [qzStepCompleted]="false">
            <button type="button" qzStepTrigger>Review</button>
          </div>
        </div>
        <section qzStepPanel="account" [formGroup]="account">
          <label>Name <input formControlName="name" data-testid="step-name" /></label>
          <label
            >Email <input formControlName="email" type="email" data-testid="step-email"
          /></label>
        </section>
        @if (withExtra()) {
          <section qzStepPanel="extra">
            <label
              ><input
                type="checkbox"
                data-testid="step-extra-done"
                [checked]="extraDone()"
                (change)="extraDone.set(!extraDone())"
              />
              Extra done</label
            >
          </section>
        }
        <section qzStepPanel="review">Ready to submit.</section>
        <button type="button" qzStepperPrevious>Previous</button>
        <button type="button" qzStepperNext>Next</button>
      </div>
      <p>
        <button type="button" (click)="withExtra.set(!withExtra())" data-testid="step-toggle-extra">
          Toggle extra step
        </button>
      </p>
    </section>
  `,
})
export class SurfacePage {
  private readonly injector = inject(Injector);

  // ── Virtual scroll ──────────────────────────────────────────────────────────
  readonly rows = signal<Row[]>(this.makeRows(10_000, 'Row'));
  readonly vsMounted = signal(true);
  readonly vsHidden = signal(false);
  readonly vsTall = signal(false);
  private readonly vs = viewChild(VirtualScrollDirective<Row>);
  readonly vsRendered = computed(() => this.vs()?.visibleItems().length ?? 0);
  readonly vsStart = computed(() => this.vs()?.startIndex() ?? 0);
  readonly vsHeight = computed(() => this.vs()?.contentHeight() ?? 0);

  private makeRows(count: number, prefix: string): Row[] {
    return Array.from({ length: count }, (_, id) => ({ id, label: `${prefix} ${id}` }));
  }

  scrollTo(index: number): void {
    this.vs()?.scrollToIndex(index, 'auto');
  }

  scrollToBottom(): void {
    this.vs()?.scrollToOffset(Number.MAX_SAFE_INTEGER, 'auto');
  }

  shrink(): void {
    this.rows.set(this.makeRows(12, 'Row'));
  }

  replace(): void {
    this.rows.set(this.makeRows(10_000, 'Replaced'));
  }

  toggleTall(): void {
    this.vsTall.update((v) => !v);
  }

  toggleVsHidden(): void {
    this.vsHidden.update((v) => !v);
  }

  toggleVs(): void {
    this.vsMounted.update((v) => !v);
  }

  // ── Drag and drop ───────────────────────────────────────────────────────────
  readonly lists: ListName[] = ['todo', 'done'];
  readonly tasks = signal<Record<ListName, Task[]>>({
    todo: [
      { id: 't1', title: 'Write docs' },
      { id: 't2', title: 'Ship fix' },
      { id: 't3', title: 'Review PR' },
    ],
    done: [{ id: 't4', title: 'Plan sprint' }],
  });
  readonly dndStatus = signal('');

  /** The single consumer-owned operation behind pointer dragging AND the buttons. */
  move(id: string, to: ListName, index: number, via: 'drag' | 'up' | 'down' | 'transfer'): void {
    const current = this.tasks();
    const from = this.lists.find((list) => current[list].some((t) => t.id === id));
    if (!from) return;
    const task = current[from].find((t) => t.id === id)!;
    const source = current[from].filter((t) => t.id !== id);
    const target = from === to ? source : current[to].slice();
    const at = Math.max(0, Math.min(index, target.length));
    target.splice(at, 0, task);
    this.tasks.set({ ...current, [from]: source, [to]: target } as Record<ListName, Task[]>);
    this.dndStatus.set(
      `Moved "${task.title}" to ${to === 'todo' ? 'To do' : 'Done'}, position ${at + 1} of ${target.length}.`,
    );
    // Keep focus on the control the user just used (it was re-rendered in a new place).
    if (via !== 'drag') {
      afterNextRender(
        () => {
          const selector = `[data-task="${id}"] [data-action="${via}"]`;
          const control = document.querySelector<HTMLElement>(selector);
          const fallback = document.querySelector<HTMLElement>(
            `[data-task="${id}"] button:not(:disabled)`,
          );
          (control && !(control as HTMLButtonElement).disabled ? control : fallback)?.focus();
        },
        { injector: this.injector },
      );
    }
  }

  onDrop(list: ListName, info: QzDropInfo): void {
    const task = info.data as Task | null;
    if (!task) return;
    const current = this.tasks();
    const from = this.lists.find((l) => current[l].some((t) => t.id === task.id));
    let index = info.index ?? current[list].length;
    if (from === list) {
      const fromIndex = current[list].findIndex((t) => t.id === task.id);
      if (fromIndex < index) index -= 1;
    }
    this.move(task.id, list, index, 'drag');
  }

  // ── Tree ────────────────────────────────────────────────────────────────────
  readonly lazyCalls = signal(0);
  finishLazyLoad: () => void = () => undefined;
  readonly flakyCalls = signal(0);
  readonly treeActions = signal('');
  readonly treeNodes: TreeNode[] = [
    {
      id: 'src',
      label: 'src',
      expanded: true,
      children: [
        {
          id: 'app',
          label: 'app',
          expanded: true,
          children: [{ id: 'main', label: 'main.ts' }],
        },
        { id: 'readme', label: 'README' },
      ],
    },
    { id: 'lazy', label: 'lazy', hasChildren: true },
    { id: 'flaky', label: 'flaky', hasChildren: true },
    { id: 'off', label: 'archive', disabled: true },
  ];

  readonly loadChildren = (node: TreeNode): Promise<TreeNode[]> => {
    if (node.id === 'lazy') {
      this.lazyCalls.update((n) => n + 1);
      // Resolved by the test (F9), so "pending" lasts exactly as long as it needs: a timer let a
      // slow run deliver the second ArrowRight after the load and move focus into the child.
      return new Promise(
        (resolve) => (this.finishLazyLoad = () => resolve([{ id: 'lazy-1', label: 'loaded-one' }])),
      );
    }
    this.flakyCalls.update((n) => n + 1);
    return new Promise((resolve, reject) =>
      setTimeout(
        () =>
          this.flakyCalls() === 1
            ? reject(new Error('first attempt fails'))
            : resolve([{ id: 'flaky-1', label: 'recovered' }]),
        100,
      ),
    );
  };

  treeAction(id: string): void {
    this.treeActions.update((a) => (a ? `${a},${id}` : id));
  }

  // ── Navbar ──────────────────────────────────────────────────────────────────
  readonly menuOpen = signal(false);
  readonly navState = computed(() => (this.menuOpen() ? 'menu-open' : 'menu-closed'));

  // ── Stepper ─────────────────────────────────────────────────────────────────
  readonly step = signal<string | null>(null);
  readonly withExtra = signal(false);
  readonly extraDone = signal(false);
  readonly account = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
  });
  private readonly accountStatus = toSignal(
    this.account.statusChanges.pipe(startWith(this.account.status)),
    { initialValue: this.account.status },
  );
  readonly accountValid = computed(() => this.accountStatus() === 'VALID');
}
