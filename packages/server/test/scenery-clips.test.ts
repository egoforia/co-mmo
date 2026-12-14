import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { clipPrompt, pickFrames, startFrame } from '../src/art-studio/scenery-clips.ts';
import type { VideoProvider, VideoRequest } from '../src/assets/video.ts';
import { account, api, start, stop } from './helpers.ts';

const root = resolve(fileURLToPath(new URL('../../../', import.meta.url)));

describe('filmed scenery', () => {
  it('sets the picture on the key colour with room around it, and keeps frames that fit a strip', async () => {
    const png = await sharp({ create: { width: 200, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const { frame, at, side } = await startFrame(png);
    expect(side).toBe(250);
    expect(at).toEqual({ left: 25, top: 75, width: 200, height: 100 });
    const corner = (await sharp(frame).raw().toBuffer()).subarray(0, 3);
    expect([...corner]).toEqual([255, 0, 255]);
    expect(pickFrames(120, 200)).toHaveLength(16);
    expect(pickFrames(120, 1000)).toHaveLength(4);
    expect(pickFrames(120, 200)[0]).toBe(4);
    expect(clipPrompt('the flame flickers')).toContain('the flame flickers');
  });

  it('is reviewed, filmed, kept as a strip the game loads, and stopped', async () => {
    try {
      const asked: VideoRequest[] = [];
      const video: VideoProvider = {
        id: 'replicate',
        model: 'minimax/h3-lite',
        async generate(request) {
          asked.push(request);
          return { mimeType: 'video/mp4', data: request.first.data, seconds: 5 };
        },
      };
      // Each "frame" is the start frame itself, so the strip is the picture again and again.
      const frames = async (mp4: Buffer) => Array.from({ length: 30 }, () => mp4);
      const { base, store } = await start({ shippedArt: join(root, 'packages/client/public/art/manifest.json'), video, frames });
      const owner = account(store, 'Ego', 'owner');
      const url = '/api/admin/art/scenery-clip';
      const review = await api(base, url, owner.token, 'POST', { asset: 'sanctum-shrine', words: 'the crystal glows', review: true });
      expect(review.status).toBe(200);
      expect(review.body).toMatchObject({ model: 'minimax/h3-lite', seconds: 5, estimateUsd: expect.any(Number), first: expect.stringMatching(/^data:image\/png;base64,/) });
      expect(review.body.prompt).toContain('the crystal glows');
      expect((await api(base, url, owner.token, 'POST', { asset: 'sanctum-shrine', words: 'something else', approved: review.body.fingerprint })).body.message).toMatch(/changed since you reviewed/);
      expect(asked).toHaveLength(0);
      expect((await api(base, url, owner.token, 'POST', { asset: 'sanctum-shrine', words: 'the crystal glows', approved: review.body.fingerprint })).status).toBe(202);
      let state: { clip?: { frames: number; width: number; height: number; kind: string } } = {};
      for (let i = 0; i < 100 && !state.clip; i++) {
        await new Promise((r) => setTimeout(r, 100));
        state = (await api(base, `${url}?asset=sanctum-shrine`, owner.token)).body;
      }
      expect(asked[0]).toMatchObject({ seconds: 5, loop: true });
      expect(asked[0]!.last).toBe(asked[0]!.first);
      const { width = 0, height = 0 } = await sharp(join(root, 'packages/client/public/art/sanctum-shrine.png')).metadata();
      expect(state.clip).toMatchObject({ kind: 'clip', frames: expect.any(Number), height });
      expect(state.clip!.width).toBe(width * state.clip!.frames);
      expect(store.spendThisMonth(Date.now()).some((s) => s.kind === 'video')).toBe(true);
      const art = (await api(base, '/api/art', owner.token)).body;
      expect(art['sanctum-shrine-clip']).toMatchObject({ kind: 'clip', file: expect.stringMatching(/^wished-art\/scenery-clips\/sanctum-shrine\.png\?v=/) });
      expect((await fetch(`${base}/${art['sanctum-shrine-clip'].file}`)).status).toBe(200);
      await api(base, url, owner.token, 'POST', { asset: 'sanctum-shrine', drop: true });
      expect((await api(base, '/api/art', owner.token)).body['sanctum-shrine-clip']).toBeUndefined();
    } finally {
      await stop();
    }
  }, 30_000);
});
