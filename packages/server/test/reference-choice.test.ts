import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BUILDING_STYLES, buildingArtIds } from '@co-mmo/shared';
import { annotateReview, pictureUse, ReferenceDefaults, versionWarning } from '../src/art-studio/reference-choice.ts';
import type { ArtReview, LandView } from '../src/art-studio/types.ts';
import { account, api, start, stop } from './helpers.ts';

const anchorDir = join(resolve(fileURLToPath(new URL('../../../', import.meta.url))), 'assets/anchors');

const lands: LandView[] = [
  // The galleon is drawn with its kit's deck and hull, not its style's floor and wall.
  { biome: 'sunlit-shore', map: { buildings: [{ style: 'shore-sunken-galleon', art: { floor: 'galleon-deck', wall: 'galleon-hull' } }, { style: 'shore-coral-palace' }], storeys: [] } },
  { biome: 'sanctum', map: { buildings: [{ style: 'sanctum-inn' }], storeys: [] } },
];
const biomeOf = (id: string) => ({ 'murkmire-swamp-ground': 'murkmire-swamp', 'shore-sand': 'sunlit-shore', 'item-tonic': 'any' } as Record<string, string>)[id];

describe('reference choice', () => {
  it('says which pictures the game never shows', () => {
    const use = pictureUse(lands, biomeOf);
    expect(use('shore-sunken-galleon-floor')).toMatch(/drawn with galleon-deck instead/);
    expect(use('shore-sunken-galleon-wall')).toMatch(/galleon-hull/);
    expect(use('galleon-deck')).toBeUndefined();
    expect(use('shore-coral-palace-floor')).toBeUndefined();
    expect(use('sanctum-inn-door')).toBeUndefined();
    expect(use('desert-tomb-floor')).toMatch(/no land has/);
    expect(use('murkmire-swamp-ground')).toMatch(/no land is Murkmire Swamp/);
    expect(use('shore-sand')).toBeUndefined();
    expect(use('item-tonic')).toBeUndefined();
  });

  it('warns about a version the game no longer shows', () => {
    expect(versionWarning({ id: 'a', name: 'A', versionId: 'current' })).toBeUndefined();
    expect(versionWarning({ id: 'a@shipped', name: 'A', versionId: 'shipped' })).toMatch(/first picture/);
    expect(versionWarning({ id: 'a@v1', name: 'A', versionId: 'v1' })).toMatch(/earlier version/);
  });

  it('marks a review with its warnings', () => {
    const review: ArtReview = {
      title: 't', parts: [], estimateUsd: 0, fingerprint: 'f',
      references: [{ id: 'murkmire-swamp-ground', assetId: 'murkmire-swamp-ground', versionId: 'current', name: 'Mud' }, { id: 'shore-sand@v2', assetId: 'shore-sand', versionId: 'v2', name: 'Sand' }, { id: 'shore-sand', assetId: 'shore-sand', versionId: 'current', name: 'Sand' }],
    };
    const marked = annotateReview(review, 'shore-sunken-galleon-floor', pictureUse(lands, biomeOf));
    expect(marked.unused).toMatch(/galleon-deck/);
    expect(marked.references!.map((r) => r.warning)).toEqual([expect.stringMatching(/Murkmire/), expect.stringMatching(/earlier version/), undefined]);
    expect(annotateReview(review, 'shore-sand', pictureUse(lands, biomeOf)).unused).toBeUndefined();
  });

  it('keeps the Owner’s defaults until they are put back', async () => {
    const defaults = new ReferenceDefaults(undefined, await mkdtemp(join(tmpdir(), 'ref-defaults-')));
    expect(await defaults.get('woods-moss')).toBeUndefined();
    await defaults.set('woods-moss', ['woods-path', 'woods-moss']);
    expect(await defaults.get('woods-moss')).toEqual(['woods-path', 'woods-moss']);
    await defaults.set('woods-moss', undefined);
    expect(await defaults.get('woods-moss')).toBeUndefined();
  });

  it('starts a repaint review from the saved defaults, and goes back to the usual ones', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ref-shipped-'));
    const shipped = join(dir, 'shipped.json');
    const ids = Object.values(BUILDING_STYLES).flatMap(buildingArtIds);
    await writeFile(shipped, JSON.stringify(Object.fromEntries(ids.map((id) => [id, { file: `art/${id}.png`, kind: 'prop', width: 128, height: 128 }]))));
    try {
      const { base, store } = await start({ shippedArt: shipped, anchorDir });
      const owner = account(store, 'Ego', 'owner');
      const review = async () => (await api(base, '/api/admin/art/review', owner.token, 'POST', { what: 'paint', asset: 'sea-cave-rock-face' })).body;
      const defaults = async () => (await api(base, '/api/admin/art/reference-defaults?asset=sea-cave-rock-face', owner.token)).body;
      const ids = (refs: { id: string }[]) => refs.map((r) => r.id);
      const usual = ['sea-cave-wall', 'sea-cave-floor', 'sea-cave-planks', 'sea-cave-rock-face'];
      expect(ids((await review()).references)).toEqual(usual);
      expect(await defaults()).toMatchObject({ saved: false, usual, references: usual.map((id) => ({ id })) });

      const save = (references: string[] | null) => api(base, '/api/admin/art/reference-defaults', owner.token, 'POST', { asset: 'sea-cave-rock-face', references });
      expect((await save(['sea-cave-floor', 'sea-cave-rock-face'])).status).toBe(200);
      expect(ids((await review()).references)).toEqual(['sea-cave-floor', 'sea-cave-rock-face']);
      expect(await defaults()).toMatchObject({ saved: true, references: [{ id: 'sea-cave-floor' }, { id: 'sea-cave-rock-face' }] });

      await save(null);
      expect(ids((await review()).references)).toEqual(usual);
      expect((await api(base, '/api/admin/art/reference-defaults', owner.token, 'POST', { asset: 'sanctum-inn-floor', references: [] })).body.message).toMatch(/Only scenery/);
      expect((await api(base, '/api/admin/art/reference-defaults?asset=sanctum-inn-floor', owner.token)).body.message).toMatch(/Only scenery/);
    } finally {
      await stop();
    }
  }, 30_000);
});
