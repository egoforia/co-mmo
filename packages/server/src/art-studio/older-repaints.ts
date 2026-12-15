import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { ArtManifest, OlderRepaint } from '@co-mmo/shared';
import type { ArtItem } from './types.ts';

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
 * picture changed after it was painted, oldest first.
 */
export function olderRepaints(shipped: ArtManifest, painted: ArtManifest, changed: Record<string, number>): OlderRepaint[] {
  const older: OlderRepaint[] = [];
  for (const [id, entry] of Object.entries(painted)) {
    const file = shipped[id]?.file.split('?')[0]!.replace(/^\//, '');
    const shippedAt = file ? changed[file] : undefined;
    if (!entry.redone || !shippedAt || shippedAt <= entry.redone) continue;
    older.push({ id, ...(entry.kind ? { kind: entry.kind } : {}), paintedAt: entry.redone, shippedAt });
  }
  return older.sort((a, b) => a.paintedAt - b.paintedAt || a.id.localeCompare(b.id));
}

/** Flags the Studio's cards whose picture is older than the shipped one, and gives back every such picture (olderRepaints). */
export function flagOlder(items: ArtItem[], shipped: ArtManifest, painted: ArtManifest, changed: Record<string, number> = {}): OlderRepaint[] {
  const older = olderRepaints(shipped, painted, changed);
  const ids = new Set(older.map((o) => o.id));
  for (const item of items) if (ids.has(item.id) && item.shippedBack) item.shippedNewer = true;
  return older;
}
