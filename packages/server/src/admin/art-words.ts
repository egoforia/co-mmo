// The Owner's saved words for paint reviews (art-studio/saved-words.ts).
import { SavedWords, cleanWords } from '../art-studio/saved-words.ts';
import type { Store } from '../store.ts';
import type { AdminCall } from './types.ts';

/** One per store, so each game (and each test's) keeps its own. */
const byStore = new WeakMap<Store, SavedWords>();

/** GET lists the saved words; POST saves the whole list. The Owner's only. */
export async function adminArtWords(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, ownerOnly, ctx } = call;
  if (route !== 'art/saved-words') return false;
  if (ownerOnly()) return true;
  let words = byStore.get(ctx.store);
  if (!words) byStore.set(ctx.store, (words = new SavedWords(ctx.store.kept)));
  if (method === 'GET') return ctx.json(res, 200, { words: await words.list() }), true;
  if (method !== 'POST') return false;
  const list = cleanWords((await ctx.readJson(req))?.words);
  if (!list) return ctx.json(res, 400, { error: 'bad_request', message: 'Those are not saved words.' }), true;
  await words.save(list);
  return ctx.json(res, 200, { words: list }), true;
}
