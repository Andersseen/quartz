import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDismissController } from './dismiss';

describe('dismiss: Escape during text composition', () => {
  const controllers: Array<{ destroy(): void }> = [];
  afterEach(() => controllers.splice(0).forEach((c) => c.destroy()));

  it('belongs to the input method, not to the layer', () => {
    const onDismiss = vi.fn();
    controllers.push(
      createDismissController({ document, escape: true, rootElements: () => [], onDismiss }),
    );

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true }));
    expect(onDismiss).not.toHaveBeenCalled();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
