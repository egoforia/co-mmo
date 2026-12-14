// The Studio's scenery motion (art-studio/scenery-motions.ts): POST
// art/motion/plan works out motions from the Owner's words with the judge
// model chosen in God's View (a fraction of a cent); POST art/motion keeps a
// picture's motions (an empty list takes them away); GET art/motion?asset=
// reads what is kept. The game reads every picture's at /api/art-motion.
// art/scenery-clip films a picture with the video model (scenery-clips.ts):
// with `review` it answers what would be sent and its price; with
// `approved` (that review's fingerprint) it films; with `drop` it stops
// the clip playing. GET says where a picture's filming stands.
import { filmedOf } from '../art-studio/scenery-clips.ts';
import { PictureObjects } from '../art-studio/objects.ts';
import { sceneryMotions } from '../art-studio/scenery-motions.ts';
import type { AdminCall } from './types.ts';

/** The scenery motion routes, the Owner's only. */
export async function adminArtMotion(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, ownerOnly, ctx } = call;
  if (route === 'art/scenery-clip' && ctx.art) return ownerOnly() || sceneryClip(call);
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

/** Filming a picture: where it stands, its review, filming it as reviewed, or stopping its clip. */
async function sceneryClip({ req, res, method, ctx }: AdminCall): Promise<boolean> {
  const filmed = filmedOf(ctx.store);
  if (!filmed || !ctx.art) return ctx.json(res, 400, { error: 'no_clips', message: 'Filming is not set up on this server.' }), true;
  if (method === 'GET') return ctx.json(res, 200, await filmed.of(new URL(req.url ?? '', 'http://x').searchParams.get('asset') ?? '')), true;
  if (method !== 'POST') return false;
  const body = await ctx.readJson(req);
  const asset = String(body?.asset ?? '');
  if (body?.drop === true) return await filmed.drop(asset), ctx.json(res, 200, { ok: true }), true;
  const png = asset ? await ctx.art.picture(asset) : undefined;
  if (!png) return ctx.json(res, 404, { error: 'not_found', message: 'That picture could not be read here.' }), true;
  const words = typeof body?.words === 'string' ? body.words : '';
  try {
    if (body?.review === true) return ctx.json(res, 200, await filmed.review(asset, png, words)), true;
    await filmed.film(asset, png, words, String(body?.approved ?? ''));
    return ctx.json(res, 202, { ok: true }), true;
  } catch (err) {
    return ctx.json(res, 400, { error: 'refused', message: (err as Error).message }), true;
  }
}
