import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { findLostNullability } = require('./api-nullability.js');
const { describeExports } = require('./api-guard.js');

const dir = mkdtempSync(join(tmpdir(), 'quartz-nullability-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

let files = 0;
function surface(text) {
  const file = join(dir, `entry-${++files}.ts`);
  writeFileSync(file, text);
  return describeExports(file);
}

const source = surface(`
  export interface Box<T> { value: T }
  export class Picker { readonly date!: Box<Date | null>; readonly label?: string; count = 1 }
  export function find(id: string): Date | null { return null; }
`);

describe('published nullability', () => {
  it('accepts declarations that match the source', () => {
    expect(findLostNullability(source, source)).toEqual([]);
  });

  it('reports members and functions that lost a null or undefined', () => {
    const built = surface(`
      export interface Box<T> { value: T }
      export declare class Picker { readonly date: Box<Date>; readonly label: string; count: number }
      export declare function find(id: string): Date;
    `);
    const lost = findLostNullability(source, built).map((line) => line.split('\n')[0]);
    expect(lost).toEqual(['find() #1', 'Picker.date', 'Picker.label']);
  });

  it('leaves removed exports and members to the API guard', () => {
    expect(findLostNullability(source, surface('export class Picker { count = 1 }'))).toEqual([]);
  });
});
