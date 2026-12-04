/** Vitest setup for projects whose tests run `git` in temporary repositories. */
import { isolateGitEnvironment } from './git-env.mjs';

isolateGitEnvironment();
