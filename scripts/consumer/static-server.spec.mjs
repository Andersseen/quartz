import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NONCE_FILE, freePort, startVerifiedServer } from './static-server.mjs';

/**
 * Regression for the unexplained 0.27 CLI-consumer failure (see docs/releases/0.28-acceptance.md §CLI):
 * a foreign server on the chosen port must never be accepted as the application under test.
 */
let work;
let root;
const open = [];
beforeAll(() => {
  work = mkdtempSync(join(tmpdir(), 'quartz-static-spec-'));
  root = join(work, 'site');
  mkdirSync(root);
  writeFileSync(join(root, 'index.html'), '<!doctype html><title>OURS</title>');
});
afterAll(() => {
  for (const closer of open) closer();
  rmSync(work, { recursive: true, force: true });
});

const rogue = (host, body = '<title>ROGUE</title>', status = 200) =>
  new Promise((ok, fail) => {
    const server = createServer((request, response) => {
      response.writeHead(status, { 'content-type': 'text/html' }).end(body);
    });
    server.once('error', fail);
    server.listen(0, host, () => {
      open.push(() => server.close());
      ok({ port: server.address().port, server });
    });
  });

describe('verified consumer static server', () => {
  it('serves the tested root at a loopback URL and proves identity with a nonce', async () => {
    const server = await startVerifiedServer({ root });
    try {
      expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      expect(await (await fetch(`${server.url}/`)).text()).toContain('OURS');
      expect((await (await fetch(`${server.url}/${NONCE_FILE}`)).text()).trim()).toBe(server.nonce);
    } finally {
      server.stop();
    }
  });

  it('never returns the address of a foreign server that holds the chosen port (IPv4 loopback)', async () => {
    const foreign = await rogue('127.0.0.1');
    let calls = 0;
    // First candidate is the foreign server's port: our server cannot bind it and exits (EADDRINUSE).
    const pickPort = async () => (calls++ === 0 ? foreign.port : freePort());
    const server = await startVerifiedServer({ root, pickPort, deadlineMs: 5000 });
    try {
      expect(server.port).not.toBe(foreign.port);
      expect(await (await fetch(`${server.url}/`)).text()).toContain('OURS');
    } finally {
      server.stop();
    }
  });

  it('survives an orphan on the IPv6 wildcard — the mechanism behind the 0.27 failure', async (context) => {
    // On macOS binding 127.0.0.1:<port> succeeds while `*:<port>` is held by an orphan, so there is no
    // EADDRINUSE; `localhost:<port>` then reaches the orphan. Elsewhere the bind fails and is retried.
    // Either way the URL handed out must be the verified IPv4 loopback address of OUR server.
    let orphan;
    try {
      orphan = await rogue('::', '<title>ORPHAN</title>');
    } catch {
      return context.skip();
    }
    let calls = 0;
    const pickPort = async () => (calls++ === 0 ? orphan.port : freePort());
    const server = await startVerifiedServer({ root, pickPort, deadlineMs: 5000 });
    try {
      expect(new URL(server.url).hostname).toBe('127.0.0.1');
      expect(await (await fetch(`${server.url}/`)).text()).toContain('OURS');
    } finally {
      server.stop();
    }
  });

  it('fails with the server output when every candidate port is foreign', async () => {
    const foreign = await rogue('127.0.0.1');
    await expect(
      startVerifiedServer({
        root,
        attempts: 2,
        deadlineMs: 5000,
        pickPort: async () => foreign.port,
      }),
    ).rejects.toThrow(
      /no verified static server[\s\S]*attempt 2 on port \d+: server exited[\s\S]*EADDRINUSE/,
    );
  });

  it("rejects a server that answers 200 on the right port but does not serve this run's root", async () => {
    const decoy = join(work, 'decoy.mjs');
    writeFileSync(
      decoy,
      "import { createServer } from 'node:http';\n" +
        "createServer((q, r) => r.writeHead(200).end('ROGUE')).listen(Number(process.argv[3]), '127.0.0.1');\n",
    );
    await expect(
      startVerifiedServer({ root, entry: decoy, attempts: 1, deadlineMs: 1500 }),
    ).rejects.toThrow(/did not answer with this run's nonce/);
  });

  it('a redirecting foreign answer is not "ready" (the old probe followed redirects)', async () => {
    const decoy = join(work, 'redirect.mjs');
    writeFileSync(
      decoy,
      "import { createServer } from 'node:http';\n" +
        "createServer((q, r) => q.url === '/forms' ? r.writeHead(200).end('ROGUE') : r.writeHead(302, { location: '/forms' }).end()).listen(Number(process.argv[3]), '127.0.0.1');\n",
    );
    await expect(
      startVerifiedServer({ root, entry: decoy, attempts: 1, deadlineMs: 1200 }),
    ).rejects.toThrow(/nonce/);
  });

  it('notices a server that dies immediately instead of waiting for the deadline', async () => {
    const dead = join(work, 'dead.mjs');
    writeFileSync(dead, "console.error('boom'); process.exit(7);\n");
    const started = Date.now();
    await expect(
      startVerifiedServer({ root, entry: dead, attempts: 1, deadlineMs: 20_000 }),
    ).rejects.toThrow(/server exited \(code 7[\s\S]*boom/);
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it('the nonce file is removed when the server is stopped', async () => {
    const server = await startVerifiedServer({ root });
    server.stop();
    await new Promise((tick) => setTimeout(tick, 200));
    const probe = spawn(process.execPath, [
      '-e',
      `process.exit(require('fs').existsSync(${JSON.stringify(join(root, NONCE_FILE))}) ? 1 : 0)`,
    ]);
    const code = await new Promise((done) => probe.once('exit', done));
    expect(code).toBe(0);
  });
});
