import { readFile, stat } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import type { ArtManifest } from '@co-mmo/shared';
import { artFilePath } from './art-files.ts';

// Picture URLs that name their version (`?v=`), so the browser keeps each
// picture for good and a reload asks the server about none of them
// (serveFile in http.ts). The version is the file's size and change time:
// painting a picture again, or pulling a new one, gives it a new URL.

/** `file` with its version added, or as it is when it has one already or cannot be read. */
async function versioned(file: string, path: string | undefined): Promise<string> {
  if (file.includes('?') || !path) return file;
  try {
    const info = await stat(path);
    return `${file}?v=${Math.floor(info.mtimeMs).toString(36)}-${info.size.toString(36)}`;
  } catch {
    return file;
  }
}

/** A manifest whose files name their versions; `pathOf` finds the file on disk a URL names. */
async function withVersions(manifest: ArtManifest, pathOf: (file: string) => string | undefined): Promise<ArtManifest> {
  const entries = await Promise.all(Object.entries(manifest).map(async ([id, entry]) => [id, { ...entry, file: await versioned(entry.file, pathOf(entry.file)) }] as const));
  return Object.fromEntries(entries);
}

/** Painted art (served under /wished-art/ from `artDir`) with versions on its URLs. */
export function versionPainted(manifest: ArtManifest, artDir: string): Promise<ArtManifest> {
  return withVersions(manifest, (file) => artFilePath(artDir, `/${file.replace(/^\//, '')}`));
}

/**
 * The art shipped with the game, read from its manifest (`packages/client/public/art/manifest.json`),
 * with versions on its URLs. Its files lie beside the manifest's folder, as the client's public folder serves them.
 */
export async function versionShipped(manifestFile: string): Promise<ArtManifest> {
  const publicDir = dirname(dirname(manifestFile));
  const manifest = JSON.parse(await readFile(manifestFile, 'utf8')) as ArtManifest;
  return withVersions(manifest, (file) => {
    const path = normalize(join(publicDir, file));
    return path.startsWith(publicDir) ? path : undefined;
  });
}
