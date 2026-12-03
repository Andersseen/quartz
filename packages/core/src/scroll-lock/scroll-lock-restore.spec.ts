import { afterEach, describe, expect, it } from 'vitest';
import { createScrollLock } from './scroll-lock';

describe('scroll lock: restores the original inline body styles', () => {
  afterEach(() => document.body.removeAttribute('style'));

  const cycle = () => {
    const lock = createScrollLock(document);
    lock.lock();
    expect(document.body.style.overflow).toBe('hidden');
    lock.unlock();
  };

  it('keeps a single-axis overflow declaration', () => {
    document.body.style.setProperty('overflow-x', 'hidden');
    cycle();
    expect(document.body.style.getPropertyValue('overflow-x')).toBe('hidden');
    expect(document.body.style.getPropertyValue('overflow-y')).toBe('');
  });

  it('keeps different values per axis', () => {
    document.body.style.setProperty('overflow-x', 'clip');
    document.body.style.setProperty('overflow-y', 'scroll');
    cycle();
    expect(document.body.style.getPropertyValue('overflow-x')).toBe('clip');
    expect(document.body.style.getPropertyValue('overflow-y')).toBe('scroll');
  });

  // `!important` priority is covered in real browsers (consumer suite): jsdom discards it.

  it('leaves no style attribute behind when there was none', () => {
    cycle();
    expect(document.body.hasAttribute('style')).toBe(false);
  });

  it('does not touch consumer scrollbar compensation', () => {
    document.body.style.paddingRight = '15px';
    cycle();
    expect(document.body.getAttribute('style')).toBe('padding-right: 15px;');
  });
});
