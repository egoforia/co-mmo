import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { ChatModel } from '../src/ai/chat.ts';
import { bringBack, cutBoxes, cuttable, overlap } from '../src/art-studio/object-edit.ts';
import { account, api, start, stop } from './helpers.ts';

const root = resolve(fileURLToPath(new URL('../../../', import.meta.url)));

/** A 100×100 clear picture with red squares at these pixel boxes. */
async function squares(boxes: [number, number, number, number][]): Promise<Buffer> {
  const data = Buffer.alloc(100 * 100 * 4);
  for (const [l, t, r, b] of boxes) for (let y = t; y < b; y++) for (let x = l; x < r; x++) data.set([220, 30, 30, 255], (y * 100 + x) * 4);
  return sharp(data, { raw: { width: 100, height: 100, channels: 4 } }).png().toBuffer();
}

const alphaAt = async (png: Buffer, x: number, y: number) => (await sharp(png).ensureAlpha().raw().toBuffer())[(y * 100 + x) * 4 + 3];

describe('showing and hiding a thing in a picture', () => {
  it('cuts only things that stand alone on clear background', async () => {
    expect(overlap([0, 0, 0.5, 0.5], [0.6, 0.6, 1, 1])).toBe(0);
    expect(overlap([0, 0, 0.5, 0.5], [0.25, 0.25, 0.5, 0.5])).toBe(1);
    const png = await squares([[10, 10, 30, 30], [60, 10, 90, 90], [65, 40, 85, 60]]);
    const objects = [
      { name: 'cube', box: [0.1, 0.1, 0.3, 0.3] as [number, number, number, number] },
      { name: 'wall', box: [0.6, 0.1, 0.9, 0.9] as [number, number, number, number] },
      { name: 'window', box: [0.65, 0.4, 0.85, 0.6] as [number, number, number, number] },
    ];
    // The window sits on the wall: neither is cut for free.
    expect(await cuttable(png, objects)).toEqual([0]);
    const cut = await cutBoxes(png, [objects[0]!.box]);
    expect(await alphaAt(cut, 20, 20)).toBe(0);
    expect(await alphaAt(cut, 70, 50)).toBe(255);
    const back = await bringBack(cut, png, [objects[0]!.box]);
    expect(await alphaAt(back, 20, 20)).toBe(255);
  });

  it('are new versions made for free, through the object list', async () => {
    try {
      const judge: ChatModel = {
        provider: 'gemini',
        model: 'gemini-3.8-flash',
        async complete() {
          // A corner of clear background, and the whole picture (which sits on everything).
          return { text: '{"objects":[{"name":"speck","box":[0,0,60,60]},{"name":"shrine","box":[0,0,1000,1000]},{"name":"crystal","box":[300,300,600,600]}]}', inputTokens: 1, outputTokens: 1, usd: 0.0001 };
        },
      };
      const { base, store } = await start({ shippedArt: join(root, 'packages/client/public/art/manifest.json'), judge: () => judge });
      const owner = account(store, 'Ego', 'owner');
      const url = '/api/admin/art/objects';
      await api(base, url, owner.token, 'POST', { asset: 'sanctum-shrine' });
      const kept = (await api(base, `${url}?asset=sanctum-shrine`, owner.token)).body;
      expect(kept.cut).toEqual([]);
      // Everything here overlaps the whole-picture box, so nothing is cut for free.
      const refused = await api(base, url, owner.token, 'POST', { asset: 'sanctum-shrine', hide: [2] });
      expect(refused.status).toBe(400);
      expect(refused.body.message).toMatch(/repaint/);
    } finally {
      await stop();
    }
  });

  it('hides a lone thing and brings it back from the version that showed it', async () => {
    try {
      const judge: ChatModel = {
        provider: 'gemini',
        model: 'gemini-3.8-flash',
        async complete() {
          return { text: '{"objects":[{"name":"speck","box":[0,0,60,60]}]}', inputTokens: 1, outputTokens: 1, usd: 0.0001 };
        },
      };
      const { base, store } = await start({ shippedArt: join(root, 'packages/client/public/art/manifest.json'), judge: () => judge });
      const owner = account(store, 'Ego', 'owner');
      const url = '/api/admin/art/objects';
      await api(base, url, owner.token, 'POST', { asset: 'sanctum-shrine' });
      expect((await api(base, `${url}?asset=sanctum-shrine`, owner.token)).body.cut).toEqual([0]);
      const hid = await api(base, url, owner.token, 'POST', { asset: 'sanctum-shrine', hide: [0] });
      expect(hid.status).toBe(200);
      expect(hid.body.objects).toEqual([]);
      expect(hid.body.hidden).toEqual([expect.objectContaining({ name: 'speck', from: 'shipped' })]);
      // The new picture keeps its list: asking again is free.
      expect((await api(base, `${url}?asset=sanctum-shrine`, owner.token)).body.hidden).toHaveLength(1);
      const shown = await api(base, url, owner.token, 'POST', { asset: 'sanctum-shrine', show: [0] });
      expect(shown.status).toBe(200);
      expect(shown.body.objects.map((o: { name: string }) => o.name)).toEqual(['speck']);
      expect(shown.body.hidden).toEqual([]);
      const nothing = await api(base, url, owner.token, 'POST', { asset: 'sanctum-shrine', show: [0] });
      expect(nothing.status).toBe(400);
    } finally {
      await stop();
    }
  });
});
