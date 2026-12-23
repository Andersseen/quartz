import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const SERVER = join(resolve(dirname(fileURLToPath(import.meta.url))), 'preview-static.mjs');
const cleanups = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

/** Serves `files` with the real script on a free port and returns the base URL. */
async function serve(files) {
  const root = mkdtempSync(join(tmpdir(), 'quartz-preview-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const port = 20000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, [SERVER, root, String(port)], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  cleanups.push(async () => {
    const exited = new Promise((done) => child.once('exit', done));
    child.kill('SIGTERM');
    await exited;
    rmSync(root, { recursive: true, force: true });
  });
  await new Promise((ready, fail) => {
    child.stdout.once('data', ready);
    child.once('exit', (code) => fail(new Error(`preview server exited with ${code}`)));
  });
  return `http://127.0.0.1:${port}`;
}

describe('preview-static: unknown paths behave like Cloudflare Pages', () => {
  it('serves 404.html with status 404', async () => {
    const base = await serve({ 'index.html': 'home', '404.html': 'not found page' });
    for (const path of ['/nope', '/docs/nope/', '/missing.js']) {
      const response = await fetch(base + path);
      expect([path, response.status, await response.text()]).toEqual([path, 404, 'not found page']);
    }
    expect((await fetch(`${base}/`)).status).toBe(200);
  });

  it('falls back to the home page with status 200 when 404.html is missing', async () => {
    const base = await serve({ 'index.html': 'home', 'docs/index.html': 'docs' });
    const response = await fetch(`${base}/nope`);
    expect([response.status, await response.text()]).toEqual([200, 'home']);
    expect(await (await fetch(`${base}/docs`)).text()).toBe('docs');
  });
});
