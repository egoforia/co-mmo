// God's View Art Studio routes for standing turnaround review strips and publishing.
import { ArtRequestError } from '../art-studio.ts';
import type { AdminCall } from './types.ts';

/** Handles `GET art/turnaround-strip` and `POST art/publish-stands` (Owner only). */
export async function adminArtStands(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, ownerOnly, ctx } = call;
  if (!ctx.art) return false;

  if (route === 'art/turnaround-strip' && method === 'GET') {
    if (ownerOnly()) return true;
    const id = new URL(req.url ?? '', 'http://x').searchParams.get('walker') ?? '';
    try {
      const png = await ctx.art.turnaroundReviewStrip(id);
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      res.end(png);
      return true;
    } catch (err) {
      if (err instanceof ArtRequestError) return ctx.json(res, 409, { error: 'art_refused', message: err.message }), true;
      throw err;
    }
  }

  if (route === 'art/publish-stands' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    try {
      const done = await ctx.art.publishStandingViews(String(body?.walker ?? ''));
      return ctx.json(res, 200, { ok: true, ...done }), true;
    } catch (err) {
      if (err instanceof ArtRequestError) return ctx.json(res, 409, { error: 'art_refused', message: err.message }), true;
      throw err;
    }
  }

  return false;
}
