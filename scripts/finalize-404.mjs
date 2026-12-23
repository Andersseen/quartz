#!/usr/bin/env node
/**
 * Turns the prerendered not-found page into a static `404.html` (run after `vite build`).
 *
 * Cloudflare Pages answers every unknown URL with this one file and status 404; without it, Pages
 * assumes a single-page application and answers with the home page and status 200. The same HTML is
 * served for `/x` and for `/docs/x`, where the client router would render something else, so
 * hydrating it would mismatch: the application scripts are removed and the page stays plain HTML.
 *
 * Usage: node scripts/finalize-404.mjs [siteDir]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const file = join(resolve(process.argv[2] ?? 'dist/analog/public'), '404.html');
const html = readFileSync(file, 'utf8');
if (!html.includes('<app-not-found')) throw new Error(`${file} is not the not-found page`);
writeFileSync(
  file,
  html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
    .replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g, ''),
);
console.log(`404: static not-found page written to ${file}`);
