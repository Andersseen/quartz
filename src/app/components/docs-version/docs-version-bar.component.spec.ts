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

/** The shape of the record while `main` holds an unpublished candidate. */
const WITH_CANDIDATE = {
  ...VERSION_COMPAT,
  candidate: '9.9.0',
  candidateStatus: 'unpublished',
  behaviourChanges: [{ id: 'press', area: 'Pressing `x` twice', published: 'a', candidate: 'b' }],
  pages: { 'primitives/menu': { candidateOnly: ['ExampleType'], behaviour: ['press'] } },
};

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
    const menu = pageAvailability(WITH_CANDIDATE, 'primitives/menu');
    expect(menu?.candidateOnly).toEqual(['ExampleType']);
    expect(menu?.behaviour.map((b) => b.id)).toEqual(['press']);
    expect(pageAvailability(WITH_CANDIDATE, 'primitives/checkbox')).toBeNull();
    expect(pageAvailability(WITH_CANDIDATE, null)).toBeNull();
  });
});

describe('DocsVersionBarComponent', () => {
  const published = { ...VERSION_COMPAT };

  afterEach(() => {
    Object.assign(VERSION_COMPAT, published);
    TestBed.resetTestingModule();
  });

  function render(url: string): HTMLElement {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(DocsVersionBarComponent);
    fixture.componentRef.setInput('url', url);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders nothing while the documentation matches npm', () => {
    Object.assign(VERSION_COMPAT, { candidate: null, candidateStatus: null, pages: {} });
    expect(render('/docs/primitives/checkbox').querySelector('section')).toBeNull();
  });

  it('names both versions on every page while main is ahead of npm', () => {
    Object.assign(VERSION_COMPAT, WITH_CANDIDATE);
    const bar = render('/docs/primitives/checkbox').querySelector('section')!;
    expect(bar.getAttribute('aria-label')).toBe('Documentation version');
    expect(bar.getAttribute('data-page-availability')).toBe('unchanged');
    expect(bar.textContent).toContain('9.9.0 candidate');
    expect(bar.querySelector('a')?.getAttribute('href')).toBe('/docs/reference/versions');
  });

  it('lists what behaves differently on a candidate page', () => {
    Object.assign(VERSION_COMPAT, WITH_CANDIDATE);
    const bar = render('/docs/primitives/menu').querySelector('section')!;
    expect(bar.textContent).toContain(`npm installs ${VERSION_COMPAT.published}`);
    expect(bar.getAttribute('data-page-availability')).toBe('candidate-only behaviour');
    const behaviour = bar.querySelector('[data-kind="behaviour"]')?.textContent ?? '';
    expect(behaviour).toContain('Pressing x twice');
    expect(behaviour).not.toMatch(/\s[.;]/);
  });
});
