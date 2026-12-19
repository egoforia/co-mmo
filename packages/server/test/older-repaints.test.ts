import { describe, expect, it } from 'vitest';
import type { ArtManifest } from '@co-mmo/shared';
import { flagOlder, lastChanges, olderRepaints, pickedIsStale, shippedChanges } from '../src/art-studio/older-repaints.ts';
import type { ArtItem } from '../src/art-studio/types.ts';
import { KeptOlder } from '../src/art-studio/kept-older.ts';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DAY = 86_400_000;
const at = (date: string) => Date.parse(`${date}T12:00:00Z`);

describe('pictures painted here that are older than the shipped ones', () => {
  const shipped: ArtManifest = {
    'hollow-mycelid': { file: 'art/hollow-mycelid.png', kind: 'monster', width: 160, height: 224 },
    'sanctum-meadow': { file: 'art/sanctum-meadow.png', kind: 'tile', width: 128, height: 128 },
    'woods-rock': { file: 'art/woods-rock.png', kind: 'prop', width: 128, height: 128 },
  };
  const painted: ArtManifest = {
    // Painted on the laptop a month before Style Bible v4 shipped a new one.
    'hollow-mycelid': { file: 'wished-art/redone/hollow-mycelid.png?v=a', kind: 'monster', width: 128, height: 128, redone: at('2026-11-05') },
    // Painted after the shipped one last changed: the Owner's newer choice.
    'sanctum-meadow': { file: 'wished-art/redone/sanctum-meadow.png?v=b', kind: 'tile', width: 128, height: 128, redone: at('2026-12-12') },
    // Painted first here, nothing shipped to compare with.
    'wished-thing': { file: 'wished-art/x.png', kind: 'prop', width: 128, height: 128, redone: at('2026-10-01') },
    // Painted by a painter without the redone mark: not a repaint.
    'woods-rock': { file: 'wished-art/woods-rock.png', kind: 'prop', width: 128, height: 128 },
  };
  const changed = { 'art/hollow-mycelid.png': at('2026-12-01'), 'art/sanctum-meadow.png': at('2026-12-01'), 'art/woods-rock.png': at('2026-12-01') };

  it('finds only repaints whose shipped picture changed after them', () => {
    expect(olderRepaints(shipped, painted, changed)).toEqual([{ id: 'hollow-mycelid', kind: 'monster', paintedAt: at('2026-11-05'), shippedAt: at('2026-12-01') }]);
  });

  it('stops flagging one the Owner kept, until the game ships a newer picture of it again', async () => {
    expect(olderRepaints(shipped, painted, changed, { 'hollow-mycelid': at('2026-12-01') })).toEqual([]);
    expect(olderRepaints(shipped, painted, { ...changed, 'art/hollow-mycelid.png': at('2026-12-20') }, { 'hollow-mycelid': at('2026-12-01') }).map((o) => o.id)).toEqual(['hollow-mycelid']);
    const keeper = new KeptOlder(undefined, await mkdtemp(join(tmpdir(), 'co-mmo-kept-')));
    expect(await keeper.keep([{ id: 'hollow-mycelid', shippedAt: at('2026-12-01') }, { id: '', shippedAt: 1 }])).toBe(1);
    expect(await keeper.all()).toEqual({ 'hollow-mycelid': at('2026-12-01') });
  });

  it('flags none when git could not tell when the shipped pictures changed', () => {
    expect(olderRepaints(shipped, painted, {})).toEqual([]);
  });

  it('flags the cards that can go back to their shipped picture', () => {
    const items = [{ id: 'hollow-mycelid', shippedBack: true }, { id: 'sanctum-meadow', shippedBack: true }] as ArtItem[];
    expect(flagOlder(items, shipped, painted, changed).map((o) => o.id)).toEqual(['hollow-mycelid']);
    expect(items.map((i) => i.shippedNewer)).toEqual([true, undefined]);
  });

  it('reads each file\'s newest change from git, newest first', () => {
    const log = `\0${at('2026-12-07') / 1000}\n\nart/frostpeak-water.png\n\0${at('2026-12-01') / 1000}\n\nart/frostpeak-water.png\nart/hollow-mycelid.png\n`;
    expect(lastChanges(log)).toEqual({ 'art/frostpeak-water.png': at('2026-12-07'), 'art/hollow-mycelid.png': at('2026-12-01') });
  });

  it('asks git once, and trusts no dates from a shallow copy', async () => {
    let asked = 0;
    const full = shippedChanges('/game/public', async (args) => (asked++, args[0] === 'rev-parse' ? 'false\n' : `\0${(at('2026-12-01') + DAY) / 1000}\n\nart/a.png\n`));
    expect(await full()).toEqual({ 'art/a.png': at('2026-12-02') });
    await full();
    expect(asked).toBe(2);
    expect(await shippedChanges('/game/public', async () => 'true\n')()).toEqual({});
    expect(await shippedChanges('/game/public', () => Promise.reject(new Error('no git')))()).toEqual({});
  });

  it('refuses to put the shipped picture over a repaint painted after the Owner picked it', () => {
    const now = { file: 'wished-art/redone/hollow-mycelid.png?v=b', kind: 'monster', width: 128, height: 128, redone: 2 };
    expect(pickedIsStale(now, '/wished-art/redone/hollow-mycelid.png?v=b')).toBeUndefined();
    expect(pickedIsStale(now, '/wished-art/redone/hollow-mycelid.png?v=a')).toMatch(/painted again since you picked it/);
    expect(pickedIsStale(now, undefined)).toBeUndefined();
    expect(pickedIsStale(undefined, '/wished-art/redone/hollow-mycelid.png?v=a')).toBeUndefined();
  });
});
