import { DOCUMENT } from '@angular/common';
import {
  Directive,
  ElementRef,
  OnDestroy,
  afterNextRender,
  afterRenderEffect,
  inject,
  input,
} from '@angular/core';
import { focusInitialElement } from '@quartz-headless/core';
import { returnFocusToLayerBelow, watchFocusLoss } from '../interaction/focus-loss';
import { DEFAULT_MENU_CONFIG, type MenuConfig } from './menu.types';
import { MenuService } from './menu.service';

export const QZ_MENU_SERVICE_PROPERTY = '__qzMenuService';

@Directive({
  selector: '[qzMenu]',
  exportAs: 'qzMenu',
  standalone: true,
  providers: [MenuService],
  host: {
    '[attr.role]': '"menu"',
    '(keydown)': 'onKeydown($event)',
  },
})
export class MenuDirective implements OnDestroy {
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly document = inject(DOCUMENT);
  readonly service = inject(MenuService);

  readonly config = input<Partial<MenuConfig>>({});

  private stopWatchingFocus: (() => boolean) | null = null;
  private leavingWithTab = false;

  constructor() {
    (this.elementRef.nativeElement as unknown as Record<string, MenuService>)[
      QZ_MENU_SERVICE_PROPERTY
    ] = this.service;
    // The collection already moves the active item to the nearest one when it is removed; focus has
    // to follow it, or the next arrow key reaches the page instead of the menu.
    afterNextRender(() => {
      const host = this.elementRef.nativeElement as HTMLElement;
      this.stopWatchingFocus = watchFocusLoss(host, {
        layer: true,
        recover: () => {
          this.service.focusActive();
          return host.contains(this.document.activeElement) || focusInitialElement(host) !== null;
        },
      });
    });
    afterRenderEffect(() => {
      this.service.configure({ ...DEFAULT_MENU_CONFIG, ...this.config() });
    });
  }

  onKeydown(event: KeyboardEvent): void {
    this.leavingWithTab = event.key === 'Tab';
    this.service.handleKeydown(event, this.elementRef.nativeElement);
  }

  ngOnDestroy(): void {
    // The trigger takes focus back when it can. When it was removed with its menu, the layer below
    // does; after Tab, the browser moves focus itself.
    if (this.stopWatchingFocus?.() && !this.leavingWithTab) returnFocusToLayerBelow(this.document);
    delete (this.elementRef.nativeElement as unknown as Record<string, MenuService>)[
      QZ_MENU_SERVICE_PROPERTY
    ];
    if (this.document.defaultView) this.service.destroy();
  }
}
