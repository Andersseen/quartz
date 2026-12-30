import type { FlatTreeNode } from './tree.service';

/**
 * Internal (not exported from the package barrel): the visible, enabled node closest to `id`, which
 * was in `previous` and is no longer in `current`. Next sibling first, then the previous one, then
 * the parent, and the same again from the parent when its whole branch is gone. The first enabled
 * node when nothing related is left, `null` when the tree is empty.
 */
export function nearestVisibleNode(
  previous: readonly FlatTreeNode[],
  current: readonly FlatTreeNode[],
  id: string | null,
): string | null {
  const available = new Set(current.filter((flat) => !flat.node.disabled).map((f) => f.node.id));
  let lost = previous.find((flat) => flat.node.id === id);
  while (lost) {
    const { parentId, node } = lost;
    const siblings = previous.filter((flat) => flat.parentId === parentId).map((f) => f.node.id);
    const index = siblings.indexOf(node.id);
    const next = siblings.slice(index + 1).find((sibling) => available.has(sibling));
    if (next) return next;
    const before = siblings.slice(0, index).reverse();
    const nearest = before.find((sibling) => available.has(sibling));
    if (nearest) return nearest;
    if (parentId !== null && available.has(parentId)) return parentId;
    lost = previous.find((flat) => flat.node.id === parentId);
  }
  return current.find((flat) => !flat.node.disabled)?.node.id ?? null;
}
