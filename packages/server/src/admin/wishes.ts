// God's View wishes: the overview, the content log and its actions, loot and creature sizes.
import { ITEMS, WishError, engineModId, skyWords, wishProgress } from '@co-mmo/shared';
import { lootOverview } from '../loot-admin.ts';
import type { AdminCall } from './types.ts';
import { updateSummary } from './servers.ts';

/** The overview, the content log, wish actions, loot and sizes. */
export async function adminWishes(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, account, owner, ownerOnly, ctx } = call;
  const { store, world, wishes, rules, reports, builds, json } = call.ctx;
  if (route === 'overview' && method === 'GET') {
    const regions = [...world.regions.values()].map((r) => ({
      id: r.def.id,
      name: r.def.name,
      biome: r.def.biome,
      at: r.def.at,
      ...(r.def.wild ? { wisher: r.def.wild.wisher, danger: r.def.wild.danger } : {}),
      sky: (({ phase, weather }) => skyWords(phase, weather))(world.skyOver(r.def)),
      width: r.map.width,
      height: r.map.height,
      players: r.playerIds().map((id) => ({ id, name: r.nameOf(id), ...r.position(id), level: r.character(id)?.level })),
      creatures: r.creatureIds().map((id) => { const c = r.creature(id); return c ? { id, ...c } : undefined; }).filter(Boolean),
      npcs: r.map.npcs.map((n) => ({ name: n.name, x: n.x, y: n.y })),
      landmarks: r.map.landmarks.map((l) => ({ asset: l.asset, x: l.x, y: l.y })),
    }));
    const content = wishes.entries();
    return json(res, 200, {
      you: { name: account.name, role: account.role },
      regions,
      online: regions.reduce((n, r) => n + r.players.length, 0),
      recent: content.filter((c) => c.status === 'granted').slice(-10).reverse(),
      queue: content.filter((c) => c.status === 'pending').length,
      reports: reports.open().length,
      rules: content.filter((c) => c.status === 'granted' && c.definition?.kind === 'rule').length,
      budget: owner ? ctx.budget.state() : null,
      update: owner ? updateSummary(ctx.updater) : null,
      building: store.content.filter((c) => c.build && ['queued', 'building', 'fixing', 'review', 'merged'].includes(c.build.state)).length,
    }), true;
  }

  if (route === 'content' && method === 'GET') {
    const records = [...store.content].reverse().map((r) => ({
      ...r,
      progress: wishProgress(r),
      ...(r.build?.issue ? { mod: engineModId(r.build.issue.number) } : {}),
      usd: owner ? r.usd : undefined,
      // What each picture cost is the Owner's to see, like the wish's total.
      ...(r.artPrompts && !owner ? { artPrompts: Object.fromEntries(Object.entries(r.artPrompts).map(([k, { usd: _u, ...p }]) => [k, p])) } : {}),
      live: r.status === 'granted' && r.definition?.kind === 'rule' ? rules.status(r.id) ?? null : undefined,
    }));
    return json(res, 200, { content: records }), true;
  }

  const contentAction = route.match(/^content\/([\w-]+)\/(rollback|review|paint|revise|rule|build|off|on|undo)$/);
  if (contentAction && method === 'POST') {
    const [, id, action] = contentAction;
    const record = store.contentById(id!);
    if (!record) return json(res, 404, { error: 'not_found' }), true;
    if (action === 'rollback') {
      if (record.build) return json(res, 409, { error: 'code_change', message: 'This wish changed the game\'s code. Use Undo on the Mods tab: the coding agent takes the change out and the Owner merges it.' }), true;
      const done = wishes.rollback(id!);
      return json(res, done ? 200 : 409, done ? { ok: true } : { error: 'not_granted', message: 'Only a granted wish can be rolled back.' }), true;
    }
    if (action === 'off' || action === 'on') {
      const done = wishes.switchOff(id!, action === 'off', account);
      return json(res, typeof done === 'string' ? 409 : 200, typeof done === 'string' ? { error: 'cannot_switch', message: done } : { ok: true }), true;
    }
    if (action === 'undo') {
      if (!record.build) {
        const done = wishes.rollback(id!);
        return json(res, done ? 200 : 409, done ? { ok: true } : { error: 'not_granted', message: 'Only a granted wish can be undone.' }), true;
      }
      // A code change comes out the way it came in: a change the coding agent builds and the Owner merges.
      const undo = wishes.undoCode(id!, account);
      if (typeof undo === 'string') return json(res, 409, { error: 'cannot_undo', message: undo }), true;
      if (owner) await builds.queue(undo.id);
      else wishes.notifyStewards(`${account.name} asks to undo "${record.title}". The Owner can approve it on the Wishes tab.`);
      return json(res, 200, { ok: true, undo: undo.id, queued: owner }), true;
    }
    if (action === 'review') {
      if (record.tier === 'engine' && ownerOnly()) return true;
      const body = await ctx.readJson(req);
      const done = await wishes.review(id!, body?.approve === true);
      if ('error' in done) return json(res, 409, done), true;
      // An approved Engine wish goes to the coding agent.
      if (record.tier === 'engine' && done.record.status === 'approved') {
        await builds.queue(id!, typeof body?.note === 'string' ? body.note : undefined, body?.allowCore === true);
      }
      return json(res, 200, { ok: true, status: store.contentById(id!)?.status, build: store.contentById(id!)?.build?.state }), true;
    }
    if (action === 'build') {
      // Send a Major wish to be built as code, queue an approved one, or try a failed build again.
      if (ownerOnly()) return true;
      const body = await ctx.readJson(req);
      const note = typeof body?.note === 'string' ? body.note : undefined;
      const allowCore = body?.allowCore === true;
      if (record.build?.state === 'failed') {
        const done = await builds.retry(id!, note);
        return json(res, done ? 200 : 409, done ? { ok: true, build: done.build?.state } : { error: 'not_failed' }), true;
      }
      const sendable = (record.status === 'pending' && (record.tier === 'major' || record.tier === 'engine')) || (record.status === 'approved' && !record.build);
      if (!sendable) return json(res, 409, { error: 'not_buildable', message: 'Only a Major or Engine wish that is not built yet can be sent to be built.' }), true;
      const done = await builds.queue(id!, note, allowCore);
      if (record.status === 'pending') wishes.tellWisher(record, `Your wish "${record.title}" was approved. It will be built into the game, and you will hear when it is live.`);
      return json(res, 200, { ok: true, build: done?.build?.state }), true;
    }
    if (action === 'revise') {
      if (record.status !== 'pending' || record.tier !== 'major') return json(res, 409, { error: 'not_major', message: 'Only a Major wish waiting for review can have a rule drafted.' }), true;
      const body = await ctx.readJson(req);
      const note = typeof body?.note === 'string' ? body.note : '';
      const job = wishes.draft(id!, note);
      return json(res, 202, { ok: true, drafting: Boolean(job) }), true;
    }
    if (action === 'rule') {
      const body = await ctx.readJson(req);
      const done = rules.setPaused(id!, body?.paused === true, `Paused by ${account.name}.`);
      if (done) wishes.changed(id!);
      return json(res, done ? 200 : 409, done ? { ok: true } : { error: 'not_live', message: 'This rule is not running.' }), true;
    }
    // A Steward or the Owner may reword one picture's prompt before it is painted again; a plain repaint is the Owner's.
    const body = await ctx.readJson(req);
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim().slice(0, 4000) : '';
    const picture = typeof body?.picture === 'string' ? body.picture : '';
    if (!prompt && ownerOnly()) return true;
    if (prompt && !record.artPrompts?.[picture]) return json(res, 409, { error: 'no_prompt', message: 'Only a picture that was painted before can be repainted with new words.' }), true;
    const job = wishes.paint(record, owner, prompt ? { [picture]: prompt } : {}, picture || undefined);
    return json(res, job ? 202 : 409, job ? { ok: true } : { error: 'no_image_provider', message: 'Nothing can be painted now: no image model is set, or this month\'s budget is spent.' }), true;
  }

  // The Loot tab: what every creature drops, who wished it or changed it, and setting it anew.
  if (route === 'loot' && method === 'GET') return json(res, 200, lootOverview(store)), true;
  const setLoot = route.match(/^loot\/([\w-]+)$/);
  if (setLoot && method === 'PUT') {
    const body = await ctx.readJson(req);
    try {
      const record = wishes.setLoot({ id: account.id, name: account.name }, { creature: setLoot[1], drops: body?.drops });
      return json(res, 200, { ok: true, id: record.id }), true;
    } catch (err) {
      if (!(err instanceof WishError)) throw err;
      return json(res, 400, { error: 'invalid', message: err.message }), true;
    }
  }

  // The Loot tab's and Art Studio's size choice: how big every monster of one kind, or one person, stands (creature-size.ts).
  const setSize = route.match(/^(creature|npc)-size\/([\w:.%-]+)$/);
  if (setSize && method === 'PUT') {
    const body = await ctx.readJson(req);
    try {
      const record = wishes.setSize({ id: account.id, name: account.name }, { [setSize[1]!]: decodeURIComponent(setSize[2]!), size: body?.size, name: body?.name, art: body?.art });
      return json(res, 200, { ok: true, id: record.id }), true;
    } catch (err) {
      if (!(err instanceof WishError)) throw err;
      return json(res, 400, { error: 'invalid', message: err.message }), true;
    }
  }

  if (route === 'items' && method === 'GET') {
    return json(res, 200, { items: Object.keys(ITEMS) }), true;
  }
  return false;
}
