import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { leaseBrowser, leaseStats } from '../../e2e/support/browser-lease.ts';

function fakeBrowser(close = async () => {}) {
  return {
    close: vi.fn(close),
    newContext: vi.fn(async () => new EventEmitter()),
  };
}

describe('browser lease', () => {
  it('opens the next context while the retired process is still closing', async () => {
    const retiredClose = Promise.withResolvers();
    const first = fakeBrowser(() => retiredClose.promise);
    const next = fakeBrowser();
    const launch = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(next);
    const browser = await leaseBrowser(launch, 1);
    const original = await browser.newContext();
    original.emit('page');
    original.emit('close');

    try {
      await browser.newContext();
      expect(next.newContext).toHaveBeenCalledOnce();
      expect(first.close).toHaveBeenCalledOnce();
      const shutdown = browser.close();
      retiredClose.resolve();
      await shutdown;
      expect(first.close).toHaveBeenCalledOnce();
      expect(next.close).toHaveBeenCalledOnce();
    } finally {
      retiredClose.resolve();
    }
  }, 3000);

  it('shares one replacement across simultaneous contexts and drains the old browser last', async () => {
    const first = fakeBrowser();
    const next = fakeBrowser();
    const delayedLaunch = Promise.withResolvers();
    const launch = vi.fn().mockResolvedValueOnce(first).mockReturnValue(delayedLaunch.promise);
    const browser = await leaseBrowser(launch, 1);
    const original = await browser.newContext();
    original.emit('page');
    const a = browser.newContext();
    const b = browser.newContext();

    delayedLaunch.resolve(next);
    const contexts = await Promise.all([a, b]);
    expect(launch).toHaveBeenCalledTimes(2);
    expect(next.newContext).toHaveBeenCalledTimes(2);
    expect(first.close).not.toHaveBeenCalled();
    expect(leaseStats(browser)).toMatchObject({ generation: 2, pages: 0, totalPages: 1 });
    original.emit('close');
    expect(first.close).toHaveBeenCalledOnce();
    for (const context of contexts) context.emit('close');
    await browser.close();
    expect(first.close).toHaveBeenCalledOnce();
  });
});
