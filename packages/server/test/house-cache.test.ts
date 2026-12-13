import { chmodSync, existsSync, mkdirSync, mkdtempSync, readlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { dropBrokenHouses, houseHash, linkKeptHouses } from '../shots/house-cache.ts';

/** A tiny pretend checkout with one file in each kind of house input. */
function fakeRepo(): string {
  const root = mkdtempSync(join(tmpdir(), 'house-cache-'));
  mkdirSync(join(root, 'packages/server/src/assets/building-kit'), { recursive: true });
  mkdirSync(join(root, 'packages/shared/src/building-kit'), { recursive: true });
  mkdirSync(join(root, 'assets/kit-sheets/temple-stone'), { recursive: true });
  writeFileSync(join(root, 'packages/server/src/assets/building-kit/house-build.ts'), 'draw');
  writeFileSync(join(root, 'packages/shared/src/building-kit/houses.ts'), 'shape');
  writeFileSync(join(root, 'assets/kit-sheets/temple-stone/wall.png'), 'paint');
  writeFileSync(join(root, 'package-lock.json'), '{}');
  return root;
}

const cacheBefore = process.env.SHOTS_CACHE;
afterEach(() => {
  if (cacheBefore === undefined) delete process.env.SHOTS_CACHE;
  else process.env.SHOTS_CACHE = cacheBefore;
});

describe('kept kit houses for shots', () => {
  it('names the same inputs the same in every checkout, and anything that draws houses changes the name', () => {
    const a = fakeRepo(), b = fakeRepo();
    expect(houseHash(a)).toBe(houseHash(b));
    for (const file of ['packages/server/src/assets/building-kit/house-build.ts', 'packages/shared/src/building-kit/houses.ts', 'assets/kit-sheets/temple-stone/wall.png', 'package-lock.json']) {
      const changed = fakeRepo();
      writeFileSync(join(changed, file), 'different');
      expect(houseHash(changed), file).not.toBe(houseHash(a));
    }
    // Code elsewhere does not draw houses, so it keeps them.
    writeFileSync(join(b, 'README.md'), 'words');
    expect(houseHash(b)).toBe(houseHash(a));
  });

  it("links a run's kit-houses folder to the kept one", () => {
    const repo = fakeRepo();
    process.env.SHOTS_CACHE = mkdtempSync(join(tmpdir(), 'house-cache-kept-'));
    const art = mkdtempSync(join(tmpdir(), 'house-cache-art-'));
    const kept = linkKeptHouses(repo, art);
    expect(kept).toBe(join(process.env.SHOTS_CACHE, `houses-${houseHash(repo)}`));
    expect(readlinkSync(join(art, 'kit-houses'))).toBe(kept);
  });

  it('draws again a kept house whose house.json was cut short or whose drawing failed, and keeps the whole ones', () => {
    const kept = mkdtempSync(join(tmpdir(), 'house-cache-broken-'));
    for (const [key, text] of [['whole', '{"views":[],"failed":[]}'], ['cut', '{"views":['], ['empty', null], ['failed', '{"views":[],"failed":["no sheet"]}']] as const) {
      mkdirSync(join(kept, key));
      if (text !== null) writeFileSync(join(kept, key, 'house.json'), text);
    }
    expect(dropBrokenHouses(kept)).toBe(3);
    expect(existsSync(join(kept, 'whole'))).toBe(true);
    expect(existsSync(join(kept, 'cut'))).toBe(false);
    expect(existsSync(join(kept, 'empty'))).toBe(false);
    expect(existsSync(join(kept, 'failed'))).toBe(false);
  });

  it('does not use a kept-houses folder others may write in', () => {
    const repo = fakeRepo();
    process.env.SHOTS_CACHE = mkdtempSync(join(tmpdir(), 'house-cache-open-'));
    chmodSync(process.env.SHOTS_CACHE, 0o777);
    const art = mkdtempSync(join(tmpdir(), 'house-cache-art-'));
    expect(linkKeptHouses(repo, art)).toBeUndefined();
    expect(existsSync(join(art, 'kit-houses'))).toBe(false);
  });

  it('draws fresh when the kept-houses folder cannot be made', () => {
    const blocker = join(mkdtempSync(join(tmpdir(), 'house-cache-file-')), 'not-a-folder');
    writeFileSync(blocker, 'a file where the folder would go');
    process.env.SHOTS_CACHE = join(blocker, 'cache');
    const art = mkdtempSync(join(tmpdir(), 'house-cache-art-'));
    expect(linkKeptHouses(fakeRepo(), art)).toBeUndefined();
  });
  it('draws fresh when the run cannot link its kit-houses folder', () => {
    process.env.SHOTS_CACHE = mkdtempSync(join(tmpdir(), 'house-cache-link-'));
    const art = mkdtempSync(join(tmpdir(), 'house-cache-art-'));
    writeFileSync(join(art, 'kit-houses'), 'something already there');
    expect(linkKeptHouses(fakeRepo(), art)).toBeUndefined();
  });
  it('does not use a kept-houses folder under a folder others may write in', () => {
    const open = mkdtempSync(join(tmpdir(), 'house-cache-shared-'));
    chmodSync(open, 0o777);
    process.env.SHOTS_CACHE = join(open, 'cache');
    const art = mkdtempSync(join(tmpdir(), 'house-cache-art-'));
    expect(linkKeptHouses(fakeRepo(), art)).toBeUndefined();
    expect(existsSync(join(art, 'kit-houses'))).toBe(false);
  });

});
