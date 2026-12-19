import type { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'forms' },
  { path: 'forms', loadComponent: () => import('./pages/forms.page').then((m) => m.FormsPage) },
  {
    path: 'overlays',
    loadComponent: () => import('./pages/overlays.page').then((m) => m.OverlaysPage),
  },
  {
    path: 'controls',
    loadComponent: () => import('./pages/controls.page').then((m) => m.ControlsPage),
  },
  {
    path: 'autofill',
    loadComponent: () => import('./pages/autofill.page').then((m) => m.AutofillPage),
  },
  { path: 'parity', loadComponent: () => import('./pages/parity.page').then((m) => m.ParityPage) },
  {
    path: 'surface',
    loadComponent: () => import('./pages/surface.page').then((m) => m.SurfacePage),
  },
  {
    path: 'core-contracts',
    loadComponent: () => import('./pages/core-contracts.page').then((m) => m.CoreContractsPage),
  },
  {
    path: 'interactions',
    loadComponent: () => import('./pages/interactions.page').then((m) => m.InteractionsPage),
  },
  {
    path: 'overlay-interactions',
    loadComponent: () =>
      import('./pages/overlay-interactions.page').then((m) => m.OverlayInteractionsPage),
  },
  {
    path: 'navigation',
    loadComponent: () => import('./pages/navigation.page').then((m) => m.NavigationPage),
  },
];
