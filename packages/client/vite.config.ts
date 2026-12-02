import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type ProxyOptions } from 'vite';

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

export default defineConfig({
  resolve: {
    alias: {
      '@co-mmo/shared': resolve(here, '../shared/src/index.ts'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: server, changeOrigin: true, configure: whileDown },
      '/wished-art': { target: server, changeOrigin: true, configure: whileDown },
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
      },
    },
  },
});
