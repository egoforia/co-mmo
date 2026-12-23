// The Studio's Building pieces page: each look's baked 2D pieces, the Bake
// button and the "3D kit houses" switch. The Owner's only.
import type { AdminCall } from './types.ts';

/** GET art/pieces, POST art/pieces/bake {look} and POST art/pieces/kit3d {on}. */
export async function adminArtPieces(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, ownerOnly, ctx } = call;
  if (!['art/pieces', 'art/pieces/kit3d', 'art/pieces/bake'].includes(route)) return false;
  if (route === 'art/pieces' && method === 'GET') {
    if (ownerOnly()) return true;
    const looks = (await ctx.pieces?.overview(ctx.baker?.standing() ?? new Map())) ?? [];
    return ctx.json(res, 200, { looks, kit3d: ctx.store.settings.houses?.kit3d === true, baking: ctx.baker?.baking ?? null }), true;
  }
  if (route === 'art/pieces/kit3d' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = (await ctx.readJson(req)) as { on?: unknown } | undefined;
    if (typeof body?.on !== 'boolean') return ctx.json(res, 400, { error: 'bad_request', message: 'Say whether the 3D kit is on or off.' }), true;
    ctx.store.updateSettings({ ...ctx.store.settings, houses: { kit3d: body.on } });
    return ctx.json(res, 200, { kit3d: body.on }), true;
  }
  if (route === 'art/pieces/bake' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = (await ctx.readJson(req)) as { look?: unknown } | undefined;
    if (!ctx.baker || typeof body?.look !== 'string') return ctx.json(res, 400, { error: 'bad_request', message: 'Pick a look to bake.' }), true;
    const result = await ctx.baker.bake(body.look);
    if (typeof result === 'string') return ctx.json(res, 409, { error: 'cannot_bake', message: result }), true;
    return ctx.json(res, 200, result), true;
  }
  return false;
}
