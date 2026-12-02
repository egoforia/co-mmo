// God's View players: the player list, limits, suspensions, holders, reports and roles.
import { type Role, MOST_STASH_SLOTS } from '@co-mmo/shared';
import { MOST_CHARACTERS, maxCharacters, stashSlots } from '../settings.ts';
import type { AdminCall } from './types.ts';

/** Players, character and stash limits, suspensions, holders, reports and roles. */
export async function adminPeople(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, account, owner, ownerOnly, ctx } = call;
  const { store, world, reports, json } = call.ctx;
  if (route === 'players' && method === 'GET') {
    const players = store.accounts.map((a) => {
      const region = world.regionOf(a.id);
      const c = region?.character(a.id) ?? a.character;
      return {
        id: a.id,
        name: a.name,
        role: a.role,
        online: Boolean(region),
        region: region?.def.name ?? null,
        level: c?.level ?? 1,
        favor: c?.favor ?? null,
        createdAt: a.createdAt,
        invitedBy: a.invitedBy ? store.accountById(a.invitedBy)?.name ?? null : null,
        // A second or later character on someone's account: whose sign-in plays it.
        characterOf: a.mainId ? store.mainOf(a).name : null,
        suspended: a.suspended ? { ...a.suspended, by: store.accountById(a.suspended.by)?.name ?? 'someone' } : null,
      };
    });
    return json(res, 200, { players, you: account.id, yours: store.charactersOf(account).map((a) => a.id), maxCharacters: maxCharacters(store.settings), stashSlots: stashSlots(store.settings) }), true;
  }

  // How many characters one account may have (docs/characters.md), and how big its shared stash is (docs/stash.md).
  if (route === 'players/limit' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    let next = store.settings;
    if (body?.maxCharacters !== undefined) {
      const max = Math.floor(Number(body.maxCharacters));
      if (!(max >= 1 && max <= MOST_CHARACTERS)) return json(res, 400, { error: 'invalid', message: `Choose a number of characters from 1 to ${MOST_CHARACTERS}.` }), true;
      next = { ...next, characters: { max } };
    }
    if (body?.stashSlots !== undefined) {
      const slots = Math.floor(Number(body.stashSlots));
      if (!(slots >= 1 && slots <= MOST_STASH_SLOTS)) return json(res, 400, { error: 'invalid', message: `Choose a stash size from 1 to ${MOST_STASH_SLOTS} slots.` }), true;
      next = { ...next, stash: { slots } };
    }
    store.updateSettings(next);
    return json(res, 200, { ok: true, maxCharacters: maxCharacters(next), stashSlots: stashSlots(next) }), true;
  }

  const suspend = route.match(/^players\/([\w-]+)\/suspend$/);
  if (suspend && method === 'POST') {
    const target = store.accountById(suspend[1]!);
    if (!target) return json(res, 404, { error: 'not_found' }), true;
    // Stewards can suspend players; only the Owner can suspend a Steward. Nobody suspends the Owner.
    if (target.role === 'owner' || store.mainOf(target).id === store.mainOf(account).id || (target.role === 'steward' && !owner)) {
      return json(res, 403, { error: 'forbidden', message: target.role === 'steward' ? 'Only the Owner can suspend a Steward.' : 'You cannot suspend this account.' }), true;
    }
    const body = await ctx.readJson(req);
    if (body?.suspend === true) {
      const reason = typeof body.reason === 'string' ? body.reason.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
      store.setSuspended(target.id, { by: account.id, at: Date.now(), reason });
      ctx.kick(target.id, `You were suspended${reason ? `: ${reason}` : ''}.`);
    } else {
      store.setSuspended(target.id, null);
    }
    return json(res, 200, { ok: true }), true;
  }

  // Who holds an item, in their bag or worn, as last saved (the holdings table).
  if (route === 'holders' && method === 'GET') {
    const item = new URL(req.url ?? '', 'http://x').searchParams.get('item')?.trim() ?? '';
    if (!item) return json(res, 400, { error: 'no_item', message: 'Say which item to look for.' }), true;
    const holders = (await store.holders(item)).map((h) => ({ ...h, name: store.accountById(h.accountId)?.name ?? 'someone' }));
    return json(res, 200, { item, holders }), true;
  }

  if (route === 'reports' && method === 'GET') {
    const list = [...store.reports].sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open') || b.at - a.at).slice(0, 200);
    const named = list.map((r) => (r.closed ? { ...r, closed: { ...r.closed, by: store.accountById(r.closed.by)?.name ?? 'someone' } } : r));
    return json(res, 200, { reports: named }), true;
  }

  const closeReport = route.match(/^reports\/([\w-]+)\/close$/);
  if (closeReport && method === 'POST') {
    const body = await ctx.readJson(req);
    const status = body?.status === 'resolved' ? 'resolved' : 'dismissed';
    const action = typeof body?.action === 'string' && body.action.trim() ? body.action.trim().slice(0, 200) : status === 'resolved' ? 'handled' : 'no action';
    const done = reports.close(closeReport[1]!, account.id, status, action);
    return json(res, done ? 200 : 409, done ? { ok: true } : { error: 'not_open', message: 'This report is already closed.' }), true;
  }

  const role = route.match(/^players\/([\w-]+)\/role$/);
  if (role && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const next = body?.role;
    if (next !== 'steward' && next !== 'player') return json(res, 400, { error: 'bad_role' }), true;
    const target = store.accountById(role[1]!);
    if (!target || target.role === 'owner') return json(res, 404, { error: 'not_found' }), true;
    store.setRole(target.id, next as Role);
    world.sendTo(target.id, {
      t: 'god',
      say: next === 'steward' ? 'You are named a Steward of this world. Keep it kind.' : 'You are no longer a Steward. Thank you for your care.',
    });
    return json(res, 200, { ok: true }), true;
  }
  return false;
}
