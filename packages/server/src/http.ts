import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize } from 'node:path';
import type { Account } from './store.ts';

// Small HTTP helpers every route module shares: JSON in and out, files, and
// who is asking. Plain Node, so routes can move to another server framework
// by rewriting this file alone.

/** Most bytes a JSON request body may have. */
const MAX_BODY_BYTES = 4096;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
};

/** Answers with a JSON body that is never cached. */
export function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

/** A request's JSON object body, or null when it is too big (over `max` bytes), not JSON, or not an object. */
export async function readJson(req: IncomingMessage, max = MAX_BODY_BYTES): Promise<Record<string, unknown> | null> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > max) return null;
    chunks.push(chunk as Buffer);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return typeof value === 'object' && value !== null ? value : null;
  } catch {
    return null;
  }
}

/**
 * Who is asking, for rate limits. A request that reaches the game through a
 * proxy on this machine (a Cloudflare tunnel, Caddy) comes from 127.0.0.1, so
 * every player would share one limit; for those, the address the proxy
 * reports is used. Only a local proxy is believed: a header sent straight
 * from the internet could say anything.
 */
export function clientAddress(req: IncomingMessage): string {
  const direct = req.socket.remoteAddress ?? '';
  if (!LOOPBACK.has(direct)) return direct;
  const cf = req.headers['cf-connecting-ip'];
  if (typeof cf === 'string' && cf.trim()) return cf.trim();
  const forwarded = req.headers['x-forwarded-for'];
  const last = (typeof forwarded === 'string' ? forwarded : '').split(',').pop()?.trim();
  return last || direct;
}
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** The session token a request carries ("Authorization: Bearer ..."), or an empty string. */
export function bearer(req: IncomingMessage): string {
  const header = req.headers.authorization ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

/** Finds who a request is from by its session token. */
export type Authenticate = (req: IncomingMessage) => Account | undefined;

/** Serves a file under `root` for a URL path; unknown paths get the app shell, so invite links work. */
export async function serveStatic(root: string, urlPath: string, res: ServerResponse, req?: IncomingMessage): Promise<void> {
  const safe = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  let file = join(root, safe);
  if (!file.startsWith(root)) return json(res, 403, { error: 'forbidden' });
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
  } catch {
    file = join(root, 'index.html');
  }
  return serveFile(file, res, req);
}

/** How long a browser keeps a file asked for by its version (`?v=`): a new version is a new URL. */
export const VERSIONED_CACHE = 'public, max-age=31536000, immutable';

/**
 * Streams one file with its content type, or answers 404. A file asked for
 * with `?v=` is kept by the browser for good; any other is asked about again
 * each time, and answered "not modified" when the browser's copy is current.
 */
export async function serveFile(file: string, res: ServerResponse, req?: IncomingMessage): Promise<void> {
  let info: Awaited<ReturnType<typeof stat>>;
  try {
    info = await stat(file);
  } catch {
    return json(res, 404, { error: 'not_found' });
  }
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const versioned = /[?&]v=/.test(req?.url ?? '');
  const headers = { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', etag, 'last-modified': info.mtime.toUTCString(), 'cache-control': versioned ? VERSIONED_CACHE : 'no-cache' };
  if (req?.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  res.writeHead(200, { ...headers, 'content-length': info.size });
  createReadStream(file).pipe(res);
}
