// The Studio's Building pieces page: each look's baked 2D pieces (assets/building-pieces), the Owner's only.
import type { AdminCall } from './types.ts';

/** GET art/pieces: every look with pieces baked, and how much they are reused. */
export async function adminArtPieces(call: AdminCall): Promise<boolean> {
  const { res, route, method, ownerOnly, ctx } = call;
  if (route !== 'art/pieces' || method !== 'GET') return false;
  if (ownerOnly()) return true;
  return ctx.json(res, 200, { looks: (await ctx.pieces?.overview()) ?? [] }), true;
}
