// Quartz Headless Primitives — accessible, unstyled UI patterns composed from Quartz Core.

// Dialog & Drawer
export {
  DialogService,
  DialogRef,
  DEFAULT_DIALOG_CONFIG,
  type DialogPosition,
  type DialogConfig,
  type DialogState,
} from './dialog';
export {
  DrawerService,
  resolveDrawerSide,
  DEFAULT_DRAWER_CONFIG,
  type DrawerSide,
  type DrawerPhysicalSide,
  type DrawerConfig,
} from './drawer';

// Toast
export {
  ToastService,
  ToastComponent,
  ToastContainerComponent,
  type Toast,
  type ToastOptions,
  type ToastCapacity,
  type ToastQueueEntry,
  type ToastType,
  type ToastPosition,
  type ToastAction,
  type ToastTemplateContext,
  type ToastContentContext,
  type ToastContentComponent,
  DEFAULT_TOAST_OPTIONS,
} from './toast';

// Tooltip
export { TooltipDirective, TooltipService, DEFAULT_TOOLTIP_CONFIG } from './tooltip';
export type { TooltipConfig, TooltipContext, TooltipPlacement } from './tooltip';

// Tree
export { TreeComponent, TreeNodeComponent, TreeService, DEFAULT_TREE_CONFIG } from './tree';
export type {
  TreeNode,
  TreeConfig,
  TreeNodeContext,
  TreeNodeLoadState,
  TreeLoadChildrenFn,
} from './tree';

// Listbox
export {
  ListboxDirective,
  ListboxOptionDirective,
  ListboxGroupDirective,
  ListboxGroupLabelDirective,
  ListboxSeparatorDirective,
  ListboxService,
  DEFAULT_LISTBOX_CONFIG,
} from './listbox';
export type { ListboxConfig, ListboxOrientation } from './listbox';

// Menu
export {
  MenuDirective,
  MenuTriggerDirective,
  MenuItemDirective,
  MenuSeparatorDirective,
  MenuGroupDirective,
  MenuLabelDirective,
  MenuCheckboxItemDirective,
  MenuRadioGroupDirective,
  MenuRadioItemDirective,
  MenuService,
  DEFAULT_MENU_CONFIG,
  DEFAULT_MENU_TRIGGERS,
} from './menu';
export type { MenuConfig, MenuCollectionEntry, MenuTriggerMode, MenuTriggers } from './menu';

// Popover
export { PopoverDirective, PopoverTriggerDirective, DEFAULT_POPOVER_CONFIG } from './popover';
export type { PopoverConfig, PopoverContext } from './popover';

// Combobox
export {
  ComboboxDirective,
  ComboboxAnchorDirective,
  ComboboxInputDirective,
  ComboboxContentDirective,
  ComboboxListboxDirective,
  ComboboxOptionDirective,
  ComboboxGroupDirective,
  ComboboxGroupLabelDirective,
  ComboboxSeparatorDirective,
  ComboboxTriggerDirective,
  ComboboxStatusDirective,
  DEFAULT_COMBOBOX_CONFIG,
} from './combobox';
export type {
  ComboboxAutocomplete,
  ComboboxOpenReason,
  ComboboxCloseReason,
  ComboboxFilter,
  ComboboxDisplayWith,
  ComboboxCompareWith,
  ComboboxConfig,
} from './combobox';

export { createLatestRequest } from './combobox';
export type { LatestRequest } from './combobox';

// Select
export {
  SelectDirective,
  SelectTriggerDirective,
  SelectContentDirective,
  SelectListboxDirective,
  SelectOptionDirective,
  SelectGroupDirective,
  SelectGroupLabelDirective,
  SelectSeparatorDirective,
  DEFAULT_SELECT_CONFIG,
} from './select';
export type { SelectCloseReason, SelectConfig, SelectOpenReason } from './select';

// Tabs
export {
  TabsDirective,
  TabListDirective,
  TabDirective,
  TabPanelDirective,
  DEFAULT_TABS_CONFIG,
} from './tabs';
export type { TabsActivationMode, TabsConfig, TabsOrientation } from './tabs';

// Toolbar
export { ToolbarDirective, ToolbarItemDirective, DEFAULT_TOOLBAR_CONFIG } from './toolbar';
export type { ToolbarConfig, ToolbarOrientation } from './toolbar';

// Pagination
export {
  PaginationDirective,
  PaginationFirstDirective,
  PaginationPreviousDirective,
  PaginationNextDirective,
  PaginationLastDirective,
  PaginationPageDirective,
  DEFAULT_PAGINATION_CONFIG,
} from './pagination';
export type { PaginationConfig } from './pagination';

