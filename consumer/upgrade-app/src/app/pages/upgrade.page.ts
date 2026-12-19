import { Component, TemplateRef, ViewContainerRef, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  DraggableDirective,
  DropZoneDirective,
  OverlayTriggerDirective,
  VirtualScrollDirective,
} from '@quartz-headless/core';
import {
  AccordionDirective,
  AccordionItemDirective,
  AccordionPanelDirective,
  AccordionTriggerDirective,
  ComboboxContentDirective,
  ComboboxDirective,
  ComboboxInputDirective,
  ComboboxListboxDirective,
  ComboboxOptionDirective,
  DialogRef,
  DialogService,
  FormFieldControlDirective,
  FormFieldDirective,
  FormFieldErrorDirective,
  FormFieldLabelDirective,
  NavbarDirective,
  NavbarMenuDirective,
  NavbarTriggerDirective,
  SelectContentDirective,
  SelectDirective,
  SelectListboxDirective,
  SelectOptionDirective,
  SelectTriggerDirective,
  StepDirective,
  StepPanelDirective,
  StepTriggerDirective,
  StepperDirective,
  ToastContainerComponent,
  ToastService,
  TooltipDirective,
  TreeComponent,
  type TreeNode,
} from '@quartz-headless/primitives';
import { QUARTZ_FORMS } from '@quartz-headless/primitives/forms';

interface Row {
  id: number;
  label: string;
}

/**
 * Representative use of the public surface that changed between 0.16.0 and 0.17.0. It only uses APIs
 * that exist in the PUBLISHED 0.16.0, so the same source builds before and after the upgrade.
 * Template markers `data-migrate="..."` are the only places the documented migration steps touch.
 */
