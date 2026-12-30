import type { OverlayFlipAxis, OverlayPlacement } from '@quartz-headless/core';

export type ComboboxAutocomplete = 'none' | 'list';
export type ComboboxOpenReason = 'focus' | 'input' | 'keyboard' | 'trigger' | 'programmatic';
export type ComboboxCloseReason =
  | 'escape'
  | 'selection'
  | 'outside-pointer'
  | 'focus-outside'
  | 'tab'
  | 'scroll'
  | 'programmatic';

export type ComboboxFilter<T> = (option: T, query: string, label: string) => boolean;
export type ComboboxDisplayWith<T> = (value: T) => string;
export type ComboboxCompareWith<T> = (a: T, b: T) => boolean;

export interface ComboboxConfig<T> {
  placement: OverlayPlacement;
  offset: number;
  flip: boolean;
  flipAxis: OverlayFlipAxis;
  matchAnchorWidth: boolean;
  autocomplete: ComboboxAutocomplete;
  openOnFocus: boolean;
  openOnTyping: boolean;
  closeOnSelect: boolean;
  closeOnEscape: boolean;
  closeOnOutsidePointer: boolean;
  closeOnFocusOutside: boolean;
  closeOnScroll: boolean;
  allowFreeform: boolean;
  resetActiveOnClose: boolean;
  filter: ComboboxFilter<T> | null;
}

export const defaultComboboxDisplayWith = <T>(value: T): string =>
  value == null ? '' : String(value);

/** Lower case without accents, so "mala" finds "Málaga" and "MÁLAGA" finds "Malaga". */
const searchable = (text: string): string =>
  text
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');

/** Keeps the options whose label contains the query, ignoring case and accents. */
export const defaultComboboxFilter = <T>(_option: T, query: string, label: string): boolean => {
  const normalized = searchable(query.trim());
  if (!normalized) return true;
  return searchable(label).includes(normalized);
};

export const DEFAULT_COMBOBOX_CONFIG: ComboboxConfig<unknown> = {
  placement: 'bottom-start',
  offset: 4,
  flip: true,
  flipAxis: 'main',
  matchAnchorWidth: true,
  autocomplete: 'list',
  openOnFocus: false,
  openOnTyping: true,
  closeOnSelect: true,
  closeOnEscape: true,
  closeOnOutsidePointer: true,
  closeOnFocusOutside: true,
  closeOnScroll: false,
  allowFreeform: false,
  resetActiveOnClose: true,
  filter: defaultComboboxFilter,
};
