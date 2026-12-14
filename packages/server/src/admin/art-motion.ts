// The Studio's scenery motion (art-studio/scenery-motions.ts): POST
// art/motion/plan works out motions from the Owner's words with the judge
// model chosen in God's View (a fraction of a cent); POST art/motion keeps a
// picture's motions (an empty list takes them away); GET art/motion?asset=
// reads what is kept. The game reads every picture's at /api/art-motion.
import { PictureObjects } from '../art-studio/objects.ts';
import { sceneryMotions } from '../art-studio/scenery-motions.ts';
import type { AdminCall } from './types.ts';

/** The scenery motion routes, the Owner's only. */
export async function adminArtMotion(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, ownerOnly, ctx } = call;
  if ((route !== 'art/motion' && route !== 'art/motion/plan') || !ctx.art) return false;
  if (ownerOnly()) return true;
  const motions = sceneryMotions(ctx.store, ctx.budget);
  if (method === 'GET' && route === 'art/motion') {
    const asset = new URL(req.url ?? '', 'http://x').searchParams.get('asset') ?? '';
    return ctx.json(res, 200, (await motions.of(asset)) ?? { motions: [] }), true;
  }
  if (method !== 'POST') return false;
  const body = await ctx.readJson(req);
  const asset = String(body?.asset ?? '');
  if (!asset) return ctx.json(res, 400, { error: 'no_asset', message: 'Pick a picture first.' }), true;
  const words = typeof body?.words === 'string' ? body.words.trim() : '';
  if (route === 'art/motion') {
    const why = await motions.keep(asset, body?.motions, words);
    return why ? (ctx.json(res, 400, { error: 'bad_motion', message: why }), true) : (ctx.json(res, 200, { ok: true }), true);
  }
  if (!words) return ctx.json(res, 400, { error: 'no_words', message: 'Say how it should move first.' }), true;
  const png = await ctx.art.picture(asset);
  if (!png) return ctx.json(res, 404, { error: 'not_found', message: 'That picture could not be read here.' }), true;
  const model = ctx.ai.judgeModel();
  if (!model || model.provider === 'offline') return ctx.json(res, 400, { error: 'no_model', message: 'Choose a judge model that can see pictures in AI Models first.' }), true;
  try {
    const objects = (await new PictureObjects(ctx.store.kept, ctx.budget).kept(png))?.objects ?? [];
    return ctx.json(res, 200, await motions.plan(png, words, model, asset, objects)), true;
  } catch (err) {
    return ctx.json(res, 400, { error: 'failed', message: `The motion could not be worked out: ${(err as Error).message}` }), true;
  }
}
