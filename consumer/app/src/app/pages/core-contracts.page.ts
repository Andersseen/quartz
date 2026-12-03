import {
  Component,
  ElementRef,
  TemplateRef,
  ViewContainerRef,
  inject,
  signal,
  viewChild,
  type OnDestroy,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  DirectionalityService,
  OverlayService,
  OverlayTriggerDirective,
  SplitterContainerDirective,
  SplitterHandleDirective,
  SplitterPanelDirective,
  ViewportMatchDirective,
  ViewportService,
  type OverlayRef,
} from '@quartz-headless/core';
import {
  DialogService,
  ListboxDirective,
  ListboxOptionDirective,
  MenuDirective,
  MenuItemDirective,
  MenuTriggerDirective,
  PopoverDirective,
  PopoverTriggerDirective,
  SelectContentDirective,
  SelectDirective,
  SelectListboxDirective,
  SelectOptionDirective,
  SelectTriggerDirective,
  TooltipDirective,
} from '@quartz-headless/primitives';

/** One of several independent consumers of the root viewport service. */
@Component({
  selector: 'app-viewport-probe',
  imports: [ViewportMatchDirective],
  template: ` <output qzViewportMatch>{{ viewport.width() }}:{{ viewport.isDesktop() }}</output> `,
})
export class ViewportProbe {
  readonly viewport = inject(ViewportService);
}

/**
 * Cross-primitive composition of the Core foundation (0.29): nested layers, independent
 * instances, lifecycle and SSR. Verified by `consumer/e2e/core-contracts.spec.ts`.
 */
