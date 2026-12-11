/**
 * Start `scripts/preview-static.mjs` for a consumer harness and PROVE that the address handed to the
 * browsers reaches that very server (0.28).
 *
 * Why: the CLI consumer used a random port in 4300-4799, started the server with its output discarded,
 * and treated "GET http://localhost:<port>/ answers" as ready. Two defects combined:
 *  - an orphan from an interrupted run holding the same port on the IPv6 wildcard (`*:4563`) does NOT make
 *    the new server's bind to `127.0.0.1:4563` fail on macOS, yet `localhost:4563` keeps reaching the
 *    orphan (which even answers 200 after a redirect), so readiness passed against the WRONG application;
 *  - the browsers then tested that application and failed with an unrelated locator error
 *    (`getByRole('button', { name: 'Details' })` not found).
 *
 * Contract now: the port comes from the OS (free on every interface), the server's own output is kept for
 * diagnostics, readiness requires a per-run nonce served from the root being tested, a server that exits
 * is detected immediately (not after a timeout) and retried on another port, and the URL uses the exact
 * loopback address that was verified.
 *
 * 0.34 (shared by the runtime consumer, which used to poll `localhost:<port>/forms` and accept any 200):
 *  - the nonce file name is per run, so two harnesses serving the same root cannot verify each other;
 *  - `aliases` (for example `localhost`) are verified to reach the same process before they are used;
 *  - the server's stdout/stderr can be streamed to a bounded log file for the run's evidence;
 *  - `exit` reports an unexpected termination while the browsers are running;
 *  - `stop()` returns a promise that settles only when the process has actually exited (SIGTERM, then
 *    SIGKILL after `stopTimeoutMs`), so cleanup never races a server that is still bound to its port.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
/** Prefix of the per-run nonce file written into the served root (`<prefix>-<id>.txt`). */
export const NONCE_FILE = '__quartz-consumer-run';
/** Upper bound of a server log written through `logFile`; later output is counted, not kept. */
export const SERVER_LOG_LIMIT = 256 * 1024;
const DEFAULT_ENTRY = resolve(HERE, '../preview-static.mjs');

/** A port that is free on the wildcard (dual-stack) address, which is stricter than `127.0.0.1`. */
export function freePort() {
  return new Promise((ok, fail) => {
    const probe = createServer();
    probe.once('error', fail);
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => ok(port));
    });
  });
}

/** The error line plus the last lines of the server's own output, for the failure message. */
function summarize(output) {
  const lines = output.join('').trim().split('\n').filter(Boolean);
  if (!lines.length) return '';
  const key = lines.find((line) => /Error|EADDRINUSE/.test(line));
  const shown = [...new Set([key, ...lines.slice(-2)].filter(Boolean))];
  return `\n      server output: ${shown.join(' | ')}`;
}

async function answersWithNonce(url, nonce) {
  try {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(2000) });
    return response.status === 200 && (await response.text()).trim() === nonce;
  } catch {
    return false;
  }
}

/**
 * @param {object} options
 * @param {string} options.root directory that is BOTH served at `/` and receives the nonce file
 * @param {string} [options.entry] server script, `node <entry> <root> <port>` (default: preview-static.mjs)
 * @param {(port:number) => {command:string, args:string[], cwd?:string, env?:object}} [options.launch]
 *   full control of the server process (for example the consumer's SSR server); it must serve `root` at `/`
 * @param {number} [options.attempts] ports to try before giving up
 * @param {number} [options.deadlineMs] per-attempt time for the server to answer with the nonce
 * @param {() => Promise<number>} [options.pickPort] test seam
 * @param {object} [options.env]
 * @param {string[]} [options.aliases] extra host names that must reach the same server (verified, not used for the URL)
 * @param {string} [options.logFile] append the server's stdout/stderr here, bounded by SERVER_LOG_LIMIT
 * @param {number} [options.stopTimeoutMs] grace period between SIGTERM and SIGKILL in `stop()`
 * @returns {Promise<{url:string, port:number, nonce:string, noncePath:string, child:import('node:child_process').ChildProcess,
 *   pid:number, aliases:Record<string,string>, exit:() => ({code:number|null, signal:string|null}|null),
 *   output:() => string, stop:() => Promise<{code:number|null, signal:string|null}>}>}
 */
