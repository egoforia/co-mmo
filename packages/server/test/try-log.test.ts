import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { GroundCheck } from '../src/art-studio/ground-check.ts';
import { madeBy, oneWord, TryLog } from '../src/art-studio/try-log.ts';
import { account, api, start, stop } from './helpers.ts';

// The try log (docs/ground-and-water.md, The quality loop): every ground
// painted is written down with its checks, and the Owner's verdicts on them
// are what the limits are tuned from.

const root = resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const check: GroundCheck = {
  kind: 'water', version: 'current', measures: { spread: 3, grain: 1 },
  rows: [{ id: 'spread', label: 'Big contrast', value: '3', pass: true }, { id: 'water', label: 'Apart from its ground', value: '4', pass: false }],
};

describe('the try log', () => {
  it('writes down each paint with its checks and keeps the newest verdict', async () => {
    const log = new TryLog(undefined, await mkdtemp(join(tmpdir(), 'tries-')));
    await log.painted('woods-pool', check, { model: 'm', usd: 0.035, prompt: 'dark water' }, 1000);
    await log.painted('woods-pool', check, { model: 'm', usd: 0.035, prompt: 'darker water' }, 2000);
    const judged = await log.judge('woods-pool', 'close', 'flat', async () => undefined);
    expect(judged).toMatchObject({ at: 2000, verdict: 'close', reason: 'flat', failed: ['water'], measures: { spread: 3 } });
    await log.judge('woods-pool', 'keep', undefined, async () => undefined);
    const tries = await log.list('woods-pool');
    expect(tries.map((t) => [t.at, t.verdict ?? null, t.reason ?? null])).toEqual([[2000, 'keep', null], [1000, null, null]]);
  });

  it('writes down a picture painted before the log began when it is judged', async () => {
    const log = new TryLog(undefined, await mkdtemp(join(tmpdir(), 'tries-')));
    const got = await log.judge('woods-moss', 'wrong', 'busy', async () => ({ check, made: {} }));
    expect(got).toMatchObject({ asset: 'woods-moss', verdict: 'wrong', kind: 'water' });
    await expect(log.judge('woods-tree-a', 'keep', undefined, async () => undefined)).rejects.toThrow(/Only a painted ground/);
    await expect(log.judge('woods-moss', 'nice' as never, undefined, async () => undefined)).rejects.toThrow(/keep, close or wrong/);
  });

  it('keeps reasons to one plain word and reads what made a picture from its recipe', () => {
    expect(oneWord('  Too Busy!  ')).toBe('too');
    expect(oneWord('flat.')).toBe('flat');
    expect(oneWord('   ')).toBeUndefined();
    expect(madeBy({ at: 1, steps: [{ label: 'x', media: 'picture', provider: 'p', model: 'gem', prompt: 'words', pictures: [], settings: [], usd: 0.04 }] })).toEqual({ model: 'gem', usd: 0.04, prompt: 'words' });
    expect(madeBy(undefined)).toEqual({});
  });

  it('answers the Studio Inspector: a verdict on the ground shown now, then its tries', async () => {
    try {
      const art = join(root, 'packages/client/public/art');
      const { base, store } = await start({ anchorDir: join(root, 'assets/anchors'), shippedArt: join(art, 'manifest.json') });
      const owner = account(store, 'Ego', 'owner');
      const judged = await api(base, '/api/admin/art/try-verdict', owner.token, 'POST', { asset: 'woods-path', verdict: 'keep', reason: 'calm' });
      expect(judged.body).toMatchObject({ asset: 'woods-path', verdict: 'keep', reason: 'calm', kind: 'ground' });
      expect(judged.body.measures.spread).toBeGreaterThan(0);
      const listed = (await api(base, '/api/admin/art/tries?asset=woods-path', owner.token)).body;
      expect(listed.tries).toHaveLength(1);
      expect((await api(base, '/api/admin/art/try-verdict', owner.token, 'POST', { asset: 'woods-tree-a', verdict: 'keep' })).status).toBe(409);
    } finally {
      await stop();
    }
  }, 30_000);
});
