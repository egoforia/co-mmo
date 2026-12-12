// Kit houses kept between shot runs. Drawing every house a run needs takes
// most of a short run (50 s of an 81 s Sanctum shot on a 4-core machine, and
// minutes on a busy laptop), and the same code and kit sheets always draw
// the same houses. So a run's art folder links its `kit-houses/` to a folder
// named by a hash of everything that draws them; the game's own freshness
// check (`KitHouses.info`) still redraws a house whose paintings changed.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, resolve } from 'node:path';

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

/** True when the kept-houses folder belongs to whoever runs the shots (always, where there are no owners). */
function ownFolder(dir: string): boolean {
  return typeof process.getuid !== 'function' || statSync(dir).uid === process.getuid();
}

/**
 * Removes kept houses whose `house.json` is missing or not whole (a run stopped
 * while writing it), so they are drawn again instead of failing every run.
 * Returns how many were removed.
 */
export function dropBrokenHouses(kept: string): number {
  let dropped = 0;
  for (const e of readdirSync(kept, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    try {
      JSON.parse(readFileSync(join(kept, e.name, 'house.json'), 'utf8'));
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
 * undefined (nothing linked) when the folder belongs to another account.
 */
export function linkKeptHouses(repoRoot: string, artDir: string): string | undefined {
  const root = cacheRoot();
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const kept = join(root, `houses-${houseHash(repoRoot)}`);
  mkdirSync(kept, { recursive: true, mode: 0o700 });
  if (!ownFolder(root) || !ownFolder(kept)) {
    console.warn(`${kept} belongs to another account; drawing the kit houses fresh instead.`);
    return undefined;
  }
  dropBrokenHouses(kept);
  symlinkSync(kept, join(artDir, 'kit-houses'), 'dir');
  return kept;
}
