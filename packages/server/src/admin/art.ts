// God's View Art tab (Owner): every picture, the painting log, and paid repaints.
import { anglePictures } from '../art-studio/angles.ts';
import { TURNED, WishError, fitOf, guideTiles, isFacing, movingArt, ISO_WAYS, type IsoWay, type AngleReferenceType, type AngleTargetType } from '@co-mmo/shared';
import { buildingsOverview } from '../art-buildings.ts';
import { ArtRequestError, type ArtAsk } from '../art-studio.ts';
import { isUnprocessable } from '../walk-painter.ts';
import { readWords } from '../art-studio/ground-words.ts';
import { PICK_OF, type TryVerdict } from '../art-studio/try-log.ts';
import { tuneLimits } from '../art-studio/quality-tune.ts';
import { HAND_VIEWS, type Facing, type HandView } from '../assets/points.ts';
import type { AdminCall } from './types.ts';

/** The Art tab's routes, all the Owner's. */
export async function adminArt(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, account, ownerOnly, ctx } = call;
  const { world, wishes, json } = call.ctx;
  // The Art tab: every picture, the painting log, and paid repaints, all the Owner's.
  if (route.startsWith('art') && ctx.art) {
    if (ownerOnly()) return true;
    if (route === 'art' && method === 'GET') return json(res, 200, await ctx.art.overview()), true;
    if (route === 'art/assets' && method === 'GET') return json(res, 200, { assets: await ctx.art.assets(world.people()) }), true;
    // A set piece's other ways that have their own picture (art-studio/angles.ts).
    if (route === 'art/angles' && method === 'GET') return json(res, 200, anglePictures(new URL(req.url ?? '', 'http://x').searchParams.get('asset') ?? '', await ctx.art.manifest())), true;
    // Where pictures meet the ground, for the Studio's auto-centre (art-studio/auto-fit.ts): free, no model asked.
    if (route === 'art/measure' && method === 'POST') {
      const body = await ctx.readJson(req);
      const assets = Array.isArray(body?.assets) ? body.assets.filter((a): a is string => typeof a === 'string').slice(0, 200) : [];
      return json(res, 200, { measures: await ctx.art.measure(assets) }), true;
    }
    // How a picture sits on its tiles (asset-fit.ts): moved and trimmed in the Studio, or put back where it was painted.
    if (route === 'art/fit' && (method === 'POST' || method === 'DELETE')) {
      const body = await ctx.readJson(req);
      // Putting the picture back keeps the tiles it blocks, its light and its "Can be moved" switch; they are put back with their own buttons.
      const now = typeof body?.asset === 'string' ? fitOf(body.asset) : undefined;
      const fit = method === 'DELETE'
        ? { asset: body?.asset, offset: [0, 0], ...(now?.blocks ? { blocks: now.blocks } : {}), ...(now?.light ? { light: now.light } : {}), ...(now?.fixed ? { fixed: true } : {}) }
        : { asset: body?.asset, offset: body?.offset, scale: body?.scale, blocks: body?.blocks, light: body?.light, fixed: body?.fixed };
      try {
        const record = wishes.setFit({ id: account.id, name: account.name }, fit);
        return json(res, 200, { ok: true, id: record.id }), true;
      } catch (err) {
        if (!(err instanceof WishError)) throw err;
        return json(res, 400, { error: 'invalid', message: err.message }), true;
      }
    }
    if (route === 'art/hands' && method === 'GET') return json(res, 200, { questions: (await ctx.hands?.questions()) ?? [], mirrored: (await ctx.hands?.mirrored()) ?? {} }), true;
    // What the hand finder is doing, for the Art tab's "Finding hands" line.
    if (route === 'art/hands/status' && method === 'GET') return json(res, 200, (await ctx.hands?.status()) ?? { running: false, done: 0, total: 0, waiting: 0 }), true;
    if (route === 'art/buildings' && method === 'GET') return json(res, 200, { buildings: await buildingsOverview(world, ctx.houses) }), true;
    if (route === 'art/jobs' && method === 'GET') return json(res, 200, { jobs: ctx.art.jobs(), budget: ctx.budget.state() }), true;
    if (route === 'art/queue' && method === 'GET') return json(res, 200, await ctx.art.upNext.list()), true;
    if (route === 'art/director' && method === 'GET') return json(res, 200, await ctx.art.director.overview()), true;
    const body = method === 'POST' ? await ctx.readJson(req) : null;
    const note = typeof body?.note === 'string' ? body.note : '';
    // The Owner's own words in place of a prompt, for a walk's standing picture or clip.
    const prompt = typeof body?.prompt === 'string' && body.prompt.trim() ? body.prompt : undefined;
    // The pictures a walk's standing picture is painted from: the approved picture and standing pictures by way.
    const from = Array.isArray(body?.from) ? body.from.filter((f): f is string => typeof f === 'string' && (f === 'approved' || isFacing(f))) : undefined;
    // The walker whose isometric ways to paint; none paints every walker's.
    const walker = typeof body?.walker === 'string' && body.walker ? body.walker : undefined;
    // A building sheet's textures to paint again; none paints the whole sheet.
    const textures = Array.isArray(body?.textures) ? body.textures.filter((t): t is string => typeof t === 'string').slice(0, 20) : [];
    // Custom reference images sent along to guide the painter.
    const references = Array.isArray(body?.references) ? body.references.filter((r): r is string => typeof r === 'string' && r.trim().length > 0) : undefined;
    // The tiles a footprint guide shows, picked in the paint review in place of the picture's own footprint.
    const tiles = guideTiles(body?.tiles);
    // Each paid request is one of these; the Owner reviews it, then approves exactly that.
    const asks: Record<string, () => ArtAsk> = {
      'art/paint': () => ({ kind: 'paint', asset: String(body?.asset ?? ''), note, ...(references ? { references } : {}), ...(tiles ? { tiles } : {}) }),
      'art/paint-group': () => ({ kind: 'group', group: String(body?.group ?? '') }),
      'art/sound': () => ({ kind: 'sound', sound: String(body?.sound ?? ''), note }),
      'art/view': () => ({ kind: 'view', walker: String(body?.walker ?? ''), direction: String(body?.direction ?? '') as Facing, ...(prompt ? { prompt } : {}), ...(from ? { from } : {}) }),
      'art/ways': () => ({ kind: 'ways', ...(walker ? { walker } : {}), ...(note ? { note } : {}), ...(prompt ? { prompt } : {}), ...(references ? { references } : {}) }),
      'art/clip': () => ({ kind: 'clip', walker: String(body?.walker ?? ''), body: String(body?.body ?? 'two-legged'), direction: String(body?.direction ?? '') as Facing, ...(prompt ? { prompt } : {}) }),
      'art/normal': () => ({ kind: 'normal', asset: String(body?.asset ?? ''), ...(prompt ? { prompt } : {}) }),
      'art/sheet': () => ({ kind: 'sheet', look: String(body?.look ?? ''), textures, note }),
    };
    try {
      if (route === 'art/reference' && method === 'POST') {
        const ref = await ctx.art.saveReference({
          dataUrl: typeof body?.dataUrl === 'string' ? body.dataUrl : undefined,
          url: typeof body?.url === 'string' ? body.url : undefined,
          name: typeof body?.name === 'string' ? body.name : undefined,
        });
        return json(res, 201, ref), true;
      }
      if (route === 'art/reference-defaults' && method === 'GET') {
        // A picture's default references for the Studio Inspector; `refs` shows others being tried before they are saved.
        const params = new URL(req.url ?? '', 'http://x').searchParams;
        const preview = params.has('refs') ? (params.get('refs') ?? '').split(',').filter(Boolean) : undefined;
        return json(res, 200, await ctx.art.references.defaults(params.get('asset') ?? '', preview)), true;
      }
      if (route === 'art/ground-words' && method === 'POST') {
        // A plain ground's own words for its reviews and repaints; none puts back its recipe's.
        const words = body?.words === null ? undefined : readWords(body?.words);
        if (body?.words !== null && !words) return json(res, 400, { error: 'bad_request', message: 'Those are not a ground’s words.' }), true;
        await ctx.art.groundWords.save(String(body?.asset ?? ''), words);
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/ground-check' && method === 'GET') {
        // The free ground checks for the Studio Inspector; nothing for a picture that is no ground.
        const params = new URL(req.url ?? '', 'http://x').searchParams;
        return json(res, 200, (await ctx.art.groundCheck(params.get('asset') ?? '', params.get('version') ?? undefined)) ?? { none: true }), true;
      }
      if (route === 'art/tries' && method === 'GET') {
        // A ground's tries and verdicts for the Studio Inspector (art-studio/try-log.ts).
        const params = new URL(req.url ?? '', 'http://x').searchParams;
        return json(res, 200, { tries: await ctx.art.tries.shownList(params.get('asset') ?? '') }), true;
      }
      if (route === 'art/quality-tune' && method === 'GET') {
        // What the Owner's verdicts say about the free checks' limits (art-studio/quality-tune.ts).
        const tries = await ctx.art.tries.list();
        return json(res, 200, { tries: tries.length, limits: tuneLimits(tries) }), true;
      }
      if (route === 'art/try-pick' && method === 'POST') {
        // The Owner picks the best of a pick of three: put back if a later one shows, and kept.
        return json(res, 200, await ctx.art.tries.pick(String(body?.asset ?? ''), String(body?.id ?? ''), typeof body?.reason === 'string' ? body.reason : undefined)), true;
      }
      if (route === 'art/try-verdict' && method === 'POST') {
        // The Owner's verdict on the picture shown now: keep, close or wrong, with one word on why.
        return json(res, 200, await ctx.art.tries.judge(String(body?.asset ?? ''), String(body?.verdict ?? '') as TryVerdict, typeof body?.reason === 'string' ? body.reason : undefined)), true;
      }
      if (route === 'art/reference-defaults' && method === 'POST') {
        // The references a picture's repaints start from; none puts back its recipe's.
        const refs = Array.isArray(body?.references) ? (body.references as unknown[]).map(String) : undefined;
        await ctx.art.references.save(String(body?.asset ?? ''), refs);
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/review' && method === 'POST') {
        const ask = asks[`art/${String(body?.what ?? '')}`];
        if (!ask) return json(res, 400, { error: 'bad_request', message: 'There is nothing like that to review.' }), true;
        return json(res, 200, await ctx.art.review(ask())), true;
      }
      if (asks[route] && method === 'POST') await ctx.art.approved(asks[route]!(), body?.approved);
      if (route === 'art/paint' && method === 'POST') {
        // A pick of three paints a ground three times over, for the Owner to pick the best (art-studio/try-log.ts).
        const asset = String(body?.asset ?? '');
        const times = body?.count === PICK_OF && (await ctx.art.groundCheck(asset)) ? PICK_OF : 1;
        if (times > 1) ctx.art.tries.expect(asset, times);
        let estimateUsd = 0;
        for (let i = 0; i < times; i++) estimateUsd += (await ctx.art.repaint(asset, note, references, tiles)).estimateUsd;
        return json(res, 202, { ok: true, estimateUsd, count: times }), true;
      }
      if (route === 'art/paint-group' && method === 'POST') {
        const done = await ctx.art.repaintGroup(String(body?.group ?? ''));
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/normal' && method === 'POST') {
        const done = await ctx.art.paintNormal(String(body?.asset ?? ''), prompt);
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/sheet' && method === 'POST') {
        const done = await ctx.art.paintSheet(String(body?.look ?? ''), textures, note);
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/normal-drop' && method === 'POST') {
        await ctx.art.dropNormal(String(body?.asset ?? ''));
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/restore' && method === 'POST') {
        await ctx.art.restore(String(body?.asset ?? ''), String(body?.version ?? ''), typeof body?.picked === 'string' ? body.picked : undefined);
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/keep-older' && method === 'POST') return json(res, 200, { ok: true, kept: await ctx.art.keepOlder(Array.isArray(body?.older) ? (body.older as { id: string; shippedAt: number }[]) : []) }), true;
      if (route === 'art/restore-walk' && method === 'POST') {
        await ctx.art.restoreWalk(String(body?.walker ?? ''), String(body?.direction ?? ''), String(body?.version ?? ''), typeof body?.paintedAt === 'number' ? body.paintedAt : undefined);
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/view' && method === 'POST') {
        const done = await ctx.art.paintView(String(body?.walker ?? ''), String(body?.direction ?? ''), prompt, from);
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/ways' && method === 'POST') {
        const done = await ctx.art.paintWays(walker, note, references);
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/clip' && method === 'POST') {
        const done = await ctx.art.makeClip(String(body?.walker ?? ''), String(body?.body ?? 'two-legged'), String(body?.direction ?? ''), prompt);
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/adopt-denied-walk' && method === 'POST') {
        const done = await ctx.art.adoptDeniedClip(String(body?.walker ?? ''), String(body?.body ?? 'two-legged'), String(body?.direction ?? ''), Boolean(body?.retry));
        return json(res, 200, { ok: done }), true;
      }
      if (route === 'art/angle-prompt' && method === 'POST') {
        const walker = String(body?.walker ?? '');
        const sourceDirection = String(body?.sourceDirection ?? '') as IsoWay;
        const targetDirection = String(body?.targetDirection ?? '') as IsoWay;
        if (!ISO_WAYS.includes(sourceDirection) || !ISO_WAYS.includes(targetDirection)) {
          return json(res, 400, { error: 'bad_request', message: 'Source and target direction must be one of the four isometric ways.' }), true;
        }
        if (sourceDirection === targetDirection) {
          return json(res, 400, { error: 'bad_request', message: 'Target direction must be one of the other 3 isometric angles.' }), true;
        }
        const referenceType = (body?.referenceType === 'clip' ? 'clip' : 'standing') as AngleReferenceType;
        const targetType = (body?.targetType === 'clip' ? 'clip' : 'standing') as AngleTargetType;
        const resPrompt = ctx.art.anglePrompt({
          walker,
          sourceDirection,
          targetDirection,
          referenceType,
          targetType,
          body: typeof body?.body === 'string' ? body.body : undefined,
        });
        return json(res, 200, { ok: true, ...resPrompt }), true;
      }
      if (route === 'art/restore-view' && method === 'POST') {
        await ctx.art.restoreView(String(body?.walker ?? ''), String(body?.direction ?? ''), String(body?.version ?? ''));
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/hands/question' && method === 'POST') {
        const facing = String(body?.facing ?? '');
        if (!ctx.hands || !(HAND_VIEWS as readonly string[]).includes(facing)) return json(res, 400, { error: 'bad_request', message: 'There is no question like that.' }), true;
        await ctx.hands.setQuestion(facing as HandView, typeof body?.prompt === 'string' ? body.prompt : '');
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/hands/mirror' && method === 'POST') {
        const [from, to] = [String(body?.from ?? ''), String(body?.to ?? '')];
        const [a, b] = [movingArt(from), movingArt(to)];
        const frame = Number.isInteger(body?.frame) ? (body!.frame as number) : undefined;
        const fromFrame = Number.isInteger(body?.fromFrame) ? (body!.fromFrame as number) : undefined;
        const side = body?.side === 'right' || body?.side === 'left' || body?.side === 'both' ? body.side : undefined;
        const allowAnyWay = body?.allowAnyWay === true || frame !== undefined || side !== undefined;
        if (!ctx.hands || !a || !b || a.noun === 'stand' || a.look !== b.look || a.noun !== b.noun || (!allowAnyWay && TURNED[a.facing] !== b.facing)) {
          return json(res, 400, { error: 'bad_request', message: 'Hands can only be mirrored between the same character\'s walks, runs or attacks facing opposite ways.' }), true;
        }
        try {
          await ctx.hands.mirror(from, to, frame !== undefined || side !== undefined ? { frame, fromFrame, side } : undefined);
          return json(res, 200, { ok: true }), true;
        } catch (err) {
          return json(res, 409, { error: 'art_refused', message: (err as Error).message }), true;
        }
      }
      if (route === 'art/hands/set' && method === 'POST') {
        const id = typeof body?.id === 'string' ? body.id.trim() : '';
        if (!ctx.hands || !id) return json(res, 400, { error: 'bad_request', message: 'Name the animation or item whose points to set.' }), true;
        await ctx.hands.setPoints(id, {
          ...(Number.isInteger(body?.frame) ? { frame: body!.frame as number } : {}),
          ...('right' in (body ?? {}) ? { right: body?.right as [number, number] | null } : {}),
          ...('left' in (body ?? {}) ? { left: body?.left as [number, number] | null } : {}),
          ...(Array.isArray(body?.hands) ? { hands: body!.hands as ([number, number] | null)[] } : {}),
          ...(Array.isArray(body?.leftHands) ? { leftHands: body!.leftHands as ([number, number] | null)[] } : {}),
          ...('grip' in (body ?? {}) ? { grip: body?.grip as [number, number] | null } : {}),
        });
        const points = (await ctx.hands.manifest())[id] ?? {};
        return json(res, 200, { ok: true, id, points }), true;
      }
      // The Owner's go for a search too big for the hand finder to start on its own.
      if (route === 'art/hands/allow' && method === 'POST') return (await ctx.hands?.allow(Number(body?.looks))) ? json(res, 200, { ok: true }) : json(res, 409, { error: 'art_refused', message: 'The hands waiting changed since you looked. Look at the new count and press again.' }), true;
      if (route === 'art/hands/find' && method === 'POST') {
        const ids = Array.isArray(body?.ids) ? body.ids.filter((x): x is string => typeof x === 'string').slice(0, 20) : [];
        const frame = Number.isInteger(body?.frame) ? (body!.frame as number) : undefined;
        if (!ctx.hands || !ids.length) return json(res, 400, { error: 'bad_request', message: 'Pick a walk or a frame to look at again.' }), true;
        try {
          return json(res, 200, { ok: true, looked: await ctx.hands.findAgain(ids, frame) }), true;
        } catch (err) {
          return json(res, 409, { error: 'art_refused', message: (err as Error).message }), true;
        }
      }
      if (route === 'art/queue' && method === 'POST') {
        const action = String(body?.action ?? '');
        if (action === 'add' && body?.ask && typeof body.ask === 'object') {
          const item = await ctx.art.upNext.add(body.ask as ArtAsk, {
            label: typeof body.label === 'string' ? body.label : undefined,
            category: typeof body.category === 'string' ? body.category : undefined,
            estimateUsd: typeof body.estimateUsd === 'number' ? body.estimateUsd : undefined,
            harmonized: body.harmonized === true,
          });
          return json(res, 200, { ok: true, item, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'add' && Array.isArray(body?.items)) {
          for (const raw of body.items) {
            if (!raw || typeof raw !== 'object') continue;
            const entry = raw as Record<string, unknown>;
            const target = typeof entry.targetId === 'string' ? entry.targetId : String(entry.asset ?? '');
            const k = typeof entry.kind === 'string' ? entry.kind : 'paint';
            const ask: ArtAsk =
              entry.ask && typeof entry.ask === 'object'
                ? (entry.ask as ArtAsk)
                : k === 'paint-group' || k === 'group'
                  ? { kind: 'group', group: target }
                  : k === 'view'
                    ? { kind: 'view', walker: target, direction: (typeof entry.direction === 'string' ? entry.direction : 'front-left') as Facing }
                    : k === 'ways'
                      ? { kind: 'ways', ...(target && target !== 'all' ? { walker: target } : {}) }
                      : k === 'clip'
                        ? {
                            kind: 'clip',
                            walker: target,
                            body: typeof entry.body === 'string' ? entry.body : 'two-legged',
                            direction: (typeof entry.direction === 'string' ? entry.direction : 'front-left') as Facing,
                          }
                        : k === 'sound'
                          ? { kind: 'sound', sound: target }
                          : k === 'normal'
                            ? { kind: 'normal', asset: target }
                            : k === 'sheet'
                              ? { kind: 'sheet', look: target }
                              : { kind: 'paint', asset: target };
            await ctx.art.upNext.add(ask, {
              label: typeof entry.label === 'string' ? entry.label : undefined,
              category: typeof entry.category === 'string' ? entry.category : undefined,
              estimateUsd: typeof entry.estimateUsd === 'number' ? entry.estimateUsd : undefined,
              harmonized: entry.harmonized === true,
            });
          }
          return json(res, 200, { ok: true, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'remove') {
          await ctx.art.upNext.remove(String(body?.id ?? ''));
          return json(res, 200, { ok: true, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'reorder') {
          if (Array.isArray(body?.ids)) {
            await ctx.art.upNext.reorder(body.ids.map(String));
          } else if (typeof body?.id === 'string' && typeof body?.toIndex === 'number') {
            const current = (await ctx.art.upNext.list()).items.map((i) => i.id);
            const fromIdx = current.indexOf(body.id);
            if (fromIdx >= 0) {
              current.splice(fromIdx, 1);
              current.splice(Math.max(0, Math.min(current.length, body.toIndex)), 0, body.id);
              await ctx.art.upNext.reorder(current);
            }
          }
          return json(res, 200, { ok: true, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'update') {
          await ctx.art.upNext.update(String(body?.id ?? ''), {
            ...(typeof body?.note === 'string' ? { note: body.note } : {}),
            ...(typeof body?.prompt === 'string' ? { prompt: body.prompt } : {}),
            ...(typeof body?.harmonized === 'boolean' ? { harmonized: body.harmonized } : {}),
            ...(typeof body?.harmonizedPrompt === 'string' ? { harmonizedPrompt: body.harmonizedPrompt } : {}),
            ...(Array.isArray(body?.references) ? { references: body.references.map(String) } : {}),
            ...(typeof body?.label === 'string' ? { label: body.label } : {}),
          });
          return json(res, 200, { ok: true, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'clear' || action === 'clear-done') {
          await ctx.art.upNext.clear();
          return json(res, 200, { ok: true, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'pause') {
          ctx.art.upNext.pause();
          return json(res, 200, { ok: true, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'run' || action === 'run-next' || action === 'run-all') {
          const count = action === 'run-next' ? 1 : typeof body?.count === 'number' ? body.count : undefined;
          const resRun = await ctx.art.upNext.runNext(ctx.art, count);
          return json(res, 200, { ok: true, ...resRun, ...(await ctx.art.upNext.list()) }), true;
        }
        return json(res, 400, { error: 'bad_request', message: 'Unknown queue action.' }), true;
      }
      if (route === 'art/director' && method === 'POST') {
        const action = String(body?.action ?? '');
        if (action === 'harmonize') {
          const resH = await ctx.art.director.harmonizeBrief({
            asset: typeof body?.asset === 'string' ? body.asset : undefined,
            kind: typeof body?.kind === 'string' ? body.kind : undefined,
            biome: typeof body?.biome === 'string' ? body.biome : undefined,
            fashionStyle: typeof body?.fashionStyle === 'string' ? body.fashionStyle : undefined,
            note: typeof body?.note === 'string' ? body.note : undefined,
            prompt: typeof body?.prompt === 'string' ? body.prompt : undefined,
          });
          return json(res, 200, { ok: true, ...resH }), true;
        }
        if (action === 'audit') {
          const assets = Array.isArray(body?.assets) ? body.assets.map(String) : undefined;
          const resA = await ctx.art.director.auditAssets(assets);
          return json(res, 200, { ok: true, ...resA, overview: await ctx.art.director.overview() }), true;
        }
        if (action === 'consult') {
          const question = typeof body?.question === 'string' ? body.question : '';
          if (!question.trim()) return json(res, 400, { error: 'bad_request', message: 'Ask the AI Art Director a question.' }), true;
          const assets = Array.isArray(body?.assets) ? body.assets.map(String) : [];
          const resC = await ctx.art.director.consult(question, assets);
          return json(res, 200, { ok: true, ...resC, overview: await ctx.art.director.overview() }), true;
        }
        if (action === 'style-bible' || action === 'update-bible') {
          const updated = await ctx.art.director.updateStyleBible((body ?? {}) as Parameters<typeof ctx.art.director.updateStyleBible>[0]);
          return json(res, 200, { ok: true, ...updated }), true;
        }
        return json(res, 400, { error: 'bad_request', message: 'Unknown Art Director action.' }), true;
      }
      if (route === 'art/restore-sound' && method === 'POST') {
        await ctx.art.restoreSound(String(body?.sound ?? ''), String(body?.version ?? ''));
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/sound' && method === 'POST') {
        const done = await ctx.art.sound(String(body?.sound ?? ''), note);
        return json(res, 202, { ok: true, ...done }), true;
      }
    } catch (err) {
      if (err instanceof ArtRequestError) return json(res, 409, { error: 'art_refused', message: err.message }), true;
      if (isUnprocessable(err)) return json(res, 422, { error: 'validation_failed', message: (err as Error).message }), true;
      throw err;
    }
  }
  return false;
}
