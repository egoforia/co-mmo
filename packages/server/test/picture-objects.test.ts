import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { ChatModel, ChatRequest } from '../src/ai/chat.ts';
import { MOST_OBJECTS, readObjects } from '../src/art-studio/objects.ts';
import { account, api, start, stop } from './helpers.ts';

const root = resolve(fileURLToPath(new URL('../../../', import.meta.url)));

function eye(text: string): ChatModel & { asked: ChatRequest[] } {
  return {
    provider: 'gemini',
    model: 'gemini-3.8-flash',
    asked: [],
    async complete(request) {
      this.asked.push(request);
      return { text, inputTokens: 900, outputTokens: 80, usd: 0.0008 };
    },
  };
}

describe("a picture's objects", () => {
  it('reads boxes in the model\'s way and keeps them inside the picture', () => {
    expect(readObjects('{"objects":[{"name":"Blue  Flower","box":[100,200,300,400]},{"name":"flame","box":[500,500,400,600]},{"name":"","box":[0,0,1,1]},{"name":"rim","box":[-10,0,1200,1000]}]}')).toEqual([
      { name: 'blue flower', box: [0.2, 0.1, 0.4, 0.3] },
      { name: 'rim', box: [0, 0, 1, 1] },
    ]);
    expect(readObjects('no json')).toEqual([]);
    const many = JSON.stringify({ objects: Array.from({ length: 50 }, () => ({ name: 'leaf', box: [0, 0, 10, 10] })) });
    expect(readObjects(many)).toHaveLength(MOST_OBJECTS);
  });

  it('are found once with the judge model, paid for, and then kept', async () => {
    try {
      const judge = eye('{"objects":[{"name":"crystal","box":[0,350,250,650]},{"name":"candle","box":[600,100,800,200]},{"name":"candle","box":[600,800,800,900]}]}');
      const { base, store } = await start({ shippedArt: join(root, 'packages/client/public/art/manifest.json'), judge: () => judge });
      const owner = account(store, 'Ego', 'owner');
      const url = '/api/admin/art/objects';
      expect((await api(base, `${url}?asset=sanctum-shrine`, owner.token)).body).toEqual({ none: true });
      const found = await api(base, url, owner.token, 'POST', { asset: 'sanctum-shrine' });
      expect(found.status).toBe(200);
      expect(found.body.objects.map((o: { name: string }) => o.name)).toEqual(['crystal', 'candle', 'candle']);
      expect(judge.asked[0]!.messages[0]!.images).toHaveLength(1);
      expect(judge.asked[0]!.purpose).toBe('Object list');
      expect((await api(base, `${url}?asset=sanctum-shrine`, owner.token)).body.objects).toHaveLength(3);
      expect(judge.asked).toHaveLength(1);
      expect(store.spendThisMonth(Date.now()).some((s) => s.usd === 0.0008)).toBe(true);
      expect((await api(base, `${url}?asset=nothing-here`, owner.token)).status).toBe(404);
    } finally {
      await stop();
    }
  });
});
