import { ApplicationRef, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';

// Explicit readiness for the browser check (set from the browser only): `true` once the application is
// bootstrapped and stable, `failed` if bootstrapping threw. The check waits for it, so a missing control
// is never confused with an application that did not start.
const root = document.documentElement;
bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] })
  .then((app) => app.injector.get(ApplicationRef).whenStable())
  .then(() => root.setAttribute('data-ready', 'true'))
  .catch((error) => {
    console.error(error);
    root.setAttribute('data-ready', 'failed');
  });
