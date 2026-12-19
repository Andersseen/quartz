import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { VERSION_COMPAT } from '../../site/version-compat.generated';
import {
  DocsVersionBarComponent,
  codeSegments,
  docsPageId,
  pageAvailability,
} from './docs-version-bar.component';

describe('docs version bar helpers', () => {
  it('derives the page id from a docs URL, ignoring query, fragment and trailing slash', () => {
    expect(docsPageId('/docs/primitives/combobox#forms')).toBe('primitives/combobox');
    expect(docsPageId('/docs/core/overlay/?x=1')).toBe('core/overlay');
    expect(docsPageId('/')).toBeNull();
    expect(docsPageId('/components')).toBeNull();
  });

  it('splits inline code', () => {
    expect(codeSegments('Toast `closeLabel` and focus')).toEqual([
      { code: false, text: 'Toast ' },
      { code: true, text: 'closeLabel' },
      { code: false, text: ' and focus' },
    ]);
  });

  it('lists behaviour differences for mapped pages only', () => {
    const menu = pageAvailability(VERSION_COMPAT, 'primitives/menu');
    expect(menu?.candidateOnly).toEqual(
      expect.arrayContaining(['MenuTriggerDirective.openWithoutFocus', 'MenuTriggerMode']),
    );
    expect(menu?.behaviour.map((b) => b.id)).toEqual([
      'menu-trigger-press',
      'menu-trigger-arrow-open',
      'menu-trigger-escape',
    ]);
    expect(pageAvailability(VERSION_COMPAT, 'primitives/checkbox')).toBeNull();
    expect(pageAvailability(VERSION_COMPAT, null)).toBeNull();
  });
});

describe('DocsVersionBarComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  function render(url: string): HTMLElement {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(DocsVersionBarComponent);
    fixture.componentRef.setInput('url', url);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('names the published version and the candidate on every page', () => {
    const bar = render('/docs/primitives/checkbox').querySelector(
      '[data-testid="docs-version-bar"]',
    )!;
    expect(bar.getAttribute('aria-label')).toBe('Documentation version');
    expect(bar.getAttribute('data-page-availability')).toBe('unchanged');
    expect(bar.textContent).toContain(`npm installs ${VERSION_COMPAT.published}`);
    expect(bar.querySelector('a')?.getAttribute('href')).toBe('/docs/reference/versions');
  });

  it('lists what behaves differently on a candidate page', () => {
    const bar = render('/docs/primitives/menu').querySelector('section')!;
    expect(bar.getAttribute('data-page-availability')).toBe('candidate-only behaviour');
    const behaviour = bar.querySelector('[data-kind="behaviour"]')?.textContent ?? '';
    expect(behaviour).toContain('Pressing the trigger of an open menu');
    expect(behaviour).not.toMatch(/\s[.;]/);
  });
});
