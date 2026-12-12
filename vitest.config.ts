import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@co-mmo/shared': fileURLToPath(new URL('./packages/shared/src/index.ts', import.meta.url)),
    },
  },
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    // The heaviest tests build whole lands and take about 1 s on an idle
    // machine, but 5 to 9 s on a busy 4-core laptop; 20 s keeps them from
    // failing there without hiding a test that really hangs.
    testTimeout: 20_000,
    // `npx vitest run --coverage` (CI does, docs/ci.md, Coverage): which lines
    // of game code the tests run. Off by default so `npm test` stays fast.
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts'],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage',
    },
  },
});
