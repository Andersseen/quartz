export interface ScrollLock {
  readonly locked: boolean;
  lock(): void;
  unlock(): void;
  destroy(): void;
}

interface InlineDeclaration {
  value: string;
  priority: string;
}

interface ScrollLockState {
  count: number;
  hadStyleAttribute: boolean;
  overflow: InlineDeclaration;
  overflowX: InlineDeclaration;
  overflowY: InlineDeclaration;
}

const states = new WeakMap<Document, ScrollLockState>();

function readDeclaration(style: CSSStyleDeclaration, property: string): InlineDeclaration {
  return {
    value: style.getPropertyValue(property),
    priority: style.getPropertyPriority(property),
  };
}

function writeDeclaration(
  style: CSSStyleDeclaration,
  property: string,
  { value, priority }: InlineDeclaration,
): void {
  if (value) style.setProperty(property, value, priority);
}

function captureState(body: HTMLElement): ScrollLockState {
  return {
    count: 0,
    hadStyleAttribute: body.hasAttribute('style'),
    overflow: readDeclaration(body.style, 'overflow'),
    overflowX: readDeclaration(body.style, 'overflow-x'),
    overflowY: readDeclaration(body.style, 'overflow-y'),
  };
}

// The longhands are authoritative: a body styled with only `overflow-x` has no `overflow`
// shorthand to read back, and writing the shorthand would drop the declaration.
function restoreState(body: HTMLElement, state: ScrollLockState): void {
  const style = body.style;
  for (const property of ['overflow', 'overflow-x', 'overflow-y']) style.removeProperty(property);
  if (state.overflowX.value || state.overflowY.value) {
    writeDeclaration(style, 'overflow-x', state.overflowX);
    writeDeclaration(style, 'overflow-y', state.overflowY);
  } else {
    writeDeclaration(style, 'overflow', state.overflow);
  }
  if (!state.hadStyleAttribute && !body.getAttribute('style')) body.removeAttribute('style');
}

export function createScrollLock(document: Document | null | undefined): ScrollLock {
  let localCount = 0;

  const release = (amount: number): void => {
    if (amount <= 0 || !document?.defaultView || !document.body) return;
    const state = states.get(document);
    if (!state) return;

    state.count = Math.max(0, state.count - amount);
    if (state.count > 0) return;

    restoreState(document.body, state);
    states.delete(document);
  };

  return {
    get locked() {
      return localCount > 0;
    },
    lock(): void {
      if (!document?.defaultView || !document.body) return;
      let state = states.get(document);
      if (!state) {
        state = captureState(document.body);
        states.set(document, state);
        document.body.style.setProperty('overflow', 'hidden');
      }
      state.count += 1;
      localCount += 1;
    },
    unlock(): void {
      if (localCount === 0) return;
      localCount -= 1;
      release(1);
    },
    destroy(): void {
      const amount = localCount;
      localCount = 0;
      release(amount);
    },
  };
}
