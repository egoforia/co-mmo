import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { ChatModel, ChatRequest } from '../src/ai/chat.ts';
import { readPlan } from '../src/art-studio/scenery-motions.ts';
import { account, api, start, stop } from './helpers.ts';

const root = resolve(fileURLToPath(new URL('../../../', import.meta.url)));

describe('scenery motion', () => {
  it('reads the model\'s plan, boxes in its own way, and drops what cannot move', () => {
    expect(readPlan('{"motions":[{"kind":"flicker","box":[100,400,300,600],"strength":0.5,"seconds":0.9},{"kind":"explode","box":[0,0,10,10]}],"note":"The flame flickers."}')).toEqual({
      motions: [{ kind: 'flicker', box: [0.4, 0.1, 0.6, 0.3], strength: 0.5, seconds: 0.9 }],
      note: 'The flame flickers.',
    });
    expect(readPlan('nonsense')).toEqual({ motions: [], note: '' });
  });

  it('is planned from the Owner\'s words, kept, and read by the game', async () => {
    try {
      const asked: ChatRequest[] = [];
      const judge: ChatModel = {
        provider: 'gemini',
        model: 'gemini-3.8-flash',
        async complete(request) {
          asked.push(request);
          return { text: '{"motions":[{"kind":"pulse","box":[0,350,250,650],"strength":0.4,"seconds":2}],"note":"The crystal glows."}', inputTokens: 900, outputTokens: 60, usd: 0.0007 };
        },
      };
      const { base, store } = await start({ shippedArt: join(root, 'packages/client/public/art/manifest.json'), judge: () => judge });
      const owner = account(store, 'Ego', 'owner');
      const plan = await api(base, '/api/admin/art/motion/plan', owner.token, 'POST', { asset: 'sanctum-shrine', words: 'make the crystal glow' });
      expect(plan.status).toBe(200);
      expect(plan.body).toMatchObject({ note: 'The crystal glows.', motions: [{ kind: 'pulse', strength: 0.4, seconds: 2 }] });
      expect(asked[0]!.purpose).toBe('Scenery motion');
      expect(asked[0]!.messages[0]!.images).toHaveLength(1);
      expect(store.spendThisMonth(Date.now()).some((s) => s.usd === 0.0007)).toBe(true);
      // Nothing moves until it is saved.
      expect((await api(base, '/api/art-motion', owner.token)).body).toEqual({});
      expect((await api(base, '/api/admin/art/motion', owner.token, 'POST', { asset: 'sanctum-shrine', motions: plan.body.motions, words: 'make the crystal glow' })).status).toBe(200);
      expect((await api(base, '/api/art-motion', owner.token)).body).toEqual({ 'sanctum-shrine': plan.body.motions });
      expect((await api(base, '/api/admin/art/motion?asset=sanctum-shrine', owner.token)).body).toMatchObject({ words: 'make the crystal glow' });
      expect((await api(base, '/api/admin/art/motion', owner.token, 'POST', { asset: 'sanctum-shrine', motions: [{ kind: 'boom' }] })).status).toBe(400);
      expect((await api(base, '/api/admin/art/motion/plan', owner.token, 'POST', { asset: 'sanctum-shrine', words: '' })).status).toBe(400);
      // An empty list stands it still again.
      await api(base, '/api/admin/art/motion', owner.token, 'POST', { asset: 'sanctum-shrine', motions: [] });
      expect((await api(base, '/api/art-motion', owner.token)).body).toEqual({});
      const steward = account(store, 'Wren', 'steward');
      expect((await api(base, '/api/admin/art/motion/plan', steward.token, 'POST', { asset: 'sanctum-shrine', words: 'x' })).status).toBe(403);
    } finally {
      await stop();
    }
  });
});
