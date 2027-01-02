# co-MMO for coding agents

A browser MMORPG whose players change the game by making wishes to an
in-game God. TypeScript end to end: `packages/shared` (code both sides run),
`packages/server` (Node HTTP + WebSocket, authoritative simulation),
`packages/client` (Phaser 4).

## Skills & Reference Guides

Read the matching skill or guide before making changes:

| Topic | File |
| --- | --- |
| Adding/splitting modules & swappable contracts | `.claude/skills/co-mmo-module/SKILL.md`, `docs/architecture.md` |
| Art, sound, isometric camera, building kit & walks | `.claude/skills/co-mmo-art/SKILL.md`, `docs/art-pipeline.md`, `docs/buildings-and-walls.md`, `docs/ground-and-water.md` |
| Turning a piece of scenery into a building with floors to climb | `docs/scenery-to-building.md` |
| Player-, Steward- & Owner-facing text and God dialogue | `.claude/skills/co-mmo-player-words/SKILL.md` |
| Running the game, Scale mode & robot playtests | `.claude/skills/co-mmo-run/SKILL.md`, `docs/playtest.md`, `docs/scale.md` |
| Git worktrees that run their own code | `docs/worktrees.md` |
| Screenshots: taking, comparing and reviewing them (`/shots`) | `.claude/skills/co-mmo-shots/SKILL.md`, `docs/screenshots.md` |
| Pull requests, conflicts & merge rules | `.claude/skills/steward/SKILL.md` |
| Product decisions, Wish Workshop, mods & milestones | `docs/design.md`, `docs/building-wishes.md`, `docs/sign-in.md` |
| Gathering, crafts, recipes & crafted copies | `docs/crafting.md` |
| Talking to people, lore and the seven tales | `docs/dialogue.md` |
| The world editor (edit mode, cameras, keys) | `docs/world-editor.md`, `docs/architecture.md` |
| Phaser 4 APIs (official skills, checked against Phaser 4.3.0; start with `phaser4-core`) | `.claude/skills/phaser4-core`, `v3-to-v4-migration`, `lighting`, `custom-rendering`, `cameras`, `scenes`, `tilemaps` and the others copied from `node_modules/phaser/skills/` (the copies carry small local fixes and link to the skills not copied in `node_modules/phaser/skills/`; re-apply both when refreshing them) |

## Checks

- While working, `npm run check` runs typecheck, lint, the quality guard and
  the tests a change can reach in under a minute (`docs/ci.md`, Checking locally).
- `npm run typecheck` and `npm test` (Vitest) must pass. Tests live in
  `packages/*/test/*.test.ts`; server tests start a real app on a random
  port with `test/helpers.ts`.
- A change to what is drawn or shown must also be checked in pictures:
  `npm run shots -- --compare` (or `/shots`), reviewed as
  `.claude/skills/co-mmo-shots/SKILL.md` says.
- CI checks out a lean copy: painted pictures and clips under `assets/anchors/raw`,
  `assets/buildings` and `assets/beastfolk` are left out. A test that reads one
  must list it in `packages/server/test/real-art.txt`, or it fails only in CI.
- `node scripts/quality-guard.mjs` must pass (CI runs it): a new source file stays
  under 400 lines, and no file may join an import cycle or gain `any` or
  `console.log` past `scripts/quality-baseline.json` (unused code already fails
  `npm run typecheck`). Never raise the
  baseline to get green; when numbers go down, `--update` locks them in.
- `npm run lint` must pass: ESLint with type information (unawaited promises,
  promises where a value belongs, `==`). Old problems sit in
  `eslint-suppressions.json`; fix new ones, never add suppressions.
- A wish branch (`wish/<issue>`) must also pass
  `node scripts/wish-guard.mjs --base origin/main`: a size limit, and files a
  wish may not change unless the Owner's approval allows core changes.

## Conventions

- Match the code around you: small modules, plain functions, a short doc
  comment on each export, comments that say why. Keep new or split files under
  ~400 lines; when a module grows past ~500 lines or mixes domains, split it
  into a thin facade (`<module>.ts`) and focused submodules (`<module>/*.ts`),
  and add new logic to the submodule rather than the facade.
- Players read what the game says. Write messages in plain, friendly words,
  never jargon or error codes.
- The server is authoritative: never trust the client for positions, damage,
  items or Favor. Shared rules go in `packages/shared` so both sides agree.
- Wished content is data checked by `validateDefinition`; scripted rules run
  in the QuickJS sandbox (`packages/server/src/rules.ts`). Prefer extending
  those over new special cases.
- No art is drawn in code (canvas shapes, Phaser graphics, tinted stand-ins).
  Every picture is painted in the `FLAT_ISOMETRIC` style (`packages/server/src/assets/style-profile.ts`)
  by the image model chosen in God's View from a description: building interior
  surfaces and furniture in `BUILDING_STYLES` (`packages/shared/src/buildings.ts`),
  scenery in the biome kit (`packages/server/src/assets/kit.ts`). Everyone plays
  in diamond isometric projection (`ISOMETRIC` in `packages/client/src/projection.ts`),
  where a building is never one free-standing 2D picture: it stands as a kit house put
  together from its look's reusable 2D pieces (`docs/buildings-and-walls.md`, Houses from
  2D pieces) or as an open cutaway with tall vertical walls, while open outdoor terraces (`storey.open`)
  frame exposed rims with low `WALL_RISE` parapets and vertical cliff skirts in the
  biome's above-ground masonry texture (`docs/buildings-and-walls.md`). The wish guard refuses drawing code.
- One exception, the building kit (`packages/shared/src/building-kit/`, the
  Owner's choice on 2026-10-18): code builds house shapes from plain data,
  the image model paints every surface they show, and a building is shown
  only when its shape and picture checks pass. The game ships 2D only (the
  Owner's choice on 2026-12-19): the piece baker cuts every kit house into a
  look's reusable pieces (`assets/building-pieces/<look>/`), the Owner paints a
  look over them, and the 3D kit is loaded only while baking or when the
  Owner's "3D kit houses" switch is on. After any kit shape change run
  `npm run bake-pieces`, and after a change to a tile piece's shape or a look's
  paint `npm run bake-tiles`; the client bundle must never carry the 3D kit. Buildings may be
  mirrored; characters and anything that walks never are. Wall and floor textures
  are 100% full-bleed and seamless (never on magenta/transparent backgrounds).
  Building and wall guidelines are in `docs/buildings-and-walls.md`.
- Another exception, the mini map (the Owner's choice on 2026-12-28): it is a map,
  not game art, drawn in plain pixels and dots by code (`packages/client/src/mini-map-pixels.ts`).
- Character and creature art pipeline (`docs/art-pipeline.md`): the pipeline is
  AI model and API agnostic, enforcing coherent visual, geometric, and anatomical
  results regardless of which model generated the image or video. Players always
  normalize to `CHARACTER_HEIGHT = 168px`; creatures normalize to canonical height
  tiers (`tiny` = 64px, `small` = 112px, `medium` = 168px, `high` = 224px, `colossal` = 320px).
- Every wish is a mod a Steward can switch off (`docs/design.md`, Wishes as
  mods). A wish branch `wish/<issue>` puts what it adds behind
  `modOn(engineModId(<issue>))` from `@co-mmo/shared`; with it off, the game
  works exactly as before the wish, and the wish guard checks this. A wish
  that undoes another takes that wish's code out, its `modOn` checks too.
- No new dependencies unless the Owner's approval allows core changes.
- Never read or print secrets (`.env`, API keys), never change
  `.github/`, never push to main or merge.
