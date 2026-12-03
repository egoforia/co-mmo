import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { groundWordWarnings, type GroundWords } from '@co-mmo/shared';
import { account, api, start, stop } from './helpers.ts';

const root = resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const calm: GroundWords = {
  structure: 'packed dark earth with faint soft unevenness', shapes: 'three or four low worn dips; nothing lying on it',
  main: 'dark earth (#4a4038)', second: 'a barely different earth (#453c35)', details: 'very low contrast', mood: 'damp, hushed',
};

describe('ground words', () => {
  it('finds what went wrong for grounds before, and passes calm words', () => {
    expect(groundWordWarnings(calm)).toEqual([]);
    const busy = groundWordWarnings({
      ...calm, structure: 'polished faceted flagstones like the sanctum flagstones, six tiles across, with pebbles, roots and skulls', shapes: 'many cracks in a grid',
      second: 'pale stone (#9a9a9a)',
    }, 60);
    expect(busy.join('\n')).toMatch(/facet/);
    expect(busy.join('\n')).toMatch(/polished/);
    expect(busy.join('\n')).toMatch(/grid/);
    expect(busy.join('\n')).toMatch(/like the sanctum flagstones/);
    expect(busy.join('\n')).toMatch(/3 kinds of things lying on it/);
    expect(busy.join('\n')).toMatch(/Count its shapes/);
    expect(busy.join('\n')).toMatch(/six tiles across/);
    expect(busy.join('\n')).toMatch(/far apart/);
    expect(busy.join('\n')).toMatch(/almost as light as the water/);
    expect(groundWordWarnings({ ...calm, main: 'earth' })).toEqual([expect.stringMatching(/colour code/)]);
    expect(groundWordWarnings({ ...calm, structure: 'mossy ground of Mirage Desert' })).toEqual([expect.stringMatching(/Mirage Desert/)]);
  });

  it('paints a ground from the Owner’s own words until the usual ones are put back', async () => {
    try {
      const { base, store } = await start({ anchorDir: join(root, 'assets/anchors'), shippedArt: join(root, 'packages/client/public/art/manifest.json') });
      const owner = account(store, 'Ego', 'owner');
      const review = async () => (await api(base, '/api/admin/art/review', owner.token, 'POST', { what: 'paint', asset: 'woods-path' })).body;
      const prompt = (r: Record<string, any>) => String(r.parts[0].recipe.steps[0].prompt);
      const first = await review();
      expect(first.ground).toMatchObject({ saved: false, warnings: [], words: { main: expect.stringMatching(/#4a4038/) } });
      expect((await api(base, '/api/admin/art/review', owner.token, 'POST', { what: 'paint', asset: 'woods-moss' })).body.ground.neighbour).toBeGreaterThan(0);

      const words = { ...calm, structure: 'cold grey ash packed flat', main: 'cold ash (#3a3a3c)', second: 'a barely different ash (#363638)' };
      expect((await api(base, '/api/admin/art/ground-words', owner.token, 'POST', { asset: 'woods-path', words })).status).toBe(200);
      const own = await review();
      expect(own.ground).toMatchObject({ saved: true, words: { structure: 'cold grey ash packed flat' } });
      expect(prompt(own)).toContain('cold grey ash packed flat');
      expect(prompt(own)).toContain('#3a3a3c');
      expect(own.fingerprint).not.toBe(first.fingerprint);

      await api(base, '/api/admin/art/ground-words', owner.token, 'POST', { asset: 'woods-path', words: null });
      expect(prompt(await review())).toBe(prompt(first));
      expect((await api(base, '/api/admin/art/ground-words', owner.token, 'POST', { asset: 'woods-tree-a', words })).body.message).toMatch(/Only plain grounds/);
      expect((await api(base, '/api/admin/art/ground-words', owner.token, 'POST', { asset: 'woods-path', words: { nope: 1 } })).status).toBe(400);
      expect((await review()).ground.saved).toBe(false);
      expect((await api(base, '/api/admin/art/review', owner.token, 'POST', { what: 'paint', asset: 'woods-tree-a' })).body.ground).toBeUndefined();
    } finally {
      await stop();
    }
  }, 30_000);
});
