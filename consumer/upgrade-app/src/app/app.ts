import { Component } from '@angular/core';
import { UpgradePage } from './pages/upgrade.page';

@Component({
  selector: 'app-root',
  imports: [UpgradePage],
  template: `<main><app-upgrade-page /></main>`,
})
export class App {}
