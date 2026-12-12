// Kit houses kept between shot runs. Drawing every house a run needs takes
// most of a short run (50 s of an 81 s Sanctum shot on a 4-core machine, and
// minutes on a busy laptop), and the same code and kit sheets always draw
// the same houses. So a run's art folder links its `kit-houses/` to a folder
// named by a hash of everything that draws them; the game's own freshness
// check (`KitHouses.info`) still redraws a house whose paintings changed.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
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

/** Where kept houses live: `SHOTS_CACHE`, or a folder in the system's temp folder (shared by every checkout). */
export const cacheRoot = (): string => resolve(process.env.SHOTS_CACHE || join(tmpdir(), 'co-mmo-shots-cache'));

/**
 * Links `<artDir>/kit-houses` to the kept houses for this checkout's code and
 * sheets, making the folder when it is new. Returns the folder linked to.
 */
export function linkKeptHouses(repoRoot: string, artDir: string): string {
  const kept = join(cacheRoot(), `houses-${houseHash(repoRoot)}`);
  mkdirSync(kept, { recursive: true });
  symlinkSync(kept, join(artDir, 'kit-houses'), 'dir');
  return kept;
}
