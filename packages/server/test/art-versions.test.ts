import { createServer, type Server } from 'node:http';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { versionPainted, versionShipped } from '../src/art-versions.ts';
import { serveFile, VERSIONED_CACHE } from '../src/http.ts';

// Pictures asked for by version are kept by the browser for good; others are
// asked about again and answered "not modified" while unchanged.

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

async function serving(file: string): Promise<string> {
  server = createServer((req, res) => void serveFile(file, res, req));
  await new Promise<void>((done) => server!.listen(0, done));
  return `http://localhost:${(server!.address() as AddressInfo).port}`;
}

describe('picture versions', () => {
  it('adds a version to shipped and painted pictures, keeping one already there', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'art-versions-'));
    await mkdir(join(dir, 'art'));
    await writeFile(join(dir, 'art', 'rock.png'), 'rock');
    await writeFile(join(dir, 'art', 'manifest.json'), JSON.stringify({ rock: { file: 'art/rock.png', kind: 'normal', width: 1, height: 1 }, gone: { file: 'art/gone.png', kind: 'normal', width: 1, height: 1 } }));
    const shipped = await versionShipped(join(dir, 'art', 'manifest.json'));
    expect(shipped.rock!.file).toMatch(/^art\/rock\.png\?v=[0-9a-z]+-4$/);
    expect(shipped.gone!.file).toBe('art/gone.png');

    await mkdir(join(dir, 'walks'));
    await writeFile(join(dir, 'walks', 'mara.png'), 'walk');
    const painted = await versionPainted({ mara: { file: 'wished-art/walks/mara.png', kind: 'walk', width: 1, height: 1 }, redone: { file: 'wished-art/redone/x.png?v=abc', kind: 'normal', width: 1, height: 1 } }, dir);
    expect(painted.mara!.file).toMatch(/^wished-art\/walks\/mara\.png\?v=/);
    expect(painted.redone!.file).toBe('wished-art/redone/x.png?v=abc');
  });

  it('lets the browser keep a versioned picture and answers "not modified" for an unchanged one', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'art-serve-'));
    const file = join(dir, 'rock.png');
    await writeFile(file, 'rock');
    const base = await serving(file);
    const kept = await fetch(`${base}/rock.png?v=1`);
    expect(kept.headers.get('cache-control')).toBe(VERSIONED_CACHE);
    const plain = await fetch(`${base}/rock.png`);
    expect(plain.headers.get('cache-control')).toBe('no-cache');
    const again = await fetch(`${base}/rock.png`, { headers: { 'if-none-match': plain.headers.get('etag')! } });
    expect(again.status).toBe(304);
  });
});
