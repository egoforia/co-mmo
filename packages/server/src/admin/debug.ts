// God's View debugging: inspecting a body, the combat log and rules, replays and dev pause/step.
import { combatRules } from '@co-mmo/shared';
import { Region } from '../region.ts';
import { startRegionRecording, stopRegionRecording, getActiveRecording } from '../debug/region-recorder.ts';
import { combatLogger } from '../region/combat-logger.ts';
import type { AdminCall } from './types.ts';

/** Inspect, combat log, combat rules, replay recording and dev controls. */
export async function adminDebug(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, ownerOnly, ctx } = call;
  const { store, world, rules, json } = call.ctx;
  const cLogger = ctx.combatLogger ?? combatLogger;
  const inspectMatch = route.match(/^inspect\/([^/]+)\/(player|creature)\/([^/]+)$/);
  if (inspectMatch && method === 'GET') {
    const [, regionId, kind, id] = inspectMatch;
    const isSse = req.headers.accept?.includes('text/event-stream');
    if (isSse) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });
      const sendInspection = async () => {
        try {
          const inspection = await world.inspect(regionId, kind as 'player' | 'creature', id);
          if (inspection) {
            res.write(`data: ${JSON.stringify(inspection)}\n\n`);
          }
        } catch {
          // ignore disconnect
        }
      };
      await sendInspection();
      const timer = setInterval(() => void sendInspection(), 100);
      req.on('close', () => clearInterval(timer));
      return true;
    }

    const inspection = await world.inspect(regionId, kind as 'player' | 'creature', id);
    if (!inspection) return json(res, 404, { error: 'not_found', message: 'Entity not found.' }), true;
    return json(res, 200, inspection), true;
  }

  if (route === 'combat-log' && method === 'GET') {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const region = url.searchParams.get('region') || undefined;
    const entity = url.searchParams.get('entity') || undefined;
    const events = cLogger.events({ region, entity });
    return json(res, 200, {
      events,
      status: cLogger.status(),
    }), true;
  }

  if (route === 'combat-log/toggle' && method === 'POST') {
    const body = await ctx.readJson(req);
    const enabled = body?.enabled === true;
    if (enabled) {
      const region = typeof body?.region === 'string' && body.region ? body.region : undefined;
      const entity = typeof body?.entity === 'string' && body.entity ? body.entity : undefined;
      const maxEvents = typeof body?.maxEvents === 'number' ? body.maxEvents : undefined;
      const maxDurationMs = typeof body?.maxDurationMs === 'number' ? body.maxDurationMs : undefined;
      cLogger.enable({ region, entity, maxEvents, maxDurationMs });
    } else {
      cLogger.disable();
    }
    return json(res, 200, { ok: true, status: cLogger.status() }), true;
  }

  if (route === 'combat-log/export' && method === 'GET') {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const region = url.searchParams.get('region') || undefined;
    const entity = url.searchParams.get('entity') || undefined;
    const payload = cLogger.exportJson({ region, entity });
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="combat-log.json"',
    });
    res.end(payload);
    return true;
  }

  if (route === 'combat-log/clear' && method === 'POST') {
    cLogger.clear();
    return json(res, 200, { ok: true, status: cLogger.status() }), true;
  }

  // Combat page (Owner): how fights play, for every region.
  if (route === 'combat' && method === 'GET') {
    if (ownerOnly()) return true;
    return json(res, 200, { rules: ctx.world.combatRules }), true;
  }

  if (route === 'combat' && method === 'PUT') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const rules = combatRules({
      ...ctx.world.combatRules,
      ...(body?.bodiesBlockShots === undefined ? {} : { bodiesBlockShots: body.bodiesBlockShots === true }),
      ...(typeof body?.monsterStrength === 'number' ? { monsterStrength: body.monsterStrength } : {}),
      ...(typeof body?.chaseLength === 'number' ? { chaseLength: body.chaseLength } : {}),
    });
    store.updateSettings({ ...store.settings, combat: rules });
    ctx.world.combatRules = rules;
    return json(res, 200, { ok: true, rules }), true;
  }

  // --- Replay recording (Owner-only) -------------------------------------------
  if (route === 'replay/start' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const regionId = (typeof body?.regionId === 'string' && body.regionId ? body.regionId : undefined) ?? world.home.def.id;
    const durationSeconds = typeof body?.durationSeconds === 'number' && body.durationSeconds > 0 ? body.durationSeconds : 30;
    const reg = world.region(regionId);
    if (!reg) return json(res, 404, { error: 'not_found', message: `Region "${regionId}" not found.` }), true;
    const unit = reg instanceof Region ? reg : (reg.cells?.[0] instanceof Region ? reg.cells[0] : null);
    if (!unit) return json(res, 400, { error: 'bad_request', message: 'Cannot record remote or cell-less region.' }), true;

    startRegionRecording(unit, { durationSeconds });
    return json(res, 200, { ok: true, regionId: unit.def.id, durationSeconds, recording: true }), true;
  }

  if (route === 'replay/stop' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const regionId = (typeof body?.regionId === 'string' && body.regionId ? body.regionId : undefined) ?? world.home.def.id;
    const trace = stopRegionRecording(regionId);
    if (!trace) return json(res, 404, { error: 'not_found', message: `No active recording for region "${regionId}".` }), true;
    return json(res, 200, { ok: true, regionId, trace }), true;
  }

  if (route === 'replay/status' && method === 'GET') {
    if (ownerOnly()) return true;
    const url = new URL(req.url ?? '/', 'http://localhost');
    const regionId = url.searchParams.get('regionId') ?? world.home.def.id;
    const recorder = getActiveRecording(regionId);
    return json(res, 200, { ok: true, regionId, ...(recorder ? recorder.status() : { active: false, ticksRecorded: 0, maxTicks: 0, secondsRemaining: 0 }) }), true;
  }

  // --- Dev-only pause and step controls (strictly non-production) --------------
  if (route.startsWith('dev/')) {
    if (process.env.NODE_ENV === 'production') {
      return json(res, 403, { error: 'forbidden', message: 'Dev simulation controls are only available in development.' }), true;
    }
    if (ownerOnly()) return true;

    const devAction = route.slice('dev/'.length);
    const body = await ctx.readJson(req);
    const regionId = typeof body?.regionId === 'string' && body.regionId ? body.regionId : undefined;

    if (devAction === 'pause' && method === 'POST') {
      world.pause(regionId);
      return json(res, 200, { ok: true, paused: true, regionId: regionId ?? 'world' }), true;
    }
    if (devAction === 'step' && method === 'POST') {
      world.step(regionId, rules);
      return json(res, 200, { ok: true, stepped: true, regionId: regionId ?? 'world' }), true;
    }
    if (devAction === 'resume' && method === 'POST') {
      world.resume(regionId);
      return json(res, 200, { ok: true, paused: false, regionId: regionId ?? 'world' }), true;
    }
  }
  return false;
}