// NavigationMenu
export {
  NavigationMenuDirective,
  NavigationMenuListDirective,
  NavigationMenuItemDirective,
  NavigationMenuTriggerDirective,
  NavigationMenuContentDirective,
  NavigationMenuLinkDirective,
  DEFAULT_NAVIGATION_MENU_CONFIG,
} from './navigation-menu';
export type { NavigationMenuConfig, NavigationMenuOrientation } from './navigation-menu';

// Accordion
export {
  AccordionDirective,
  AccordionItemDirective,
  AccordionTriggerDirective,
  AccordionPanelDirective,
  DEFAULT_ACCORDION_CONFIG,
} from './accordion';
export type { AccordionConfig, AccordionOrientation, AccordionType } from './accordion';

// Navigation & Layout
export {
  SidebarDirective,
  SidebarPanelDirective,
  SidebarContentDirective,
  SidebarTriggerDirective,
  DEFAULT_SIDEBAR_CONFIG,
} from './sidebar';
export type {
  SidebarBreakpoint,
  SidebarConfig,
  SidebarFocusMode,
  SidebarMode,
  SidebarSide,
  SidebarState,
} from './sidebar';
export {
  NavbarDirective,
  NavbarTriggerDirective,
  NavbarMenuDirective,
  DEFAULT_NAVBAR_CONFIG,
} from './navbar';
export type {
  NavbarBreakpoint,
  NavbarConfig,
  NavbarRevealMode,
  NavbarScrollDirection,
} from './navbar';
export {
  StepperDirective,
  StepDirective,
  StepTriggerDirective,
  StepPanelDirective,
  StepperNextDirective,
  StepperPreviousDirective,
  DEFAULT_STEPPER_CONFIG,
} from './stepper';
export type {
  StepState,
  StepperActivationMode,
  StepperConfig,
  StepperOrientation,
} from './stepper';

// Switch
export { SwitchDirective } from './switch';

// Controls
export { CheckboxDirective, type CheckboxState } from './checkbox';
export { RadioGroupDirective, RadioDirective, DEFAULT_RADIO_GROUP_CONFIG } from './radio-group';
export type { RadioGroupConfig, RadioGroupOrientation } from './radio-group';
export { ToggleDirective } from './toggle';
export {
  ToggleGroupDirective,
  ToggleItemDirective,
  DEFAULT_TOGGLE_GROUP_CONFIG,
} from './toggle-group';
export type { ToggleGroupConfig, ToggleGroupOrientation, ToggleGroupType } from './toggle-group';
export {
  SliderDirective,
  SliderThumbDirective,
  SliderTrackDirective,
  SliderRangeDirective,
  DEFAULT_SLIDER_CONFIG,
} from './slider';
export type { SliderConfig, SliderOrientation } from './slider';
export {
  RangeSliderDirective,
  RangeSliderThumbDirective,
  RangeSliderTrackDirective,
  RangeSliderRangeDirective,
  DEFAULT_RANGE_SLIDER_CONFIG,
} from './range-slider';
export type {
  RangeSliderConfig,
  RangeSliderOrientation,
  RangeSliderThumbName,
  RangeSliderValue,
} from './range-slider';

// Date selection
export {
  DatePickerDirective,
  DateRangePickerDirective,
  CalendarGridDirective,
  CalendarRowDirective,
  CalendarCellDirective,
  CalendarDateButtonDirective,
  CalendarMonthLabelDirective,
  CalendarPreviousMonthDirective,
  CalendarNextMonthDirective,
  DEFAULT_DATE_PICKER_CONFIG,
} from './date-picker';
export type { CalendarDay, DateDisabled, DatePickerConfig, DateRange } from './date-picker';

// Form field composition
export { InputOtpComponent, type InputOtpSlot } from './input-otp';
export { FileDropzoneDirective, FileUploadDirective, type RejectedFile } from './file-upload';
export { AutofillDirective } from './autofill';
export {
  FormFieldDirective,
  FormFieldControlDirective,
  FormFieldLabelDirective,
  FormFieldDescriptionDirective,
  FormFieldErrorDirective,
} from './form-field';

// Feedback and value indicators
export { ProgressDirective, ProgressTrackDirective, ProgressIndicatorDirective } from './progress';
export { MeterDirective, MeterTrackDirective, MeterIndicatorDirective } from './meter';
export { AvatarComponent } from './avatar';
