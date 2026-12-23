'use strict';

/**
 * Fails when a `null` or `undefined` written in the source does not reach the published `.d.ts`.
 *
 * ng-packagr compiles with its own defaults when the build target names no `tsConfig`: without
 * `strictNullChecks`, `ModelSignal<Date | null>` is emitted as `ModelSignal<Date>` and nothing
 * fails. The API snapshot cannot notice it, because it is taken from the same declarations. This
 * check reads the public surface twice, from the source and from the build, and compares them.
 */

const path = require('path');
const { describeExports } = require('./api-guard');

const ROOT = path.resolve(__dirname, '..');

const ENTRY_POINTS = [
  ['packages/core/src/public-api.ts', 'packages/core/dist/types/quartz-headless-core.d.ts'],
  [
    'packages/primitives/src/public-api.ts',
    'packages/primitives/dist/types/quartz-headless-primitives.d.ts',
  ],
  [
    'packages/primitives/forms/src/public-api.ts',
    'packages/primitives/dist/types/quartz-headless-primitives-forms.d.ts',
  ],
];

const count = (text, word) => text.match(new RegExp(`\\b${word}\\b`, 'g'))?.length ?? 0;

/** Every rendered type of one export, keyed by where it is declared. */
function typesOf(entry) {
  const types = {};
  for (const [name, text] of Object.entries(entry.members ?? {})) types[`.${name}`] = text;
  (entry.signatures ?? []).forEach((text, index) => (types[`() #${index + 1}`] = text));
  // A type alias is copied verbatim into the declarations; only inferred types can degrade.
  if (entry.kind === 'const') types[''] = entry.type;
  return types;
}

/** @returns {string[]} one line per type that lost a `null` or `undefined` on its way to the build. */
function findLostNullability(source, built) {
  const lost = [];
  for (const [name, entry] of Object.entries(source)) {
    // Missing exports and members are the API guard's business.
    const published = built[name] ? typesOf(built[name]) : {};
    for (const [at, text] of Object.entries(typesOf(entry))) {
      const output = published[at];
      if (output === undefined) continue;
      if (['null', 'undefined'].some((word) => count(text, word) > count(output, word))) {
        lost.push(`${name}${at}\n        source:    ${text}\n        published: ${output}`);
      }
    }
  }
  return lost;
}

function checkNullability() {
  const lost = ENTRY_POINTS.flatMap(([source, built]) =>
    findLostNullability(
      describeExports(path.join(ROOT, source)),
      describeExports(path.join(ROOT, built)),
    ),
  );
  if (lost.length) {
    throw new Error(
      `${lost.length} published type(s) lost a null or undefined that the source declares:\n    ` +
        `${lost.join('\n    ')}\nCheck the \`tsConfig\` of the build targets in angular.json.`,
    );
  }
  console.log('✓ Published types keep every null and undefined of the source');
}

module.exports = { checkNullability, findLostNullability };
