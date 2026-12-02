import { describe, expect, it } from 'vitest';
// @ts-expect-error The guard is a plain script with no type declarations.
import { LINE_SLACK, NEW_FILE_LINES, compare, filesInCycles, importsOf, improvements, layerBreaks, looseCounts } from '../../../scripts/quality-guard.mjs';

// The quality guard (scripts/quality-guard.mjs, docs/ci.md): debt already in
// the code may not grow, and new code follows CLAUDE.md's rules.
const empty = { lines: {}, cycles: [], layers: [], unused: {}, any: {}, console: {}, docPaths: [] };

describe('quality guard', () => {
  it('passes when nothing got worse', () => {
    const base = { ...empty, lines: { 'packages/server/src/region.ts': 1343 }, unused: { 'a.ts': 2 } };
    expect(compare({ ...base, layers: [] }, base)).toEqual([]);
  });

  it('stops a new file over the limit, and a big file growing past its slack', () => {
    const base = { ...empty, lines: { 'big.ts': 900 } };
    expect(compare({ ...empty, lines: { 'big.ts': 900 + LINE_SLACK } }, base)).toEqual([]);
    const problems = compare({ ...empty, lines: { 'big.ts': 901 + LINE_SLACK, 'new.ts': NEW_FILE_LINES + 1 } }, base);
    expect(problems).toHaveLength(2);
    expect(problems.join('\n')).toMatch(/big\.ts grew/);
    expect(problems.join('\n')).toMatch(/new\.ts has 401 lines/);
  });

  it('counts per file, so a fix in one file does not pay for debt in another', () => {
    const base = { ...empty, any: { 'a.ts': 2, 'b.ts': 1 } };
    expect(compare({ ...empty, any: { 'a.ts': 1, 'b.ts': 2 } }, base)).toEqual(['b.ts has 2 `any` types (baseline 1).']);
    expect(improvements({ ...empty, any: { 'a.ts': 1, 'b.ts': 1 } }, base)).toBe(1);
  });

  it('finds files in import cycles, and names the ones that newly joined', () => {
    const graph = new Map([['a', ['b']], ['b', ['a']], ['c', ['a']], ['d', ['d2']], ['d2', []]]);
    expect(filesInCycles(graph)).toEqual(['a', 'b']);
    expect(compare({ ...empty, cycles: ['a', 'b', 'c'] }, { ...empty, cycles: ['a', 'b'] })[0]).toMatch(/c\b.*joined an import cycle|joined an import cycle: c/);
  });

  it('follows run-time imports only, through .js and index files', () => {
    const known = new Set(['packages/server/src/a.ts', 'packages/server/src/b/index.ts', 'packages/shared/src/index.ts', 'packages/server/src/c.ts']);
    const text = "import { x } from './b';\nimport type { Y } from './c.ts';\nimport { z } from '@co-mmo/shared';\nexport { w } from './c.js';\n";
    expect(importsOf('packages/server/src/a.ts', text, known)).toEqual(['packages/server/src/b/index.ts', 'packages/shared/src/index.ts', 'packages/server/src/c.ts']);
  });

  it('keeps shared free of server and client code', () => {
    expect(layerBreaks('packages/shared/src/a.ts', "import { s } from '../../server/src/store.ts';")).toHaveLength(1);
    expect(layerBreaks('packages/client/src/a.ts', "import { s } from '@co-mmo/server';")).toHaveLength(1);
    expect(layerBreaks('packages/server/src/a.ts', "import { s } from '@co-mmo/shared';")).toEqual([]);
  });

  it('counts any and console.log in code, not in comments', () => {
    expect(looseCounts("const a: any = 1; // as any\n/* console.log(1) */\nconsole.log(a as any);\nconst b: any[] = [];")).toEqual({ any: 3, console: 1 });
  });
});
