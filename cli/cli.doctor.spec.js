'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { diagnose } = require('./commands/doctor');

/** 0.34: `quartz doctor` reports the installed environment of a project, read-only. */
const created = [];
const tmp = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quartz-doctor-'));
  created.push(dir);
  return dir;
};
afterAll(() => created.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
const write = (dir, rel, value) => {
  const file = path.join(dir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
};
const ANGULAR_ENGINES = '^20.19.0 || ^22.12.0 || >=24.0.0';
function project({
  angular = '21.2.25',
  core = '0.17.0',
  primitives = '0.17.0',
  forms = true,
  source,
} = {}) {
  const dir = tmp();
  write(dir, 'package.json', { name: 'app', private: true });
  const pkg = (name, version, extra = {}) =>
    write(dir, `node_modules/${name}/package.json`, { name, version, ...extra });
  pkg('@angular/core', angular, { engines: { node: ANGULAR_ENGINES } });
  pkg('@angular/common', angular);
  if (forms) pkg('@angular/forms', angular);
  pkg('rxjs', '7.8.2');
  const peers = {
    '@angular/core': '^21.2.0 || ^22.0.0',
    '@angular/common': '^21.2.0 || ^22.0.0',
    rxjs: '^7.8.0',
  };
  if (core) pkg('@quartz-headless/core', core, { peerDependencies: peers });
  if (primitives)
    pkg('@quartz-headless/primitives', primitives, {
      peerDependencies: {
        ...peers,
        '@quartz-headless/core': `^${primitives}`,
        '@angular/forms': '^21.2.0 || ^22.0.0',
      },
      peerDependenciesMeta: { '@angular/forms': { optional: true } },
    });
  if (source) write(dir, 'src/app/app.ts', source);
  return dir;
}
const status = (report, id) => report.checks.find((c) => c.id === id)?.status;

describe('quartz doctor', () => {
  it('passes a supported, matching installation', () => {
    const report = diagnose(project(), { nodeVersion: 'v22.23.1' });
    expect(report.schema).toBe('quartz-doctor/1');
    expect(report.ok).toBe(true);
    expect(report.versions['@quartz-headless/core']).toBe('0.17.0');
  });

  it('fails an Angular version outside the declared peer range', () => {
    const report = diagnose(project({ angular: '21.0.5' }), { nodeVersion: 'v22.23.1' });
    expect(report.ok).toBe(false);
    expect(status(report, 'peer @quartz-headless/core → @angular/core')).toBe('fail');
  });

  it('fails mismatched Quartz packages', () => {
    const report = diagnose(project({ primitives: '0.16.0' }), { nodeVersion: 'v22.23.1' });
    expect(status(report, 'quartz-lockstep')).toBe('fail');
    expect(status(report, 'peer @quartz-headless/primitives → @quartz-headless/core')).toBe('fail');
  });

  it('accepts a missing optional @angular/forms and fails a missing Quartz', () => {
    expect(diagnose(project({ forms: false }), { nodeVersion: 'v22.23.1' }).ok).toBe(true);
    expect(status(diagnose(project({ core: null, primitives: null })), 'quartz-installed')).toBe(
      'fail',
    );
  });

  it('fails a Node version Angular does not support', () => {
    expect(status(diagnose(project(), { nodeVersion: 'v20.11.0' }), 'node-for-angular')).toBe(
      'fail',
    );
  });

  it('reports deep imports and does not modify the project', () => {
    const dir = project({
      source:
        "import { X } from '@quartz-headless/core/src/overlay';\nimport { Y } from '@quartz-headless/primitives/forms';\n",
    });
    const before = fs.readdirSync(dir, { recursive: true }).sort();
    const report = diagnose(dir, { nodeVersion: 'v22.23.1' });
    const check = report.checks.find((c) => c.id === 'public-entry-points');
    expect(check.status).toBe('fail');
    expect(check.detail).toEqual(['src/app/app.ts: @quartz-headless/core/src/overlay']);
    expect(fs.readdirSync(dir, { recursive: true }).sort()).toEqual(before);
  });

  it('is reachable as `quartz doctor` and prints JSON', () => {
    const dir = project();
    let out;
    try {
      out = execFileSync(
        process.execPath,
        [path.join(__dirname, 'bin/quartz.js'), 'doctor', '--project', dir],
        {
          encoding: 'utf8',
        },
      );
    } catch (error) {
      out = error.stdout; // exit 1 only if the running Node is outside Angular's engines
    }
    expect(JSON.parse(out).project).toBe(path.basename(dir));
  });
});
