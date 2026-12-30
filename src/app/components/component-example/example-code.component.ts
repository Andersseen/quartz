import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { loadSources, type SourceFile } from '../../docs-demos/sources';
import { ClipboardCopy } from '../../site/clipboard-copy';
import { highlightTemplate, highlightTypeScript } from '../../site/highlight';

/** The source files of one live example, highlighted, each with its own copy button. */
@Component({
  selector: 'app-example-code',
  providers: [ClipboardCopy],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @for (file of files(); track file.name) {
      <div class="example-file">
        <div class="example-file-bar">
          <span class="truncate font-mono text-xs text-fg-muted">{{ file.name }}</span>
          <button
            type="button"
            class="example-copy site-focus"
            [attr.aria-label]="'Copy ' + file.name"
            [attr.data-copy-state]="stateOf(file)"
            (click)="clipboard.copy(file.text)"
          >
            {{ labelOf(file) }}
          </button>
        </div>
        <pre
          class="example-source code-scroll code-tokens site-focus"
          tabindex="0"
          role="group"
          [attr.aria-label]="'Source of ' + file.name"
        ><code [innerHTML]="file.html"></code></pre>
      </div>
    } @empty {
      <p class="p-5 text-sm text-fg-muted" role="status">
        {{ failed() ? 'The code could not be loaded. Reload the page to retry.' : 'Loading code…' }}
      </p>
    }
    <span class="sr-only" role="status">{{ announcement() }}</span>
  `,
})
export class ExampleCodeComponent {
  /** Example id (`DOC_DEMOS`), or the slug of a Core API that has a usage file. */
  readonly source = input.required<string>();

  protected readonly clipboard = inject(ClipboardCopy);
  protected readonly files = signal<readonly (SourceFile & { html: string })[]>([]);
  protected readonly failed = signal(false);

  constructor() {
    const browser = isPlatformBrowser(inject(PLATFORM_ID));
    effect((onCleanup) => {
      const id = this.source();
      let current = true;
      onCleanup(() => (current = false));
      if (!browser) return;
      this.files.set([]);
      this.failed.set(false);
      loadSources(id).then(
        (files) => {
          if (current) this.files.set(files.map((file) => ({ ...file, html: highlight(file) })));
        },
        () => {
          if (current) this.failed.set(true);
        },
      );
    });
  }

  protected stateOf(file: SourceFile): string {
    if (this.clipboard.copiedText() === file.text) return 'copied';
    return this.clipboard.status() === 'copied' ? 'idle' : this.clipboard.status();
  }

  protected labelOf(file: SourceFile): string {
    const state = this.stateOf(file);
    return state === 'copied' ? 'Copied' : state === 'idle' ? 'Copy' : 'Select and copy';
  }

  protected announcement(): string {
    const status = this.clipboard.status();
    if (status === 'idle') return '';
    return status === 'copied' ? 'Code copied' : 'The browser did not allow copying';
  }
}

const highlight = (file: SourceFile): string =>
  file.name.endsWith('.html') ? highlightTemplate(file.text) : highlightTypeScript(file.text);
