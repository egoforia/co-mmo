import { defineConfig } from 'vitest/config';

// The shot runner (docs/screenshots.md): fixed pictures of the game for
// agents to look at and compare. Started by `npm run shots`
// (scripts/shots.mjs), which also compares and reports.
// A shot waits for the game to arrive and settle (SHOTS_ARRIVE_MS, SHOTS_SETTLE_MS,
// as in take.shots.ts), plus three minutes for the rest on a busy machine: the page
// and its canvas (up to 50 s), opening windows (a shop takes several clicks of up
// to 30 s each), the picture and its checks. The limit only stops a run that hangs.
const shotBudget = (Number(process.env.SHOTS_ARRIVE_MS) || 90_000) + (Number(process.env.SHOTS_SETTLE_MS) || 20_000) + 180_000;

export default defineConfig({
  test: {
    include: ['packages/server/shots/**/*.shots.ts'],
    testTimeout: shotBudget,
    hookTimeout: 300_000,
    // The runner prints how long houses, loading and settling took.
    silent: false,
  },
});
