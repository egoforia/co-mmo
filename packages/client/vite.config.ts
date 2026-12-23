import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ServerResponse } from 'node:http';
import { defineConfig, type Plugin, type ProxyOptions } from 'vite';

const here = fileURLToPath(new URL('.', import.meta.url));
const server = process.env.GAME_SERVER ?? 'http://localhost:3001';

// After "Pull main and restart" Vite is back before the game server, and it
// reloads open pages as soon as it is. Answer their requests in words (and a
// 503 the pages know to wait out) instead of Vite's bare 502.
const whileDown: ProxyOptions['configure'] = (proxy) => {
  proxy.on('error', (_err, _req, res) => {
    if (!('writeHead' in res) || res.headersSent) return;
    res.writeHead(503, { 'content-type': 'application/json', 'retry-after': '2' });
    res.end(JSON.stringify({ error: 'starting', message: 'The game is starting up. Try again in a moment.' }));
  });
};

// Shipped pictures are asked for by version (`?v=`, from /api/art-shipped), so
// the browser may keep them for good, as the game server lets it in production
// (serveFile in packages/server/src/http.ts). Vite's own answer says "no-cache"
// for every public file, so this replaces that header for versioned pictures.
const keepVersionedArt: Plugin = {
  name: 'co-mmo-keep-versioned-art',
  configureServer(dev) {
    dev.middlewares.use((req, res, next) => {
      if (req.url?.startsWith('/art/') && /[?&]v=/.test(req.url)) {
        const writeHead = res.writeHead.bind(res) as (status: number, ...rest: unknown[]) => ServerResponse;
        res.writeHead = ((status: number, ...rest: unknown[]) => {
          const headers = rest.find((r): r is Record<string, unknown> => typeof r === 'object' && r !== null && !Array.isArray(r));
          if (headers) for (const key of Object.keys(headers)) if (key.toLowerCase() === 'cache-control') delete headers[key];
          res.setHeader('cache-control', 'public, max-age=31536000, immutable');
          return writeHead(status, ...rest);
        }) as typeof res.writeHead;
      }
      next();
    });
  },
};

// The flags Phaser's own build sets (node_modules/phaser/config/webpack.dist.config.js),
// which its source needs because we bundle it from there (see `phaser` below).
const PHASER_FLAGS = {
  'typeof CANVAS_RENDERER': 'true',
  'typeof WEBGL_RENDERER': 'true',
  'typeof WEBGL_DEBUG': 'false',
  'typeof EXPERIMENTAL': 'false',
  'typeof FEATURE_SOUND': 'true',
  // Its source names the page's global object as Node does.
  global: 'globalThis',
};

export default defineConfig({
  plugins: [keepVersionedArt],
  resolve: {
    alias: {
      '@co-mmo/shared': resolve(here, '../shared/src/index.ts'),
      // Phaser without its physics and 3D world, which the game doesn't use:
      // about a fifth less for every player to download.
      phaser: resolve(dirname(createRequire(import.meta.url).resolve('phaser/package.json')), 'src/phaser-no-physics.js'),
    },
  },
  define: PHASER_FLAGS,
  // Vite's dev server bundles Phaser apart from the game, so it needs them too.
  optimizeDeps: { rolldownOptions: { transform: { define: PHASER_FLAGS } } },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: server, changeOrigin: true, configure: whileDown },
      '/wished-art': { target: server, changeOrigin: true, configure: whileDown },
      '/building-pieces': { target: server, changeOrigin: true, configure: whileDown },
      '/ws': { target: server.replace(/^http/, 'ws'), ws: true },
    },
  },
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: {
        main: resolve(here, 'index.html'),
        godsView: resolve(here, 'gods-view.html'),
        artStudio: resolve(here, 'art-studio.html'),
      },
      output: {
        // The chunk of code the pages share (it holds @co-mmo/shared) gets a fixed
        // name. Rollup would name it after whichever module comes first, so the
        // name, and the download budget (scripts/bundle-budget.mjs), changed when
        // a file was added.
        chunkFileNames: (chunk) => (chunk.moduleIds.some((id) => id.endsWith('/packages/shared/src/index.ts')) ? 'assets/shared-[hash].js' : 'assets/[name]-[hash].js'),
        // Vite's small loader for parts fetched later gets a file of its own, or
        // it swells whichever part the pages happen to share.
        codeSplitting: { groups: [{ name: 'fetch-later', test: /vite\/preload-helper/ }] },
      },
    },
  },
});
