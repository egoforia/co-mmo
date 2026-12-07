import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { breakKeys, measureLands } from '../src/assets/land-quality.ts';

// The quality gate (docs/ground-and-water.md, The quality loop): every land's
// shipped ground and water pass the free checks. The breaks below were there
// when the gate came in; this list may only shrink. A repaint that fixes one
// takes it off; a new picture never adds one.
const KNOWN_BREAKS = new Set(['verdant-meadows:ground-busy']);

const anchors = fileURLToPath(new URL('../../../assets/anchors/', import.meta.url));
const read = (id: string) => readFile(resolve(anchors, `${id}.png`)).catch(() => undefined);

describe('the quality gate', () => {
  it('holds every painted land to the free ground and water checks', async () => {
    const lands = await measureLands(read);
    expect(lands.length).toBeGreaterThan(5);
    const found = lands.flatMap(breakKeys);
    expect(found.filter((k) => !KNOWN_BREAKS.has(k)), 'a land now breaks a ground or water rule').toEqual([]);
    expect([...KNOWN_BREAKS].filter((k) => !found.includes(k)), 'fixed: take these off KNOWN_BREAKS').toEqual([]);
  }, 30_000);
});
