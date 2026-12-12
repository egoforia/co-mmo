// Kit houses kept between shot runs. Drawing every house a run needs takes
// most of a short run (50 s of an 81 s Sanctum shot on a 4-core machine, and
// minutes on a busy laptop), and the same code and kit sheets always draw
// the same houses. So a run's art folder links its `kit-houses/` to a folder
// named by a hash of everything that draws them; the game's own freshness
// check (`KitHouses.info`) still redraws a house whose paintings changed.

import { createHash } from 'node:crypto';
import { accessSync, constants, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';

/** Folders and files whose contents decide how a kit house is drawn, from the repo root. */
export const HOUSE_INPUTS = [
  'packages/server/src/assets/building-kit',
  'packages/shared/src/building-kit',
  'assets/kit-sheets',
  // The picture library's version (sharp) draws and averages the houses.
  'package-lock.json',
];

/** Every file under `path`, sorted so the hash is the same on every machine. */
function filesUnder(path: string): string[] {
  if (!existsSync(path)) return [];
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((e) => filesUnder(join(path, e.name)));
}

/** A short hash of the house inputs in the checkout at `repoRoot`. */
export function houseHash(repoRoot: string): string {
  const hash = createHash('sha256');
  for (const input of HOUSE_INPUTS) {
    for (const file of filesUnder(resolve(repoRoot, input))) {
      hash.update(relative(repoRoot, file));
      hash.update('\0');
      hash.update(readFileSync(file));
      hash.update('\0');
    }
  }
  return hash.digest('hex').slice(0, 16);
}

/**
 * Where kept houses live: `SHOTS_CACHE`, or `~/.cache/co-mmo-shots` (shared by every
 * checkout). In the home folder rather than the shared temp folder, so another
 * account on the machine can't plant houses for later shots.
 */
export const cacheRoot = (): string => resolve(process.env.SHOTS_CACHE || join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'co-mmo-shots'));

/**
 * True when a kept-houses folder belongs to whoever runs the shots and no one else
 * may write in it (always true where there are no owners, as on Windows).
 */
function privateFolder(dir: string): boolean {
  if (typeof process.getuid !== 'function') return true;
  const st = statSync(dir);
  return st.uid === process.getuid() && (st.mode & 0o022) === 0;
}

/**
 * True when no other account can swap out a folder on the way to `dir`: every folder
 * above it belongs to whoever runs the shots or to root, and is either closed to
 * others' writes or sticky (like /tmp, where others can't rename what isn't theirs).
 */
function safeAncestors(dir: string): boolean {
  if (typeof process.getuid !== 'function') return true;
  const me = process.getuid();
  for (let d = dirname(dir); ; d = dirname(d)) {
    const st = statSync(d);
    if (st.uid !== me && st.uid !== 0) return false;
    if ((st.mode & 0o022) !== 0 && (st.mode & 0o1000) === 0) return false;
    if (dirname(d) === d) return true;
  }
}

/**
 * Removes kept houses whose `house.json` is missing or not whole (a run stopped
 * while writing it), or whose drawing failed, so they are drawn again instead of
 * failing every run.
 * Returns how many were removed.
 */
export function dropBrokenHouses(kept: string): number {
  let dropped = 0;
  for (const e of readdirSync(kept, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    try {
      // A drawing that failed is tried again on the next run, as it was before houses were kept.
      const house = JSON.parse(readFileSync(join(kept, e.name, 'house.json'), 'utf8')) as { failed?: unknown[] };
      if (house.failed?.length) throw new Error('failed drawing');
    } catch {
      rmSync(join(kept, e.name), { recursive: true, force: true });
      dropped++;
    }
  }
  return dropped;
}

/**
 * Links `<artDir>/kit-houses` to the kept houses for this checkout's code and
 * sheets, making the folder when it is new. Returns the folder linked to, or
 * undefined (nothing linked) when a folder is not private to whoever runs the shots.
 */
export function linkKeptHouses(repoRoot: string, artDir: string): string | undefined {
  const name = `houses-${houseHash(repoRoot)}`;
  let root = cacheRoot();
  let kept = join(root, name);
  const refuse = (dir: string) => {
    console.warn(`${dir} is not private to you (another account owns it or a folder above it, or may write in it); drawing the kit houses fresh instead.`);
    return undefined;
  };
  try {
    mkdirSync(root, { recursive: true, mode: 0o700 });
    // Work on the real path, so a link swapped in later can't redirect the run.
    root = realpathSync(root);
    kept = join(root, name);
    if (!safeAncestors(root)) return refuse(dirname(root));
    if (!privateFolder(root)) return refuse(root);
    mkdirSync(kept, { recursive: true, mode: 0o700 });
    if (!privateFolder(kept)) return refuse(kept);
    // A kept folder that can't take new houses would make drawing fail later, after the link is in place.
    accessSync(kept, constants.W_OK);
    dropBrokenHouses(kept);
  } catch (err) {
    // A home folder that can't be written (read-only, full, a kept folder we may not clean): draw this run's houses fresh, as before.
    console.warn(`Kit houses can't be kept in ${root} (${(err as Error).message}); drawing them fresh instead.`);
    return undefined;
  }
  try {
    symlinkSync(kept, join(artDir, 'kit-houses'), 'dir');
  } catch (err) {
    console.warn(`Kit houses can't be linked from ${artDir} (${(err as Error).message}); drawing them fresh instead.`);
    return undefined;
  }
  return kept;
}
