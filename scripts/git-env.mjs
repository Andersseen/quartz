/**
 * Git environment isolation for tests (0.32).
 *
 * Git hooks export `GIT_INDEX_FILE` (and, in worktrees, `GIT_DIR`…). A child `git` inherits them, and
 * they win over `cwd`: a fixture repository in a temporary folder then reads and writes the REAL
 * index (0.31: a fixture path appeared in it during `git commit -a`). Every repository-local
 * variable git knows about is removed.
 */
import { execFileSync } from 'node:child_process';

/** The variables git itself lists as bound to one repository. */
export const localGitVariables = () =>
  execFileSync('git', ['rev-parse', '--local-env-vars'], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);

/** Remove them from `env` (default: this process, so every child inherits a clean one). */
export function isolateGitEnvironment(env = process.env) {
  for (const name of localGitVariables()) delete env[name];
  return env;
}
