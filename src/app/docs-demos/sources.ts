/// <reference types="vite/types/importMeta.d.ts" />
/**
 * The source text of the live examples, for the Code view of the component pages. Every entry is
 * the file that runs (or, for the Core APIs without visual output, a `*.usage.ts` file with its own
 * unit test), so the code shown cannot drift from the behaviour. Loaded only when somebody opens it.
 */
const FILES = import.meta.glob<string>(
  ['./*.demo.ts', './*.demo.html', './*.usage.ts', './floating.demo-styles.ts'],
  { query: '?raw', import: 'default' },
);

export interface SourceFile {
  readonly name: string;
  readonly text: string;
}

/** File names of an example id, main file first. Empty when the example has no source. */
export function sourceNames(id: string): string[] {
  return [`${id}.demo.ts`, `${id}.demo.html`, `${id}.usage.ts`].filter(
    (name) => `./${name}` in FILES,
  );
}

/** Loads the files of an example, plus the shared styles file when the example imports it. */
export async function loadSources(id: string): Promise<SourceFile[]> {
  const read = async (name: string): Promise<SourceFile> => ({
    name,
    text: (await FILES[`./${name}`]()).trim(),
  });
  const files = await Promise.all(sourceNames(id).map(read));
  if (files.some((file) => file.text.includes("'./floating.demo-styles'")))
    files.push(await read('floating.demo-styles.ts'));
  return files;
}
