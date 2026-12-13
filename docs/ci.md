# Continuous integration

What runs on every pull request, what each check protects, and what to do
when one fails. The plan behind it is the CI pipeline v2 doc
(https://claude.ai/artifact/28jFVNjDKEwHRPmmDe9dx1).

Every check a pull request must pass lives in `.github/workflows/ci.yml`:
`fix-wish.yml` only answers failures of the workflow named CI, so a check
anywhere else would fail on a wish's pull request with nobody fixing it.
Coding agents change `.github/` only with the Owner's word.

## Checking locally

`npm run check` (`scripts/check.mjs`) runs the same checks on what the
branch changed since `origin/main` (or `npm run check -- <ref>`), files not
committed yet included: the whole type check, ESLint with a cache on the
changed source and test files (all files when the lint settings or lock file
changed), the quality guard, and `vitest run --changed`, which runs only the
tests whose imports reach a changed file (all of them when a Vitest config
changed). A one-file change takes about 25 s on a 4-core machine instead of
several minutes. It prints how long each step took.

It is for the loop while working. Before marking a pull request ready, run
the full `npm test` and `npm run lint` once; CI always runs everything in
full. On a laptop busy with other work, `npx vitest run --maxWorkers=2`
starts fewer test workers. Tests may take 20 s each (`testTimeout` in
`vitest.config.ts`): the heaviest build whole lands in about 1 s on an idle
machine and 5 to 9 s on a busy laptop.

## Lean checkout

CI checks out a partial clone without the painted originals and clips under
`assets/anchors/raw`, `assets/buildings` and `assets/beastfolk`. A test that
reads one of those pictures must list it in
`packages/server/test/real-art.txt`, or it fails only in CI with "no such
file or directory".

## Jobs

| Job | What it checks | When it fails |
| --- | --- | --- |
| `check` | `npm run typecheck`, `npm test` | Fix the code or the test; never skip or loosen a test to get green. |
| `build` | `npm run build`, the client download budget, and `npm audit --audit-level=high` when dependencies change | See below. |
| `quality` | `node scripts/quality-guard.mjs` against `scripts/quality-baseline.json`, then `npm run lint` | See below. |
| `bench` (perf.yml) | Pull requests touching the game loop, network or combat: `npm run netbench` on main and the PR, compared by `scripts/perf-gate.mjs` | See below. |
| `coverage` | Pull requests: tests with coverage, then `scripts/coverage-report.mjs` on the changed files | Never fails; warns on changed files under 50% of lines |
| `wish-guard` | Wish branches only: size and protected files (`scripts/wish-guard.mjs`) | Make the wish smaller, or ask the Owner to allow core changes. |

### Client download budget

`node scripts/bundle-budget.mjs` measures every script and stylesheet the
client build makes, gzipped, against `scripts/bundle-budget.json`. A file may
grow 5% past its budget; a new file may be up to 50 KB gzipped. When a change
is worth the extra download, run `node scripts/bundle-budget.mjs --update`
after `npm run build` and say why in the pull request. When a file shrinks,
update the budget too, so it can't quietly grow back.

### Dependency audit

A pull request that changes `package.json` or `package-lock.json` fails on a
known high or critical vulnerability. Upgrade the package (`npm audit fix`
usually does it). Advisories published for packages nobody changed are
reported by the nightly run instead, so they don't block unrelated work.

### Quality guard

`node scripts/quality-guard.mjs` checks CLAUDE.md's code rules. It is a
ratchet: debt that was already there is recorded in
`scripts/quality-baseline.json` and may not get worse, and new code follows
the rule. Unused locals and parameters are left to TypeScript itself:
`tsconfig.base.json` turns on `noUnusedLocals`, `noUnusedParameters`,
`noImplicitReturns`, `noImplicitOverride` and `noFallthroughCasesInSwitch`, so
`npm run typecheck` fails on them.

| Rule | New code | Code in the baseline |
| --- | --- | --- |
| File size | Source files stay under 400 lines | May grow 20 lines past the baseline, then must be split |
| Import cycles | No file may join a cycle | Files already in a cycle stay listed until it's broken |
| Layers | `shared` never imports `server` or `client`; they never import each other | No exceptions |
| `any` types, `console.log` | None (`console.log` is for debugging; messages meant for whoever runs the server or a tool use `console.info`, `console.warn` or `console.error`) | Per file, may not grow |
| Paths in docs | Every `packages/...` path in docs, CLAUDE.md and skills exists | Known stale ones listed |

When a number goes down, run `node scripts/quality-guard.mjs --update` to
lock it in. Never raise the baseline to get a change through; wish branches
can't change it at all (the wish guard treats it as core).

### Lint

`npm run lint` runs ESLint with type information (`eslint.config.mjs`) on
source and tests. The rules are few and aimed at bugs type checks miss:

- `no-floating-promises`: a promise nobody awaits or catches loses its error
  (a save that silently fails, an unhandled rejection that stops the server).
- `no-misused-promises`: a promise passed where a plain value or a callback
  returning nothing is expected (`if (promise)`, an async event handler whose
  error nobody sees).
- `await-thenable`, and `eqeqeq` (`==` only for `null`).

The 40 problems already in the code when lint arrived were recorded in
`eslint-suppressions.json` and have all been fixed, so the file is empty. New
code may not add any. Async work handed to an event listener or a timer goes
through `handler()` (`packages/client/src/async-handler.ts`), so a failure is
reported instead of vanishing; a promise left on purpose is marked `void`.

### Performance gate

`.github/workflows/perf.yml` runs on pull requests that change what the bench
can measure: the network and snapshots, the tick loop and regions, movement,
creatures and combat (its `paths` list them). Other changes skip it, since the
bench would only show its own noise; start it by hand from the Actions tab when
in doubt. Nightly, it also compares main with main a day earlier, so slow drift
no single pull request showed still opens the nightly issue. It runs the network
and combat benches (docs/playtest.md, The network bench) on main and then on
the pull request, on the same machine, and `node scripts/perf-gate.mjs`
compares them. The table lands in the run's summary.

It fails when, in any scenario, bytes on the wire grow more than 25% (and
0.5 KB/s), snapshots a second drop more than 10% (and 1 a second), a tick
takes 30% (and 1.5 ms) longer,
or the server starts skipping snapshots, or two or more of the combat bench's
13 held swings miss (its creature stands still, so all of them land on main).
Answer times wobble too much from run to run to fail on; they are reported,
with a warning when they look much worse. A shared CI machine can be slow for
a minute, so when a measure looks worse the benches run a second round (main,
then the pull request) and it fails only if both rounds found it worse
(`--rounds 2`). When a cost is worth it, say why in the pull request: the
Owner decides.

It measures the server and the network, not the browser: a slower frame in
the client doesn't show here (the nightly playtests run the browser).

### Security

- **CodeQL** (`codeql.yml`): GitHub's code scanning on pull requests to main,
  on main, and weekly. It looks for player input reaching a file path, a
  query, a shell command or HTML. Findings show under the Security tab and on
  the pull request. Tests, benches and the playtester are left out. Free while
  the repository is public; a private one needs GitHub's paid Code Security.
- **actionlint** (`workflows.yml`): checks workflow files when `.github/`
  changes, with shellcheck on every `run:` step (quoting, word splitting,
  unset variables).
- **Dependabot** (`.github/dependabot.yml`): one grouped pull request a week
  for npm packages (dev tools, game) and one for GitHub Actions. Security fixes
  arrive on their own once Dependabot security updates are on in Settings.
  Its pull requests go through the same checks as anyone's.

### Nightly

`nightly.yml` runs on main every night at 05:23 UTC (02:23 in São Paulo), and
by hand from the Actions tab:

- **Flake hunt**: the whole test suite three times. A test that fails in
  one round only is flaky: find why (a race, a shared port, a timer) and
  fix the cause; never retry or skip it.
- **Playtest**: the robot playtester (docs/playtest.md), robots and a browser,
  fake AI, nothing paid. Screenshots are kept with the run.
- **Audit**: `npm audit --audit-level=high`, for advisories published since
  the dependencies last changed.

When anything fails, one issue titled "Nightly checks failed on main" says
what, gets a comment each night it still fails, and closes itself when all
pass. Screenshot comparison (`npm run shots -- --compare`) stays on pull
requests, where it has a main to compare with.

### Coverage

On pull requests the `coverage` job runs the tests with coverage
(`npx vitest run --coverage`, about 3 minutes, beside the other jobs) and
`node scripts/coverage-report.mjs` puts a table of the changed game source
files and their line coverage in the run's summary. A changed file under 50%
gets a warning on the pull request. It never fails the checks: coverage is a
hint for review, not a gate. Coverage slows every test, so on a small runner
a slow test may run out of time there; the `check` job is what says whether
tests pass, and a test failing here only leaves its numbers out. On main today the tests run 63% of the game's
lines and 56% of its branches. The balance test is left out of this job (it
runs past its time limit under coverage, and the `check` job runs it).
