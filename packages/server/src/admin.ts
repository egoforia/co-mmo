import type { IncomingMessage, ServerResponse } from 'node:http';
import { DEFAULT_SKY } from '@co-mmo/shared';
import type { Account } from './store.ts';
import { handleSky } from './sky-settings.ts';
import { adminAi } from './admin/ai.ts';
import { adminArt } from './admin/art.ts';
import { adminArtWords } from './admin/art-words.ts';
import { adminArtObjects } from './admin/art-objects.ts';
import { adminArtPieces } from './admin/art-pieces.ts';
import { adminArtPiecePaint } from './admin/art-piece-paint.ts';
import { adminArtMotion } from './admin/art-motion.ts';
import { adminArtStands } from './admin/art-stands.ts';
import { adminDebug } from './admin/debug.ts';
import { adminPeople } from './admin/people.ts';
import { adminServers } from './admin/servers.ts';
import { adminWishes } from './admin/wishes.ts';
import type { AdminCall, AdminContext, AdminRoutes } from './admin/types.ts';

export type { AdminContext } from './admin/types.ts';

/** God's View route groups, each in its own file under `admin/`, asked in turn. */
const GROUPS: AdminRoutes[] = [adminDebug, adminWishes, adminPeople, adminAi, adminArtWords, adminArtObjects, adminArtPiecePaint, adminArtPieces, adminArtMotion, adminArtStands, adminArt, adminServers];

/**
 * God's View API (design doc, God's View). The Owner sees everything;
 * Stewards see the world, the wish queue, the content log and players, but
 * not AI keys or the budget. Returns false when the path is not an admin one.
 */
export async function handleAdmin(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  account: Account | undefined,
  ctx: AdminContext,
): Promise<boolean> {
  if (!path.startsWith('/api/admin/')) return false;
  const { store, world, json } = ctx;
  if (!account) return json(res, 401, { error: 'unauthorized' }), true;
  if (account.suspended) return json(res, 403, { error: 'suspended', message: 'Your account is suspended.' }), true;
  if (account.role === 'player') return json(res, 403, { error: 'forbidden', message: "God's View is for Stewards and the Owner." }), true;
  const owner = account.role === 'owner';
  const ownerOnly = () => (owner ? false : (json(res, 403, { error: 'forbidden', message: 'Only the Owner can do that.' }), true));
  const route = path.slice('/api/admin/'.length);
  const call: AdminCall = { req, res, route, method: req.method ?? 'GET', account, owner, ownerOnly, ctx };
  for (const group of GROUPS) if (await group(call)) return true;
  // Sky tab: the Owner sets how the sky turns; the Owner and Stewards set the hour or a land's weather now.
  if (await handleSky(req, res, route, account, { store, world, env: ctx.sky ?? DEFAULT_SKY, now: ctx.now ?? Date.now, json, readJson: ctx.readJson })) return true;
  json(res, 404, { error: 'not_found' });
  return true;
}
