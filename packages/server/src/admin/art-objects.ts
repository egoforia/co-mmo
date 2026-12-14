// The Studio's object list (art-studio/objects.ts): what a vision model sees
// in a picture, with boxes. GET answers what is kept for the picture shown now
// (free); POST asks the judge model chosen in God's View (a fraction of a cent).
import { PictureObjects } from '../art-studio/objects.ts';
import type { Store } from '../store.ts';
import type { AdminCall } from './types.ts';

/** One per store, so each game (and each test's) keeps its own. */
const byStore = new WeakMap<Store, PictureObjects>();

/** The object list's routes, the Owner's only. */
export async function adminArtObjects(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, ownerOnly, ctx } = call;
  if (route !== 'art/objects' || !ctx.art) return false;
  if (ownerOnly()) return true;
  let objects = byStore.get(ctx.store);
  if (!objects) byStore.set(ctx.store, (objects = new PictureObjects(ctx.store.kept, ctx.budget)));
  const asset = method === 'GET' ? (new URL(req.url ?? '', 'http://x').searchParams.get('asset') ?? '') : String((await ctx.readJson(req))?.asset ?? '');
  const png = asset ? await ctx.art.picture(asset) : undefined;
  if (!png) return ctx.json(res, 404, { error: 'not_found', message: 'That picture could not be read here.' }), true;
  if (method === 'GET') return ctx.json(res, 200, (await objects.kept(png)) ?? { none: true }), true;
  if (method !== 'POST') return false;
  const model = ctx.ai.judgeModel();
  if (!model || model.provider === 'offline') return ctx.json(res, 400, { error: 'no_model', message: 'Choose a judge model that can see pictures in AI Models first.' }), true;
  try {
    return ctx.json(res, 200, await objects.find(png, model, asset)), true;
  } catch (err) {
    return ctx.json(res, 400, { error: 'failed', message: `The objects could not be found: ${(err as Error).message}` }), true;
  }
}
