import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AvatarComponent } from '@quartz-headless/primitives';

@Component({
  selector: 'app-avatar-demo',
  standalone: true,
  imports: [AvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<qz-avatar
    src="/assets/avatar-demo.jpg"
    alt="Profile photo"
    fallback="JD"
    [fallbackDelay]="300"
  />`,
})
export class AvatarDemoComponent {}