@Component({
  selector: 'app-upgrade-page',
  imports: [
    ReactiveFormsModule,
    AccordionDirective,
    AccordionItemDirective,
    AccordionPanelDirective,
    AccordionTriggerDirective,
    ComboboxContentDirective,
    ComboboxDirective,
    ComboboxInputDirective,
    ComboboxListboxDirective,
    ComboboxOptionDirective,
    DraggableDirective,
    DropZoneDirective,
    FormFieldControlDirective,
    FormFieldDirective,
    FormFieldErrorDirective,
    FormFieldLabelDirective,
    OverlayTriggerDirective,
    NavbarDirective,
    NavbarMenuDirective,
    NavbarTriggerDirective,
    SelectContentDirective,
    SelectDirective,
    SelectListboxDirective,
    SelectOptionDirective,
    SelectTriggerDirective,
    StepDirective,
    StepPanelDirective,
    StepTriggerDirective,
    StepperDirective,
    ToastContainerComponent,
    TooltipDirective,
    TreeComponent,
    VirtualScrollDirective,
    ...QUARTZ_FORMS,
  ],
  template: `
    <h1>Upgrade scenario</h1>

    <section aria-labelledby="dlg-h">
      <h2 id="dlg-h">Overlay and Dialog</h2>
      <button type="button" data-testid="open-dialog" (click)="openDialog()">Open dialog</button>
      <output data-testid="dialog-result">{{ dialogResult() }}</output>
      <ng-template #dialogTpl let-ref let-labelledBy="ariaLabelledBy">
        <div class="panel" data-testid="dialog-body">
          <h2 [id]="labelledBy">Confirm</h2>
          <button type="button" (click)="finish(ref)">Done</button>
        </div>
      </ng-template>
    </section>

    <section aria-labelledby="tip-h">
      <h2 id="tip-h">Tooltip</h2>
      <button qzTooltip="Saves your work" data-testid="tooltip-anchor">Save</button>
    </section>

    <section aria-labelledby="forms-h">
      <h2 id="forms-h">Angular Forms, FormField, Select, Combobox</h2>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate aria-label="Profile">
        <div qzFormField id="email-field" required data-testid="email-field">
          <label qzFormFieldLabel>Email</label>
          @if (showError()) {
            <p qzFormFieldError id="email-field-error" data-testid="email-error">
              Enter a valid email.
            </p>
          }
          <input qzFormFieldControl type="email" formControlName="email" data-testid="email" />
        </div>
        <div qzSelect formControlName="fruit" data-testid="fruit">
          <button
            qzSelectTrigger
            [attr.aria-label]="'Fruit: ' + (form.controls.fruit.value ?? 'none')"
          >
            {{ form.controls.fruit.value ?? '—' }}
          </button>
          <ng-template qzSelectContent>
            <div qzSelectListbox class="panel">
              <div qzSelectOption="apple">Apple</div>
              <div qzSelectOption="pear">Pear</div>
            </div>
          </ng-template>
        </div>
        <div qzCombobox formControlName="city" [options]="cities" #city="qzCombobox">
          <input aria-label="City" qzComboboxInput data-testid="city" />
          <ng-template qzComboboxContent>
            <ul qzComboboxListbox class="panel">
              @for (c of city.filteredOptions(); track c) {
                <li [qzComboboxOption]="c">{{ c }}</li>
              }
            </ul>
          </ng-template>
        </div>
        <button type="submit" data-testid="submit">Submit</button>
        <output data-testid="form-result">{{ formResult() }}</output>
      </form>
    </section>

    <section aria-labelledby="toast-h">
      <h2 id="toast-h">Toast</h2>
      <button type="button" data-testid="show-toast" (click)="showToast()">Show toast</button>
      <qz-toast-container />
    </section>

    <section aria-labelledby="acc-h">
      <h2 id="acc-h">Accordion</h2>
      <div qzAccordion [(value)]="section" data-testid="accordion">
        <section qzAccordionItem="a">
          <button qzAccordionTrigger>Account</button>
          <div qzAccordionPanel>Account settings</div>
        </section>
        <section qzAccordionItem="b">
          <button qzAccordionTrigger>Billing</button>
          <div qzAccordionPanel>Billing settings</div>
        </section>
      </div>
    </section>

    <section aria-labelledby="tree-h">
      <h2 id="tree-h">Tree</h2>
      <output data-testid="tree-actions">{{ treeActions() }}</output>
      <qz-tree [nodes]="treeNodes" aria-label="Project" data-testid="tree">
        <ng-template let-node let-select="select">
          <span>{{ node.label }}</span>
          <button
            type="button"
            [attr.data-testid]="'tree-action-' + node.id"
            data-migrate="tree-select"
            (click)="treeAction(node.id); select()"
          >
            Action {{ node.label }}
          </button>
        </ng-template>
      </qz-tree>
    </section>

    <section aria-labelledby="nav-h">
      <h2 id="nav-h">Navbar</h2>
      <nav
        qzNavbar
        aria-label="Primary"
        [(menuOpen)]="menuOpen"
        [breakpoint]="768"
        [scrollLock]="false"
        data-testid="navbar"
      >
        <a href="#brand">Brand</a>
        <button type="button" qzNavbarTrigger data-testid="nb-trigger">Menu</button>
        <div qzNavbarMenu class="nb-menu" data-testid="nb-menu">
          <a href="#one">One</a>
          <a href="#two">Two</a>
        </div>
      </nav>
    </section>

    <section aria-labelledby="step-h">
      <h2 id="step-h">Stepper</h2>
      <div qzStepper [(value)]="step" data-testid="stepper">
        <div qzStep="account"><button type="button" qzStepTrigger>Account</button></div>
        <div qzStep="plan"><button type="button" qzStepTrigger>Plan</button></div>
        <div qzStep="review"><button type="button" qzStepTrigger>Review</button></div>
        <section qzStepPanel="account">Account panel</section>
        <section qzStepPanel="plan">Plan panel</section>
        <section qzStepPanel="review">Review panel</section>
      </div>
    </section>

    <section aria-labelledby="overlay-trigger-h">
      <h2 id="overlay-trigger-h">Overlay trigger</h2>
      <button type="button" qzOverlayTrigger [overlayTemplate]="hint" data-testid="plain-overlay">
        Hint
      </button>
      <ng-template #hint><div>Plain hint</div></ng-template>
    </section>

    <section aria-labelledby="vs-h">
      <h2 id="vs-h">Virtual Scroll</h2>
      <div
        class="vs"
        qzVirtualScroll
        #vs="qzVirtualScroll"
        role="region"
        aria-label="Virtual rows"
        tabindex="0"
        data-testid="vs-viewport"
        [items]="rows"
        [itemSize]="30"
        [buffer]="2"
      >
        <div class="vs-content" [style.height.px]="vs.contentHeight()">
          @for (row of vs.visibleItems(); track row.index) {
            <div class="vs-row" data-testid="vs-row" [style.top.px]="row.offset">
              {{ row.item.label }}
            </div>
          }
        </div>
      </div>
    </section>

    <section aria-labelledby="dnd-h">
      <h2 id="dnd-h">Drag and Drop (compile and attribute coverage)</h2>
      <ul qzDropZone [qzDropZoneAccept]="['task']" data-testid="dnd-zone">
        <li
          qzDraggable
          qzDraggableType="task"
          [qzDraggableData]="{ id: 't1' }"
          data-testid="dnd-item"
        >
          Task one
        </li>
      </ul>
    </section>
  `,
})
export class UpgradePage {
  private readonly dialogs = inject(DialogService);
  private readonly toasts = inject(ToastService);
  private readonly vcr = inject(ViewContainerRef);
  readonly dialogTpl = viewChild.required<TemplateRef<unknown>>('dialogTpl');

  readonly dialogResult = signal('none');
  readonly cities = ['Madrid', 'Paris', 'Prague'];
  readonly formResult = signal('');
  readonly submitted = signal(false);
  readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    fruit: new FormControl<string | null>('apple'),
    city: new FormControl<string | null>(null),
  });

  readonly section = signal<string | string[] | null>('a');
  readonly menuOpen = signal(false);
  readonly step = signal<string | null>('account');
  readonly treeActions = signal('');
  readonly treeNodes: TreeNode[] = [
    { id: 'src', label: 'src', expanded: true, children: [{ id: 'app', label: 'app' }] },
    { id: 'readme', label: 'README' },
  ];
  readonly rows: Row[] = Array.from({ length: 5000 }, (_, id) => ({ id, label: `Row ${id}` }));

  showError(): boolean {
    const control = this.form.controls.email;
    return control.invalid && (control.touched || this.submitted());
  }

  openDialog(): void {
    this.dialogs.open(this.dialogTpl(), this.vcr, { ariaLabel: 'Confirm' });
  }

  finish(ref: DialogRef): void {
    this.dialogResult.set('done');
    ref.close();
  }

  submit(): void {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    this.formResult.set(this.form.valid ? 'Submitted' : 'Please fix 1 error');
  }

  showToast(): void {
    this.toasts.show({ type: 'success', message: 'File archived', duration: 0 });
  }

  treeAction(id: string): void {
    this.treeActions.update((a) => (a ? `${a},${id}` : id));
  }
}
