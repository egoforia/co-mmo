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

  it('paints a pick of three as one batch and puts back the one picked', async () => {
    // The picture shown now is made at `now`; each paint moves the one before it to a kept version.
    let now = 0;
    const restored: string[] = [];
    const log = new TryLog(undefined, await mkdtemp(join(tmpdir(), 'tries-')), {
      shown: async () => ({ check, made: { model: 'm', madeAt: now } }),
      versions: async () => [{ id: 'v2', url: '/h/v2.png', recipe: { at: 2, steps: [] } }, { id: 'v1', url: '/h/v1.png', recipe: { at: 1, steps: [] } }],
      url: async () => 'wished-art/redone/woods-pool.png',
      restore: async (_asset, version) => void restored.push(version),
    });
    log.expect('woods-pool', 3);
    for (const at of [1, 2, 3]) {
      now = at;
      await log.logShown('woods-pool');
    }
    const tries = await log.shownList('woods-pool');
    const batch = tries.filter((t) => t.batch);
    expect(batch.map((t) => [t.madeAt, t.shown, t.url])).toEqual([[3, true, '/wished-art/redone/woods-pool.png'], [2, false, '/h/v2.png'], [1, false, '/h/v1.png']]);
    expect(tries).toHaveLength(3);
    const first = batch[2]!;
    const picked = await log.pick('woods-pool', first.id, 'calm');
    expect(restored).toEqual(['v1']);
    expect(picked).toMatchObject({ picked: true, verdict: 'keep', reason: 'calm' });
    expect((await log.list('woods-pool')).filter((t) => t.batch).map((t) => t.picked)).toEqual([false, false, true]);
    // The paint after the three is on its own.
    now = 4;
    await log.logShown('woods-pool');
    const after = (await log.list('woods-pool'))[0]!;
    expect([after.madeAt, after.batch]).toEqual([4, undefined]);
  });

  it('keeps reasons to one plain word and reads what made a picture from its recipe', () => {
    expect(oneWord('  Too Busy!  ')).toBe('too');
    expect(oneWord('flat.')).toBe('flat');
    expect(oneWord('   ')).toBeUndefined();
    expect(madeBy({ at: 1, steps: [{ label: 'x', media: 'picture', provider: 'p', model: 'gem', prompt: 'words', pictures: [], settings: [], usd: 0.04 }] })).toEqual({ model: 'gem', usd: 0.04, prompt: 'words', madeAt: 1 });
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