@Component({
  selector: 'app-core-contracts-page',
  imports: [
    ListboxDirective,
    ListboxOptionDirective,
    MenuDirective,
    MenuItemDirective,
    MenuTriggerDirective,
    OverlayTriggerDirective,
    PopoverDirective,
    PopoverTriggerDirective,
    SelectContentDirective,
    SelectDirective,
    SelectListboxDirective,
    SelectOptionDirective,
    SelectTriggerDirective,
    SplitterContainerDirective,
    SplitterHandleDirective,
    SplitterPanelDirective,
    TooltipDirective,
    ViewportProbe,
  ],
  styles: `
    .panel {
      background: #fff;
      color: #111;
      border: 1px solid #595959;
      padding: 0.75rem;
    }
    .scroller {
      height: 8rem;
      overflow: auto;
      border: 1px solid #595959;
    }
    .scroller-content {
      height: 30rem;
      padding-top: 3rem;
    }
    .split {
      height: 6rem;
      width: 20rem;
      border: 1px solid #595959;
    }
    [qzSplitterHandle] {
      width: 8px;
      background: #595959;
    }
    .anchor {
      display: inline-block;
      border: 1px dashed #595959;
      margin-right: 4rem;
    }
    .surface {
      width: 6rem;
    }
  `,
  template: `
    <h1>Core contracts</h1>

    <section aria-labelledby="env-h">
      <h2 id="env-h">Environment</h2>
      <p>
        Direction:
        <output data-testid="direction">{{ directionality.direction() }}</output>
        <button type="button" (click)="toggleDirection()">Toggle document direction</button>
      </p>
      <p data-testid="viewport-a"><app-viewport-probe /></p>
      <p data-testid="viewport-b"><app-viewport-probe /></p>
    </section>

    <section aria-labelledby="layers-h">
      <h2 id="layers-h">Layers</h2>
      <button type="button" data-testid="open-layers" (click)="openDialog('radios')">
        Open layered dialog
      </button>
      <button type="button" data-testid="open-details" (click)="openDialog('details')">
        Open dialog ending in details
      </button>
    </section>

    <ng-template #dialogTpl let-ref let-labelledBy="ariaLabelledBy">
      <div class="panel" data-testid="layers-dialog">
        <h2 [id]="labelledBy">Layered dialog</h2>
        <button qzPopoverTrigger [popover]="popover" data-testid="layer-popover-trigger">
          Popover
        </button>
        <button qzMenuTrigger [menu]="menu" data-testid="layer-menu-trigger">Menu</button>
        <div qzSelect [(value)]="picked">
          <button qzSelectTrigger aria-label="Layer fruit" data-testid="layer-select-trigger">
            {{ picked() ?? 'Choose' }}
          </button>
          <ng-template qzSelectContent>
            <div qzSelectListbox class="panel">
              <div qzSelectOption="apple">Apple</div>
              <div qzSelectOption="pear">Pear</div>
            </div>
          </ng-template>
        </div>
        <button type="button" qzTooltip="Layer help" data-testid="layer-tooltip">Help</button>
        <button type="button" data-testid="open-nested" (click)="openNested()">
          Nested dialog
        </button>
        <button type="button" data-testid="leave-route" (click)="leave()">Leave page</button>
        <button type="button" data-testid="close-layers" (click)="ref.close()">Close</button>
        @if (tail() === 'radios') {
          <fieldset>
            <legend>Size</legend>
            <label><input type="radio" name="size" checked data-testid="size-s" /> Small</label>
            <label><input type="radio" name="size" /> Large</label>
          </fieldset>
        } @else {
          <details>
            <summary data-testid="more">More</summary>
            <button type="button">Hidden action</button>
          </details>
        }
      </div>
    </ng-template>

    <ng-template #popover>
      <div qzPopover class="panel" data-testid="layer-popover" aria-label="Layer popover">
        <button type="button">Inside popover</button>
      </div>
    </ng-template>

    <ng-template #menu>
      <div qzMenu class="panel" data-testid="layer-menu">
        <button qzMenuItem>One</button>
        <button qzMenuItem>Two</button>
      </div>
    </ng-template>

    <ng-template #nestedTpl let-ref let-labelledBy="ariaLabelledBy">
      <div class="panel" data-testid="nested-dialog">
        <h2 [id]="labelledBy">Nested dialog</h2>
        <button type="button" (click)="ref.close()">Close nested</button>
      </div>
    </ng-template>

    <section aria-labelledby="anchors-h">
      <h2 id="anchors-h">Anchors</h2>
      <div class="scroller" data-testid="scroller" tabindex="0" role="region" aria-label="Scroller">
        <div class="scroller-content">
          <button
            qzOverlayTrigger
            [overlayTemplate]="follow"
            [closeOnScroll]="false"
            [closeOnClickOutside]="false"
            data-testid="follow-trigger"
          >
            Following overlay
          </button>
          <button qzOverlayTrigger [overlayTemplate]="dismiss" data-testid="scroll-dismiss-trigger">
            Dismissed by scroll
          </button>
        </div>
      </div>
      <ng-template #follow><div class="panel" data-testid="follow">Follows</div></ng-template>
      <ng-template #dismiss><div class="panel" data-testid="dismissed">Closes</div></ng-template>

      <p>
        @if (anchorMounted()) {
          <span #first class="anchor" data-testid="first-anchor">First anchor</span>
        }
        <span #second class="anchor" data-testid="second-anchor">Second anchor</span>
      </p>
      <button type="button" data-testid="open-anchored" (click)="openAnchored()">
        Open anchored
      </button>
      <button type="button" data-testid="move-anchor" (click)="moveAnchor()">Move anchor</button>
      <button type="button" data-testid="remove-anchor" (click)="anchorMounted.set(false)">
        Remove anchor
      </button>
      <ng-template #anchored
        ><div class="panel surface" data-testid="anchored">Anchored</div></ng-template
      >
    </section>

    <section aria-labelledby="collections-h">
      <h2 id="collections-h">Collections</h2>
      <div qzListbox aria-label="Dynamic" [(value)]="dynamic" data-testid="dynamic">
        @for (item of items(); track item) {
          <div [qzListboxOption]="item">{{ item }}</div>
        }
      </div>
      <button type="button" (click)="removeItem('Bravo')">Remove Bravo</button>
      <button type="button" (click)="reverse()">Reverse items</button>
      <div qzListbox aria-label="Independent" data-testid="independent">
        <div qzListboxOption="one">One</div>
        <div qzListboxOption="two">Two</div>
      </div>
    </section>

    <section aria-labelledby="split-h">
      <h2 id="split-h">Splitters</h2>
      <div class="split">
        <div qzSplitterContainer [disabled]="splitDisabled()" [minSize]="20" [maxSize]="80">
          <div qzSplitterPanel>A</div>
          <div qzSplitterHandle aria-label="First resize" data-testid="split-ltr"></div>
          <div [qzSplitterPanel]="false">B</div>
        </div>
      </div>
      <div class="split" dir="rtl">
        <div qzSplitterContainer [minSize]="20" [maxSize]="80">
          <div qzSplitterPanel>C</div>
          <div qzSplitterHandle aria-label="Second resize" data-testid="split-rtl"></div>
          <div [qzSplitterPanel]="false">D</div>
        </div>
      </div>
    </section>

    <!-- Popup semantics are the consumer's. Last on the page, so it cannot move measured anchors. -->
    <section aria-labelledby="popup-h">
      <h2 id="popup-h">Popup semantics</h2>
      <div
        qzOverlayTrigger
        role="button"
        tabindex="0"
        [overlayTemplate]="plainPopup"
        data-testid="plain-trigger"
      >
        Plain popup
      </div>
      <button
        type="button"
        qzOverlayTrigger
        aria-haspopup="dialog"
        [overlayTemplate]="dialogPopup"
        data-testid="dialog-popup-trigger"
      >
        Dialog popup
      </button>
      <ng-template #plainPopup
        ><div class="panel" data-testid="plain-popup">Plain content</div></ng-template
      >
      <ng-template #dialogPopup
        ><div class="panel" role="dialog" aria-label="Details" data-testid="dialog-popup">
          Details content
        </div></ng-template
      >
    </section>
  `,
  host: {
    // Disabling from the keyboard lets a test do it while the pointer is still down.
    '(document:keydown.f8)': 'splitDisabled.set(!splitDisabled())',
  },
})
export class CoreContractsPage implements OnDestroy {
  readonly directionality = inject(DirectionalityService);
  private readonly dialogs = inject(DialogService);
  private readonly overlays = inject(OverlayService);
  private readonly router = inject(Router);
  private readonly vcr = inject(ViewContainerRef);

