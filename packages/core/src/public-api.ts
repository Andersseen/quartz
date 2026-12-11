// Quartz Core — low-level interaction infrastructure (Angular CDK equivalent).
// No entry in this file (or anywhere under this package) may import from
// @quartz-headless/primitives — enforced by eslint.config.js and core-boundary.spec.ts.

// Foundations
export {
  CollectionStore,
  DEFAULT_COLLECTION_CONFIG,
  compareDomOrder,
  findByTypeahead,
  findRelativeItem,
  firstItem,
  getElement,
  getLabel,
  isDisabled,
  lastItem,
  sortByDomOrder,
  type CollectionConfig,
  type CollectionFocusStrategy,
  type CollectionItem,
  type CollectionNavigationResult,
  type CollectionOrientation,
} from './collection';
export {
  FOCUSABLE_SELECTOR,
  createFocusRestorer,
  createFocusTrap,
  focusInitialElement,
  focusSafely,
  getFocusableElements,
  isFocusable,
  type FocusRestorer,
  type FocusTrap,
} from './focus';
export {
  createDismissController,
  type DismissConfig,
  type DismissController,
  type DismissReason,
} from './dismiss';
export { createScrollLock, type ScrollLock } from './scroll-lock';
export {
  DirectionalityService,
  resolveDirection,
  oppositeDirection,
  inlineToPhysical,
  physicalToInline,
  inlineStartKey,
  inlineEndKey,
  resolveInlineArrowKey,
  type Direction,
  type LogicalInlineDirection,
  type PhysicalHorizontal,
  type InlineArrowKey,
} from './directionality';

// Overlay
export {
  OverlayTriggerDirective,
  OverlayService,
  OverlayRef,
  calculatePosition,
  calculateArrowGeometry,
  applyArrowAttributes,
  placementSide,
  getScrollParents,
  getOverlayScrollTargets,
  DEFAULT_OVERLAY_CONFIG,
} from './overlay';
export type {
  OverlayAnchor,
  OverlayPlacement,
  OverlayConfig,
  OverlayOptions,
  OverlayPositionOptions,
  OverlayPosition,
  OverlayVirtualAnchor,
  OverlayFlipAxis,
  OverlayArrowGeometry,
  OverlayArrowOptions,
  OverlaySide,
} from './overlay';

// Splitter
export {
  SplitterContainerDirective,
  SplitterHandleDirective,
  SplitterPanelDirective,
  SplitterService,
  DEFAULT_SPLITTER_CONFIG,
  type SplitterOrientation,
  type SplitterState,
  type SplitterConfig,
} from './splitter';

// Drag & Drop
export { DraggableDirective, DropZoneDirective, DragDropService } from './drag-drop';
export type {
  DragDropConfig,
  DropZoneConfig,
  QzDragInfo,
  QzDragEndInfo,
  QzDropInfo,
  QzDragOverInfo,
} from './drag-drop';

// Virtual Scroll
export { VirtualScrollDirective } from './virtual-scroll';
export type { VirtualScrollConfig, VirtualScrollRow } from './virtual-scroll';

// Viewport
export { ViewportService, ViewportMatchDirective, DEFAULT_BREAKPOINTS } from './viewport';
export type { ViewportBreakpoint, ViewportBreakpoints, ViewportMatchResult } from './viewport';

// Ids (application-scoped, SSR-safe)
export { QzIdGenerator } from './id';

export {
  VirtualSelection,
  uniqueVirtualOptions,
  type VirtualSelectionConfig,
  type VirtualSelectionOption,
} from './virtual-selection/virtual-selection';
