import { afterEach, describe, expect, it, vi } from 'vitest';
import { navigateOptions } from './collection.usage';
import { dismissable } from './dismiss.usage';
import { containFocus } from './focus.usage';

// Only the folders these files use: the whole Core source needs the Angular compiler.
vi.mock('@quartz-headless/core', async () => ({
  ...(await import('../../../packages/core/src/collection')),
  ...(await import('../../../packages/core/src/dismiss')),
  ...(await import('../../../packages/core/src/focus')),
}));

const key = (name: string) =>
  new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });

/** The usage files shown on component pages without a visual example must do what they say. */
describe('usage code of the Core pages', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('focus: moves in, wraps with Tab and gives the focus back', () => {
    document.body.innerHTML =
      '<button id="open"></button><div id="panel"><button id="a"></button><button id="b"></button></div>';
    const get = (id: string) => document.getElementById(id)!;
    get('open').focus();
    const release = containFocus(get('panel'));
    expect(document.activeElement).toBe(get('a'));
    get('b').focus();
    get('b').dispatchEvent(key('Tab'));
    expect(document.activeElement).toBe(get('a'));
    release();
    expect(document.activeElement).toBe(get('open'));
  });

  it('dismiss: Escape closes until it is released', () => {
    document.body.innerHTML = '<button id="t"></button><div id="p"></div>';
    const close = vi.fn();
    const release = dismissable(
      document.getElementById('p')!,
      document.getElementById('t')!,
      close,
    );
    document.dispatchEvent(key('Escape'));
    expect(close).toHaveBeenCalledExactlyOnceWith('escape');
    release();
    document.dispatchEvent(key('Escape'));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('collection: arrows skip disabled options and move the active descendant', () => {
    document.body.innerHTML =
      '<div id="host" role="listbox"><i role="option" id="a">A</i><i role="option" id="b" aria-disabled="true">B</i><i role="option" id="c">C</i></div>';
    const host = document.getElementById('host')!;
    navigateOptions(host);
    expect(host.getAttribute('aria-activedescendant')).toBe('a');
    host.dispatchEvent(key('ArrowDown'));
    expect(host.getAttribute('aria-activedescendant')).toBe('c');
  });
});
