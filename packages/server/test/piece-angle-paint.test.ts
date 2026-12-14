import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { account, api, app, start, stop } from './helpers.ts';

const repo = resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const anchorDir = join(repo, 'assets/anchors');

describe("a set piece's other ways", () => {
  it('are reviewed and painted from the piece as painted, beside it', async () => {
    try {
      const dir = await mkdtemp(join(tmpdir(), 'angles-'));
      // Shipped already, so start-up paints nothing and the piece has a picture to send along.
      const shipped = join(dir, 'shipped.json');
      await writeFile(shipped, JSON.stringify({ 'sea-cave-boulder': { file: 'art/sea-cave-boulder.png', kind: 'set-piece', width: 256, height: 192 } }));
      const { base, store, painter } = await start({ shippedArt: shipped, anchorDir });
      const owner = account(store, 'Ego', 'owner');
      const asset = 'sea-cave-boulder--behind';
      const review = await api(base, '/api/admin/art/review', owner.token, 'POST', { what: 'paint', asset });
      expect(review.status).toBe(200);
      const step = review.body.parts[0].recipe.steps[0];
      expect(step.prompt).toContain('seen from BEHIND');
      expect(step.prompt).toContain('Footprint');
      expect((await api(base, '/api/admin/art/angles?asset=sea-cave-boulder', owner.token)).body).toEqual({});
      const painted = await api(base, '/api/admin/art/paint', owner.token, 'POST', { asset, approved: review.body.fingerprint });
      expect(painted.status).toBe(202);
      await app!.art.idle();
      expect((painter as unknown as { prompts: string[] }).prompts.at(-1)).toContain('seen from BEHIND');
      const { body: art } = await api(base, '/api/art', owner.token);
      expect(art[asset]).toMatchObject({ redone: expect.any(Number) });
      expect((await api(base, '/api/admin/art/angles?asset=sea-cave-boulder', owner.token)).body).toEqual({ behind: expect.stringMatching(/^\/wished-art\/redone\/sea-cave-boulder--behind\.png\?v=/) });
    } finally {
      await stop();
    }
  }, 30_000);
});
