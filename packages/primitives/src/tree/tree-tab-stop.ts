import { computed, type Signal } from '@angular/core';
import type { TreeService } from './tree.service';

/**
 * Internal (not exported from the package barrel): the one treeitem that is in the tab order — the
 * active node while it is still visible and enabled, otherwise the first visible enabled node,
 * otherwise `null`. Deriving it (instead of trusting `activeId`) keeps the tree reachable with Tab
 * after the active node was removed, hidden by a collapsing ancestor or disabled.
 *
 * One computed per `TreeService`, shared by all of that tree's nodes.
 */
const tabStops = new WeakMap<TreeService, Signal<string | null>>();

export function tabStopOf(tree: TreeService): Signal<string | null> {
  let tabStop = tabStops.get(tree);
  if (!tabStop) {
    tabStop = computed(() => {
      const focusable = tree.visibleNodes().filter((flat) => !flat.node.disabled);
      const active = tree.activeId();
      if (active !== null && focusable.some((flat) => flat.node.id === active)) return active;
      return focusable[0]?.node.id ?? null;
    });
    tabStops.set(tree, tabStop);
  }
  return tabStop;
}
