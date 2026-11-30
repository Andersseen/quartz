import {
  Directive,
  booleanAttribute,
  contentChildren,
  computed,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';

/** Which field a label/description/error belongs to (its nearest `qzFormField`), kept internal. */
const OWNER = new WeakMap<object, FormFieldDirective>();
const ownedBy = <P extends object>(field: FormFieldDirective, parts: readonly P[]): P[] =>
  parts.filter((part) => OWNER.get(part) === field);

export interface FormFieldControlState {
  invalid: boolean;
  touched: boolean;
  dirty: boolean;
  disabled: boolean;
  pending: boolean;
}

/** Accessible relationships for one field. Supply a stable, unique id per field for SSR. */
@Directive({
  selector: '[qzFormField]',
  exportAs: 'qzFormField',
  standalone: true,
  host: {
    '[attr.data-invalid]': 'isInvalid() ? "" : null',
    '[attr.data-touched]': 'isTouched() ? "" : null',
    '[attr.data-dirty]': 'isDirty() ? "" : null',
    '[attr.data-disabled]': 'isDisabled() ? "" : null',
    '[attr.data-pending]': 'isPending() ? "" : null',
  },
})
export class FormFieldDirective {
  readonly id = input.required<string>();
  readonly invalid = input(false, { transform: booleanAttribute });
  readonly touched = input(false, { transform: booleanAttribute });
  readonly dirty = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  readonly #formState = signal<FormFieldControlState | null>(null);

  readonly isInvalid = computed(() => this.#formState()?.invalid ?? this.invalid());
  readonly isTouched = computed(() => this.#formState()?.touched ?? this.touched());
  readonly isDirty = computed(() => this.#formState()?.dirty ?? this.dirty());
  readonly isDisabled = computed(() => this.#formState()?.disabled ?? this.disabled());
  readonly isPending = computed(() => this.#formState()?.pending ?? false);
  /**
   * What the control exposes as `aria-invalid`. With Angular Forms state it is `invalid` only once
   * the user has touched or edited the control (ARIA: do not flag a required field the user has
   * not attempted yet); with the manual `invalid` input it is exactly that input. Use it to show
   * error text with the same timing.
   */
  readonly showInvalid = computed(() => {
    const state = this.#formState();
    if (!state) return this.invalid();
    return state.invalid && (state.touched || state.dirty);
  });

  setFormState(state: FormFieldControlState | null): void {
    this.#formState.set(state);
  }

  readonly labels = contentChildren(
    forwardRef(() => FormFieldLabelDirective),
    { descendants: true },
  );
  readonly descriptions = contentChildren(
    forwardRef(() => FormFieldDescriptionDirective),
    {
      descendants: true,
    },
  );
  readonly errors = contentChildren(
    forwardRef(() => FormFieldErrorDirective),
    { descendants: true },
  );

  readonly labelIds = computed(() => ownedBy(this, this.labels()).map((part) => part.resolvedId()));
  /**
   * Descriptions, then errors, in DOM order. A rendered error is always referenced (its visibility
   * is consumer-owned), so render errors conditionally rather than hiding them with CSS.
   */
  readonly descriptionIds = computed(() => [
    ...ownedBy(this, this.descriptions()).map((part) => part.resolvedId()),
    ...ownedBy(this, this.errors()).map((part) => part.resolvedId()),
  ]);
  readonly labelledBy = computed(() => this.labelIds().join(' ') || null);
  readonly describedBy = computed(() => this.descriptionIds().join(' ') || null);
}

/** Apply to a native input/textarea/select or a compatible Quartz control host. */
@Directive({
  selector: '[qzFormFieldControl]',
  standalone: true,
  host: {
    '[attr.id]': 'id() || field.id() + "-control"',
    '[attr.aria-labelledby]': 'field.labelledBy()',
    '[attr.aria-describedby]': 'field.describedBy()',
    '[attr.aria-invalid]': 'field.showInvalid() ? "true" : null',
    '[attr.aria-required]': 'field.required() ? "true" : null',
    '[attr.aria-disabled]': 'field.isDisabled() ? "true" : null',
    '[attr.disabled]': 'field.isDisabled() ? "" : null',
    '[attr.data-invalid]': 'field.isInvalid() ? "" : null',
    '[attr.data-disabled]': 'field.isDisabled() ? "" : null',
  },
})
export class FormFieldControlDirective {
  readonly id = input<string>();
  readonly field = inject(FormFieldDirective);
}

/** Use a native label for native controls; use this on a span for button-like controls. */
@Directive({
  selector: '[qzFormFieldLabel]',
  standalone: true,
  host: { '[attr.id]': 'resolvedId()' },
})
export class FormFieldLabelDirective {
  private readonly field = inject(FormFieldDirective);
  readonly id = input<string>();
  constructor() {
    OWNER.set(this, this.field);
  }
  readonly resolvedId = computed(() => this.id() || `${this.field.id()}-label`);
}

@Directive({
  selector: '[qzFormFieldDescription]',
  standalone: true,
  host: { '[attr.id]': 'id()' },
})
export class FormFieldDescriptionDirective {
  readonly id = input.required<string>();
  constructor() {
    const field = inject(FormFieldDirective, { optional: true });
    if (field) OWNER.set(this, field);
  }
  readonly resolvedId = computed(() => this.id());
}

@Directive({
  selector: '[qzFormFieldError]',
  standalone: true,
  host: {
    '[attr.id]': 'id()',
    '[attr.data-invalid]': 'invalid() ? "" : null',
  },
})
export class FormFieldErrorDirective {
  private readonly field = inject(FormFieldDirective);
  readonly id = input.required<string>();
  readonly resolvedId = computed(() => this.id());

  readonly invalid = this.field.isInvalid;

  constructor() {
    OWNER.set(this, this.field);
  }
}
