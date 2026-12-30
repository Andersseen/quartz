import { nearestVisibleNode } from './tree-focus';
import type { FlatTreeNode } from './tree.service';

const flat = (id: string, parentId: string | null = null, disabled = false): FlatTreeNode => ({
  node: { id, label: id, disabled },
  level: parentId === null ? 0 : 1,
  parentId,
});
const before = [flat('a'), flat('a1', 'a'), flat('a2', 'a'), flat('a3', 'a'), flat('b')];
const without = (...ids: string[]) => before.filter((item) => !ids.includes(item.node.id));

describe('nearestVisibleNode', () => {
  it('prefers the next sibling, then the previous one, then the parent', () => {
    expect(nearestVisibleNode(before, without('a2'), 'a2')).toBe('a3');
    expect(nearestVisibleNode(before, without('a2', 'a3'), 'a2')).toBe('a1');
    expect(nearestVisibleNode(before, without('a1', 'a2', 'a3'), 'a2')).toBe('a');
  });

  it('climbs when the whole branch is gone', () => {
    expect(nearestVisibleNode(before, without('a', 'a1', 'a2', 'a3'), 'a2')).toBe('b');
  });

  it('skips disabled nodes', () => {
    const current = [flat('a'), flat('a1', 'a'), flat('a3', 'a', true), flat('b')];
    expect(nearestVisibleNode(before, current, 'a2')).toBe('a1');
  });

  it('falls back to the first enabled node, and to nothing in an empty tree', () => {
    expect(nearestVisibleNode(before, [flat('x', null, true), flat('y')], 'a2')).toBe('y');
    expect(nearestVisibleNode(before, [], 'a2')).toBeNull();
  });
});
