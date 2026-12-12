import { Injectable, signal, computed, inject, OnDestroy } from '@angular/core';
import { QzIdGenerator } from '@quartz-headless/core';
import { DOCUMENT } from '@angular/common';
import {
  Toast,
  ToastOptions,
  ToastCapacity,
  ToastQueueEntry,
  ToastPosition,
  ALL_TOAST_POSITIONS,
  DEFAULT_TOAST_OPTIONS,
} from './toast.types';

@Injectable({ providedIn: 'root' })
export class ToastService implements OnDestroy {
  private readonly ids = inject(QzIdGenerator);
  private document = inject(DOCUMENT);

  #toasts = signal<Toast[]>([]);

  readonly #capacities = signal(new Map<ToastPosition, ToastCapacity>());
  readonly queue = computed<readonly ToastQueueEntry[]>(() => this.#classify(this.#toasts()));
  readonly toasts = computed(() =>
    this.queue()
      .filter((entry) => entry.state === 'visible')
      .map((entry) => entry.toast),
  );

  readonly toastsByPosition = computed(() => {
    const grouped = new Map<ToastPosition, Toast[]>();

    ALL_TOAST_POSITIONS.forEach((pos) => grouped.set(pos, []));
    this.toasts().forEach((toast) => {
      const list = grouped.get(toast.position) || [];
      list.push(toast);
      grouped.set(toast.position, list);
    });

    return grouped;
  });

  private timerId: number | null = null;

  /** Configure one position. Pass null to restore the most recent toast's legacy limit. */
  setCapacity(position: ToastPosition, capacity: ToastCapacity | null): void {
    const previous = this.queue();
    this.#capacities.update((current) => {
      const next = new Map(current);
      if (capacity)
        next.set(position, {
          policy: capacity.policy,
          maxVisible: this.#limit(capacity.maxVisible),
        });
      else next.delete(position);
      return next;
    });
    this.#reconcile(previous, this.#evict(this.#toasts(), position));
    this.#ensureTimer();
    this.#stopTimerIfNoWork();
  }

  #limit(value: number): number {
    return Number.isFinite(value)
      ? Math.max(1, Math.floor(value))
      : DEFAULT_TOAST_OPTIONS.maxVisible;
  }

  #classify(toasts: readonly Toast[]): ToastQueueEntry[] {
    const visible = new Set<string>();
    for (const [position, capacity] of this.#capacities()) {
      if (capacity.policy === 'evict-oldest') continue;
      const atPosition = toasts.filter((toast) => toast.position === position);
      const slice =
        capacity.policy === 'fifo'
          ? atPosition.slice(0, capacity.maxVisible)
          : atPosition.slice(-capacity.maxVisible);
      for (const toast of slice) visible.add(toast.id);
    }
    return toasts.map((toast) => {
      const policy = this.#capacities().get(toast.position)?.policy;
      const state =
        !policy || policy === 'evict-oldest' || visible.has(toast.id)
          ? 'visible'
          : policy === 'fifo'
            ? 'pending'
            : 'hidden';
      return { toast, state };
    });
  }

  #evict(toasts: Toast[], position: ToastPosition): Toast[] {
    const capacity = this.#capacities().get(position);
    if (capacity && capacity.policy !== 'evict-oldest') return toasts;
    const atPosition = toasts.filter((toast) => toast.position === position);
    const limit =
      capacity?.maxVisible ?? atPosition.at(-1)?.maxVisible ?? DEFAULT_TOAST_OPTIONS.maxVisible;
    const evicted = new Set(
      atPosition.slice(0, Math.max(0, atPosition.length - limit)).map((toast) => toast.id),
    );
    return evicted.size ? toasts.filter((toast) => !evicted.has(toast.id)) : toasts;
  }

  #reconcile(previous: readonly ToastQueueEntry[], next: Toast[], now = Date.now()): void {
    const states = new Map(previous.map(({ toast, state }) => [toast.id, state]));
    this.#toasts.set(
      this.#classify(next).map(({ toast, state }) => {
        const old = states.get(toast.id);
        if (!old || old === state || toast.duration <= 0 || toast.isPaused) return toast;
        if (old === 'pending') {
          return { ...toast, createdAt: new Date(now - (toast.duration - toast.remainingTime)) };
        }
        if (state === 'pending') {
          return {
            ...toast,
            remainingTime: Math.max(0, toast.duration - (now - toast.createdAt.getTime())),
          };
        }
        return toast;
      }),
    );
  }

  show(options: ToastOptions): string {
    const id = this.ids.next('qz-toast');
    const mergedOptions = { ...DEFAULT_TOAST_OPTIONS, ...options };
    // An action must not time out before a slow reader reaches it (WCAG 2.2.1): unless the
    // caller chose a duration, an actionable toast stays until dismissed.
    if (options.duration === undefined && options.actions?.length) mergedOptions.duration = 0;
    const maxVisible = Number.isFinite(mergedOptions.maxVisible)
      ? Math.max(1, Math.floor(mergedOptions.maxVisible))
      : DEFAULT_TOAST_OPTIONS.maxVisible;

    const toast: Toast = {
      id,
      type: mergedOptions.type,
      title: mergedOptions.title,
      message: mergedOptions.message ?? '',
      content: mergedOptions.content,
      actions: mergedOptions.actions ?? [],
      duration: mergedOptions.duration,
      position: mergedOptions.position,
      closable: mergedOptions.closable,
      closeLabel: mergedOptions.closeLabel,
      pauseOnHover: mergedOptions.pauseOnHover,
      showProgress: mergedOptions.showProgress,
      maxVisible,
      createdAt: new Date(),
      remainingTime: mergedOptions.duration,
      isPaused: false,
    };

    this.#reconcile(this.queue(), this.#evict([...this.#toasts(), toast], toast.position));
    this.#ensureTimer();
    return id;
  }

  success(
    message: string,
    title?: string,
    options?: Omit<ToastOptions, 'type' | 'message' | 'title'>,
  ): string {
    return this.show({ type: 'success', message, title, ...options });
  }

  error(
    message: string,
    title?: string,
    options?: Omit<ToastOptions, 'type' | 'message' | 'title'>,
  ): string {
    return this.show({ type: 'error', message, title, ...options });
  }

  warning(
    message: string,
    title?: string,
    options?: Omit<ToastOptions, 'type' | 'message' | 'title'>,
  ): string {
    return this.show({ type: 'warning', message, title, ...options });
  }

  info(
    message: string,
    title?: string,
    options?: Omit<ToastOptions, 'type' | 'message' | 'title'>,
  ): string {
    return this.show({ type: 'info', message, title, ...options });
  }

  dismiss(id: string): void {
    this.#reconcile(
      this.queue(),
      this.#toasts().filter((toast) => toast.id !== id),
    );
    this.#ensureTimer();
    this.#stopTimerIfNoWork();
  }

  dismissAll(): void {
    this.#toasts.set([]);
    this.#stopTimerIfNoWork();
  }

  pause(id: string): void {
    const now = Date.now();
    const pending = this.queue().some(
      (entry) => entry.toast.id === id && entry.state === 'pending',
    );
    this.#toasts.update((toasts) =>
      toasts.map((t) => {
        if (t.id !== id || t.isPaused) return t;
        // Freeze the exact remaining time: the last tick can be up to one interval stale.
        const remainingTime =
          t.duration > 0 && !pending
            ? Math.max(0, t.duration - (now - t.createdAt.getTime()))
            : t.remainingTime;
        return { ...t, isPaused: true, remainingTime };
      }),
    );
    this.#stopTimerIfNoWork();
  }

  resume(id: string): void {
    this.#toasts.update((toasts) =>
      toasts.map((t) => {
        // Resuming a toast that is not paused must not shift its deadline.
        if (t.id !== id || !t.isPaused) return t;

        const elapsed = t.duration - t.remainingTime;
        const newCreatedAt = new Date(Date.now() - elapsed);

        return {
          ...t,
          isPaused: false,
          createdAt: newCreatedAt,
        };
      }),
    );
    // Resuming a toast can reintroduce active countdown work after the timer was stopped
    // (e.g. it was the only non-persistent toast and had been paused).
    this.#ensureTimer();
  }

  /** Is there at least one toast whose countdown actually needs ticking? A persistent
   * (`duration: 0`) toast never does, and a paused toast doesn't while paused — so a
   * persistent-only or fully-paused toast list must never keep the interval alive. */
  #hasActiveWork(): boolean {
    return this.queue().some(
      ({ toast, state }) => state !== 'pending' && toast.duration > 0 && !toast.isPaused,
    );
  }

  #ensureTimer(): void {
    // SSR guard: do not start timers when there is no browser window. Also don't start
    // (or keep) a timer when there's no active countdown work to do.
    if (!this.document.defaultView || this.timerId !== null || !this.#hasActiveWork()) {
      return;
    }

    const TICK = 100;
    const view = this.document.defaultView;

    this.timerId = view.setInterval(() => {
      const entries = this.queue();
      const now = Date.now();
      let changed = false;
      const remaining: Toast[] = [];
      for (const { toast, state } of entries) {
        if (state === 'pending' || toast.isPaused || toast.duration <= 0) {
          remaining.push(toast);
          continue;
        }
        const remainingTime = Math.max(0, toast.duration - (now - toast.createdAt.getTime()));
        if (remainingTime > 0) {
          remaining.push(
            remainingTime === toast.remainingTime ? toast : { ...toast, remainingTime },
          );
        }
        if (remainingTime !== toast.remainingTime || remainingTime === 0) changed = true;
      }
      if (changed) this.#reconcile(entries, remaining, now);
      this.#stopTimerIfNoWork();
    }, TICK);
  }

  #stopTimerIfNoWork(): void {
    if (!this.#hasActiveWork() && this.timerId !== null) {
      this.document.defaultView?.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  ngOnDestroy(): void {
    this.#toasts.set([]);
    this.#capacities.set(new Map());
    if (this.timerId !== null) {
      this.document.defaultView?.clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
