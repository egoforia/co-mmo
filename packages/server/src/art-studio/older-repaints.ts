import { execFile } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import type { ArtEntry, ArtManifest, OlderRepaint } from '@co-mmo/shared';
import sharp from 'sharp';
import { REDONE_ART_PATH, type ArtItem } from './types.ts';

// Pictures painted again here win over the ones that ship with the game, for
// good. When the game later ships a new picture of the same thing (Style
// Bible v4 repainted every asset on 2026-12-01), the older one painted here
// keeps showing and nothing said so: 75 such pictures were found on the
// Owner's laptop on 2026-12-14. Here each picture painted again is laid
// against when its shipped picture last changed on main, so the Studio can
// flag the older ones and put the shipped picture back.

/** Runs git and gives back what it printed. */
export type RunGit = (args: string[], cwd: string) => Promise<string>;

const runGit: RunGit = async (args, cwd) => (await promisify(execFile)('git', args, { cwd, maxBuffer: 64 * 1024 * 1024 })).stdout;

/**
 * When each shipped picture last changed on main, by its path from the site
 * root ("art/hollow-mycelid.png"), in ms: the time its change was merged,
 * read once from git and kept, since shipped art only changes with an update,
 * which restarts the game. Nothing when git cannot tell: no git, or a shallow
 * copy whose dates would all be the day it was copied.
 */
export function shippedChanges(publicDir: string, run: RunGit = runGit): () => Promise<Record<string, number>> {
  let read: Promise<Record<string, number>> | undefined;
  return () => (read ??= (async () => {
    if ((await run(['rev-parse', '--is-shallow-repository'], publicDir)).trim() !== 'false') return {};
    // Main's own line of history, each merge counted as the change it brought: when it reached main, not when it was first written.
    const log = await run(['log', '--first-parent', '-m', '--relative', '--name-only', '--format=%x00%ct', '--', 'art'], publicDir);
    return lastChanges(log);
  })().catch(() => ({})));
}

/** Reads `git log --name-only --format=%x00%ct`, newest first: each file's newest time, in ms. */
export function lastChanges(log: string): Record<string, number> {
  const changed: Record<string, number> = {};
  let at = 0;
  for (const line of log.split('\n')) {
    if (line.startsWith('\0')) at = Number(line.slice(1)) * 1000;
    else if (line && at && changed[line] === undefined) changed[line] = at;
  }
  return changed;
}

/**
 * Every picture painted here (`painted` entries marked `redone`) whose shipped
 * picture changed after it was painted, oldest first; not those the Owner kept
 * on purpose (`kept`, kept-older.ts) unless the shipped one changed again since.
 */
export function olderRepaints(shipped: ArtManifest, painted: ArtManifest, changed: Record<string, number>, kept: Record<string, number> = {}): OlderRepaint[] {
  const older: OlderRepaint[] = [];
  for (const [id, entry] of Object.entries(painted)) {
    const file = shipped[id]?.file.split('?')[0]!.replace(/^\//, '');
    const shippedAt = file ? changed[file] : undefined;
    if (!entry.redone || !shippedAt || shippedAt <= entry.redone || shippedAt <= (kept[id] ?? 0)) continue;
    older.push({ id, ...(entry.kind ? { kind: entry.kind } : {}), paintedAt: entry.redone, shippedAt });
  }
  return older.sort((a, b) => a.paintedAt - b.paintedAt || a.id.localeCompare(b.id));
}

/** Flags the Studio's cards whose picture is older than the shipped one, and gives back every such picture (olderRepaints). */
export function flagOlder(items: ArtItem[], shipped: ArtManifest, painted: ArtManifest, changed: Record<string, number> = {}, kept: Record<string, number> = {}): OlderRepaint[] {
  const older = olderRepaints(shipped, painted, changed, kept);
  const ids = new Set(older.map((o) => o.id));
  for (const item of items) if (ids.has(item.id) && item.shippedBack) item.shippedNewer = true;
  return older;
}

/**
 * Where an earlier version is put back: the picture's own file, or, for a
 * game picture showing its shipped one again (after "Use the shipped
 * picture"), a fresh file in `redoneDir`, so a repaint kept in Versions can
 * be brought back. Any old file there was put aside when the shipped one came
 * back, so it is cleared first and not kept twice.
 */
export async function restoreTarget(asset: string, current: string | undefined, shipped: ArtEntry | undefined, redoneDir: string): Promise<string | undefined> {
  if (current || !shipped) return current;
  const file = resolve(redoneDir, `${asset}.png`);
  await rm(file, { force: true });
  await mkdir(redoneDir, { recursive: true });
  return file;
}

/** The entry that shows a repaint brought back over its shipped picture, as saveEdit keeps one. */
export async function repaintEntry(asset: string, shipped: ArtEntry, file: string): Promise<ArtEntry> {
  const { width = shipped.width, height = shipped.height } = await sharp(file).metadata();
  return { ...shipped, file: `${REDONE_ART_PATH}/${asset}.png?v=${Date.now().toString(36)}`, width, height, redone: Date.now() };
}

/**
 * Why the shipped picture must not replace this repaint now: the Owner picked
 * the one served from `picked`, and another was painted since (a paint that
 * finished while a batch ran, or a request sent again). Nothing when it is
 * the same, or when no pick was named.
 */
export function pickedIsStale(now: ArtEntry | undefined, picked: string | undefined): string | undefined {
  if (!picked || !now || `/${now.file}` === picked) return undefined;
  return 'That picture was painted again since you picked it. Look at the new one first.';
}

/** Why a walk was not put back as asked, in the Owner's words (WalkPainter.restore and restoreShipped). */
export const WALK_NOT_BACK = {
  gone: 'That earlier walk is not there any more.',
  none: 'That walk already is the one the game ships.',
  changed: 'That walk was made again since you looked, so it was left as it is. Look again and choose.',
  unkept: 'That walk could not be put aside in its versions, so it was left as it is.',
  // Also while a clip of that way waits its turn: it would paint over the shipped walk.
  busy: 'A walk of that creature is being made right now. Try again once it is done.',
  unshipped: 'No walk ships with the game that way, so there is nothing to switch back to.',
} as const;
