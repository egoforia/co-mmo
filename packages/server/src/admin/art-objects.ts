// The Studio's object list (art-studio/objects.ts): what a vision model sees
// in a picture, with boxes. GET answers what is kept for the picture shown now
// (free), with the things that can be cut out for free; POST asks the judge
// model chosen in God's View (a fraction of a cent), or with `hide` or `show`
// hides or brings back things for free (art-studio/object-edit.ts).
import { cuttable, EditRefused, hideObjects, showObjects } from '../art-studio/object-edit.ts';
import { PictureObjects } from '../art-studio/objects.ts';
import { ArtRequestError } from '../art-studio/types.ts';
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
  const body = method === 'POST' ? await ctx.readJson(req) : undefined;
  const asset = method === 'GET' ? (new URL(req.url ?? '', 'http://x').searchParams.get('asset') ?? '') : String(body?.asset ?? '');
  const png = asset ? await ctx.art.picture(asset) : undefined;
  if (!png) return ctx.json(res, 404, { error: 'not_found', message: 'That picture could not be read here.' }), true;
  if (method === 'GET') {
    const list = await objects.kept(png);
    return ctx.json(res, 200, list ? { ...list, cut: await cuttable(png, list.objects) } : { none: true }), true;
  }
  if (method !== 'POST') return false;
  const which = Array.isArray(body?.hide) ? 'hide' : Array.isArray(body?.show) ? 'show' : undefined;
  if (which) {
    const art = ctx.art;
    const indexes = (body![which] as unknown[]).filter((n): n is number => Number.isInteger(n));
    const deps = { objects, picture: art.picture, versionPicture: art.versionPicture, saveEdit: (a: string, p: Buffer) => art.saveEdit(a, p) };
    try {
      const list = await (which === 'hide' ? hideObjects : showObjects)(deps, asset, indexes);
      const now = await art.picture(asset);
      return ctx.json(res, 200, { ...list, cut: now ? await cuttable(now, list.objects) : [] }), true;
    } catch (err) {
      if (err instanceof EditRefused || err instanceof ArtRequestError) return ctx.json(res, 400, { error: 'refused', message: (err as Error).message }), true;
      throw err;
    }
  }
  const model = ctx.ai.judgeModel();
  if (!model || model.provider === 'offline') return ctx.json(res, 400, { error: 'no_model', message: 'Choose a judge model that can see pictures in AI Models first.' }), true;
  try {
    return ctx.json(res, 200, await objects.find(png, model, asset)), true;
  } catch (err) {
    return ctx.json(res, 400, { error: 'failed', message: `The objects could not be found: ${(err as Error).message}` }), true;
  }
}
