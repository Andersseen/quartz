import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  ViewContainerRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { render } from '@testing-library/angular';
import { afterEach, describe, expect, it } from 'vitest';
import { DrawerService } from '../drawer/drawer.service';
import type { DialogRef } from './dialog-ref';
import { DialogService } from './dialog.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-template #wizard>
      @if (step() === 1) {
        <button id="next" (click)="step.set(2)">Next</button>
      } @else {
        <button id="finish" (click)="finished.set(true)">Finish</button>
      }
    </ng-template>
    <ng-template #late>
      <h2>Title</h2>
      @if (loaded()) {
        <p id="late">Loaded</p>
      }
    </ng-template>
    <ng-template #loose>
      Loose {{ step() }}
      <svg id="icon"></svg>
    </ng-template>
  `,
})
class Host {
  readonly vcr = inject(ViewContainerRef);
  readonly dialogs = inject(DialogService);
  readonly drawers = inject(DrawerService);
  readonly wizard = viewChild.required<TemplateRef<unknown>>('wizard');
  readonly late = viewChild.required<TemplateRef<unknown>>('late');
  readonly loose = viewChild.required<TemplateRef<unknown>>('loose');
  readonly step = signal(1);
  readonly loaded = signal(false);
  readonly finished = signal(false);
}

const panel = () => document.querySelector<HTMLElement>('[role="dialog"]')!;

describe.each(['dialogs', 'drawers'] as const)('template root nodes in %s', (service) => {
  let ref: DialogRef | undefined;
  afterEach(() => ref?.close());

  async function open(name: 'wizard' | 'late' | 'loose') {
    const { fixture } = await render(Host);
    const host = fixture.componentInstance;
    const parent = (fixture.nativeElement as HTMLElement).parentElement!;
    const nodes = parent.childNodes.length;
    ref = host[service].open(host[name](), host.vcr, { ariaLabel: 'Test' });
    await fixture.whenStable();
    return { fixture, host, parent, nodes };
  }

  it('renders the next wizard step inside the dialog', async () => {
    const { fixture, host, parent, nodes } = await open('wizard');
    document.getElementById('next')!.click();
    await fixture.whenStable();

    const finish = document.getElementById('finish')!;
    expect(panel().contains(finish)).toBe(true);
    expect(document.getElementById('next')).toBeNull();
    finish.click();
    expect(host.finished()).toBe(true);

    ref!.close();
    await fixture.whenStable();
    expect(document.getElementById('finish')).toBeNull();
    expect(panel()).toBeNull();
    // Neither content nor `@if` anchors stay next to the host.
    expect(parent.childNodes.length).toBe(nodes);
  });

  it('renders a block that appears late inside the dialog, after its siblings', async () => {
    const { fixture, host } = await open('late');
    host.loaded.set(true);
    await fixture.whenStable();
    expect([...panel().children].map((el) => el.tagName)).toEqual(['H2', 'P']);
  });

  it('moves loose text and SVG, and keeps the text bound', async () => {
    const { fixture, host } = await open('loose');
    expect(panel().textContent).toContain('Loose 1');
    expect(document.getElementById('icon')!.parentNode).toBe(panel());
    host.step.set(2);
    await fixture.whenStable();
    expect(panel().textContent).toContain('Loose 2');
  });
});
