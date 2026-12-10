import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  ViewContainerRef,
  ViewEncapsulation,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  type DialogRef,
  DialogService,
  FormFieldControlDirective,
  FormFieldDirective,
  FormFieldErrorDirective,
  FormFieldLabelDirective,
  SelectContentDirective,
  SelectDirective,
  SelectListboxDirective,
  SelectOptionDirective,
  SelectTriggerDirective,
  SwitchDirective,
  ToastContainerComponent,
  ToastService,
} from '@quartz-headless/primitives';
import { QUARTZ_FORMS } from '@quartz-headless/primitives/forms';

type Role = 'viewer' | 'editor' | 'admin';

const ROLES: Record<Role, string> = { viewer: 'Viewer', editor: 'Editor', admin: 'Admin' };

interface Member {
  readonly id: number;
  readonly name: string;
  readonly role: Role;
  readonly active: boolean;
}

/** Your data layer. Quartz never fetches or stores anything. */
async function saveMember(member: Member): Promise<Member> {
  await new Promise((resolve) => setTimeout(resolve, 150));
  return member;
}

/**
 * Recipe: create and edit records in a Dialog with Reactive Forms, FormField, Select, Switch and
 * Toast feedback. The form (yours) owns values, validation and the pending state; Quartz owns focus,
 * dismissal, ARIA wiring and announcements.
 */
@Component({
  selector: 'app-team-members',
  imports: [
    ReactiveFormsModule,
    FormFieldDirective,
    FormFieldLabelDirective,
    FormFieldErrorDirective,
    FormFieldControlDirective,
    SelectDirective,
    SelectTriggerDirective,
    SelectContentDirective,
    SelectListboxDirective,
    SelectOptionDirective,
    SwitchDirective,
    ToastContainerComponent,
    ...QUARTZ_FORMS,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Team</h2>
    <button type="button" (click)="edit(null)">Add member</button>
    <ul class="crud-list">
      @for (member of members(); track member.id) {
        <li>
          {{ member.name }} — {{ roleName(member.role) }} —
          {{ member.active ? 'active' : 'inactive' }}
          <button type="button" [attr.aria-label]="'Edit ' + member.name" (click)="edit(member)">
            Edit
          </button>
        </li>
      }
    </ul>
    <qz-toast-container />

    <ng-template #editor let-dialog let-titleId="ariaLabelledBy">
      <form class="crud-dialog" [formGroup]="form" (ngSubmit)="submit(dialog)" novalidate>
        <h2 [id]="titleId">{{ editing() ? 'Edit member' : 'Add member' }}</h2>

        <div qzFormField #name="qzFormField" id="member-name" required>
          <label qzFormFieldLabel>Name</label>
          <input qzFormFieldControl formControlName="name" autocomplete="off" />
          @if (name.isInvalid() && (name.isTouched() || attempted())) {
            <p qzFormFieldError id="member-name-error">Enter a name.</p>
          }
        </div>

        <span id="member-role-label">Role</span>
        <div qzSelect #role="qzSelect" formControlName="role" [displayWith]="roleName">
          <button qzSelectTrigger aria-labelledby="member-role-label member-role-value">
            <span id="member-role-value">{{ role.selectedLabel() || 'Choose a role' }}</span>
          </button>
          <ng-template qzSelectContent>
            <div qzSelectListbox class="crud-options">
              <div qzSelectOption="viewer">Viewer</div>
              <div qzSelectOption="editor">Editor</div>
              <div qzSelectOption="admin">Admin</div>
            </div>
          </ng-template>
        </div>

        <button type="button" qzSwitch formControlName="active">Active</button>

        <div class="crud-actions">
          <button type="button" (click)="dialog.close()" [disabled]="saving()">Cancel</button>
          <button type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save' }}</button>
        </div>
      </form>
    </ng-template>
  `,
  // Consumer-owned styling: the dialog and the listbox render in overlays attached to <body>.
  encapsulation: ViewEncapsulation.None,
  styles: `
    .crud-dialog {
      display: grid;
      gap: 0.75rem;
      min-width: min(24rem, 90vw);
      padding: 1.5rem;
      background: #fff;
    }
    .crud-options [data-qz-highlighted] {
      background: #eef;
    }
    .crud-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
    }
  `,
})
export class TeamMembers {
  readonly roleName = (role: Role) => ROLES[role];
  readonly #dialogs = inject(DialogService);
  readonly #toasts = inject(ToastService);
  readonly #viewContainer = inject(ViewContainerRef);
  readonly editor = viewChild.required<TemplateRef<unknown>>('editor');

  readonly members = signal<readonly Member[]>([
    { id: 1, name: 'Ada', role: 'admin', active: true },
    { id: 2, name: 'Grace', role: 'editor', active: false },
  ]);
  readonly editing = signal<Member | null>(null);
  readonly saving = signal(false);
  readonly attempted = signal(false);
  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: Validators.required }),
    role: new FormControl<Role>('viewer', { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
  });

  edit(member: Member | null): void {
    this.editing.set(member);
    this.attempted.set(false);
    this.form.reset(member ?? { name: '', role: 'viewer', active: true });
    this.#dialogs.open(this.editor(), this.#viewContainer, { closeOnBackdropClick: false });
  }

  async submit(dialog: DialogRef): Promise<void> {
    this.attempted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.form.disable();
    const current = this.editing();
    const saved = await saveMember({ id: current?.id ?? Date.now(), ...this.form.getRawValue() });
    this.members.update((list) =>
      current ? list.map((m) => (m.id === saved.id ? saved : m)) : [...list, saved],
    );
    this.saving.set(false);
    this.form.enable();
    dialog.close();
    this.#toasts.show({ type: 'success', message: `${saved.name} saved`, duration: 0 });
  }
}
