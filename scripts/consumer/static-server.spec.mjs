import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NONCE_FILE, SERVER_LOG_LIMIT, freePort, startVerifiedServer } from './static-server.mjs';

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
      expect(server.noncePath.startsWith(NONCE_FILE)).toBe(true);
      expect((await (await fetch(`${server.url}/${server.noncePath}`)).text()).trim()).toBe(
        server.nonce,
      );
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
    await server.stop();
    const probe = spawn(process.execPath, [
      '-e',
      `process.exit(require('fs').existsSync(${JSON.stringify(join(root, server.noncePath))}) ? 1 : 0)`,
    ]);
    const code = await new Promise((done) => probe.once('exit', done));
    expect(code).toBe(0);
  });

  // ── 0.34: lifecycle guarantees the runtime consumer now relies on ─────────────────────────────
  const alive = (pid) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };

  it('stop() settles only after the process has exited', async () => {
    const server = await startVerifiedServer({ root });
    const pid = server.pid;
    expect(alive(pid)).toBe(true);
    const exit = await server.stop();
    expect(exit.signal ?? exit.code).toBeDefined();
    expect(alive(pid)).toBe(false);
    // Idempotent: a second stop (signal handler + finally) returns the same result, no second kill.
    expect(await server.stop()).toEqual(exit);
  });

  it('stop() escalates to SIGKILL when the server ignores SIGTERM', async () => {
    const stubborn = join(work, 'stubborn.mjs');
    writeFileSync(
      stubborn,
      "import { createServer } from 'node:http';\nimport { readFileSync, readdirSync } from 'node:fs';\nimport { join } from 'node:path';\n" +
        "process.on('SIGTERM', () => {});\n" +
        'const [root, port] = process.argv.slice(2);\n' +
        "createServer((q, r) => { try { r.end(readFileSync(join(root, q.url.slice(1)))); } catch { r.writeHead(404).end(); } }).listen(Number(port), '127.0.0.1');\n",
    );
    const server = await startVerifiedServer({ root, entry: stubborn, stopTimeoutMs: 300 });
    const exit = await server.stop();
    expect(exit.signal).toBe('SIGKILL');
    expect(alive(server.pid)).toBe(false);
  });

  it('reports an unexpected termination after readiness', async () => {
    const server = await startVerifiedServer({ root });
    expect(server.exit()).toBeNull();
    process.kill(server.pid, 'SIGKILL');
    await new Promise((settle) => server.child.once('exit', settle));
    expect(server.exit()).toEqual({ code: null, signal: 'SIGKILL' });
    await server.stop(); // already gone: resolves immediately with the recorded exit
  });

  it('verifies every alias reaches the same process, and refuses an alias held by another server', async (context) => {
    const server = await startVerifiedServer({ root, aliases: ['localhost'] });
    try {
      expect(server.aliases.localhost).toBe(`http://localhost:${server.port}`);
    } finally {
      await server.stop();
    }
    // An IPv6 orphan on the port: 127.0.0.1 reaches our server, `localhost` may reach the orphan (macOS).
    let orphan;
    try {
      orphan = await rogue('::1', '<title>ORPHAN</title>');
    } catch {
      return context.skip();
    }
    const port = orphan.port;
    let first = true;
    const pickPort = async () => (first ? ((first = false), port) : freePort());
    const guarded = await startVerifiedServer({
      root,
      aliases: ['localhost'],
      pickPort,
      deadlineMs: 4000,
    });
    try {
      // Either the bind failed and another port was used, or `localhost` was proven to reach us.
      expect(guarded.aliases.localhost).toBe(`http://localhost:${guarded.port}`);
      const body = await (await fetch(`${guarded.aliases.localhost}/${guarded.noncePath}`)).text();
      expect(body.trim()).toBe(guarded.nonce);
    } finally {
      await guarded.stop();
    }
  });

  it('concurrent instances serving the same root never verify each other', async () => {
    const [a, b] = await Promise.all([
      startVerifiedServer({ root }),
      startVerifiedServer({ root }),
    ]);
    try {
      expect(a.port).not.toBe(b.port);
      expect(a.noncePath).not.toBe(b.noncePath);
      expect((await (await fetch(`${a.url}/${a.noncePath}`)).text()).trim()).toBe(a.nonce);
      expect((await (await fetch(`${b.url}/${b.noncePath}`)).text()).trim()).toBe(b.nonce);
      await a.stop();
      // Stopping one leaves the other's identity intact.
      expect((await (await fetch(`${b.url}/${b.noncePath}`)).text()).trim()).toBe(b.nonce);
    } finally {
      await Promise.all([a.stop(), b.stop()]);
    }
    expect(existsSync(join(root, a.noncePath))).toBe(false);
    expect(existsSync(join(root, b.noncePath))).toBe(false);
  });

  it('streams server output to a bounded log, including the exit', async () => {
    const noisy = join(work, 'noisy.mjs');
    writeFileSync(
      noisy,
      // Exit only once stdout is flushed: on macOS a pipe write is asynchronous.
      `process.stdout.write('x'.repeat(${SERVER_LOG_LIMIT * 2}), () => process.exit(3));\n`,
    );
    const logFile = join(work, 'server.log');
    await expect(
      startVerifiedServer({ root, entry: noisy, attempts: 1, deadlineMs: 5000, logFile }),
    ).rejects.toThrow(/code 3/);
    const text = readFileSync(logFile, 'utf8');
    expect(text.length).toBeLessThan(SERVER_LOG_LIMIT + 1024);
    expect(text.includes('[server log truncated]')).toBe(true);
  });
});
