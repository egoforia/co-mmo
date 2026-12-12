# Screenshots

co-MMO is a visual game built mostly by AI agents, and an agent sees a
screenshot differently from a person: it misjudges sizes, misses seams and
missing things, and tends to see what it expects. So pictures are part of
making every visual change, with fixed shots, a comparison with main, and
rules for looking. Agents follow `.claude/skills/co-mmo-shots/SKILL.md`, or
run `/shots` in Claude Code.

## Commands

| Command | What it does |
| --- | --- |
| `npm run shots` | Takes every shot of the working tree into `shot-results/now/`. |
| `npm run shots -- --only sanctum,floor` | Only the shots whose names contain these words. |
| `npm run shots -- --compare [ref]` | Also takes them on `ref` (default `origin/main`) and compares. |
| `npm run shots -- --base-dir <dir>` | Compares with shots taken earlier, such as the golden set. |
| `npm run shots -- --no-build` | Uses the client already built in `packages/client/dist`. |
| `npm run shots -- --fresh` | Draws the kit houses again instead of reusing the kept ones. |

A full run is about 7 minutes in a cloud session (software drawing); each
shot takes 15 to 30 seconds.

## Settings for a slow or busy machine

| Setting | Default | What it does |
| --- | --- | --- |
| `SHOTS_ARRIVE_MS` | 90000 | How long the game may take to load (about 700 pictures) and show the player at the spot. A shot that runs out is marked "Never loaded" in `shots.json`, listed at the end of the run and at the top of the comparison report: take it again before judging it. |
| `SHOTS_SETTLE_MS` | 20000 | How long the screen is left to hold still before the picture. |
| `SHOTS_CHROME` | | A Chrome or Chromium of your own, tried first (with `--headless=new`). Otherwise Playwright's own Chromium, then the cloud copy at `/opt/pw-browsers/chromium`. When none starts, the run says to run `npx playwright install chromium`, which is needed again after each Playwright update. |
| `SHOTS_GL=1` | off | Draws with the machine's graphics card instead of SwiftShader: much faster on a laptop, but the mini map may leave a see-through square. Check the mini map before trusting a GL shot. |
| `SHOTS_CACHE` | `~/.cache/co-mmo-shots` | Where kept kit houses live. |

## What a run does

1. Builds the client (`npm run build`), unless `--no-build`.
2. Starts one game server with the offline God and no painter, and draws every
   kit house the shots need, so no shot catches a house half drawn. Houses
   are kept between runs (`shots/house-cache.ts`) in
   `~/.cache/co-mmo-shots/houses-<hash>` (`$XDG_CACHE_HOME/co-mmo-shots` when
   that is set, or `SHOTS_CACHE`). Folders that another account owns or may
   write in, or that sit under such a folder (other than a sticky one like
   `/tmp`), are not used, so no one else can plant or redirect houses. The
   hash covers the house drawing code, the kit sheets and `package-lock.json`,
   so a change to any of them draws them again. `--fresh` draws them in a
   folder of its own and leaves the kept ones as they are; delete the folder
   to clear them. Drawing
   the Sanctum's houses takes about 50 s on a 4-core machine and minutes on a
   busy laptop; kept, it takes under a second. The run prints how long the
   houses took, and for each shot how long the game took to load and settle.
3. For each shot in `packages/server/shots/list.ts`: starts a fresh server
   whose sky shows the shot's hour and weather (`shots/sky.ts` picks a day
   and weather length that land the real clock on them, so the game's clock
   is untouched), signs in an Owner at the shot's spot and floor (moved to
   the nearest free tile middle if the spot is inside a wall or furniture,
   which the server would otherwise nudge them out of), opens the page, waits
   until the HUD's place line shows that spot and floor, hides the HUD for
   `hideUi` shots, waits until a second passes with under 1% of the screen
   changing (at most 20 s), runs the shot's `open` step, and takes the
   picture. Chromium draws with SwiftShader: its default software drawing
   leaves a see-through square in the game canvas where the mini map's
   canvas composites.
4. Runs machine checks on each picture (`shots/pictures.ts`): errors the page
   threw or logged, requests that failed, magenta left from a painting's
   background, see-through pixels, a screen that is one flat colour or almost
   black, a player the page never showed at the spot, and a screen that never
   held still. A run that exits 0 only means the pictures were taken; the
   review is what says they are right.
5. Writes the close-up (middle of the screen, 2x, no smoothing), the contact
   sheet and `shots.json`.
6. With `--compare`: checks the other commit out beside the repo
   (`$TMPDIR/co-mmo-shots-<commit>`), borrows this checkout's packages when the
   lock files match, copies this branch's shot runner in, and takes the same
   shots there into `shot-results/base-<commit>/` (kept for next time). Then
   `shots/compare.ts` writes `shot-results/compare/`: before | after |
   changed-pixels pictures and `report.md`, shots ranked by how much changed.

Paid AI keys, database and Redis settings are removed from the environment
before anything starts, so a shot run never pays for anything and never
touches a real world.

## Reading the report

| Verdict | Meaning |
| --- | --- |
| same | Under 0.5% of pixels changed. |
| look | 0.5% to 4%: open the picture. Townsfolk and creatures walk on their own (a busy Sanctum changes up to about 3% between two runs of the same code); if the red is only them, it is the same. |
| changed | 4% or more: must be explained in the PR. |
| changed size | The page's size changed (full-page God's View pictures). |

The player is the same every run (same name, same look) and the game's
randomness is seeded per shot, so what is left is people moving with the
clock.

## Adding a shot

Add an entry to `SHOTS` in `packages/server/shots/list.ts`: a stable `name`,
`about`, the `region` and spot (`at`, with helpers for inside a building or
upstairs), `hour` and `weather`, `screen`, an `open` step for a window or tab,
and a `mustSee` list a reviewer answers yes or no. Use `page` for another page
than the game (`/gods-view.html`, `/art-studio.html`).

## Where the pictures live

`shot-results/` is not committed. In project threads the run is copied to
the Library at `/mnt/project-files/shots/<branch>/`, and changed shots are
attached to the thread reply and described in the PR's Screenshots section.
The Owner's approved look is kept as the golden set in
`/mnt/project-files/shots/golden/` and is replaced only on the Owner's word.
