// Hands found once are never paid for twice: a picture is known by its file's
// bytes, not its file name, so one that comes back unchanged (an earlier version put
// back, the shipped picture switched on again, a strip moved to another way)
// gets the hands found in it before, from the points kept now or from the
// archive of points that pictures had before they were replaced.

import { resolve } from 'node:path';
import type { ArtPoints } from '@co-mmo/shared';
import type { BothHands } from '../assets/points.ts';
import { KeptDoc } from '../kept-doc.ts';
import type { Kept } from '../kept.ts';

/** Points kept for one picture, with what they were found in. */
export interface Found extends ArtPoints {
  /** The file the points were found in, and a fingerprint of its pixels. */
  from: string;
  /** Both hands as answered, frame by frame, so one frame found again is set straight with the rest. */
  both?: BothHands[];
  /** The walk these hands were mirrored from, when they were not looked for in this one. */
  mirrored?: string;
}

/** Points a replaced picture had, kept by its bytes, and when they were put aside. */
type Archived = Omit<Found, 'from'> & { at: number };

/** How many replaced pictures' points are kept; the oldest go first. */
const ARCHIVE_SIZE = 4000;

/** The bytes part of a stamp (`file#sha#vN` gives `sha#vN`), which stays the same when only the file name changes. */
export function pixelsOf(from: string): string {
  return from.split('#').slice(1).join('#');
}

/** How many frames points were kept for. */
function framesOf(entry: Omit<Found, 'from'>): number {
  return entry.hands?.length ?? entry.leftHands?.length ?? 1;
}

/** True when kept points fit a picture of this kind and frame count. */
function fits(entry: Omit<Found, 'from'>, kind: 'hands' | 'grip', frames: number): boolean {
  return kind === 'grip' ? !entry.hands && !entry.leftHands : !entry.grip && framesOf(entry) === frames;
}

/**
 * Points that replaced pictures had, by bytes, frame count and art id, kept
 * with the other points. Each art id keeps its own, so one picture's
 * corrections are never lost to another's points for the same bytes.
 */
export class HandArchive {
  private entries?: Record<string, Archived>;
  private loading?: Promise<Record<string, Archived> | undefined>;
  private changed = false;

  constructor(
    private readonly kept: Kept | undefined,
    private readonly artDir: string,
  ) {}

  private get doc(): KeptDoc<Record<string, Archived>> {
    return new KeptDoc(this.kept, 'art-hands', 'archive', resolve(this.artDir, 'hand-archive.json'));
  }

  /**
   * One shared read, so a point kept while it is still loading is never lost
   * to a second read. A read that fails is tried again next time: an archive
   * that could not be read is never taken for an empty one and written over.
   */
  private load(): Promise<Record<string, Archived> | undefined> {
    this.loading ??= this.doc.read().then(
      (saved) => (this.entries = saved ?? {}),
      () => void (this.loading = undefined),
    );
    return this.loading;
  }

  /** Keeps the points a picture had before it is replaced, so they come back with it; refused while the archive cannot be read. */
  async remember(id: string, entry: Found | undefined): Promise<void> {
    if (!entry || entry.from.includes('#manual#')) return;
    const entries = await this.load();
    if (!entries) throw new Error('The hands kept for earlier pictures could not be read, so nothing is changed until they can.');
    const { from, ...points } = entry;
    entries[`${pixelsOf(from)}#f${framesOf(points)}#${id}`] = { ...points, at: Date.now() };
    const keys = Object.keys(entries);
    if (keys.length > ARCHIVE_SIZE) for (const key of keys.sort((a, b) => entries[a]!.at - entries[b]!.at).slice(0, keys.length - ARCHIVE_SIZE)) delete entries[key];
    this.changed = true;
  }

  /**
   * Points already found in these very bytes, first this picture's own (kept
   * under another file name, or put aside when it was replaced), then
   * another picture's (live, or the newest put aside). None when the bytes
   * were never looked at.
   */
  async recall(found: Record<string, Found>, id: string, kind: 'hands' | 'grip', frames: number, stamp: string): Promise<Found | undefined> {
    const bytes = `${pixelsOf(stamp)}#f${frames}#`;
    const own = found[id];
    const entries = (await this.load()) ?? {};
    const archived = (key: string | undefined) => (key && entries[key] && fits(entries[key], kind, frames) ? entries[key] : undefined);
    const newest = Object.keys(entries).filter((k) => k.startsWith(bytes) && archived(k)).sort((a, b) => entries[b]!.at - entries[a]!.at)[0];
    const points: Omit<Found, 'from'> | undefined =
      (own && pixelsOf(own.from) === pixelsOf(stamp) && fits(own, kind, frames) ? own : undefined) ??
      archived(`${bytes}${id}`) ??
      Object.values(found).find((f) => pixelsOf(f.from) === pixelsOf(stamp) && fits(f, kind, frames)) ??
      archived(newest);
    if (!points) return undefined;
    const { from: _from, at: _at, ...rest } = points as Found & { at?: number };
    return { ...rest, from: stamp };
  }

  /** Saves what was remembered since the last save; a failed write is tried again with the next one. */
  async save(): Promise<void> {
    if (!this.changed || !this.entries) return;
    this.changed = false;
    await this.doc.write(this.entries).catch((err: unknown) => {
      this.changed = true;
      throw err;
    });
  }
}
