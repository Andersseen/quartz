import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal, type OnDestroy } from '@angular/core';
import {
  CollectionStore,
  createDismissController,
  type DismissController,
  inlineEndKey,
  inlineStartKey,
  resolveDirection,
} from '@quartz-headless/core';
import { DEFAULT_MENU_CONFIG, type MenuCollectionEntry, type MenuConfig } from './menu.types';

@Injectable()
export class MenuService implements OnDestroy {
  readonly #document = inject(DOCUMENT);
  /**
   * Injector ancestry only finds the parent when the submenu template is declared inside the
   * parent menu's template. The item that opens a submenu also assigns it at runtime ({@link adoptParent}),
   * so the hierarchy no longer depends on where the template is declared.
   */
  #parent: MenuService | null = inject(MenuService, { optional: true, skipSelf: true });
  readonly #collection = new CollectionStore<MenuCollectionEntry>(
    {
      focusStrategy: 'roving-tabindex',
      orientation: 'vertical',
      wrap: DEFAULT_MENU_CONFIG.wrap,
      typeaheadTimeoutMs: DEFAULT_MENU_CONFIG.typeaheadTimeoutMs,
    },
    this.#document,
  );
  readonly #panels = signal<HTMLElement[]>([]);
  readonly #openSubmenuId = signal<string | null>(null);
  readonly #config = signal<MenuConfig>(DEFAULT_MENU_CONFIG);
  #rootClose: ((restoreFocus: boolean) => void) | null = null;
  #levelClose: ((restoreFocus: boolean) => void) | null = null;
  #openSubmenuClose: (() => void) | null = null;
  #dismissController: DismissController | null = null;
  #dismissTimer: number | null = null;
  #dismissTracksScroll = false;
  #exclusions: (() => readonly (HTMLElement | null | undefined)[]) | null = null;
  #panelObserver: ((panel: HTMLElement, present: boolean) => void) | null = null;
  #interactions = 0;

  readonly items = this.#collection.items;
  readonly activeId = this.#collection.activeId;
  readonly activeItem = this.#collection.activeItem;
  readonly openSubmenuId = this.#openSubmenuId.asReadonly();
  readonly isRoot: boolean = !this.#parent;
  readonly root: MenuService = this.#parent?.root ?? this;
  readonly config = computed(() => this.#config());

  /** Makes `parent` this menu's owner. Called by the menu item that opens this menu as a submenu. */
  adoptParent(parent: MenuService): void {
    if (parent === this || parent.root === this || this.#parent === parent) return;
    this.#parent = parent;
    // `isRoot` / `root` stay `readonly` in the public type; the runtime relationship updates them.
    const relationship = this as unknown as { isRoot: boolean; root: MenuService };
    relationship.isRoot = false;
    relationship.root = parent.root;
  }

  configure(config: Partial<MenuConfig>): void {
    const next = { ...DEFAULT_MENU_CONFIG, ...config };
    this.#config.set(next);
    this.#collection.configure({
      wrap: next.wrap,
      typeaheadTimeoutMs: next.typeaheadTimeoutMs,
      orientation: 'vertical',
      focusStrategy: 'roving-tabindex',
    });
  }

  register(item: MenuCollectionEntry): void {
    this.#collection.register(item);
  }

  unregister(item: MenuCollectionEntry): void {
    this.#collection.unregister(item);
  }

  setActive(id: string | null, options: { focus?: boolean } = {}): void {
    if (options.focus) this.#interactions++;
    this.#collection.setActive(id, options);
  }

  activeTabIndex(id: string): 0 | -1 {
    return this.#collection.activeTabIndex(id);
  }

  focusFirst(): void {
    this.#collection.first({ focus: true });
  }

  focusLast(): void {
    this.#collection.last({ focus: true });
  }

  focusActive(): void {
    this.#collection.focusActive();
  }

  /**
   * Counts user interactions with this menu (key presses, pointer-driven focus moves). A deferred
   * focus captures it when scheduled and runs only if it is unchanged, so it can never override
   * navigation the user performed in the meantime.
   */
  get interactionEpoch(): number {
    return this.#interactions;
  }

  handleKeydown(event: KeyboardEvent, host: HTMLElement): void {
    this.#interactions++;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.activeItem()?.activate();
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (this.isRoot) this.closeAll(true);
      else this.#levelClose?.(true);
      return;
    }

    if (event.key === 'Tab') {
      this.closeAll(false);
      return;
    }

    const direction = resolveDirection(host);
    if (event.key === inlineEndKey(direction)) {
      const active = this.activeItem();
      if (active?.hasSubmenu?.()) {
        event.preventDefault();
        active.openSubmenu?.({ focusFirst: true });
      }
      return;
    }

    if (event.key === inlineStartKey(direction)) {
      if (!this.isRoot) {
        event.preventDefault();
        this.#levelClose?.(true);
      }
      return;
    }

    if (this.#collection.handleKeydown(event, { focus: true })) {
      this.closeOpenSubmenu();
    }
  }

  requestOpenSubmenu(ownerId: string, open: () => void, close: () => void): void {
    if (this.#openSubmenuId() === ownerId) return;
    this.closeOpenSubmenu();
    this.#openSubmenuId.set(ownerId);
    this.#openSubmenuClose = close;
    open();
  }

  closeOpenSubmenu(): void {
    const close = this.#openSubmenuClose;
    this.#openSubmenuId.set(null);
    this.#openSubmenuClose = null;
    close?.();
  }

  registerPanel(el: HTMLElement): void {
    const root = this.root;
    const known = root.#panels().includes(el);
    root.#panels.update((panels) => (panels.includes(el) ? panels : [...panels, el]));
    if (!known) root.#panelObserver?.(el, true);
    root.#ensureDismissController();
  }

  unregisterPanel(el: HTMLElement): void {
    const root = this.root;
    const known = root.#panels().includes(el);
    root.#panels.update((panels) => panels.filter((panel) => panel !== el));
    if (known) root.#panelObserver?.(el, false);
    root.#teardownDismissIfIdle();
  }

  /**
   * Reports every panel of this menu tree (the root panel and each open submenu) to `observer`,
   * those already registered first. Returns the function that stops observing; it reports the
   * remaining panels as removed. Used by the trigger to follow pointer and focus across the tree.
   */
  observePanels(observer: (panel: HTMLElement, present: boolean) => void): () => void {
    const root = this.root;
    root.#panelObserver = observer;
    for (const panel of root.#panels()) observer(panel, true);
    return () => {
      if (root.#panelObserver !== observer) return;
      root.#panelObserver = null;
      for (const panel of root.#panels()) observer(panel, false);
    };
  }

  registerRootClose(fn: (restoreFocus: boolean) => void): void {
    this.registerRootCloseWithScrollPolicy(fn, true);
  }

  registerRootCloseWithScrollPolicy(
    fn: (restoreFocus: boolean) => void,
    closeOnScroll = true,
    scrollTargets?: () => readonly EventTarget[],
  ): void {
    this.root.#closeOnScroll = closeOnScroll;
    this.root.#scrollTargets = scrollTargets;
    this.root.#rootClose = fn;
    this.root.#ensureDismissController();
  }

  /**
   * Elements that belong to the menu without being panels (its trigger). A press on them is not
   * an outside press: the trigger's own handler decides, so pressing it cannot close the menu
   * and have the click that follows open it again.
   */
  setRootExclusions(elements: (() => readonly (HTMLElement | null | undefined)[]) | null): void {
    this.root.#exclusions = elements;
  }

  unregisterRootClose(fn: (restoreFocus: boolean) => void): void {
    if (this.root.#rootClose === fn) {
      this.root.#rootClose = null;
      this.root.#exclusions = null;
    }
    this.root.#teardownDismissIfIdle();
  }

  registerLevelClose(fn: (restoreFocus: boolean) => void): void {
    this.#levelClose = fn;
  }

  unregisterLevelClose(fn: (restoreFocus: boolean) => void): void {
    if (this.#levelClose === fn) this.#levelClose = null;
  }

  closeAll(restoreFocus = true): void {
    this.root.#rootClose?.(restoreFocus);
  }

  destroy(): void {
    this.closeOpenSubmenu();
    this.#collection.destroy();
    this.#clearDismissTimer();
    this.#dismissController?.destroy();
    this.#dismissController = null;
    this.#dismissTracksScroll = false;
  }

  ngOnDestroy(): void {
    this.destroy();
  }

  #closeOnScroll = true;
  #scrollTargets?: () => readonly EventTarget[];

  #ensureDismissController(): void {
    if (!this.isRoot || !this.#rootClose) return;
    if (!this.#dismissController) this.#attachDismissController(false);
    if (!this.#closeOnScroll || this.#dismissTracksScroll || this.#dismissTimer !== null) return;
    const view = this.#document.defaultView;
    if (!view) return;
    this.#dismissTimer = view.setTimeout(() => {
      this.#dismissTimer = null;
      if (!this.isRoot || this.#dismissTracksScroll || !this.#rootClose) return;
      this.#attachDismissController(true);
    });
  }

  #attachDismissController(scroll: boolean): void {
    this.#dismissController?.destroy();
    this.#dismissController = createDismissController({
      document: this.#document,
      outsidePointer: true,
      scroll,
      scrollTargets: this.#scrollTargets,
      rootElements: () => this.#panels(),
      excludeElements: () => this.#exclusions?.() ?? [],
      onDismiss: () => this.closeAll(true),
    });
    this.#dismissTracksScroll = scroll;
  }

  #teardownDismissIfIdle(): void {
    if (!this.isRoot || this.#panels().length || this.#rootClose) return;
    this.#clearDismissTimer();
    this.#dismissController?.destroy();
    this.#dismissController = null;
    this.#dismissTracksScroll = false;
  }

  #clearDismissTimer(): void {
    if (this.#dismissTimer === null) return;
    this.#document.defaultView?.clearTimeout(this.#dismissTimer);
    this.#dismissTimer = null;
  }
}
