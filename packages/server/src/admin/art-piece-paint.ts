// Painting a look on the Studio's Building pieces page, the Owner's only:
// see exactly what would be sent, paint (paid), list the paintings, and pick
// which ones the look's pieces take their colours from.
import type { AdminCall } from './types.ts';

type Body = Record<string, unknown> | undefined;
const text = (v: unknown) => (typeof v === 'string' ? v : '');

/** POST art/pieces/paint/ask, POST art/pieces/paint, GET art/pieces/paintings?look=, POST art/pieces/use. */
export async function adminArtPiecePaint(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, ownerOnly, ctx } = call;
  const painter = ctx.painter;
  const known = ['art/pieces/paint/ask', 'art/pieces/paint', 'art/pieces/use'].includes(route) ? method === 'POST' : route === 'art/pieces/paintings' && method === 'GET';
  if (!known || !painter) return false;
  if (ownerOnly()) return true;
  const fail = (err: unknown) => ctx.json(res, 409, { error: 'cannot_paint', message: (err as Error).message });
  try {
    if (route === 'art/pieces/paintings') {
      const look = new URL(req.url ?? '', 'http://x').searchParams.get('look') ?? '';
      return ctx.json(res, 200, { paintings: await painter.list(look) }), true;
    }
    const body = (await ctx.readJson(req)) as Body;
    const look = text(body?.look);
    if (route === 'art/pieces/use') {
      const ids = Array.isArray(body?.ids) ? body.ids.filter((n): n is number => typeof n === 'number') : [];
      return ctx.json(res, 200, await painter.use(look, ids)), true;
    }
    const house = text(body?.house) || undefined;
    const view = text(body?.view) || 'outside';
    const note = text(body?.note);
    if (route === 'art/pieces/paint/ask') return ctx.json(res, 200, await painter.ask(look, house, view, note)), true;
    if (!house) return ctx.json(res, 400, { error: 'bad_request', message: 'Say which house to paint.' }), true;
    return ctx.json(res, 200, await painter.paint(look, house, view, note, text(body?.fingerprint))), true;
  } catch (err) {
    return fail(err), true;
  }
}