export async function startVerifiedServer({
  root,
  entry = DEFAULT_ENTRY,
  launch,
  attempts = 5,
  deadlineMs = 15_000,
  pickPort = freePort,
  env = process.env,
  aliases = [],
  logFile,
  stopTimeoutMs = 5000,
}) {
  const nonce = randomBytes(16).toString('hex');
  const noncePath = `${NONCE_FILE}-${nonce.slice(0, 12)}.txt`;
  const nonceFile = join(root, noncePath);
  writeFileSync(nonceFile, nonce);
  let logged = 0;
  const log = (text) => {
    if (!logFile) return;
    const room = SERVER_LOG_LIMIT - logged;
    if (room <= 0) return;
    const slice = text.length > room ? `${text.slice(0, room)}\n[server log truncated]\n` : text;
    logged += text.length;
    appendFileSync(logFile, slice);
  };
  const failures = [];
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const port = await pickPort();
    const output = [];
    const spec = launch?.(port) ?? { command: process.execPath, args: [entry, root, String(port)] };
    log(`[harness] attempt ${attempt}: ${spec.command} ${spec.args.join(' ')} (port ${port})\n`);
    const child = spawn(spec.command, spec.args, {
      cwd: spec.cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: spec.env ?? env,
    });
    const keep = (chunk) => {
      if (output.length < 400) output.push(String(chunk));
      log(String(chunk));
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    let exited = null;
    const exitPromise = new Promise((settle) =>
      child.once('exit', (code, signal) => {
        exited = { code, signal };
        log(`[harness] server pid ${child.pid} exited (code ${code}, signal ${signal})\n`);
        settle(exited);
      }),
    );
    child.once('error', (error) => {
      exited = { code: null, signal: null, error: error.message };
    });
    const url = `http://127.0.0.1:${port}`;
    const deadline = Date.now() + deadlineMs;
    let ready = false;
    while (!exited && Date.now() < deadline) {
      if (await answersWithNonce(`${url}/${noncePath}`, nonce)) {
        ready = true;
        break;
      }
      await new Promise((tick) => setTimeout(tick, 100)); // poll interval of a readiness loop
    }
    // Every alias must reach this very process too (same nonce), or it must not be handed out.
    const verifiedAliases = {};
    const aliasFailures = [];
    if (ready && !exited)
      for (const host of aliases) {
        const aliasUrl = `http://${host}:${port}`;
        if (await answersWithNonce(`${aliasUrl}/${noncePath}`, nonce))
          verifiedAliases[host] = aliasUrl;
        else aliasFailures.push(host);
      }
    if (ready && !exited && !aliasFailures.length) {
      let stopping;
      return {
        url,
        port,
        nonce,
        noncePath,
        child,
        pid: child.pid,
        aliases: verifiedAliases,
        exit: () => exited,
        output: () => output.join(''),
        stop() {
          stopping ??= (async () => {
            rmSync(nonceFile, { force: true });
            if (exited) return exited;
            child.kill('SIGTERM');
            const timer = setTimeout(() => {
              if (!exited) child.kill('SIGKILL');
            }, stopTimeoutMs);
            const result = await exitPromise;
            clearTimeout(timer);
            return result;
          })();
          return stopping;
        },
      };
    }
    child.kill('SIGKILL');
    failures.push(
      `attempt ${attempt} on port ${port}: ${
        exited
          ? `server exited (${exited.error ?? `code ${exited.code}, signal ${exited.signal}`})`
          : aliasFailures.length
            ? `${aliasFailures.join(', ')} did not reach this run's server (another process may hold the port on that address)`
            : `did not answer with this run's nonce within ${deadlineMs} ms (another process may hold the port)`
      }${summarize(output)}`,
    );
  }
  rmSync(nonceFile, { force: true });
  throw new Error(`no verified static server for ${root}:\n  ${failures.join('\n  ')}`);
}
