// The Owner's "Keep mine" on pictures painted here that are older than the
// shipped ones: looked at and kept on purpose, so the Studio stops flagging
// them (older-repaints.ts). Each is kept against the shipped picture the Owner
// saw; when the game ships a newer one again, it is flagged again.

import { resolve } from 'node:path';
import type { OlderRepaint } from '@co-mmo/shared';
import { KeptDoc } from '../kept-doc.ts';
import type { Kept } from '../kept.ts';

/** Pictures kept on purpose over their shipped one: art id to the shipped picture's time the Owner saw. */
export class KeptOlder {
  private readonly doc: KeptDoc<Record<string, number>>;

  constructor(kept: Kept | undefined, artDir: string) {
    this.doc = new KeptDoc(kept, 'art-studio', 'kept-older', resolve(artDir, 'kept-older.json'));
  }

  /** Every picture kept on purpose, and the shipped picture's time it was kept against. */
  async all(): Promise<Record<string, number>> {
    return (await this.doc.read().catch(() => undefined)) ?? {};
  }

  /** Keeps these pictures as they are: they are no longer flagged until the game ships a newer picture of them. */
  async keep(older: readonly Pick<OlderRepaint, 'id' | 'shippedAt'>[]): Promise<number> {
    const kept = await this.all();
    const valid = older.filter((o) => typeof o.id === 'string' && o.id && Number.isFinite(o.shippedAt));
    for (const o of valid) kept[o.id] = Math.max(kept[o.id] ?? 0, o.shippedAt);
    await this.doc.write(kept);
    return valid.length;
  }
}
