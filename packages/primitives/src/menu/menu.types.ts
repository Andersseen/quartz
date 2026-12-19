import type { CollectionItem } from '@quartz-headless/core';

export interface MenuConfig {
  /** Wrap arrow navigation past the first/last enabled item. Default: true. */
  wrap: boolean;
  /** Milliseconds a typeahead query stays active. Default: 500. */
  typeaheadTimeoutMs: number;
  /** Pointer hover-intent delay before opening a submenu. Default: 100. */
  submenuOpenDelayMs: number;
}

export const DEFAULT_MENU_CONFIG: MenuConfig = {
  wrap: true,
  typeaheadTimeoutMs: 500,
  submenuOpenDelayMs: 100,
};

export interface MenuCollectionEntry extends CollectionItem {
  activate(): void;
  openSubmenu?(options?: { focusFirst?: boolean }): void;
  closeSubmenu?(restoreFocus?: boolean): void;
  hasSubmenu?(): boolean;
}

/** How a pointer or focus gesture on a `qzMenuTrigger` opens its menu. */
export type MenuTriggerMode = 'click' | 'hover' | 'focus';

/** One mode, or a combination: `'hover'`, `['click', 'hover']`, `'click hover'`. */
export type MenuTriggers = MenuTriggerMode | readonly MenuTriggerMode[];

/** Click-based activation: the behaviour of every Quartz release before 0.20.0. */
export const DEFAULT_MENU_TRIGGERS: readonly MenuTriggerMode[] = ['click'];

/**
 * Time in ms a pointer that left the trigger or the menu surface keeps it open, so it can cross
 * the gap between a trigger and its portaled panel. `hideDelay` is never shorter than this for
 * pointer exits (the same floor the tooltip uses).
 */
export const MENU_POINTER_GRACE_MS = 100;

const MENU_TRIGGER_MODES: readonly MenuTriggerMode[] = ['click', 'hover', 'focus'];

/**
 * Normalizes the `triggers` input. Accepts a mode, an array, or a space/comma separated string
 * (for attribute use). Unknown entries are ignored and duplicates removed; nothing valid left
 * means the default (`['click']`), so a menu is never left without a pointer activation.
 */
export function normalizeMenuTriggers(value: unknown): readonly MenuTriggerMode[] {
  const tokens: unknown[] = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[\s,]+/)
      : [];
  const modes = MENU_TRIGGER_MODES.filter((mode) => tokens.includes(mode));
  return modes.length ? modes : DEFAULT_MENU_TRIGGERS;
}
