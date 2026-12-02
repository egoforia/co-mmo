// God's View servers (Owner): the API log, hosts, profiles, moving regions and updates.
import fs from 'node:fs';
import { type Store } from '../store.ts';
import type { Updater } from '../updates.ts';
import { perfView } from '../perf.ts';
import { hostStatus } from '../region-servers.ts';
import type { ApiLogFilter } from '../api-log.ts';
import { ProfilerError, getProfilerManager } from '../debug/profiler-session.ts';
import type { AdminCall } from './types.ts';

/** API log, server health, profiles, the perf overlay, region moves and updates. */
export async function adminServers(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, account, ownerOnly, ctx } = call;
  const { store, world, json } = call.ctx;
  const profiler = ctx.profiler ?? getProfilerManager(ctx.env);
  // API Log (Owner): every request sent to an outside service, filtered.
  if (route === 'api-log' && method === 'GET' && ctx.apiLog) {
    if (ownerOnly()) return true;
    return json(res, 200, ctx.apiLog.query(apiLogFilter(new URL(req.url ?? '/', 'http://localhost').searchParams))), true;
  }
  const apiCall = route.match(/^api-log\/([0-9a-f]+)$/);
  if (apiCall && method === 'GET' && ctx.apiLog) {
    if (ownerOnly()) return true;
    const call = await ctx.apiLog.get(apiCall[1]!);
    return call ? json(res, 200, call) : json(res, 404, { error: 'not_found', message: 'That request is no longer in the log.' }), true;
  }

  // Server health (Owner): where each region runs and how hard each host works.
  const hosts = () => (ctx.regionServers ? ctx.regionServers.status(ctx.meter.load()) : hostStatus(world, ctx.meter.load()));
  if (route === 'servers' && method === 'GET') {
    if (ownerOnly()) return true;
    const servers = ctx.regionServers;
    return json(res, 200, {
      hosts: hosts(),
      regionServers: Boolean(servers),
      store: store.label,
      now: Date.now(),
      slowTicks: ctx.slowTicks?.list() ?? [],
      profileRetention: profiler.getRetentionPolicy(),
      profiles: await profiler.listProfiles(),
      activeProfile: profiler.getActiveStatus().profile,
      isDev: process.env.NODE_ENV !== 'production',
      paused: world.isPaused(),
    }), true;
  }

  // Clears recorded slow ticks (Owner).
  if (route === 'servers/slow-ticks/clear' && method === 'POST') {
    if (ownerOnly()) return true;
    ctx.slowTicks?.clear();
    return json(res, 200, { ok: true, message: 'Cleared slow ticks.' }), true;
  }

  // Starts recording a CPU profile or taking a heap snapshot (Owner).
  if (route === 'servers/profile' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const host = typeof body?.host === 'string' && body.host ? body.host : 'gateway';
    const kind = body?.kind === 'heap' ? 'heap' : 'cpu';
    const durationSeconds = typeof body?.durationSeconds === 'number' && body.durationSeconds > 0
      ? body.durationSeconds
      : (kind === 'cpu' ? 10 : 0);

    try {
      const active = await profiler.startProfile({ host, kind, durationSeconds }, ctx.regionServers);
      return json(res, 200, { started: true, profile: active }), true;
    } catch (err) {
      const code = err instanceof ProfilerError ? err.code : undefined;
      if (code === 'already_recording') {
        return json(res, 409, { error: 'already_recording', message: 'A profile is already being recorded.' }), true;
      }
      if (code === 'no_server') {
        return json(res, 404, { error: 'no_server', message: 'That region server is not running.' }), true;
      }
      return json(res, 500, { error: 'profiler_error', message: (err instanceof Error && err.message) || 'Failed to start profile.' }), true;
    }
  }

  // Checks the active recording status (Owner).
  if (route === 'servers/profile/status' && method === 'GET') {
    if (ownerOnly()) return true;
    return json(res, 200, profiler.getActiveStatus()), true;
  }

  // Downloads a recorded .cpuprofile or .heapsnapshot file (Owner).
  const profileDownloadMatch = route.match(/^servers\/profile\/([^/]+)$/);
  if (profileDownloadMatch && method === 'GET') {
    if (ownerOnly()) return true;
    const id = decodeURIComponent(profileDownloadMatch[1]!);
    const file = await profiler.getProfileFile(id);
    if (!file) return json(res, 404, { error: 'not_found', message: 'Profile not found.' }), true;
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="${file.filename}"`,
      'Content-Length': file.sizeBytes,
    });
    const stream = fs.createReadStream(file.filePath);
    stream.pipe(res);
    return true;
  }

  // Deletes a recorded profile file (Owner).
  if (profileDownloadMatch && method === 'DELETE') {
    if (ownerOnly()) return true;
    const id = decodeURIComponent(profileDownloadMatch[1]!);
    const deleted = await profiler.deleteProfile(id);
    if (!deleted) return json(res, 404, { error: 'not_found', message: 'Profile not found.' }), true;
    return json(res, 200, { deleted: true, id }), true;
  }

  // The performance overlay (Stewards and the Owner): how the server running your part of the world keeps up.
  if (route === 'perf' && method === 'GET') return json(res, 200, perfView(world, account.id, hosts())), true;

  // Moves a region to another host, or sets it up again where it is (a restart).
  if (route === 'servers/move' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const id = typeof body?.region === 'string' ? body.region : '';
    const region = world.region(id);
    if (!region) return json(res, 404, { error: 'not_found', message: 'There is no such region.' }), true;
    const to = typeof body?.to === 'string' && body.to ? body.to : region.host;
    try {
      // A split region restarts as a whole; its cells go wherever there is room.
      if (region.cells && to === region.host) await world.moveRegion(id);
      else if (ctx.regionServers) await ctx.regionServers.move(id, to);
      else if (to === 'gateway') await world.moveRegion(id);
      else return json(res, 400, { error: 'no_server', message: 'That region server is not running.' }), true;
    } catch (err) {
      return json(res, 400, { error: 'cannot_move', message: (err as Error).message }), true;
    }
    const moved = world.region(id)!;
    return json(res, 200, { region: id, host: moved.host, message: to === region.host ? `Restarted ${moved.def.name}.` : `Moved ${moved.def.name}.` }), true;
  }

  if (route === 'update' && method === 'GET') {
    if (ownerOnly()) return true;
    if (!ctx.updater) return json(res, 200, { available: false, reason: 'Updates are off on this server.' }), true;
    return json(res, 200, { ...(ctx.updater.cached() ?? (await ctx.updater.check())), releases: releases(store) }), true;
  }

  if (route === 'update/check' && method === 'POST') {
    if (ownerOnly()) return true;
    if (!ctx.updater) return json(res, 409, { error: 'no_updates', message: 'Updates are off on this server.' }), true;
    return json(res, 200, { ...(await ctx.updater.check(true)), releases: releases(store) }), true;
  }

  if (route === 'update' && method === 'POST') {
    if (ownerOnly()) return true;
    if (!ctx.updater) return json(res, 409, { error: 'no_updates', message: 'Updates are off on this server.' }), true;
    const done = await ctx.updater.request(account.name, ctx.restarting);
    if (!done.ok) return json(res, 409, { error: 'blocked', message: done.message }), true;
    return json(res, 202, { ok: true, from: done.status.commit, to: done.status.upstream }), true;
  }
  return false;
}

export function updateSummary(updater: Updater | undefined): { behind: number; blocked?: string } | null {
  const s = updater?.cached();
  return s?.available ? { behind: s.behind, blocked: s.blocked } : null;
}


/** Merged wishes the next update makes live. */
function releases(store: Store): { id: string; title: string; wisher: string; pr?: string }[] {
  return store.content
    .filter((c) => c.build?.state === 'merged')
    .map((c) => ({ id: c.id, title: c.title, wisher: c.wisher.name, ...(c.build?.pr ? { pr: c.build.pr.url } : {}) }));
}

function apiLogFilter(q: URLSearchParams): ApiLogFilter {
  const num = (name: string) => {
    const n = Number(q.get(name));
    return q.get(name) && Number.isFinite(n) ? n : undefined;
  };
  const text = (name: string) => q.get(name)?.slice(0, 200) || undefined;
  const filter: ApiLogFilter = {};
  for (const [key, value] of Object.entries({
    from: num('from'), to: num('to'), offset: num('offset'), limit: num('limit'), slowerThanMs: num('slowerThanMs'),
    service: text('service'), kind: text('kind'), model: text('model'), purpose: text('purpose'), method: text('method'), status: text('status'), text: text('text'),
  })) if (value !== undefined) (filter as Record<string, unknown>)[key] = value;
  return filter;
}
