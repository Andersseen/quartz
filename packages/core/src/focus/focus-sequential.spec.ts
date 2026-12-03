import { afterEach, describe, expect, it } from 'vitest';
import { createFocusTrap, getFocusableElements, isFocusable, type FocusTrap } from './focus';

const mount = (html: string): HTMLElement => {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.appendChild(container);
  return container;
};
const byId = (id: string) => document.getElementById(id)!;
const ids = (container: HTMLElement) => getFocusableElements(container).map((el) => el.id);

function tab(trap: FocusTrap, shiftKey = false): boolean {
  const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true });
  trap.handleKeydown(event);
  return event.defaultPrevented;
}

describe('focus: content of a closed <details>', () => {
  afterEach(() => (document.body.innerHTML = ''));

  const html = (open = '') => `
    <button id="a">a</button>
    <details ${open}><summary id="sum">more</summary><button id="hidden">inner</button></details>`;

  it('is neither focusable nor a tab stop, while its summary is', () => {
    const container = mount(html());
    expect(isFocusable(byId('hidden'))).toBe(false);
    expect(ids(container)).toEqual(['a', 'sum']);
  });

  it('is reachable again once the details is open', () => {
    const container = mount(html('open'));
    expect(ids(container)).toEqual(['a', 'sum', 'hidden']);
  });

  it('does not let Tab escape a trap whose last stop is the summary', () => {
    const container = mount(html());
    const trap = createFocusTrap(container, document);
    byId('sum').focus();
    expect(tab(trap)).toBe(true);
    expect(document.activeElement).toBe(byId('a'));
    trap.destroy();
  });
});

describe('focus: native radio groups are one tab stop', () => {
  afterEach(() => (document.body.innerHTML = ''));

  const html = (checked: '' | 'r1' | 'r2') => `
    <button id="a">a</button>
    <input type="radio" name="size" id="r1" ${checked === 'r1' ? 'checked' : ''}>
    <input type="radio" name="size" id="r2" ${checked === 'r2' ? 'checked' : ''}>`;

  it('lists only the checked radio of a group', () => {
    expect(ids(mount(html('r1')))).toEqual(['a', 'r1']);
  });

  it('keeps every radio of a group with no checked member', () => {
    expect(ids(mount(html('')))).toEqual(['a', 'r1', 'r2']);
  });

  it('does not group radios across forms', () => {
    const container = mount(`
      <form><input type="radio" name="size" id="f1" checked></form>
      <form><input type="radio" name="size" id="f2"></form>`);
    expect(ids(container)).toEqual(['f1', 'f2']);
  });

  it('wraps forward from the checked radio instead of leaving the trap', () => {
    const container = mount(html('r1'));
    const trap = createFocusTrap(container, document);
    byId('r1').focus();
    expect(tab(trap)).toBe(true);
    expect(document.activeElement).toBe(byId('a'));
    trap.destroy();
  });

  it('wraps forward from any radio of an unchecked group at the end of the trap', () => {
    const container = mount(html(''));
    const trap = createFocusTrap(container, document);
    byId('r1').focus();
    expect(tab(trap)).toBe(true);
    expect(document.activeElement).toBe(byId('a'));
    trap.destroy();
  });

  it('wraps backward from any radio of an unchecked group at the start of the trap', () => {
    const container = mount(`
      <input type="radio" name="size" id="r1">
      <input type="radio" name="size" id="r2">
      <button id="z">z</button>`);
    const trap = createFocusTrap(container, document);
    byId('r2').focus();
    expect(tab(trap, true)).toBe(true);
    expect(document.activeElement).toBe(byId('z'));
    trap.destroy();
  });
});
