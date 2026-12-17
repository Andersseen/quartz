import { describe, expect, it } from 'vitest';
import { selectReleaseVersion } from './auto-dispatch.mjs';

const pair = (version) => ({ core: version, primitives: version });

describe('automatic release version selection', () => {
  it('dispatches only a new stable lockstep release', () => {
    expect(selectReleaseVersion(pair('0.18.0'), pair('0.19.0'), '0.19.0')).toBe('0.19.0');
    expect(selectReleaseVersion(pair('0.19.0'), pair('0.19.0'), '0.19.0')).toBeNull();
    expect(selectReleaseVersion(pair('0.19.0'), pair('0.19.1'), '0.19.1')).toBe('0.19.1');
  });

  it('rejects mismatched package or artifact versions', () => {
    expect(() =>
      selectReleaseVersion(pair('0.18.0'), { core: '0.19.0', primitives: '0.18.0' }, '0.19.0'),
    ).toThrow('must agree');
    expect(() => selectReleaseVersion(pair('0.18.0'), pair('0.19.0'), '0.18.0')).toThrow(
      'must agree',
    );
    expect(() =>
      selectReleaseVersion({ core: '0.17.0', primitives: '0.18.0' }, pair('0.19.0'), '0.19.0'),
    ).toThrow('did not agree');
  });

  it('refuses downgrades and leaves prerelease transitions manual', () => {
    expect(() => selectReleaseVersion(pair('0.19.0'), pair('0.18.0'), '0.18.0')).toThrow(
      'downgrade',
    );
    expect(selectReleaseVersion(pair('0.19.0'), pair('1.0.0-rc.0'), '1.0.0-rc.0')).toBeNull();
    expect(selectReleaseVersion(pair('1.0.0-rc.0'), pair('1.0.0'), '1.0.0')).toBeNull();
  });
});