  private readonly dialogTpl = viewChild.required<TemplateRef<unknown>>('dialogTpl');
  private readonly nestedTpl = viewChild.required<TemplateRef<unknown>>('nestedTpl');
  private readonly anchoredTpl = viewChild.required<TemplateRef<unknown>>('anchored');
  private readonly first = viewChild<ElementRef<HTMLElement>>('first');
  private readonly second = viewChild.required<ElementRef<HTMLElement>>('second');

  readonly tail = signal<'radios' | 'details'>('radios');
  readonly picked = signal<string | null>(null);
  readonly dynamic = signal<string | null>(null);
  readonly items = signal(['Alpha', 'Bravo', 'Charlie']);
  readonly anchorMounted = signal(true);
  readonly splitDisabled = signal(false);
  private anchored: OverlayRef | null = null;

  toggleDirection(): void {
    const next = this.directionality.direction() === 'rtl' ? 'ltr' : 'rtl';
    document.documentElement.setAttribute('dir', next);
    this.directionality.refresh();
  }

  openDialog(tail: 'radios' | 'details'): void {
    this.tail.set(tail);
    this.dialogs.open(this.dialogTpl(), this.vcr);
  }

  openNested(): void {
    this.dialogs.open(this.nestedTpl(), this.vcr);
  }

  leave(): void {
    void this.router.navigateByUrl('/forms');
  }

  openAnchored(): void {
    const anchor = this.first()?.nativeElement;
    if (!anchor) return;
    this.anchored?.destroy();
    this.anchored = this.overlays.create(this.anchoredTpl(), this.vcr, anchor, {
      closeOnClickOutside: false,
      closeOnScroll: false,
    });
    this.anchored.open();
  }

  moveAnchor(): void {
    this.anchored?.setAnchor(this.second().nativeElement);
  }

  removeItem(name: string): void {
    this.items.update((items) => items.filter((item) => item !== name));
  }

  reverse(): void {
    this.items.update((items) => [...items].reverse());
  }

  ngOnDestroy(): void {
    this.anchored?.destroy();
  }
}
