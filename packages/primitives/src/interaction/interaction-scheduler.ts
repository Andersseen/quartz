/**
 * Internal: schedules overlay open/close *intent* for triggers (Popover, Menu).
 *
 * Not part of the public API (never re-exported from `public-api.ts`). It is plain TypeScript:
 * no Angular, no DOM at import time, so it is SSR-safe and zoneless. All timing goes through the
 * host's `Window`; with no window (SSR) a transition is never scheduled, only run when the host
 * calls it explicitly.
 *
 * Model
 * - Two independent *sources* of intent, `pointer` and `focus`. The overlay is wanted while at
 *   least one is engaged. Ending one source never closes while the other still holds.
 * - `request()` is an explicit user action (a click): it supersedes anything pending.
 * - `openNow()` / `closeNow()` are programmatic and immediate; they supersede anything pending.
 * - `dismiss()` (Escape, outside press, selection, disable) drops every source and every pending
 *   transition without acting, so a hover or focus that still "holds" cannot reopen it: only a
 *   *new* `engage()` can.
 * - Every scheduled callback is guarded by a generation counter, so a callback that was
 *   superseded or cancelled can never run, even if the timer itself could not be cleared.
 */
export type InteractionSource = 'pointer' | 'focus';
export type InteractionTransition = 'open' | 'close';

export interface InteractionSchedulerHost {
  /** The window used for timers; `null` on the server. */
  window(): Window | null;
  isOpen(): boolean;
  open(): void;
  close(): void;
  /** Delay before opening, in ms. Invalid values are treated as 0. */
  showDelay(): number;
  /** Delay before closing, in ms. Invalid values are treated as 0. */
  hideDelay(): number;
  /** Called whenever a timer-backed transition starts or stops waiting (`null`: none). */
  pendingChanged?(pending: InteractionTransition | null): void;
}

/** Normalizes a consumer-supplied delay: finite and non-negative, else 0. */
export function normalizeDelay(value: unknown): number {
  const delay = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(delay) && delay > 0 ? delay : 0;
}

export class InteractionScheduler {
  readonly #host: InteractionSchedulerHost;
  readonly #sources = new Set<InteractionSource>();
  #pending: { kind: InteractionTransition; handle: number } | null = null;
  #generation = 0;
  #pinned = false;
  #destroyed = false;

  constructor(host: InteractionSchedulerHost) {
    this.#host = host;
  }

  /** The transition waiting on a timer, if any. */
  get pending(): InteractionTransition | null {
    return this.#pending?.kind ?? null;
  }

  /** `true` while pointer or focus intent holds the overlay. */
  get engaged(): boolean {
    return this.#sources.size > 0;
  }

  /** `true` once a click confirmed a hover/focus-opened overlay: the pointer no longer closes it. */
  get pinned(): boolean {
    return this.#pinned;
  }

  has(source: InteractionSource): boolean {
    return this.#sources.has(source);
  }

  /** A source of intent begins (pointer enters, focus arrives). */
  engage(source: InteractionSource): void {
    if (this.#destroyed) return;
    if (source === 'pointer' && this.#pinned) return;
    this.#sources.add(source);
    if (this.#pending?.kind === 'close') this.#cancel();
    if (!this.#host.isOpen() && this.#pending === null) {
      this.#schedule('open', this.#host.showDelay());
    }
  }

  /**
   * A source of intent ends. A source that was never engaged (a stale leave after a dismissal) is
   * ignored. `minDelay` lets pointer exits keep a grace period to cross the gap to the surface.
   */
  disengage(source: InteractionSource, minDelay = 0): void {
    if (this.#destroyed) return;
    if (source === 'pointer' && this.#pinned) return;
    if (!this.#sources.delete(source) || this.#sources.size > 0) return;
    if (this.#pending?.kind === 'open') {
      this.#cancel();
      return;
    }
    if (this.#host.isOpen()) {
      this.#schedule('close', Math.max(normalizeDelay(this.#host.hideDelay()), minDelay));
    }
  }

  /** An explicit user action; supersedes whatever was pending. */
  request(kind: InteractionTransition, delay: number): void {
    if (this.#destroyed) return;
    this.#cancel();
    this.#schedule(kind, delay);
  }

  /** Confirms an intent-opened overlay (a click on it): pointer exits no longer close it. */
  pin(): void {
    if (this.#destroyed) return;
    this.#pinned = true;
    this.#sources.delete('pointer');
  }

  openNow(): void {
    if (this.#destroyed) return;
    this.#cancel();
    this.#host.open();
  }

  closeNow(): void {
    if (this.#destroyed) return;
    this.#cancel();
    this.#host.close();
  }

  /** Drops all intent and every pending transition without performing one. */
  dismiss(): void {
    this.#cancel();
    this.#sources.clear();
    this.#pinned = false;
  }

  cancel(): void {
    this.#cancel();
  }

  destroy(): void {
    this.dismiss();
    this.#destroyed = true;
  }

  #schedule(kind: InteractionTransition, rawDelay: number): void {
    const delay = normalizeDelay(rawDelay);
    if (delay === 0) {
      this.#run(kind);
      return;
    }
    const view = this.#host.window();
    if (!view) return;
    const generation = ++this.#generation;
    const handle = view.setTimeout(() => {
      if (generation !== this.#generation || this.#destroyed) return;
      this.#pending = null;
      this.#host.pendingChanged?.(null);
      this.#run(kind);
    }, delay);
    this.#pending = { kind, handle };
    this.#host.pendingChanged?.(kind);
  }

  #run(kind: InteractionTransition): void {
    if (kind === 'open') {
      if (!this.#host.isOpen()) this.#host.open();
    } else if (this.#host.isOpen()) {
      this.#host.close();
    }
  }

  #cancel(): void {
    this.#generation++;
    const pending = this.#pending;
    this.#pending = null;
    if (!pending) return;
    this.#host.window()?.clearTimeout(pending.handle);
    this.#host.pendingChanged?.(null);
  }
}
