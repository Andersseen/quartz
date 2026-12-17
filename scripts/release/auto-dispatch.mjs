import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function selectReleaseVersion(previous, current, packedVersion) {
  if (current.core !== current.primitives || current.core !== packedVersion)
    throw new Error('Current Core, Primitives and packed versions must agree');
  if (previous.core !== previous.primitives)
    throw new Error('Previous Core and Primitives versions did not agree');
  if (previous.core === current.core) return null;
  // Beta and RC releases keep their explicit maintainer dispatch and stability evidence.
  if (!stable.test(previous.core) || !stable.test(current.core)) return null;
  const before = previous.core.split('.').map(BigInt);
  const after = current.core.split('.').map(BigInt);
  for (let i = 0; i < before.length; i++) {
    if (after[i] === before[i]) continue;
    if (after[i] < before[i]) throw new Error('Automatic release refuses a version downgrade');
    return current.core;
  }
  return null;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const before = process.env['PREVIOUS_SHA'];
  if (!/^[0-9a-f]{40}$/.test(before ?? '') || /^0+$/.test(before))
    throw new Error('A real previous main commit is required');
  const manifests = (read) =>
    Object.fromEntries(
      ['core', 'primitives'].map((name) => [
        name,
        JSON.parse(read(`packages/${name}/package.json`)).version,
      ]),
    );
  const previous = manifests((path) =>
    execFileSync('git', ['show', `${before}:${path}`], { encoding: 'utf8' }),
  );
  const current = manifests((path) => readFileSync(path, 'utf8'));
  const version = selectReleaseVersion(previous, current, process.env['PACKED_VERSION']);
  if (version) console.log(version);
}
